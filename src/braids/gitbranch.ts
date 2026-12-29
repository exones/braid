// A data branch (`braid-inbox`, `braid-records`): read without a checkout, and written with Git's
// low-level commands (fast-import, update-ref), so no checkout, index or current branch ever changes.
// A write builds on what this clone last saw of origin and pushes at once, as a fast-forward, never forced: it lands only on a tip the
// write has seen. A refused push is fetched and redone on top; so is a change that would write nothing or that refuses, so neither is
// said from a stale copy (0097/N). Offline, the commit stays on the local branch and the next write pushes it. When the fetch itself fails,
// a refusal or "nothing to do" can only come from the old copy: it says so, and why the fetch failed.
//
// A branch that got a new name (`BranchSpec.old`, 0191/B) moves by itself: the first write under the new name starts at the old
// branch's tip. That write fetches first, as a clone that has nothing under the new name has nothing to build on. Commits the old branch
// gets later (a braid from before the move, or this clone's own unpushed ones) come in with the next fetch that happens anyway, are read at
// once (`currentFilesG`) and merged in by the next write (`baseG`), so what was taken in is an ancestor of the new branch: Git's history is
// the only state. The old branch is only read, never written or deleted.
import { randomBytes } from "node:crypto";
import { catBatch, catBatchSync, gitAsync, gitSync, gitWrites, isReadRun } from "./gitio.js";
import { blobMap } from "./kept.js";
import { join } from "node:path";
import { FETCH_LIMIT_MS, FETCH_TRIES, fetchPause, GitError } from "./numbers.js";
import { commitByFiles, originUrlByFiles, refAbsentByFiles } from "./repo.js";
import { forgetOldCopy, noteOldCopy } from "../trace/nochange.js";
import { checkHeld, locked, lockedAsync, mainCheckout } from "./state.js";

export const REMOTE = "origin";
/** How many times a refused push is fetched and redone. */
const TRIES = 5;

/** A data branch: its name, the folders its files live in, and what it holds (for messages). */
export interface BranchSpec {
  readonly branch: string;
  readonly folders: readonly string[];
  /** The lock file's name in the main checkout's `.braid/`. */
  readonly lock: string;
  /** `the inbox`, `the requests record`. */
  readonly what: string;
  /** What one write adds, for the offline warning: `entry`, `change`. */
  readonly noun: string;
  /**
   * A file both the local commits being replayed and the remote changed: the text to keep. Without it the
   * local file wins.
   */
  readonly merge?: (path: string, ours: string, theirs: string) => string;
  /** The name the branch had before (0191/B): read, and taken in by the next write, but never written. */
  readonly old?: string;
  /** The files whose text no write needs (long, and ever more of them): the asynchronous write doesn't load them, and reads one on demand. */
  readonly onDemand?: (path: string) => boolean;
}

const local = (b: BranchSpec): string => `refs/heads/${b.branch}`;
const tracking = (b: BranchSpec): string => `refs/remotes/${REMOTE}/${b.branch}`;
/** The refs of the branch's old name, origin's first; none without one. */
const oldRefs = (b: BranchSpec): readonly string[] => (b.old === undefined ? [] : [`refs/remotes/${REMOTE}/${b.old}`, `refs/heads/${b.old}`]);

type Options = { input?: string; env?: NodeJS.ProcessEnv; timeout?: number };

let remoteLimit = FETCH_LIMIT_MS;
/** How long a fetch, `ls-remote` or push of a record branch may run before it is killed; tests lower it, no argument restores it. */
export function setRemoteLimit(ms = FETCH_LIMIT_MS): void {
  remoteLimit = ms;
}

// The algorithms below are written once, as generators that yield each `git` call they need, and run by one of two
// drivers: `drive` (the CLI commands: each call blocks) or `driveAsync` (the board: each call is awaited, so the
// server keeps answering). The commits, pushes and their order are the same either way.
interface GitStepOut {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly error?: Error | undefined;
  /** The asynchronous runner killed it at its time limit; the blocking one says so in `error`. */
  readonly timedOut?: boolean;
}
type Step = { readonly kind: "git"; readonly args: readonly string[]; readonly options: Options } | { readonly kind: "load"; readonly blobs: readonly string[] } | { readonly kind: "wait"; readonly ms: number };
type Gen<T> = Generator<Step, T, GitStepOut | Map<string, string> | undefined>;

function* gitG(args: readonly string[], options: Options = {}): Gen<GitStepOut> {
  return (yield { kind: "git", args, options }) as GitStepOut;
}

function* mustG(args: readonly string[], options: Options = {}): Gen<string> {
  const r = yield* gitG(args, options);
  if (r.status !== 0) {
    throw new GitError(`git ${args[0] ?? ""} failed: ${(r.stderr || r.stdout || String(r.error ?? "")).trim()}`);
  }
  return r.stdout.trim();
}

/** Runs the algorithm with blocking `git` calls. */
function drive<T>(root: string, gen: Gen<T>): T {
  let step = gen.next();
  while (step.done !== true) {
    const s = step.value;
    if (s.kind === "wait") {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, s.ms);
    }
    // `load` is a prefetch only the asynchronous driver does; the blocking view reads on demand.
    step = gen.next(s.kind === "git" ? gitSync(root, s.args, { maxBuffer: 64 * 1024 * 1024, ...s.options }) : undefined);
  }
  return step.value;
}

/** Runs the algorithm with `git` calls that don't block the process. */
async function driveAsync<T>(root: string, gen: Gen<T>): Promise<T> {
  let step = gen.next();
  while (step.done !== true) {
    const s = step.value;
    if (s.kind === "git") {
      step = gen.next(await gitAsync(root, s.args, s.options.env, s.options.input, s.options.timeout));
    } else if (s.kind === "wait") {
      await new Promise((done) => setTimeout(done, s.ms));
      step = gen.next(undefined);
    } else {
      const texts = await catBatch(root, s.blobs);
      step = gen.next(new Map(s.blobs.flatMap((blob, i) => (texts[i] === null || texts[i] === undefined ? [] : [[blob, texts[i] as string] as const]))));
    }
  }
  return step.value;
}

/**
 * The texts of these blobs (trimmed, as `must(["cat-file", "blob", id])` gives them) through one `git cat-file --batch`.
 * A blob the batch could not give is read again by itself, so a missing or unreadable object throws the same error as before.
 */
export function blobTexts(root: string, blobs: readonly string[]): string[] {
  const texts = catBatchSync(root, blobs);
  return blobs.map((blob, i) => texts[i]?.trim() ?? must(root, ["cat-file", "blob", blob]));
}

// A blob's text never changes (0152/I), so a read-only command that reads the record and the lifecycle files asks `git cat-file` once for both.
const blobMemo = blobMap<string>();

/**
 * The texts of `wanted` blobs (null for one the batch can't give), through one `git cat-file --batch` for those not read
 * before in this process plus `alsoLikely`, which the caller reads next: the second reader then finds them.
 */
export function readBlobs(root: string, wanted: readonly string[], alsoLikely: readonly string[] = []): (string | null)[] {
  if (!isReadRun()) {
    return catBatchSync(root, wanted);
  }
  blobMemo.attach(root);
  const missing = [...new Set([...wanted, ...alsoLikely].filter((blob) => !blobMemo.has(blob)))];
  const texts = catBatchSync(root, missing);
  const got = new Map<string, string>();
  missing.forEach((blob, i) => {
    const text = texts[i];
    if (text !== null && text !== undefined) {
      got.set(blob, text);
    }
  });
  // The answer comes from this call's batch and the memo as it was; the cap only empties the memo before this call's blobs go in.
  const answer = wanted.map((blob) => got.get(blob) ?? blobMemo.get(blob) ?? null);
  if (blobMemo.size + got.size > blobMemoLimit) {
    blobMemo.clear();
  }
  for (const [blob, text] of got) {
    blobMemo.set(blob, text);
  }
  return answer;
}

let blobMemoLimit = 20_000;
/** Tests lower the memo's cap; no argument restores it. */
export function setBlobMemoLimit(limit = 20_000): void {
  blobMemoLimit = limit;
}

export function git(root: string, args: readonly string[], options: Options = {}) {
  return gitSync(root, args, { maxBuffer: 64 * 1024 * 1024, ...options });
}

export function must(root: string, args: readonly string[], options: Options = {}): string {
  return drive(root, mustG(args, options));
}

function* refCommitG(ref: string): Gen<string | null> {
  const r = yield* gitG(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  return r.status === 0 ? r.stdout.trim() : null;
}

export function refCommit(root: string, ref: string): string | null {
  return drive(root, refCommitG(ref));
}

function* isAncestorG(a: string, b: string): Gen<boolean> {
  return (yield* gitG(["merge-base", "--is-ancestor", a, b])).status === 0;
}

export function isAncestor(root: string, a: string, b: string): boolean {
  return drive(root, isAncestorG(a, b));
}

export function firstLine(text: string): string {
  return text.split(/\r?\n/).find((line) => line.trim() !== "")?.trim() ?? "";
}

/** A git error's first line; when it ends in a colon ("Consider disabling it with:"), the next line too, so the reason names what follows. */
export function reasonLine(text: string): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "");
  const first = lines[0] ?? "";
  return first.endsWith(":") && lines[1] !== undefined ? `${first} ${lines[1]}` : first;
}

/** The warning for an entry that stays on the local branch: why, then where it is and how it gets pushed. */
function localOnly(b: BranchSpec, why: string): string {
  // With no remote at all a push by hand fails too: the remote comes first.
  const push = why.includes(`no remote ${REMOTE}`) ? `add the remote first: git remote add ${REMOTE} <url>` : `or push it by hand: git push ${REMOTE} ${b.branch}`;
  return `${why}; the ${b.noun} is committed to the local ${b.branch} branch only, and the next braid write pushes it (${push})`;
}

/** What a fetch found: the remote has the branch (`present`), has none (`absent`), or the fetch failed (`offline`): what is here may be old. */
export type FetchResult = { readonly state: "present" | "absent" } | { readonly state: "offline"; readonly why: string; /** The remote answered: the fetch failed in this clone. Only a write asks; a read leaves it out. */ readonly reached?: true; /** It ran out of its time limit. */ readonly late?: true };

/** Whether `git` was killed at its time limit. */
const cutOff = (r: GitStepOut): boolean => r.timedOut === true || (r.error as (Error & { code?: unknown }) | undefined)?.code === "ETIMEDOUT";
const overLimit = (): string => `didn't finish within ${remoteLimit / 1000} s`;

/** The narrowest pattern with one `*` that both names match: `braid-re*s`. */
function patternOf(a: string, b: string): string {
  const most = Math.min(a.length, b.length);
  let head = 0;
  while (head < most && a[head] === b[head]) {
    head++;
  }
  let tail = 0;
  while (tail < most - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) {
    tail++;
  }
  return `${a.slice(0, head)}*${a.slice(a.length - tail)}`;
}

/** Whether the ref files show a tracking ref of the branch or of its old name: what a fetch that found the branch leaves. */
export const trackedByFiles = (root: string, b: BranchSpec): boolean => [tracking(b), ...oldRefs(b).slice(0, 1)].some((ref) => commitByFiles(root, ref) !== null);

/** One fetch of the branch into its tracking ref. `LC_ALL=C`: Git's words for a branch the remote doesn't have are matched. */
function* fetchOnceG(b: BranchSpec, root: string): Gen<FetchResult> {
  // With an old name, one fetch asks for both by a pattern: a fetch that names a branch the remote doesn't have fails as a whole.
  const name = b.old === undefined ? b.branch : patternOf(b.branch, b.old);
  const f = yield* gitG(["fetch", "--quiet", "--no-tags", REMOTE, `+refs/heads/${name}:refs/remotes/${REMOTE}/${name}`], { env: { LC_ALL: "C" }, timeout: remoteLimit });
  if (f.status === 0) {
    // A pattern that matches nothing is no error, so the tracking refs say whether there is a branch under either name.
    return { state: b.old !== undefined && [tracking(b), ...oldRefs(b).slice(0, 1)].every((ref) => refAbsentByFiles(root, ref)) ? "absent" : "present" };
  }
  if (cutOff(f)) {
    return { state: "offline", why: `git fetch ${overLimit()}`, late: true };
  }
  return fetchMessageIsAbsent(f.stderr) ? { state: "absent" } : { state: "offline", why: reasonLine(f.stderr || String(f.error ?? "") || f.stdout) };
}

/** A failed fetch in a message: whether the remote was reached, and Git's reason. */
const failedFetch = (f: { readonly why: string; readonly reached?: true }): string => (f.reached === true ? `git fetch failed, though ${REMOTE} answers (${f.why})` : `can't reach ${REMOTE} (${f.why})`);

/** The fetch for a read: one, whatever comes of it. After a failed one the read shows what is here, so why it failed isn't asked (that would be a second connection to wait for). */
function* fetchBranchG(b: BranchSpec, root: string): Gen<FetchResult> {
  // The config file says whether `origin` is there, with no process (0152/I); an unusual config asks Git.
  if (originUrlByFiles(root) === null && (yield* gitG(["remote", "get-url", REMOTE])).status !== 0) {
    return { state: "offline", why: `no remote ${REMOTE}` };
  }
  // One round trip (0152/F): the fetch tells an absent branch by Git's own message, where `ls-remote` then `fetch` was two.
  return yield* fetchOnceG(b, root);
}

/** Fetches the branch from origin into its remote-tracking ref. */
export function fetchBranch(root: string, b: BranchSpec): FetchResult {
  return drive(root, fetchBranchG(b, root));
}

/** `fetchBranch` without blocking the process. */
export function fetchBranchAsync(root: string, b: BranchSpec): Promise<FetchResult> {
  return driveAsync(root, fetchBranchG(b, root));
}

/** Parses `git ls-tree -r -z` into path to blob. */
export function parseTree(out: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const record of out.split("\0")) {
    const m = /^\d+ blob (\w+)\t(.+)$/s.exec(record);
    if (m !== null) {
      map.set(m[2] ?? "", m[1] ?? "");
    }
  }
  return map;
}

// A commit's files never change, so in a read-only run one listing is read once (0152/I): `requests` and the lifecycle reader ask for the same commit.
const listings = new Map<string, ReadonlyMap<string, string>>();

function* filesAtG(b: BranchSpec, commit: string): Gen<Map<string, string>> {
  const key = `${commit} ${b.folders.join(" ")}`;
  const known = isReadRun() ? listings.get(key) : undefined;
  if (known !== undefined) {
    return new Map(known);
  }
  const map = parseTree(yield* mustG(["ls-tree", "-r", "-z", commit, "--", ...b.folders]));
  if (!isReadRun()) {
    return map;
  }
  listings.set(key, new Map(map));
  if (listings.size > 8) {
    listings.delete(listings.keys().next().value as string);
  }
  return map;
}

/** The branch's files at a commit: path to blob. */
export function filesAt(root: string, b: BranchSpec, commit: string): Map<string, string> {
  return drive(root, filesAtG(b, commit));
}

/** A commit a branch has of its own; `mergedIn`: the old branch's tip it took in. */
interface OwnCommit {
  readonly commit: string;
  readonly mergedIn?: string;
}

/**
 * The commits on `localCommit` that `remote` lacks, oldest first, to be replayed. Of a branch with an old name only its own: what a merge took in
 * from the old branch, and what the old branch's tips (`old`) hold, is taken in again on the new base instead (`takeInG`).
 */
function* ownCommitsG(b: BranchSpec, localCommit: string, remote: string, old: readonly string[]): Gen<OwnCommit[]> {
  if (b.old === undefined) {
    return (yield* pendingCommitsG(localCommit, remote)).map((commit) => ({ commit }));
  }
  const out = yield* mustG(["rev-list", "--reverse", "--first-parent", "--parents", localCommit, `^${remote}`, ...old.map((o) => `^${o}`)]);
  return out.split(/\r?\n/).filter((line) => line !== "").map((line) => {
    const [commit = "", , mergedIn] = line.split(" ");
    return { commit, ...(mergedIn === undefined ? {} : { mergedIn }) };
  });
}

function* pendingCommitsG(localCommit: string, remote: string): Gen<string[]> {
  return (yield* mustG(["rev-list", "--reverse", localCommit, `^${remote}`])).split(/\s+/).filter((c) => c !== "");
}

/** The commits on `local` that `remote` lacks, oldest first. */
export function pendingCommits(root: string, localCommit: string, remote: string): string[] {
  return drive(root, pendingCommitsG(localCommit, remote));
}

/** A file a commit adds or changes: its blob, and the one its parent has (null when it adds the file). */
interface FileChange {
  readonly blob: string;
  readonly was: string | null;
}

function* changesOfG(b: BranchSpec, commit: string): Gen<Map<string, FileChange>> {
  const out = yield* mustG(["diff-tree", "-r", "-z", "--no-commit-id", "--root", commit, "--", ...b.folders]);
  const parts = out.split("\0");
  const map = new Map<string, FileChange>();
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const m = /^:(\d+) (\d+) (\w+) (\w+) [AMT]/.exec(parts[i] ?? "");
    if (m !== null && m[2] !== "000000") {
      map.set(parts[i + 1] ?? "", { blob: m[4] ?? "", was: m[1] === "000000" ? null : (m[3] ?? null) });
    }
  }
  return map;
}

/** The branch's files a commit adds or changes: path to blob. */
export function changesOf(root: string, b: BranchSpec, commit: string): Map<string, string> {
  return new Map([...drive(root, changesOfG(b, commit))].map(([path, c]) => [path, c.blob]));
}

/** A tip of the branch's old name: origin's, or the local one when it differs. */
interface OldTip {
  readonly commit: string;
  /** It is origin's tip: someone pushed it. */
  readonly pushed: boolean;
  /** The branch's remote-tracking ref contains it. */
  readonly inRemote: boolean;
  /** The local branch contains it; not asked, and true, when `inRemote` is. */
  readonly inLocal: boolean;
}

interface Tips {
  readonly local: string | null;
  readonly remote: string | null;
  /** The tips of the branch's old name, when there are any. */
  readonly old?: readonly OldTip[];
}

/** The old branch's tips that neither side of the branch contains yet: a reader lays them on top, the next write takes them in. */
const lateOf = (t: Tips): readonly OldTip[] => (t.old ?? []).filter((o) => !o.inLocal && !o.inRemote);

/** What a cache of the branch's content is keyed by: every commit the content comes from, late ones on the old branch included. */
export const tipsKey = (t: Tips): string => [t.local ?? "-", t.remote ?? "-", ...lateOf(t).map((o) => o.commit)].join(" ");

/** Whether `head` contains `commit`; `counted` holds Git's `<ahead> <behind>` of `commit` against each commit it was asked about. */
function* containsG(head: string | null, commit: string, counted: ReadonlyMap<string, string>): Gen<boolean> {
  if (head === null || head === commit) {
    return head !== null;
  }
  const known = counted.get(head);
  return known === undefined ? yield* isAncestorG(commit, head) : known.startsWith("0 ");
}

/**
 * The tips of these branches with one `git for-each-ref`: the board reads them on every page load. While a branch's old name is still there the
 * same process says whether its tips are in the new branch (`ahead-behind`, against the commits the ref files name just before). Only a Git
 * before 2.41, refs kept another way or a ref that moved in between costs a `merge-base` for it. `worktrees`: also the worktree that has the local branch checked out.
 */
function* listedG(root: string, specs: readonly BranchSpec[], worktrees = false): Gen<(Tips & { readonly worktree?: string })[]> {
  const heads = [...new Set(specs.flatMap((b) => (oldRefs(b).every((ref) => refAbsentByFiles(root, ref)) ? [] : [local(b), tracking(b)].flatMap((ref) => commitByFiles(root, ref) ?? []))))];
  const ask = (against: readonly string[]): string[] => [
    "for-each-ref",
    `--format=${["%(refname)", "%(objectname)", worktrees ? "%(worktreepath)" : "", ...against.map((h) => `%(ahead-behind:${h})`)].join("%00")}`,
    ...specs.flatMap((b) => [local(b), tracking(b), ...oldRefs(b)]),
  ];
  const first = heads.length === 0 ? null : yield* gitG(ask(heads));
  const counted = first?.status === 0;
  const rows = (counted ? first.stdout : yield* mustG(ask([]))).split("\n").map((line) => line.trim().split("\0"));
  const out: (Tips & { readonly worktree?: string })[] = [];
  for (const b of specs) {
    const row = (ref: string): string[] | undefined => rows.find((r) => r[0] === ref);
    const mine = row(local(b));
    const tip = { local: mine?.[1] ?? null, remote: row(tracking(b))?.[1] ?? null };
    const old: OldTip[] = [];
    for (const [i, ref] of oldRefs(b).entries()) {
      const at = row(ref);
      const commit = at?.[1];
      if (at === undefined || commit === undefined || old.some((o) => o.commit === commit)) {
        continue;
      }
      const against = new Map(counted ? heads.map((h, n) => [h, at[3 + n] ?? ""] as const) : []);
      const inRemote = yield* containsG(tip.remote, commit, against);
      old.push({ commit, pushed: i === 0, inRemote, inLocal: inRemote || (yield* containsG(tip.local, commit, against)) });
    }
    const worktree = mine?.[2] ?? "";
    out.push({ ...tip, ...(old.length === 0 ? {} : { old }), ...(worktree === "" ? {} : { worktree }) });
  }
  return out;
}

function* tipsG(root: string, b: BranchSpec): Gen<Tips> {
  return (yield* listedG(root, [b]))[0] ?? { local: null, remote: null };
}

const tipMemo = new Map<string, { readonly writes: number; readonly tips: Tips }>();

/** The local branch and its remote-tracking ref, as they are now. In a read-only run, the answer of the same question before, unless a command that may write has run since (0152/I). */
export function tips(root: string, b: BranchSpec): Tips {
  if (!isReadRun()) {
    return drive(root, tipsG(root, b));
  }
  const key = `${root}\0${b.branch}`;
  const known = tipMemo.get(key);
  if (known !== undefined && known.writes === gitWrites()) {
    return known.tips;
  }
  const writes = gitWrites();
  const value = drive(root, tipsG(root, b));
  tipMemo.set(key, { writes, tips: value });
  return value;
}

/**
 * The tips of several record branches with one `git for-each-ref`, put in the read-only run's memo so the `tips` calls
 * that follow start no process (`braid list` reads both the requests record and the inbox, 0152/J). Outside a read-only
 * run, or when the listing fails, nothing is stored and each `tips` asks for itself.
 */
export function prefetchTips(root: string, specs: readonly BranchSpec[]): void {
  if (!isReadRun()) {
    return;
  }
  const missing = specs.filter((b) => {
    const known = tipMemo.get(`${root}\0${b.branch}`);
    return known === undefined || known.writes !== gitWrites();
  });
  if (missing.length < 2) {
    return;
  }
  const writes = gitWrites();
  let listed: readonly Tips[];
  try {
    listed = drive(root, listedG(root, missing));
  } catch {
    return;
  }
  missing.forEach((b, i) => {
    const found = listed[i];
    if (found !== undefined) {
      tipMemo.set(`${root}\0${b.branch}`, { writes, tips: found });
    }
  });
}

/** `tips` without blocking the process. */
export function tipsAsync(root: string, b: BranchSpec): Promise<Tips> {
  return driveAsync(root, tipsG(root, b));
}

/**
 * How the two refs relate: one commit to read when one contains the other (or only one exists), or both
 * with the files the local-only commits add or change, when they have diverged. Late commits on the branch's old name aren't in
 * it: `currentFiles` lays them on top.
 */
export type Reading = { readonly commit: string | null } | { readonly commit: string; readonly ours: string; readonly pending: ReadonlySet<string> };

function* readingG(b: BranchSpec, t: Tips): Gen<Reading> {
  const { local: l, remote: r } = t;
  if (l === null || r === null || l === r || (yield* isAncestorG(l, r))) {
    return { commit: r ?? l };
  }
  if (yield* isAncestorG(r, l)) {
    return { commit: l };
  }
  const pending = new Set<string>();
  for (const c of yield* pendingCommitsG(l, r)) {
    for (const path of (yield* changesOfG(b, c)).keys()) {
      pending.add(path);
    }
  }
  return { commit: r, ours: l, pending };
}

export function reading(root: string, b: BranchSpec, t: Tips): Reading {
  return drive(root, readingG(b, t));
}

/** `reading` without blocking the process. */
export function readingAsync(root: string, b: BranchSpec, t: Tips): Promise<Reading> {
  return driveAsync(root, readingG(b, t));
}

/** The best commits both `commit` and any of `heads` contain; none for histories started apart. */
function* sharedG(commit: string, heads: readonly string[]): Gen<string[]> {
  const r = yield* gitG(["merge-base", "--all", commit, ...heads]);
  return r.status === 0 ? r.stdout.split(/\s+/).filter((c) => c !== "") : [];
}

function* filesOfAllG(b: BranchSpec, commits: readonly string[]): Gen<Map<string, string>[]> {
  const out: Map<string, string>[] = [];
  for (const commit of commits) {
    out.push(yield* filesAtG(b, commit));
  }
  return out;
}

/**
 * What the old branch changed since the commits it shares with the branch (`shared`), to put on top of `theirs`: its file as it is, or, when
 * the branch changed it too, both merged as a replay merges them. `shared` must be in the history of both `commit` and `theirs`: then each side's
 * file has every event of theirs, whichever of several it is.
 */
function* lateChangesG(b: BranchSpec, commit: string, theirs: ReadonlyMap<string, string>, shared: readonly string[]): Gen<Map<string, Content>> {
  const before = yield* filesOfAllG(b, shared);
  const changes = new Map<string, Content>();
  for (const [path, blob] of yield* filesAtG(b, commit)) {
    const other = theirs.get(path);
    if (blob === other || before.some((files) => files.get(path) === blob)) {
      continue;
    }
    const both = b.merge !== undefined && other !== undefined && !before.some((files) => files.get(path) === other);
    changes.set(path, both ? { text: b.merge(path, yield* mustG(["cat-file", "blob", blob]), yield* mustG(["cat-file", "blob", other])) } : { blob });
  }
  return changes;
}

function* currentFilesG(b: BranchSpec, at: Tips): Gen<Map<string, string>> {
  const r = yield* readingG(b, at);
  const files = r.commit === null ? new Map<string, string>() : yield* filesAtG(b, r.commit);
  if ("ours" in r) {
    const mine = yield* filesAtG(b, r.ours);
    // A file the remote changed too is merged, so a read shows both sides as the next write's replay does. Taking `mine` whole over a shared
    // commit's file is safe: it is the local tip's file, and the tip was built on every commit it shares.
    const before = b.merge === undefined ? [] : yield* filesOfAllG(b, yield* sharedG(r.ours, [r.commit]));
    for (const path of r.pending) {
      const blob = mine.get(path);
      if (blob === undefined) {
        continue;
      }
      const other = files.get(path);
      if (b.merge !== undefined && other !== undefined && other !== blob && !before.some((old) => old.get(path) === other)) {
        files.set(path, yield* hashG(b.merge(path, yield* mustG(["cat-file", "blob", blob]), yield* mustG(["cat-file", "blob", other]))));
      } else {
        files.set(path, blob);
      }
    }
  }
  // Commits on the old name that no write has taken in yet count at once; before the first write under the new name they are the whole record.
  const heads = [at.local, at.remote].filter((c): c is string => c !== null);
  for (const { commit } of lateOf(at)) {
    const shared = heads.length === 0 ? [] : yield* sharedG(commit, heads);
    if (!shared.includes(commit)) {
      for (const [path, content] of yield* lateChangesG(b, commit, files, shared)) {
        files.set(path, "blob" in content ? content.blob : yield* hashG(content.text));
      }
    }
    heads.push(commit);
  }
  return files;
}

/**
 * The branch's files from the refs, path to blob: the descendant's, or when they have diverged the
 * remote's with the files the local-only commits add or change on top, as the next write replays them; then the
 * late commits on the branch's old name, as the next write takes them in.
 */
export function currentFiles(root: string, b: BranchSpec, at: Tips = tips(root, b)): Map<string, string> {
  return drive(root, currentFilesG(b, at));
}

/** `currentFiles` without blocking the process. */
export function currentFilesAsync(root: string, b: BranchSpec, at: Tips): Promise<Map<string, string>> {
  return driveAsync(root, currentFilesG(b, at));
}

/** What a write sees of the branch before it changes it. */
export interface BranchView {
  has(path: string): boolean;
  read(path: string): string | null;
  /** The paths on the branch. */
  paths(): readonly string[];
  /** The texts of these paths, with one `git cat-file --batch`; null for a path that isn't there. */
  readMany(paths: readonly string[]): (string | null)[];
}

/** A write: files to add or replace (path on the branch to text), and the commit message. No files: nothing is committed. */
export interface BranchChange {
  readonly files: ReadonlyMap<string, string>;
  readonly message: string;
  /** The id of the board's click this write records (0204/A): a `Braid-Click:` line of the commit, by which a try after a crash finds it (`clickOn`). */
  readonly click?: string | undefined;
}

export interface WriteResult {
  /** The new commit; null when the change had no files. */
  readonly commit: string | null;
  readonly pushed: boolean;
  /** Why the commit stays local, when it does (`pushed` false), and that another machine still writes the branch's old name, when the write took such commits in. */
  readonly warning: string | null;
  /** The commit stayed local after a push that may have arrived, or may still arrive: origin can't be said to lack it. */
  readonly unsure?: true;
  /** With `checkedOut: "remote"`: the worktree that has the branch checked out, which the write left behind. */
  readonly worktree?: string;
}

/** The view of the branch at a commit. Under the blocking driver a view reads on demand; under the async one every file is read first (one process), so `change` never runs `git`. */
function* viewAtG(root: string, b: BranchSpec, commit: string | null): Gen<BranchView> {
  const map = commit === null ? new Map<string, string>() : yield* filesAtG(b, commit);
  const later = new Set([...map].flatMap(([path, blob]) => (b.onDemand?.(path) === true ? [blob] : [])));
  const loaded = (yield { kind: "load", blobs: [...new Set(map.values())].filter((blob) => !later.has(blob)) }) as Map<string, string> | undefined;
  const text = (blob: string): string | null => (loaded === undefined || later.has(blob) ? must(root, ["cat-file", "blob", blob]) : (loaded.get(blob) ?? null));
  // What `readMany` read, kept for the view's life: what a write's `peek` reads, its change doesn't read again (0097/H).
  const batched = new Map<string, string>();
  return {
    has: (path) => map.has(path),
    read: (path) => {
      const blob = map.get(path);
      return blob === undefined ? null : text(blob);
    },
    paths: () => [...map.keys()],
    readMany: (paths) => {
      const blobs = paths.map((p) => map.get(p));
      if (loaded !== undefined) {
        return blobs.map((blob) => (blob === undefined ? null : text(blob)));
      }
      const unread = blobs.filter((blob): blob is string => blob !== undefined && !batched.has(blob));
      const texts = catBatchSync(root, unread);
      unread.forEach((blob, i) => {
        const read = texts[i];
        if (read !== null && read !== undefined) {
          batched.set(blob, read);
        }
      });
      return blobs.map((blob) => (blob === undefined ? null : (batched.get(blob) ?? null)));
    },
  };
}

/** What a commit puts at a path: new text, or a blob already in the repository. */
type Content = { readonly text: string } | { readonly blob: string };

/** The ref `git fast-import` wants a commit to be on; reset before the stream ends, so it is never written. */
const BUILD_REF = "refs/braid/build";

/**
 * What one `git var -l` says about who writes a commit and its encoding (0152/F): the two identities and `i18n.commitencoding`. Used only when the
 * identity is plainly given, by `user.name` and `user.email` or by the `GIT_AUTHOR_*` and `GIT_COMMITTER_*` variables: `git var -l` also guesses one
 * (a host name, a login) where the strict `git var GIT_AUTHOR_IDENT` refuses. Null when anything is not plain, and the caller asks the three questions.
 */
/** Git's "couldn't find remote ref" for a fetch of a ref that isn't there; older versions capitalise it. */
export const fetchMessageIsAbsent = (stderr: string): boolean => /couldn't find remote ref/i.test(stderr);

function plainIdents(out: string, env: NodeJS.ProcessEnv): { author: string; committer: string; encoding: string } | null {
  const vars = new Map<string, string>();
  for (const line of out.split(/\r?\n/)) {
    const eq = line.indexOf("=");
    if (eq > 0) {
      vars.set(line.slice(0, eq), line.slice(eq + 1));
    }
  }
  const e = { ...process.env, ...env };
  const given = (who: "AUTHOR" | "COMMITTER") => ((e[`GIT_${who}_NAME`] ?? "") !== "" && (e[`GIT_${who}_EMAIL`] ?? "") !== "") || ((vars.get("user.name") ?? "") !== "" && (vars.get("user.email") ?? "") !== "");
  const author = vars.get("GIT_AUTHOR_IDENT");
  const committer = vars.get("GIT_COMMITTER_IDENT");
  if (author === undefined || committer === undefined || author === "" || committer === "" || !given("AUTHOR") || !given("COMMITTER") || vars.has("user.useconfigonly") || /[\r\n]/.test(author + committer)) {
    return null;
  }
  const name = vars.get("i18n.commitencoding") ?? "";
  return { author: author.trim(), committer: committer.trim(), encoding: name === "" || /^utf-?8$/i.test(name) ? "" : `encoding ${name}\n` };
}

/** The author and committer a commit made now would carry, resolved by `git var` as `git commit-tree` resolves them. */
function* identsG(env: NodeJS.ProcessEnv): Gen<{ author: string; committer: string; env: NodeJS.ProcessEnv }> {
  const author = yield* gitG(["var", "GIT_AUTHOR_IDENT"], { env });
  const committer = author.status === 0 ? yield* gitG(["var", "GIT_COMMITTER_IDENT"], { env }) : author;
  if (committer.status === 0) {
    return { author: author.stdout.trim(), committer: committer.stdout.trim(), env };
  }
  // No Git identity on this machine (a fresh CI runner): the record is still written, as braid.
  if (!/identity unknown|tell me who you are/i.test(committer.stderr)) {
    throw new GitError(`git var failed: ${committer.stderr.trim()}`);
  }
  const braid = { GIT_AUTHOR_NAME: "braid", GIT_AUTHOR_EMAIL: "braid@localhost", GIT_COMMITTER_NAME: "braid", GIT_COMMITTER_EMAIL: "braid@localhost" };
  const as = { ...braid, ...env };
  return { author: yield* mustG(["var", "GIT_AUTHOR_IDENT"], { env: as }), committer: yield* mustG(["var", "GIT_COMMITTER_IDENT"], { env: as }), env: as };
}

/** The identities and the encoding line of a commit made now: one `git var -l` when the identity is plain, else the three questions it replaces. */
function* whoG(env: NodeJS.ProcessEnv): Gen<{ author: string; committer: string; env: NodeJS.ProcessEnv; encoding: string }> {
  const listed = yield* gitG(["var", "-l"], { env });
  const plain = listed.status === 0 ? plainIdents(listed.stdout, env) : null;
  if (plain !== null) {
    return { author: plain.author, committer: plain.committer, env, encoding: plain.encoding };
  }
  const who = yield* identsG(env);
  return { ...who, encoding: yield* encodingG(env) };
}

/** The identities and the encoding line a commit made now carries (tests compare it with the three `git` questions it replaces). */
export function commitWho(root: string, env: NodeJS.ProcessEnv = {}): { author: string; committer: string; encoding: string } {
  const { author, committer, encoding } = drive(root, whoG(env));
  return { author, committer, encoding };
}

/** The `encoding` line `git commit-tree` writes: `i18n.commitEncoding` as set; none when unset or UTF-8. */
function* encodingG(env: NodeJS.ProcessEnv): Gen<string> {
  const r = yield* gitG(["config", "--get", "i18n.commitEncoding"], { env });
  const name = r.stdout.replace(/\r?\n$/, "");
  return r.status !== 0 || /^utf-?8$/i.test(name) ? "" : `encoding ${name}\n`;
}

/** A length-prefixed `data` command of `git fast-import`. */
const data = (text: string): string => `data ${Buffer.byteLength(text)}\n${text}\n`;

/**
 * A new commit on `parent` with `changes` applied, with `mergedIn` as its second parent when given: its blobs, trees and commit are written by one
 * `git fast-import`, with no index and no ref. It is the commit `git commit-tree -m` would make.
 */
function* commitOnG(parent: string | null, changes: ReadonlyMap<string, Content>, message: string, env: NodeJS.ProcessEnv = {}, mergedIn?: string): Gen<string> {
  const who = yield* whoG(env);
  const encoding = who.encoding;
  const files = [...changes].map(([path, c]) => ("blob" in c ? `M 100644 ${c.blob} ${path}\n` : `M 100644 inline ${path}\n${data(c.text)}`));
  const stream = [
    "feature done\n",
    `commit ${BUILD_REF}\nmark :1\nauthor ${who.author}\ncommitter ${who.committer}\n${encoding}`,
    data(message.endsWith("\n") ? message : `${message}\n`),
    parent === null ? "" : `from ${parent}\n`,
    mergedIn === undefined ? "" : `merge ${mergedIn}\n`,
    ...files,
    `\nget-mark :1\nreset ${BUILD_REF}\n\ndone\n`,
  ].join("");
  return yield* mustG(["fast-import", "--quiet"], { input: stream, env: who.env });
}

function* hashG(text: string): Gen<string> {
  return yield* mustG(["hash-object", "-w", "--stdin"], { input: text });
}

/**
 * `base` with a commit of the old branch taken in: a merge whose second parent is that commit, so the old branch is an ancestor from then on.
 * `base` itself when it contains the commit already; the commit when it contains `base` (the project went back to the old name for a while).
 */
function* takeInG(b: BranchSpec, base: string, commit: string): Gen<string> {
  const shared = yield* sharedG(commit, [base]);
  if (shared.includes(commit)) {
    return base;
  }
  if (shared.includes(base)) {
    return commit;
  }
  const changes = yield* lateChangesG(b, commit, yield* filesAtG(b, base), shared);
  return yield* commitOnG(base, changes, ownMessage(`docs(record): take in ${b.old ?? "the old branch"}`), {}, commit);
}

/**
 * The remote tip with the local commits it lacks replayed on top (their files and messages, author kept). A commit's file is taken whole only
 * where the new base has the very file the commit was made on (its parent's); any other is merged with `b.merge` when given. A commit both sides
 * share says nothing here: a later local merge may have brought it in, and the replayed commit then lacks its events.
 * `old`: the old branch's tips the remote lacks (`ownCommitsG`).
 */
function* rebaseG(b: BranchSpec, l: string | null, r: string | null, old: readonly string[]): Gen<string | null> {
  if (l === null || r === null || l === r) {
    return r ?? l;
  }
  // One process for the usual case, a local branch that is only behind.
  const pending = yield* ownCommitsG(b, l, r, old);
  if (pending.length === 0) {
    return r;
  }
  if (yield* isAncestorG(r, l)) {
    return l;
  }
  let base = r;
  for (const { commit, mergedIn } of pending) {
    if (mergedIn !== undefined) {
      base = yield* takeInG(b, base, mergedIn);
      continue;
    }
    const [name = "", email = "", date = "", ...message] = (yield* mustG(["log", "-1", "--format=%an%x00%ae%x00%aI%x00%B", commit])).split("\0");
    const blobs = yield* changesOfG(b, commit);
    const changes = new Map<string, Content>([...blobs].map(([path, { blob }]) => [path, { blob }]));
    if (b.merge !== undefined) {
      const theirs = yield* filesAtG(b, base);
      for (const [path, { blob, was }] of blobs) {
        const other = theirs.get(path);
        if (other !== undefined && other !== blob && other !== was) {
          changes.set(path, { text: b.merge(path, yield* mustG(["cat-file", "blob", blob]), yield* mustG(["cat-file", "blob", other])) });
        }
      }
    }
    base = yield* commitOnG(base, changes, message.join("\0").trim(), { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date });
  }
  return base;
}

/**
 * The base for a new commit: `rebaseG`'s, with the old branch's commits it lacks taken in. This is the one place a write looks at the old
 * branch. `takenIn`: the warning when origin's old branch got commits after the move. The move itself warns of nothing, and neither does a
 * step back to the old name and forward again in a clone that has fetched the record first: the base is then the old tip. Without that
 * fetch, what was written under the old name comes in only after a later one, and the write that takes it in warns.
 */
function* baseG(b: BranchSpec, l: string | null, r: string | null, old: readonly OldTip[]): Gen<{ readonly base: string | null; readonly takenIn: string | null }> {
  const missing = old.filter((o) => !o.inRemote);
  let base = yield* rebaseG(b, l, r, missing.map((o) => o.commit));
  const isLocal = base === l;
  let warn = false;
  for (const o of missing) {
    // Local commits that were replayed left behind what they had taken in.
    if (isLocal && o.inLocal) {
      continue;
    }
    const next: string = base === null ? o.commit : yield* takeInG(b, base, o.commit);
    warn ||= o.pushed && !o.inLocal && next !== base && next !== o.commit;
    base = next;
  }
  return { base, takenIn: warn ? `commits made on ${b.old ?? ""} after the move to ${b.branch} were taken in: another machine still writes ${b.old ?? ""}; update braid there` : null };
}

function* moveLocalG(b: BranchSpec, commit: string, old: string | null): Gen<void> {
  yield* mustG(["update-ref", "-m", `braid ${b.branch}`, local(b), commit, old ?? "0".repeat(40)]);
}

/** After a push: the local branch and the remote-tracking ref move together, in one process. */
function* movePushedG(b: BranchSpec, commit: string, old: string | null): Gen<void> {
  const input = `update ${local(b)} ${commit} ${old ?? "0".repeat(40)}\nupdate ${tracking(b)} ${commit}\n`;
  if ((yield* gitG(["update-ref", "-m", `braid ${b.branch}`, "--stdin"], { input })).status !== 0) {
    // A fetch elsewhere may hold the tracking ref: the local branch must still move, the tracking ref may wait.
    yield* moveLocalG(b, commit, old);
    yield* gitG(["update-ref", tracking(b), commit]);
  }
}

const checkedOut = (b: BranchSpec, path: string): GitError =>
  new GitError(
    `${b.branch} is checked out in the worktree ${path}; a write would move it under that worktree and leave newer entries staged for deletion. ` +
      `Leave it first (in that worktree: git switch --detach, or remove it with git worktree remove), then run the command again. Nothing was changed.`,
  );

/**
 * The two tips for a write, with one process, refusing the write while a worktree has the branch checked out:
 * moving it would leave that worktree showing newer files as staged deletions.
 */
function* writeTipsG(root: string, b: BranchSpec, remoteOnly = false): Gen<Tips & { readonly worktree?: string }> {
  const at: Tips & { readonly worktree?: string } = (yield* listedG(root, [b], true))[0] ?? { local: null, remote: null };
  // The local branch is someone's checkout: the write goes on the remote tip and leaves the branch where it is.
  const beside = (worktree: string) => ({ ...at, local: null, old: (at.old ?? []).map((o) => ({ ...o, inLocal: false })), worktree });
  if (at.worktree !== undefined) {
    if (remoteOnly) {
      return beside(at.worktree);
    }
    throw checkedOut(b, at.worktree);
  }
  if (at.local === null) {
    // A worktree on the branch before its first commit (`switch --orphan`) has no ref to list.
    const list = yield* gitG(["worktree", "list", "--porcelain"]);
    for (const block of list.status === 0 ? list.stdout.split(/\r?\n\r?\n/) : []) {
      const lines = block.split(/\r?\n/);
      const path = lines.find((l) => l.startsWith("worktree "))?.slice("worktree ".length);
      if (path !== undefined && lines.includes(`branch ${local(b)}`)) {
        if (remoteOnly) {
          return beside(path);
        }
        throw checkedOut(b, path);
      }
    }
  }
  return at;
}

/**
 * The one fetch of a write: run only when the write has to know what origin has now. One process when it works. A failure doesn't say by its words whether the remote is away or this clone is busy (another
 * process moves the ref, or writes the same object), so the remote is asked once, after the first one. When it answers, the fetch is run again;
 * when it doesn't, it is offline (or isn't set), and no connection is waited for more than twice (0191/A).
 */
function* fetchForWriteG(b: BranchSpec, root: string): Gen<FetchResult> {
  for (let tries = 1; ; tries++) {
    const f = yield* fetchOnceG(b, root);
    if (f.state !== "offline") {
      return f;
    }
    if (tries === 1 && (yield* gitG(["ls-remote", REMOTE, local(b)], { timeout: remoteLimit })).status !== 0) {
      return (yield* gitG(["remote", "get-url", REMOTE])).status === 0 ? f : { state: "offline", why: `no remote ${REMOTE}` };
    }
    // A fetch that ran out of its limit isn't run again.
    if (f.late === true || tries >= FETCH_TRIES) {
      return { ...f, reached: true };
    }
    yield { kind: "wait", ms: fetchPause(tries) };
  }
}

/** A write that must reach the remote when the fetch keeps failing in this clone: the remote is there, so this isn't offline. */
const fetchStuck = (b: BranchSpec, why: string): GitError =>
  new GitError(`${b.what} can't be brought up to date: ${why.startsWith("git fetch didn't") ? "git fetch ran out of time" : `git fetch failed ${FETCH_TRIES} times`}, though ${REMOTE} answers: ${why}. Run the command again; if git names a .lock file and no git process is running, remove that file first. Nothing was changed.`);

/** `fetchForWriteG` for a caller that must not go on from what this clone last saw while `origin` answers: it stops as such a write would. */
export function fetchForCertain(root: string, b: BranchSpec): void {
  const fetched = drive(root, fetchForWriteG(b, root));
  if (fetched.state === "offline" && fetched.reached === true) {
    throw fetchStuck(b, fetched.why);
  }
}

/** How long a writer waits for the branch's lock without it changing hands (`locked`): a write fetches and pushes, so one holder can take longer than a local file's. */
const BRANCH_LOCK_WAIT_MS = 60_000;

/** Runs `fn` holding the branch's lock in the main checkout's `.braid/`, so writers on one machine take turns. */
export function lockedBranch<T>(root: string, b: BranchSpec, fn: () => T): T {
  return locked(join(mainCheckout(root), ".braid", b.lock), fn, b.what, undefined, BRANCH_LOCK_WAIT_MS);
}

/** `lockedBranch` that waits for the lock without blocking the process. */
export function lockedBranchAsync<T>(root: string, b: BranchSpec, fn: () => Promise<T>): Promise<T> {
  return lockedAsync(join(mainCheckout(root), ".braid", b.lock), fn, b.what, undefined, BRANCH_LOCK_WAIT_MS);
}

/** How a write treats its branch: `push: false` commits locally only; `checkedOut: "remote"` writes a branch a worktree has checked out on its remote tip only (0162/B). */
export interface WriteOptions {
  readonly push?: boolean;
  /**
   * `"remote"`: when a worktree has the local branch checked out, the commit is made on the remote tip and pushed, and only the
   * remote-tracking ref moves; the local branch and that worktree stay as they are (their owner pulls). Offline it fails: such a
   * write can't stay local. Without it such a write is refused.
   */
  readonly checkedOut?: "remote";
  /** The commit must reach the remote (0173/B): a push that can't go throws, and the local branch isn't moved. */
  readonly mustPush?: boolean;
}

/** A write that must reach the remote (`mustPush`, `checkedOut: "remote"`) and couldn't; nothing was changed. `why`: the reason alone. */
export class NotPushedError extends GitError {
  constructor(
    b: BranchSpec,
    readonly why: string,
    worktree?: string,
    /** The push was cut off or lost its answer: the commit may be on origin, or still arrive there. */
    readonly unsure = false,
  ) {
    super(`${worktree === undefined ? "" : `${b.branch} is checked out in the worktree ${worktree}, so `}${b.what} is written on ${REMOTE} only, and ${why}. ${unsure ? "Nothing was changed here; look at origin before running it again." : "Nothing was changed."}`);
  }
}

/**
 * Whether a push of `ref` lost a race, from its `--porcelain` output: the tip moved, or someone else created the branch. It is then fetched and
 * redone. `[rejected]` (fetch first, non-fast-forward) is Git's own check here; the server says it as `[remote rejected]`, in the words of its
 * version, GitHub's with `cannot lock ref '…': ` in front. Any other `[remote rejected]` (a declining hook, a protected branch, a lock file left
 * on the server) is final.
 */
export const lostRace = (stdout: string, ref: string): boolean =>
  stdout.split(/\r?\n/).some(
    (line) =>
      line.startsWith("!") &&
      line.includes(ref) &&
      (line.includes("[rejected]") || /\((?:failed to update ref|incorrect old value provided|(?:cannot lock ref '[^']*': )?(?:reference already exists|is at [0-9a-f]+ but expected [0-9a-f]+))\)/.test(line)),
  );

/** Why a push was given up, with the server's own words: its last `remote: error:` line, else what stands beside `[remote rejected]`. */
function pushFailure(pushed: GitStepOut, raced: boolean): string {
  if (cutOff(pushed)) {
    return `the push ${overLimit()}`;
  }
  const said =
    /^remote: (?:error|fatal): (.*?)\s*$/.exec(pushed.stderr.split(/\r?\n/).findLast((l) => /^remote: (?:error|fatal): /.test(l)) ?? "")?.[1] ??
    /\[remote rejected\] \((.*)\)\s*$/m.exec(pushed.stdout)?.[1];
  if (raced) {
    return `the push was refused ${TRIES} times${said === undefined ? "" : `: ${said}`}`;
  }
  const line = reasonLine(pushed.stderr || pushed.stdout);
  return `the push failed: ${line.startsWith("error: failed to push") ? (said ?? line) : line}`;
}

/** Words of Git for a connection that broke while it sent: the server may have taken the push all the same. */
const BROKEN = /hung up|unexpected disconnect|early EOF|RPC failed|Connection (?:reset|closed)|Broken pipe/i;

/** Whether a push's `--porcelain` output says the remote took `ref`, whatever the push answered after. */
const tookIt = (stdout: string, ref: string): boolean => stdout.split(/\r?\n/).some((line) => /^[ +*=]\t/.test(line) && line.includes(`:${ref}\t`));

/**
 * The message of a new record commit, which makes it its own (0097/N): two clones making the same change on the same tip in the same second,
 * under one identity, would otherwise make one commit, and the second would take the first's push for its own. So finding the id on origin
 * proves this write.
 */
const ownMessage = (message: string, click: string | undefined = working === null ? undefined : `${working.id} ${working.step}`): string => `${message}\n\nBraid-Write: ${randomBytes(6).toString("hex")}${click === undefined ? "" : `\n${CLICK_LINE}${click}`}`;

/** The line that names the board's click in the commit that records it; a replay keeps it, as it keeps the message. */
const CLICK_LINE = "Braid-Click: ";

/**
 * The board's click this thread works on (0204/C), and the step of it that writes now. A click's action runs in a thread of its own
 * (src/board/action-worker.ts), so every commit it makes, by whichever command, names the click and the step, and a try after a crash
 * goes on after the last step made (`clickMade`).
 */
let working: { readonly id: string; readonly step: string } | null = null;

/** From here on this thread's commits are of this click; null: of none. */
export const workOnClick = (id: string | null): void => void (working = id === null ? null : { id, step: "more" });
/** Whether this thread works on a click: then a write that can't be made is tried again later, and none is passed over. */
export const onClick = (): boolean => working !== null;

/** Runs one step of the click: its commits carry the step's name. */
export function clickStep<T>(step: string, run: () => T): T {
  const was = working;
  working = was === null ? null : { id: was.id, step };
  try {
    return run();
  } finally {
    working = was;
  }
}

/** The commit by which the click this thread works on made `step` in an earlier try, on a plan's branch or the record; null: not made, or no click. */
export function clickMade(root: string, step: string): string | null {
  if (working === null) {
    return null;
  }
  const refs = ["refs/heads", `refs/remotes/${REMOTE}`].flatMap((at) => [`--glob=${at}/pm/*`, `--glob=${at}/braid-record[s]`]);
  const r = git(root, ["log", "-1", "--format=%H", "--fixed-strings", `--grep=${CLICK_LINE}${working.id} ${step}`, ...refs, "--"]);
  if (r.status !== 0) {
    throw new GitError(`git log failed: ${firstLine(r.stderr)}`);
  }
  return r.stdout.trim() === "" ? null : r.stdout.trim();
}

/** The commit that records a click, on the local branch or origin's as last fetched, and whether it is on origin's; null: on neither. */
export async function clickOn(root: string, b: BranchSpec, click: string): Promise<{ readonly commit: string | null; readonly pushed: boolean }> {
  const on = async (ref: string): Promise<string | null> => {
    const r = await gitAsync(root, ["log", "-1", "--format=%H", "--fixed-strings", `--grep=${CLICK_LINE}${click}`, ref, "--"]);
    return r.status === 0 && r.stdout.trim() !== "" ? r.stdout.trim() : null;
  };
  const there = await on(tracking(b));
  return { commit: there ?? (await on(local(b))), pushed: there !== null };
}

/**
 * `clickOn` for a click that writes several times, on plans' branches and on the record (0204/C): its latest commit on any of them, and
 * whether all of them are on origin (a plan's branch is only written there, so the record alone can be behind).
 */
export async function clickAnywhere(root: string, click: string): Promise<{ readonly commit: string | null; readonly pushed: boolean }> {
  const find = async (...refs: string[]): Promise<string | null> => {
    const r = await gitAsync(root, ["log", "-1", "--format=%H", "--fixed-strings", `--grep=${CLICK_LINE}${click}`, ...refs, "--"]);
    if (r.status !== 0) {
      throw new GitError(`git log failed: ${firstLine(r.stderr)}`);
    }
    return r.stdout.trim() === "" ? null : r.stdout.trim();
  };
  const at = (refs: string): string[] => [`--glob=${refs}/pm/*`, `--glob=${refs}/braid-record[s]`];
  const late = await find("--glob=refs/heads/braid-record[s]", "--not", `--glob=refs/remotes/${REMOTE}/braid-record[s]`);
  const commit = late ?? (await find(...at(`refs/remotes/${REMOTE}`))) ?? (await find(...at("refs/heads")));
  return { commit, pushed: commit !== null && late === null };
}

/** Without a `change` nothing new is committed: what the local branch has and origin lacks is pushed (`pushBranchUnlockedAsync`). */
function* writeBranchG(root: string, b: BranchSpec, change: ((current: BranchView) => BranchChange) | null, options: WriteOptions): Gen<WriteResult> {
  const push = options.push !== false;
  // What this write knows of origin: null until it has had to fetch, then `fetchForWriteG`'s last answer. While it is null the write
  // builds on what this clone last saw; only origin taking the push confirms that.
  let fetched: FetchResult | null = push ? null : { state: "offline", why: "not pushed" };
  /** Pushes that didn't land, the one from a clone that was only behind too. */
  let refused = 0;
  for (;;) {
    const { local: l, remote, old = [], worktree } = yield* writeTipsG(root, b, options.checkedOut === "remote");
    // Fetch first where this clone has nothing to build on (so the write that moves the record does, 0191/B), and for a branch someone
    // has checked out: it is written only while origin still has it, which a push can't tell (it would create a deleted branch again).
    if (fetched === null && (remote === null || worktree !== undefined)) {
      fetched = yield* fetchForWriteG(b, root);
      continue;
    }
    if (worktree !== undefined && fetched !== null && (fetched.state !== "present" || remote === null)) {
      if (fetched.state === "offline" && fetched.reached === true) {
        throw fetchStuck(b, fetched.why);
      }
      const why = fetched.state === "offline" ? failedFetch(fetched) : `${REMOTE} has no ${b.branch}`;
      throw new NotPushedError(b, why, worktree);
    }
    // A branch deleted on the remote is pushed again from the local copy, or the last fetched one.
    const absent = fetched?.state === "absent";
    const { base, takenIn } = yield* baseG(b, l ?? (absent ? remote : null), absent ? null : remote, old);
    const warned = (why: string | null): string | null => (why === null || takenIn === null ? (why ?? takenIn) : `${why}; ${takenIn}`);
    if (change === null && (base === null || (!absent && base === remote))) {
      return { commit: null, pushed: true, warning: null };
    }
    let next: BranchChange | null;
    try {
      next = change === null ? null : change(yield* viewAtG(root, b, base));
    } catch (error) {
      // A refusal ("already answered", "no such request") is only said of what origin has now.
      if (fetched !== null) {
        if (push && fetched.state === "offline" && fetched.why !== `no remote ${REMOTE}` && error instanceof Error) {
          error.message += ` (as of the last fetch: ${failedFetch(fetched)})`;
        }
        throw error;
      }
      fetched = yield* fetchForWriteG(b, root);
      continue;
    }
    if (next?.files.size === 0) {
      // So is "nothing to do".
      if (fetched !== null) {
        if (push && fetched.state === "offline") {
          noteOldCopy(b.branch, failedFetch(fetched));
        }
        return { commit: null, pushed: false, warning: null };
      }
      fetched = yield* fetchForWriteG(b, root);
      continue;
    }
    const commit: string = next === null ? (base as string) : yield* commitOnG(base, new Map([...next.files].map(([path, text]) => [path, { text }])), ownMessage(next.message, next.click));
    // A holder that lost its lock to a takeover stops here, before it pushes or moves the branch beside the new holder (moving it is a compare-and-swap).
    checkHeld(`${b.lock}.lock`);
    if (fetched?.state === "offline") {
      if (options.mustPush === true) {
        if (fetched.reached === true) {
          throw fetchStuck(b, fetched.why);
        }
        throw new NotPushedError(b, failedFetch(fetched));
      }
      yield* moveLocalG(b, commit, l);
      return { commit, pushed: false, warning: warned(push ? localOnly(b, failedFetch(fetched)) : null) };
    }
    // A record branch holds no LFS files, so LFS's pre-push has nothing to verify or upload: GIT_LFS_SKIP_PUSH skips its lock check (set per URL or not) and leaves the project's other hooks alone.
    const pushed = yield* gitG(["push", "--porcelain", REMOTE, `${commit}:${local(b)}`], { env: { GIT_LFS_SKIP_PUSH: "1", LC_ALL: "C" }, timeout: remoteLimit });
    if (pushed.status === 0) {
      if (worktree !== undefined) {
        yield* gitG(["update-ref", tracking(b), commit]);
        return { commit, pushed: true, warning: warned(null), worktree };
      }
      yield* movePushedG(b, commit, l);
      return { commit, pushed: true, warning: warned(null) };
    }
    const raced = lostRace(pushed.stdout, local(b));
    // Not refused, and cut off, broken off, or answered "done" and then failed: the commit may be on origin, or still arrive there.
    const unsure = !raced && (cutOff(pushed) || BROKEN.test(pushed.stderr) || tookIt(pushed.stdout, local(b)));
    // Whatever the push answered, or didn't, the commit may be on origin: look before it is made again or called failed.
    const looked: FetchResult = yield* fetchForWriteG(b, root);
    if (looked.state === "offline") {
      if (options.mustPush === true && looked.reached === true && !unsure) {
        throw fetchStuck(b, looked.why);
      }
      const why = unsure ? `${failedFetch(looked)}, and the push was cut off, so it may have arrived there` : failedFetch(looked);
      if (worktree !== undefined || options.mustPush === true) {
        throw new NotPushedError(b, why, worktree, unsure);
      }
      yield* moveLocalG(b, commit, l);
      return { commit, pushed: false, warning: warned(localOnly(b, why)), ...(unsure ? { unsure } : {}) };
    }
    const now: string | null = looked.state === "present" ? yield* refCommitG(tracking(b)) : null;
    if (now !== null && (yield* isAncestorG(commit, now))) {
      if (worktree === undefined) {
        yield* moveLocalG(b, commit, l);
        return { commit, pushed: true, warning: warned(null) };
      }
      return { commit, pushed: true, warning: warned(null), worktree };
    }
    // Origin has something this commit wasn't built on: it is made again, whatever words the refusal had.
    const moved: boolean = now !== null && !(yield* isAncestorG(now, commit));
    fetched = looked;
    if ((raced || moved) && ++refused < TRIES) {
      continue;
    }
    // A push built on a tip origin has left can't land any more: the last try is given up, not still on its way.
    const late = unsure && !moved;
    const failure = pushFailure(pushed, raced);
    const why = late ? `${failure}, and ${REMOTE} doesn't show it yet, so it may still arrive there` : unsure ? `${failure} and ${REMOTE} has moved on, so it was given up` : failure;
    if (worktree !== undefined || options.mustPush === true) {
      throw new NotPushedError(b, why, worktree, late);
    }
    yield* moveLocalG(b, commit, l);
    return { commit, pushed: false, warning: warned(localOnly(b, why)), ...(late ? { unsure: true as const } : {}) };
  }
}

function said(b: BranchSpec, result: WriteResult): WriteResult {
  if (result.pushed) {
    forgetOldCopy(b.branch);
  }
  return result;
}

/**
 * Commits one change to the branch and pushes it. `change` sees the branch as it is and returns the files
 * to write. It runs on what this clone last saw of origin; after a refused push, and when it writes nothing or throws on that, it runs
 * again on the fetched tip, so it must not add up anything across runs. With `push: false` nothing is fetched or
 * pushed: the commit goes on the local branch, and the next write pushes it. Call it holding `lockedBranch`.
 */
export function writeBranchUnlocked(root: string, b: BranchSpec, change: (current: BranchView) => BranchChange, options: WriteOptions = {}): WriteResult {
  return said(b, drive(root, writeBranchG(root, b, change, options)));
}

/** `writeBranchUnlocked` without blocking the process. Call it holding `lockedBranchAsync`. */
export function writeBranchUnlockedAsync(root: string, b: BranchSpec, change: (current: BranchView) => BranchChange, options: WriteOptions = {}): Promise<WriteResult> {
  return driveAsync(root, writeBranchG(root, b, change, options)).then((result) => said(b, result));
}

/**
 * Pushes what the local branch has and origin lacks, by the rules of a write: never forced, and origin's own commits are merged in first.
 * `pushed` also when there was nothing to push. Call it holding `lockedBranchAsync`.
 */
export function pushBranchUnlockedAsync(root: string, b: BranchSpec): Promise<WriteResult> {
  return driveAsync(root, writeBranchG(root, b, null, {})).then((result) => said(b, result));
}

/** `writeBranchUnlocked` holding the branch's lock. */
export function writeBranch(root: string, b: BranchSpec, change: (current: BranchView) => BranchChange, options: WriteOptions = {}): WriteResult {
  return lockedBranch(root, b, () => writeBranchUnlocked(root, b, change, options));
}
