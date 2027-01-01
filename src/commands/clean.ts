// `braid clean [<number>|<id>] [--yes]`: removes the worktrees and local branches of items whose
// PR is merged, and of merged planning branches (`plan/<slug>`). A dry run unless `--yes`. A branch counts as merged when its tip is in
// `origin/<base>` (or the local `<base>`), never this checkout's HEAD, or is the merged PR's head (a squash merge); a worktree that is in use or has
// changes is kept, and remote branches stay. A worktree goes through `removeWorktree`: with submodules too, once
// neither it nor any submodule has uncommitted, untracked or unpushed work (`worktreeKept`, which a dry run also asks); the root `temp/` and empty
// untracked files don't count as work, a `t3-create-` lock is lifted, and a folder still held is retried, then `busy, retry later` (asks nothing).
// Without a number it also removes unrecorded T3 subagent checkouts (`t3-*`) whose work is pushed and merged,
// finished planning (`plan-*`) and PM plan (`pm-*`, only a done or stopped programme's; the `pm/` branch stays) worktrees by the same rules (0159/D),
// then names every other worktree it keeps, one line each, and ends with a count. What a finished item's worktree keeps for a reason only the user can
// settle becomes the project's one `cleanup` request (src/braids/cleanup-request.ts, 0085/C).
// A folder that isn't at its place isn't removed: git's record of it goes only when nothing depends on it, and the line says it was gone (0088/S).
// A folder a T3 thread has, idle or not, always stays (`heldByThread`, `heldNow`; src/t3/thread-folders.ts, 0088/K), but for a finished item's own
// children and a reviewer or PM's checker that has reported, whose folder goes also while its item runs (`reportedGoes`, 0088/V).
import { requireAnswered } from "../board/ghfailure.js";
import { finished } from "../braids/brief.js";
import { GIT_MAX_BUFFER, gitAsync, gitLateMark, gitSync, withGitLimitAsync } from "../braids/gitio.js";
import { FormatError } from "../braids/frontmatter.js";
import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { BRAID_BRANCH, STRAND_BRANCH, branchTipIn, loadLiveBraids, type BranchRef } from "../braids/branches.js";
import { commitByFiles, refAbsentByFiles, refNamesByFiles } from "../braids/repo.js";
import { UsageError } from "./usage-error.js";
import { readGithub, runGh, type Github, type PullRequest } from "../board/github.js";
import { countedMerge, doneBlocked, doneOn, loadLifecycle, mergedRecently, recordDone } from "../braids/lifecycle.js";
import { REQUESTS_BRANCH } from "../braids/requests.js";
import { read, readItem, T3_LIMIT_MS, type Sources } from "./coordinate.js";
import { normPath, reviewFolder } from "../braids/worktrees.js";
import { readCacheMs } from "../board/ghcache.js";
import { cachedLive, cachedT3 } from "../board/t3cache.js";
import { agentsDir } from "../braids/worktree-folders.js";
import { childRole, dropReviews, loadReviews, reviewsReadable, type ReviewRecord } from "../braids/reviews.js";
import { budgetedT3, CANCELLED, NOT_ASKED, notAskedWords, parentsCheckout, pool as inPool, runT3, showAnswered, showThread, type T3, type T3Budget, type T3Runner } from "../board/t3.js";
import { mainBranch, repoName } from "./start.js";
import { assertReadable, fsTree, loadTree, type Braid } from "../braids/store.js";
import { BUSY, STORE_DECIDED, STORE_SAYS, branchesAside, failureReason, folderAway, headOf, inUse, lockedWhy, nameless, notePublic, probedWhy, publicWhy, recordLeft, restoreProbed, safeLifts, slowGit, stalled, removeWorktree as removeChecked, worktreeKept as keptChecked } from "../braids/remove-worktree.js";
import { CheckPool, ITEM_POOL_SIZE, POOL_SIZE } from "../braids/worktree-checks.js";
import { startThreadBeat, type Beat } from "../braids/heartbeat.js";
import { syncCleanupRequest, human, folderSize, userCanAct } from "../braids/cleanup-request.js";
import { parsePlan, planPath } from "../braids/plan.js";
import { readPlans, type PlanRead } from "../board/plans.js";
import { childGoesOn, folderHeld, readStoredThreads, readThread, type OwnChildren, type StoredThread, type StoredThreads } from "../t3/thread-folders.js";
import { checkedItem, notReported, reviewerIn, reviews } from "../t3/reported.js";
import { mayHaveStashed, notOnRemote, remoteTips, type RemoteTips } from "../braids/on-remote.js";
import { LIVE_STATUSES } from "../board/t3-mcp.js";
import { defaultSignIn, signedShowRunner } from "../t3/read.js";
import { signedInLive, type Live, type LiveCheckouts } from "../t3/live.js";
import { commonDir, orphanCandidates, orphanKept, orphanTooNew, originTrees, removeOrphan, type Home } from "../braids/leftovers.js";
import type { BraidCard, StrandCard } from "../board/model.js";
import { artifactOwner } from "../braids/artifact-owner.js";
import { artifactsDir, artifactsKeep, fetchBranches, finishedSince, humanBytes, pruneArtifacts, storageAsks, storageOf, type Storage } from "../braids/artifacts.js";
import { citations } from "../braids/citations.js";
import { recordPruned } from "../braids/pruned-record.js";
import { mainCheckout } from "../braids/state.js";
import { writeLeftovers, type CleanReport, type Leftover } from "../braids/leftover-record.js";
import { cleanScratchpads, SCRATCHPAD_PATH, type ClaudeTemp, type ScratchpadOptions, type ScratchpadResult } from "../braids/scratchpads.js";
import { measure } from "../braids/sizes.js";
import { helperChats, helperOf, type HelperChat } from "../t3/chats.js";

/** How long one git call of a run may take, as the T3 read and the record push (0097/G). A folder delete has no such limit. */
const CLEAN_GIT_MS = 60_000;

/** Says which step is under way (set per run), before it starts; the heartbeat repeats the latest (0097/G). */
let progress: (line: string) => void = () => undefined;

/** First pass of a dry run (0159/E): the pool the worktrees the run asks `worktreeKept` about go to, while it answers "nothing against it". */
let wanted: CheckPool | null = null;
/** Second pass: what the pool answered for them (no `safe`), the same `worktreeKept` run in worker threads. */
let answers: ReadonlyMap<string, string | null> | null = null;
/** T3's answer about each recorded thread, kept for the passes of one dry run. */
let showMemo: Map<string, ReturnType<typeof showThread>> | null = null;

/** What T3 answered each `thread list` and `thread show` of this dry run, by arguments; null in a run that changes things (`--yes`). */
let t3Memo: Map<string, ReturnType<T3Runner>> | null = null;
const memoT3 = (run: T3Runner): T3Runner => (root, args, input, options) => {
  const memo = t3Memo;
  if (memo === null || input !== undefined || args[0] !== "thread" || (args[1] !== "show" && args[1] !== "list")) {
    return run(root, args, input, options);
  }
  const key = JSON.stringify(args);
  let known = memo.get(key);
  if (known === undefined) {
    known = run(root, args, input, options);
    memo.set(key, known);
    // A cancelled call is no answer to keep.
    void known.then(() => (options?.signal?.aborted === true ? memo.delete(key) : false), () => false);
  }
  return known;
};

/** What a `thread show` past the run's total limit gives back. */
const NOT_REACHED: Awaited<ReturnType<T3Runner>> = { ...CANCELLED, error: new Error("not reached: the reads of recorded threads ran out of time") };

/**
 * The `thread show` calls of the item loops (those without a read's own signal) under one total limit of `ms`: the time any of them runs counts,
 * the git work between them doesn't. A call running at the limit is stopped, and none starts after it (0097/G).
 */
const withinTotal = (run: T3Runner, ms: number): T3Runner => {
  const stop = new AbortController();
  let left = ms;
  let running = 0;
  let since = 0;
  let timer: NodeJS.Timeout | undefined;
  return async (root, args, input, options) => {
    if (options?.signal !== undefined || args[1] !== "show") {
      return run(root, args, input, options);
    }
    if (stop.signal.aborted) {
      return NOT_REACHED;
    }
    if (running++ === 0) {
      since = performance.now();
      timer = setTimeout(() => stop.abort(), left);
    }
    try {
      const r = await run(root, args, input, { ...options, signal: stop.signal });
      return stop.signal.aborted && !showAnswered(r) ? NOT_REACHED : r;
    } finally {
      if (--running === 0) {
        clearTimeout(timer);
        left -= performance.now() - since;
        if (left <= 0) {
          stop.abort();
        }
      }
    }
  };
};

/**
 * T3's answer about one thread. A dry run asks T3 about a thread once, however many passes it makes and however many records name it as their parent
 * (0159/E; the parents were asked again for every record and every pass, 1 s each, 0159/F); `--yes` asks every time.
 */
const shown: typeof showThread = (run, root, id) => {
  let asked = showMemo?.get(id);
  if (asked === undefined) {
    asked = showThread(run, root, id);
    showMemo?.set(id, asked);
  }
  return asked;
};

/**
 * A dry run's questions to T3 about the recorded threads of `numbers` and their parents, asked together (6 at a time, the memo keeps the answers): the item loops
 * ask them one after the other otherwise, 1 s each, and a big project has dozens (0159/F).
 */
async function askAboutRecords(root: string, numbers: readonly string[], run: T3Runner): Promise<void> {
  const records = loadReviews(root).filter((r) => numbers.some((n) => r.id === n || r.id.startsWith(`${n}/`)));
  if (records.length === 0) {
    return;
  }
  progress(`asking T3 about ${records.length} recorded thread${records.length === 1 ? "" : "s"}`);
  const wheres = await inPool(records, (r) => shown(run, root, r.thread));
  const parents = [...new Set(wheres.flatMap((w) => (w?.parent == null ? [] : [w.parent])))];
  await inPool(parents, (id) => shown(run, root, id));
}

/** The threads whose `thread show` got no answer in this run (T3 busy, timed out, down, or unreadable output): not the same as T3 saying it has no such thread. Kept for both passes of a dry run, as `showMemo` is. */
let unanswered = new Set<string>();
/** Those of them the limit on `t3` processes left unasked (0097/P): any may be running in a checkout, so `holder` keeps it. */
let unasked = new Set<string>();
/** Those of them a read's time limit ran out before (0097/G): as the unasked, any may be running in a checkout. */
let unreached = new Set<string>();
/** Those of them that T3's list names as live while its own read says it has no such thread (0088/R): such a child isn't known to have stopped, whatever T3's database says. */
let disputed: ReadonlySet<string> = new Set();
const noting = (run: T3Runner): T3Runner => async (root, args, input, options) => {
  const r = await run(root, args, input, options);
  if (args[0] === "thread" && args[1] === "show" && !showAnswered(r)) {
    unanswered.add(args[2] ?? "");
  }
  if (r === NOT_ASKED && args[1] === "show") {
    unasked.add(args[2] ?? "");
  }
  if (r === NOT_REACHED) {
    unreached.add(args[2] ?? "");
  }
  return r;
};

/** A dry run keeps a folder under a lock `--yes` wouldn't lift: T3's creation lock while a thread isn't ruled out (0159/C), and any other; set per run. */
let lockKept: (path: string) => string | null = () => null;

const worktreeKept: typeof keptChecked = (root, path, safe) => {
  if (wanted !== null) {
    if (existsSync(path)) {
      wanted.add(path);
    }
    return null;
  }
  progress(`checking ${path}`);
  const known = answers?.get(path);
  // `safe` lifts one reason only (a commit on no branch and no remote); every other answer is the same whatever `safe` holds.
  const kept = known !== undefined && !(safeLifts(known) && safe !== undefined && safe.length > 0) ? known : keptChecked(root, path, safe);
  return kept ?? lockKept(path);
};

const removeWorktree = (root: string, path: string, safe: readonly string[], unlock: boolean, own: Own = NOBODY, also: () => string | null = () => null): ReturnType<typeof removeChecked> => {
  progress(`checking ${path}`);
  const r = removeChecked(root, path, safe, unlock, () => heldNow(path, own) ?? also(), () => progress(`removing ${path}`));
  if (!r.removed && stalled(r.why)) {
    stopped.add(path);
  }
  return r;
};

/** The folders whose delete made no progress and was stopped in this run: named together at its end (0088/I). */
let stopped = new Set<string>();

/** `inUse`, named: the check before the other checks of a removal. */
const busy = (root: string, path: string): string | null => {
  progress(`checking ${path}`);
  return inUse(root, path);
};

type Own = OwnChildren;
const NOBODY: Own = new Map();

/** What T3's database says of every thread, read when first asked and shared by a dry run's two passes (0088/K). */
let stored: StoredThreads | null = null;
/** The threads T3's own list named, set per run: the database must have them. */
let listedThreads: () => readonly string[] = () => [];
/** Reads T3's database now; set per run. Until then nothing is known, so everything is kept. */
let readStored: () => StoredThreads = () => ({ why: "it was not read" });

/** Origin's branches and pull request heads, read once per run, when the first reported reviewer's folder is judged (0088/V). */
let tips: RemoteTips | null = null;

/**
 * The folders of T3's threads as `normPath` gives them, kept for the run, a `--yes` run too (0088/V): only to find whose checkout a folder is. A folder that went
 * or came back since is at worst not found, and so kept; `reportedStays` compares the one found with a fresh `norm`.
 */
let threadFolders = new Map<string, string>();
function threadFolder(p: string): string {
  const known = threadFolders.get(p) ?? normPath(p);
  threadFolders.set(p, known);
  return known;
}

/** What the run's reads of T3's database gave, for the note at the end: whether one answered, and why the last one that didn't failed. Each removal reads it again, so both can be. */
let storeSaid: { answered: boolean; why: string | null } = { answered: false, why: null };
const readNow = (): StoredThreads => {
  const read = readStored();
  if ("why" in read) {
    storeSaid.why = read.why;
  } else {
    storeSaid.answered = true;
  }
  return read;
};

/** Why a T3 thread, idle or not, keeps this folder, by the run's read. */
const heldByThread = (folder: string, own: Own = NOBODY): string | null => folderHeld((stored ??= readNow()), folder, own);

/** The recorded child of an item that goes on, or may, by the last read; null when each is known to have stopped. */
function childGoing(children: readonly ReviewRecord[]): string | null {
  for (const r of children) {
    const goes = childGoesOn((stored ??= readNow()), r.thread);
    if (goes !== null) {
      return `${childRole(r)} thread ${r.thread} of the item is not known to have stopped: ${goes}`;
    }
  }
  return null;
}

/** The same by a new read, right before the folder is removed: a run takes minutes, and a thread may have started in it since. */
function heldNow(folder: string, own: Own = NOBODY): string | null {
  stored = readNow();
  return folderHeld(stored, folder, own);
}

interface Worktree {
  readonly path: string;
  readonly branch: string | null;
  /** The reason of its lock, `""` for one without; null when not locked. */
  readonly lock: string | null;
}

function git(root: string, args: readonly string[]) {
  return gitSync(root, args, { maxBuffer: GIT_MAX_BUFFER });
}

function worktrees(root: string): Worktree[] {
  return onBranches(root, parseWorktrees(git(root, ["worktree", "list", "--porcelain"]).stdout));
}

/** `branchesAside`, asked only when a worktree is detached. */
const asideOf = (root: string, trees: readonly Worktree[]): ReturnType<typeof branchesAside> => (trees.some((t) => t.branch === null) ? branchesAside(root) : { branches: new Map(), unread: null });

/** The worktrees with the branch of one git lists as detached while a rebase or bisect of the branch isn't finished in it (0088/S): the branch is the worktree's, and stays with it. */
function onBranches(root: string, trees: Worktree[], { branches } = asideOf(root, trees)): Worktree[] {
  return branches.size === 0 ? trees : trees.map((t) => (t.branch === null ? { ...t, branch: branches.get(normPath(t.path)) ?? null } : t));
}

function parseWorktrees(text: string): Worktree[] {
  const out: Worktree[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const path = /^worktree (.+)$/m.exec(block)?.[1];
    if (path !== undefined) {
      const lock = /^locked(?: (.*))?$/m.exec(block);
      out.push({ path, branch: /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] ?? null, lock: lock === null ? null : (lock[1] ?? "") });
    }
  }
  return out;
}

/** The end of a line about a branch whose worktree's folder was gone before the run (0088/S): only git's record of it goes. */
const goneNote = (path: string, yes: boolean): string => `; its worktree ${path} was already gone (moved or deleted), so only git's record of it ${yes ? "was" : "would be"} dropped`;

/**
 * `normPath`, remembered for a dry run: it asks the file system for each path's real name, and the loops over items and worktrees ask for the
 * same few paths hundreds of times. A run that removes things (`--yes`) asks every time, as a folder that is gone is told by its plain path.
 */
let normMemo: Map<string, string> | null = null;
function norm(p: string): string {
  if (normMemo === null) {
    return normPath(p);
  }
  let v = normMemo.get(p);
  if (v === undefined) {
    v = normPath(p);
    normMemo.set(p, v);
  }
  return v;
}

/** What a worktree became. `gone`: its folder was gone before the run, so it counts neither as removed nor as kept. */
type Said = "removed" | "kept" | "gone";

/** The lines of a run, and what each worktree it named became: one line per worktree, never two. */
interface Out {
  readonly lines: string[];
  /** By normalised path: "removed" (or would be, in a dry run), "kept" or "gone". */
  readonly said: Map<string, Said>;
  /** By normalised path: a kept worktree only the user can settle (work in it, or a folder git won't remove), the line that names it, and its item. */
  readonly needs: Map<string, { readonly path: string; readonly why: string; readonly line: number; readonly item: string | null; readonly size?: number }>;
  /** By normalised path: each folder kept, with why and its item (0088/H: `.braid/leftovers.json`, `braid doctor`). */
  readonly kept: Map<string, Leftover>;
  /** The orphan folders (0088/G) the run removed (or would) and kept: they are no worktrees, so they get their own count. */
  readonly orphans: { removed: number; kept: number };
  /** Whether a `t3-create-` lock on this folder may be lifted: T3 was read and no live thread owns the folder. Set once the live list is read; until then, no. */
  unlockable: (path: string) => boolean;
}

function mark(out: Out, path: string, what: Said, why = "kept", item: string | null = null, active = false): void {
  const k = norm(path);
  out.said.set(k, what);
  if (what === "kept") {
    out.kept.set(k, { path, item, why, orphan: false, ...(active ? { active: true } : {}) });
  } else {
    out.kept.delete(k);
  }
}

/** The worktree the line just pushed names stays because of `why`, which only the user can settle (0085/C). */
function need(out: Out, path: string, why: string | null, item: string | null, size?: number): void {
  if (why !== null && userCanAct(why)) {
    // The request is public: only what of the reason names nothing; the line above keeps the names.
    out.needs.set(norm(path), { path, why: publicWhy(why), line: out.lines.length - 1, item, ...(size === undefined ? {} : { size }) });
  }
}

/**
 * Deletes a local branch only while its tip is still `expected`, the commit the merged check was made on (0152/F): a new commit that landed on the
 * branch after the world was read is never lost, because `update-ref -d <ref> <old>` refuses when the tip moved. Like `git branch -D` it also drops the
 * branch's own config section.
 */
export function deleteBranchAt(root: string, branch: string, expected: string): { status: number; stderr: string; stdout: string } {
  const late = gitLateMark();
  // `update-ref -d` doesn't refuse a branch a worktree has checked out, as `git branch -D` does (0159/B, xv4b): keep it and say where.
  // When in doubt, keep: a list that can't be read can't rule a checkout out.
  const list = git(root, ["worktree", "list", "--porcelain"]);
  if (list.status !== 0) {
    return { status: 1, stdout: "", stderr: `the worktree list can't be read (${failureReason({ stderr: list.stderr ?? "", ...(list.error === undefined ? {} : { error: list.error.message }), status: list.status })}), so a checkout of it can't be ruled out; kept` };
  }
  const trees = parseWorktrees(list.stdout);
  const aside = asideOf(root, trees);
  const where = onBranches(root, trees, aside).find((t) => t.branch === branch);
  if (where !== undefined) {
    return { status: 1, stdout: "", stderr: `checked out in worktree ${where.path}, kept` };
  }
  if (aside.unread !== null) {
    return { status: 1, stdout: "", stderr: `the branch a rebase or bisect in worktree ${aside.unread} is of can't be read, so it may be this one; kept` };
  }
  // A read that ran out of time may have hidden the worktree that has the branch.
  const slow = late();
  if (slow !== null) {
    return { status: 1, stdout: "", stderr: `${slow}; kept` };
  }
  const d = git(root, ["update-ref", "-d", `refs/heads/${branch}`, expected]);
  if (d.status !== 0) {
    const now = refCommit(root, `refs/heads/${branch}`);
    const moved = now !== null && now !== undefined && now !== "" && now !== expected;
    return { status: d.status || 1, stdout: "", stderr: moved ? `its tip moved since it was checked (now ${now.slice(0, 8)}), kept` : d.stderr };
  }
  git(root, ["config", "--remove-section", `branch.${branch}`]);
  return { status: 0, stdout: "", stderr: "" };
}

/**
 * Whether the branch tip `tip` is merged: in one of `bases` as `origin/<base>` after the caller's fetch (or the local `<base>`, whose
 * commits stay as well), never this checkout's HEAD, or the merged PR's head or an ancestor of it (the caller passes it only for the PR's own branch), which is how a squash-merged branch is told.
 */
function mergedTip(root: string, tip: string, bases: readonly string[], prHead: string | undefined): boolean {
  if (mergedMemo === null) {
    return mergedTipRead(root, tip, bases, prHead);
  }
  const key = `${tip}\0${bases.join("\0")}\0${prHead ?? ""}`;
  let v = mergedMemo.get(key);
  if (v === undefined) {
    v = mergedTipRead(root, tip, bases, prHead);
    mergedMemo.set(key, v);
  }
  return v;
}

/** The remote branches that contain a commit, as `for-each-ref --contains` said, for the two passes of a dry run (a commit is asked about once, 0159/F). */
let containsMemo: Map<string, string> | null = null;

/** `mergedTip`'s answers of one dry run: the passes ask the same questions about the same commits, and a dry run changes nothing between them. */
let mergedMemo: Map<string, boolean> | null = null;

function mergedTipRead(root: string, tip: string, bases: readonly string[], prHead: string | undefined): boolean {
  for (const b of bases) {
    for (const ref of [`refs/remotes/origin/${b}`, `refs/heads/${b}`]) {
      // The ref's commit from the files Git keeps (a ref that isn't there is no process either), then one listing of every branch tip in it.
      const sha = commitByFiles(root, ref) ?? (refAbsentByFiles(root, ref) ? null : refCommit(root, ref));
      if (sha !== null && branchTipIn(root, sha, tip)) {
        return true;
      }
    }
  }
  return prHead !== undefined && (prHead === tip || git(root, ["merge-base", "--is-ancestor", tip, prHead]).status === 0);
}

const notMerged = (bases: readonly string[]) =>
  `merged on GitHub, but its commits are not in ${bases.map((b) => `origin/${b}`).join(" or ")} and its tip is not the merged PR's head: fetch first, or delete it by hand`;

/** Why a merged item's detached checkout stays: its commit isn't merged (as `mergedTip` says it of a branch tip). Null when it is. */
function unmergedHead(root: string, path: string, bases: readonly string[], prHead: string | undefined): string | null {
  const head = headOf(root, path);
  const inIt = (ref: string): boolean => git(root, ["merge-base", "--is-ancestor", head, ref]).status === 0;
  const merged = head !== "" && (head === prHead || (prHead !== undefined && inIt(prHead)) || bases.some((b) => inIt(`refs/remotes/origin/${b}`) || inIt(`refs/heads/${b}`)));
  return merged ? null : notePublic(notMerged(bases), "its commits are not merged");
}

/** Asked right before a worktree goes: its branch got a commit since it was found merged. */
const movedSince = (root: string, path: string, commit: string): string | null => (headOf(root, path) === commit ? null : nameless(`${BUSY}: its tip moved since it was checked`));

/** The commit of a ref by `git`, null when there is none. */
const refCommit = (root: string, ref: string): string | null => {
  const r = git(root, ["rev-parse", "--verify", "--quiet", ref]);
  return r.status === 0 && r.stdout.trim() !== "" ? r.stdout.trim() : null;
};

const tipOf = (root: string, branch: string) => commitByFiles(root, `refs/heads/${branch}`) ?? refCommit(root, `refs/heads/${branch}`) ?? "";

/**
 * The folders T3 makes subagent checkouts (`t3-*`) in for this repository: the parent folder of every `t3-*` checkout a child record
 * holds or a running T3 thread uses, plus the braid worktree folder. T3 doesn't say where it puts them, so they are found by where they are.
 */
function t3Homes(root: string, t3: T3 | undefined, braidDir: string): Set<string> {
  const homes = new Set([braidDir]);
  const add = (folder: string | null | undefined) => {
    if (folder != null && basename(folder).startsWith("t3-")) {
      homes.add(norm(dirname(folder)));
    }
  };
  for (const r of loadReviews(root)) {
    add(r.folder);
    add(r.kept?.folder);
  }
  for (const o of t3?.occupied ?? []) {
    add(o.folder);
  }
  return homes;
}

const isT3Checkout = (path: string, homes: ReadonlySet<string>) => basename(path).startsWith("t3-") && homes.has(norm(dirname(path)));

/** Why a folder or branch must stay, whatever a record or its name says; null when nothing holds it. `own` is the thread whose record is being cleaned. */
type Held = (folder: string | null, branch: string | null, own?: string) => string | null;

/** The main checkout, the caller's own checkout and every other running thread's checkout and branch are held. */
function holder(root: string, listed: readonly Worktree[], here: string, t3: T3 | undefined): Held {
  const main = listed[0];
  const mine = listed.find((t) => norm(t.path) === here);
  const records = loadReviews(root);
  // An unasked thread is somewhere else for certain only when every record of it names another folder and another branch.
  const elsewhere = (thread: string, folder: string | null, branch: string | null): boolean => {
    const its = records.filter((r) => r.thread === thread);
    return its.length > 0 && its.every((r) => r.folder !== undefined && r.branch != null && (folder === null || norm(r.folder) !== norm(folder)) && r.branch !== branch);
  };
  return (folder, branch, own) => {
    const others = (t3?.occupied ?? []).filter((o) => o.id !== own);
    if (folder !== null) {
      const f = norm(folder);
      // A worktree on a drive or share that isn't there keeps its record and branch (0097/B).
      if (folderAway(folder) && listed.some((t) => norm(t.path) === f)) {
        return "its folder and the one above it are gone (a drive or share that isn't there?); `git worktree prune` drops its record if it is gone for good";
      }
      if (main !== undefined && norm(main.path) === f) {
        return "it is the main checkout";
      }
      if (f === here) {
        return "checked out in this checkout";
      }
      const user = others.find((o) => o.folder !== null && norm(o.folder) === f);
      if (user !== undefined) {
        return `running thread ${user.id} uses the checkout`;
      }
    }
    if (branch !== null) {
      if (branch === main?.branch) {
        return "the main checkout is on the branch";
      }
      if (branch === mine?.branch) {
        return "this checkout is on the branch";
      }
      const user = others.find((o) => o.branch === branch);
      if (user !== undefined) {
        return `running thread ${user.id} uses the branch`;
      }
    }
    if ([...unasked].some((thread) => thread !== own && !elsewhere(thread, folder, branch))) {
      return `${notAskedWords(unasked.size)}, and one may be running there`;
    }
    const far = [...unreached].find((thread) => thread !== own && !elsewhere(thread, folder, branch));
    if (far !== undefined) {
      return `T3's reads ran out of time before thread ${far} was reached, and it may be running there`;
    }
    return null;
  };
}

/** Why a recorded folder is another thread's, whatever the record `r` says; null when it is no other thread's. */
type Others = (folder: string, r: ReviewRecord) => string | null;

/**
 * The keep rule for a recorded child's folder beside `holder` (0159/A), and for a reported reviewer's (0088/V): another record's folder (its own or the one it keeps). It needs no answer about
 * the record's own child, so an old record whose child T3 has forgotten is held too. A folder a T3 thread has is `heldByThread`'s.
 */
function othersOf(root: string): Others {
  const records = loadReviews(root);
  return (folder, r) => {
    const f = norm(folder);
    const other = records.find((o) => o.thread !== r.thread && [o.folder, o.kept?.folder].some((x) => x != null && norm(x) === f));
    return other === undefined ? null : `it is the checkout of ${childRole(other)} thread ${other.thread} of ${other.id}`;
  };
}

/**
 * Why a recorded child's folder isn't item `id`'s to remove by the branch it is on (0088/P): a branch of another item, a planning branch or a programme's.
 * That item's own rules decide about it, whatever its state. Null for the item's own branch, any other branch and none.
 */
function otherItems(branch: string | null, id: string): string | null {
  if (branch === null || !/^(braid|plan|pm)\//.test(branch)) {
    return null;
  }
  const strand = STRAND_BRANCH.exec(branch);
  const item = strand === null ? BRAID_BRANCH.exec(branch)?.[1] : `${strand[1]}/${strand[2]}`;
  return item === id ? null : `it is the worktree of ${item === undefined ? branch : `${item} (${branch})`}, not of ${id}: the rules for that one decide about it`;
}

/** Merged `plan/<slug>` branches (the PR that planned a goal) and their worktrees, kept when the worktree is dirty or in use. */
function plans(root: string, yes: boolean, src: Sources, github: Github | undefined, listed: readonly Worktree[], here: string, held: Held, bases: readonly string[], out: Out): void {
  const lines = out.lines;
  const gh = github ?? readGithub(root, src.gh ?? runGh, 0);
  const merged = gh.plans ?? new Map<string, number>();
  const planRefs = refNamesByFiles(root, "refs/heads/plan/") ?? git(root, ["for-each-ref", "--format=%(refname)", "refs/heads/plan/"]).stdout.split("\n").map((l) => l.trim()).filter((l) => l !== "");
  for (const branch of planRefs.map((r) => r.slice("refs/heads/".length))) {
    const pr = merged.get(branch);
    if (pr === undefined) {
      continue;
    }
    const tree = listed.find((t) => t.branch === branch);
    const what = `planning branch ${branch}${tree === undefined ? "" : ` and worktree ${tree.path}`} (PR #${pr} merged)`;
    let gone = tree !== undefined && !existsSync(tree.path);
    const went = (): string => (tree !== undefined && gone ? `planning branch ${branch} (PR #${pr} merged)${goneNote(tree.path, yes)}` : what);
    const why = held(tree?.path ?? null, branch) ?? (tree === undefined ? null : heldByThread(tree.path));
    const planTip = tipOf(root, branch);
    let skip: string | null = null;
    let fromGit = false;
    if (tree !== undefined && norm(tree.path) === here) {
      skip = "checked out in this checkout";
    } else if (why !== null) {
      skip = why;
    } else if (!mergedTip(root, planTip, bases, gh.planHeads?.get(branch))) {
      // A planning PR merges into a braid branch or main: its commits are there, or its tip is at or behind the merged PR's head (a squash merge, 0159/D).
      skip = `merged on GitHub, but its commits are in no braid branch on origin and not in origin/${bases[0] ?? "main"}, and its tip is not the merged PR's head: fetch first, or delete it by hand`;
    } else if (tree !== undefined && !yes && (skip = worktreeKept(root, tree.path)) !== null) {
      fromGit = true;
    } else if (tree !== undefined && existsSync(tree.path) && yes) {
      skip = busy(root, tree.path);
      fromGit = skip !== null;
    }
    if (skip !== null) {
      lines.push(`skip ${what}: ${skip}`);
      if (tree !== undefined) {
        mark(out, tree.path, "kept", skip);
        need(out, tree.path, fromGit ? skip : null, null);
      }
    } else if (!yes) {
      lines.push(`would remove ${went()}`);
      if (tree !== undefined) {
        mark(out, tree.path, gone ? "gone" : "removed");
      }
    } else {
      if (tree !== undefined) {
        const r = removeWorktree(root, tree.path, [], out.unlockable(tree.path), NOBODY, () => movedSince(root, tree.path, planTip));
        if (!r.removed) {
          lines.push(`skip ${what}: ${r.why}`);
          mark(out, tree.path, "kept", r.why);
          need(out, tree.path, r.why, null);
          continue;
        }
        gone = r.gone === true;
        mark(out, tree.path, gone ? "gone" : "removed");
      }
      // Merged by the check above: its commits are on origin or in the base, so the branch goes even when `git branch -d` would compare it with this checkout's HEAD.
      progress(`deleting branch ${branch}`);
      const b = deleteBranchAt(root, branch, planTip);
      lines.push(b.status === 0 ? `removed ${went()}` : `kept ${branch}: ${(b.stderr || b.stdout).trim().split("\n")[0] ?? ""}${tree !== undefined && gone ? goneNote(tree.path, yes) : ""}`);
    }
  }
}

/**
 * The recorded review threads of a merged item (`braid review`). A record holds the folder and branch T3 gave for the reviewer's checkout
 * when it was recorded; they are removed when the folder is a registered worktree of this repository that nothing holds (`holder`), that is
 * on no other item's branch (`otherItems`), no other record's folder (`othersOf`) and no other thread's (`heldByThread`), and the child is known to have stopped (`childGoesOn`); then the record goes. A branch is deleted
 * only when it is a `t3/…` branch: forced when its tip is the merged PR's head or is on a remote-tracking ref of `origin` (no commit is lost), else with `git branch -d`, which keeps one with commits found nowhere else. A record without a folder (T3 gave none when it was recorded, or an older record) falls
 * back to T3: its `worktreePath` and `branch`, only for a subagent's thread; one T3 doesn't know loses its record. When T3 can't be
 * read, everything is kept. A research child ran in its parent's checkout, as did a child whose checkout was recorded as not its own
 * (`kept`) or is its parent thread's: nothing of it is removed, only its record, and the line names the folder kept and why.
 */
async function reviewThreads(root: string, yes: boolean, id: string, end: string, head: string | undefined, mergedAt: string | undefined, now: Date, t3Ok: boolean, run: T3Runner, listed: readonly Worktree[], held: Held, others: Others, own: Own, out: Out, again?: T3Runner): Promise<string | null> {
  const lines = out.lines;
  /** The first recorded child that goes on: the item's branch stays with it. */
  let going: string | null = null;
  /** Marks the worktree a line names, when it names one. */
  const named = (folder: string | null | undefined, what: Said, why?: string, active = false) => {
    if (folder != null && listed.some((t) => norm(t.path) === norm(folder))) {
      mark(out, folder, what, why, id, active);
    }
  };
  /** The checkout that stays with a record, by its path, as no later line names it; nothing for a record that names none, or one that is gone. */
  const staying = (folder: string | undefined): string => {
    if (folder === undefined) {
      return "";
    }
    return existsSync(folder) ? `, with its checkout ${folder}` : listed.some((t) => norm(t.path) === norm(folder)) ? `, with git's entry of its checkout ${folder} (the folder is gone)` : "";
  };
  /** T3's database still says whether a child goes on when T3 gives no answer, and then the item's branch stays (0088/K). */
  const noteGoing = (r: ReviewRecord): void => {
    const goes = disputed.has(r.thread) ? DISPUTED : childGoesOn((stored ??= readNow()), r.thread);
    if (goes !== null) {
      going ??= `${childRole(r)} thread ${r.thread} of the item is not known to have stopped: ${goes}`;
    }
  };
  const records = loadReviews(root).filter((r) => r.id === id);
  // The merged PR's head is in the repository's history: a checkout sitting there loses nothing.
  const safeHeads = head === undefined ? [] : [head];
  const drop: string[] = [];
  for (const r of records) {
    const label = `${id}: ${childRole(r)} thread ${r.thread}`;
    // A sprinter's record ties its item to the PM's programme, whose Sprinters section shows it "done today" (0134): kept until the day after the merge.
    if (childRole(r) === "sprinter" && mergedToday(mergedAt, now)) {
      lines.push(`keep the record of ${label}: ${end} today, and the programme's Sprinters section shows it until tomorrow`);
      continue;
    }
    // Only T3 saying it has no such thread lets a record go: with no answer it is kept (0170/B, v0sg), and its checkout with it, since the child may work in it (lflg, 0097/J).
    const silent = () => {
      noteGoing(r);
      const folder = r.folder ?? r.kept?.folder;
      const why = disputed.has(r.thread) ? DISPUTED : unreached.has(r.thread) ? "T3's reads ran out of time before the thread was reached" : "T3 didn't answer for the thread";
      lines.push(`skip ${label}: ${why}, so the record is kept${staying(folder)}`);
      named(folder, "kept");
    };
    if (unanswered.has(r.thread)) {
      silent();
      continue;
    }
    if (!t3Ok) {
      const there = r.folder !== undefined && existsSync(r.folder);
      noteGoing(r);
      lines.push(`skip ${label}: T3 could not be read, so ${there ? `its checkout is kept: ${r.folder}` : `the record is kept${staying(r.folder)}`}`);
      named(r.folder, "kept", "T3 could not be read, so a thread in it can't be ruled out");
      continue;
    }
    progress(`asking T3 about ${label}`);
    let where = await shown(run, root, r.thread);
    if (where === null && again !== undefined && unanswered.has(r.thread) && !unreached.has(r.thread)) {
      // The whole-project run asks a thread T3 didn't answer for once more before it keeps the checkout (0088/G).
      unanswered.delete(r.thread);
      const asked = showThread(again, root, r.thread);
      showMemo?.set(r.thread, asked);
      where = await asked;
    }
    let kept = r.kept ?? null;
    if (where === null && unanswered.has(r.thread)) {
      silent();
      continue;
    }
    let folder: string | null;
    let rawBranch: string | null;
    let skip: string | null = null;
    let fromGit = false;
    let another = false;
    if (childRole(r) === "research" || childRole(r) === "sprinter" || kept !== null) {
      // Older research records hold the parent's checkout and branch: ignore them.
      const shared = r.folder ?? where?.worktreePath;
      if (kept === null && shared != null) {
        kept = { folder: shared, why: `${childRole(r) === "sprinter" ? "a sprinter" : "a research child"} shares its parent's checkout` };
      }
      folder = null;
      rawBranch = null;
    } else if (r.folder !== undefined) {
      folder = r.folder;
      rawBranch = r.branch ?? null;
    } else {
      if (where === null) {
        lines.push(`${yes ? "dropped" : "would drop"} the record of ${label}: T3 doesn't know the thread`);
        drop.push(r.thread);
        continue;
      }
      folder = where.worktreePath;
      rawBranch = where.branch;
      if (where.relationshipToParent === null) {
        skip = "T3 says it is not a subagent's thread";
      }
    }
    // A record made before this was checked, or without a folder, may still give the parent's checkout.
    const parents = folder === null ? null : await parentsCheckout(run, root, where?.parent ?? null, folder, rawBranch, shown);
    if (folder !== null && parents !== null) {
      kept = { folder, why: parents };
      folder = null;
      rawBranch = null;
      skip = null;
    }
    const tree = folder === null ? undefined : listed.find((t) => norm(t.path) === norm(folder as string));
    const branch = rawBranch !== null && rawBranch.startsWith("t3/") ? rawBranch : null;
    const shares = childRole(r) === "research" ? "a research child" : childRole(r) === "sprinter" ? "a sprinter" : null;
    const unnamed = shares === null ? "no checkout: T3 names no folder for it" : `record only, no checkout: ${shares} shares its parent's checkout, and T3 names no folder for it`;
    const none = kept === null ? unnamed : `record only, kept checkout ${kept.folder}: ${kept.why}`;
    const what = `${label}: ${folder === null ? none : `checkout ${folder}`}${branch === null ? "" : ` and branch ${branch}`} (${end})`;
    const status = where?.status?.toLowerCase() ?? "";
    const runs = status === "running" ? "still running" : LIVE.has(status) ? `still going on (${status})` : null;
    const goes = runs ?? childGoesOn((stored ??= readNow()), r.thread);
    if (goes !== null) {
      going ??= `${childRole(r)} thread ${r.thread} of the item is not known to have stopped: ${goes}`;
    }
    if (skip !== null) {
      // set above
    } else if (runs !== null) {
      skip = runs;
    } else if (folder !== null && tree === undefined && existsSync(folder)) {
      skip = nameless("the folder is not a worktree of this repository");
      fromGit = true;
    } else if (folder !== null && tree === undefined && (skip = probedWhy(root, folder)) !== null) {
      // set above: an in-use check left the folder aside, so it isn't gone (0088/S)
    } else if (held(folder, null, r.thread) !== null) {
      skip = held(folder, null, r.thread);
    } else if (tree !== undefined && (skip = otherItems(tree.branch, id)) !== null) {
      another = true;
    } else if (folder !== null && (skip = others(folder, r)) !== null) {
      // set above: another record's checkout, whatever this one says (0159/A)
    } else if (goes !== null) {
      skip = goes;
    } else if (folder !== null && (skip = heldByThread(folder, own)) !== null) {
      // set above: a T3 thread has it, idle or not (0088/K)
    } else if (tree !== undefined && !yes && (skip = worktreeKept(root, tree.path, safeHeads)) !== null) {
      fromGit = true;
    } else if (tree !== undefined && yes && existsSync(tree.path)) {
      skip = busy(root, tree.path);
      fromGit = skip !== null;
    }
    if (skip !== null) {
      lines.push(`skip ${what}: ${skip}`);
      // Another item's worktree isn't marked: that item's lines, or the last sweep, say what becomes of it.
      named(another ? null : (folder ?? kept?.folder), "kept", folder === null ? kept?.why : skip, goes !== null || folder === null || skip.startsWith(STORE_SAYS));
      if (fromGit && folder !== null) {
        need(out, tree?.path ?? folder, skip, id);
      }
      continue;
    }
    named(kept?.folder, "kept", kept?.why, true);
    const branchHeld = branch === null ? null : held(null, branch, r.thread);
    let note = branchHeld === null ? "" : `; kept branch ${branch}: ${branchHeld}`;
    let gone = folder !== null && !existsSync(tree?.path ?? folder);
    /** The line for a checkout that was gone before the run (0088/S): only the records of it go, and its branch when `cut`. */
    const goneLine = (cut: boolean): string =>
      `${yes ? "dropped" : "would drop"} the record of ${label}: its checkout ${folder ?? ""} was already gone (moved or deleted)${cut ? `; ${yes ? "removed" : "would remove"} branch ${branch ?? ""}` : ""} (${end})${note}`;
    if (!yes) {
      lines.push(gone ? goneLine(branch !== null && branchHeld === null) : `would remove ${what}${note}`);
      named(folder, gone ? "gone" : "removed");
      continue;
    }
    if (tree !== undefined) {
      const rm = removeWorktree(root, tree.path, safeHeads, out.unlockable(tree.path), own);
      if (!rm.removed) {
        lines.push(`skip ${what}: ${rm.why}`);
        named(folder, "kept", rm.why);
        need(out, tree.path, rm.why, id);
        continue;
      }
      gone = rm.gone === true;
    }
    let cut = false;
    if (branch !== null && branchHeld === null && git(root, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]).status === 0) {
      // `git branch -d` checks this checkout's HEAD, but the reviewer sits at the PR head or a commit HEAD lacks. Nothing is lost when the tip is the merged PR's head or on origin.
      const tip = git(root, ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]).stdout.trim();
      const safe = (head !== undefined && head === tip) || git(root, ["branch", "-r", "--contains", tip, "--list", "origin/*"]).stdout.trim() !== "";
      progress(`deleting branch ${branch}`);
      const b = git(root, ["branch", safe ? "-D" : "-d", branch]);
      cut = b.status === 0;
      note = cut ? "" : `; kept branch ${branch}: not fully merged here (${(b.stderr || b.stdout).trim().split("\n")[0] ?? ""})`;
    }
    lines.push(gone ? goneLine(cut) : `removed ${what}${note}`);
    // By the listed path found before the removal: the recorded folder may reach the worktree through a link, and a folder that is gone no longer resolves to the same path.
    if (tree === undefined) {
      named(folder, gone ? "gone" : "removed");
    } else {
      mark(out, tree.path, gone ? "gone" : "removed");
    }
    drop.push(r.thread);
  }
  if (yes) {
    dropReviews(root, id, drop);
  }
  return going;
}

/** A branch of an item, a planning one or a programme's: the worktree on it is that one's, never a reviewer's own. */
const ITEM_BRANCH = /^(braid|plan|pm)\//;

/** The reviewer or checker thread that has the T3 checkout `t` for its own, or null: also when T3's database or braid's record of the children can't be read. */
function reviewerOf(root: string, t: Worktree, homes: ReadonlySet<string>): StoredThread | null {
  if (!isT3Checkout(t.path, homes) || !existsSync(t.path) || !reviewsReadable(root)) {
    return null;
  }
  const read = (stored ??= readNow());
  return "why" in read ? null : reviewerIn(read.threads, t.path, loadReviews(root), threadFolder);
}

/**
 * Why the checkout of reviewer or checker `id` stays by what T3's database and braid's records say now; null when it has reported and nobody else has the folder (0088/V).
 * Asked first by the run's read, then by a new one right before the removal.
 */
function reportedStays(root: string, t: Worktree, id: string): string | null {
  if (!reviewsReadable(root)) {
    return "braid's record of the items' children can't be read";
  }
  const read = (stored ??= readNow());
  if ("why" in read) {
    return `${STORE_SAYS} can't say whether it has reported (${read.why})`;
  }
  const records = loadReviews(root);
  const thread = read.threads.get(id);
  if (thread === undefined || thread.parent === null || !reviews(thread, records) || thread.folder === null || norm(thread.folder) !== norm(t.path)) {
    return `${STORE_SAYS} doesn't have it as the checkout of a reviewer or checker`;
  }
  const parents = read.threads.get(thread.parent)?.folder ?? null;
  if (parents !== null && norm(parents) === norm(t.path)) {
    return `its parent thread ${thread.parent} has the same checkout`;
  }
  const shared = records.find((r) => r.thread === id && r.kept !== undefined);
  return (shared?.kept === undefined ? null : `it isn't its own: ${shared.kept.why}`)
    ?? othersOf(root)(t.path, { id: "", thread: id, at: "" })
    // Says too when the reviewer itself, or a subagent of it, goes on.
    ?? folderHeld(read, t.path, new Map([[id, t.path]]))
    ?? notReported(id, thread.parent);
}

/** What `reportedGoes` needs of the run. */
interface ReportedContext {
  readonly held: Held;
  readonly t3: T3 | undefined;
  readonly live: () => Promise<Live>;
  readonly run: T3Runner;
}

/**
 * Removes the checkout of a reviewer or checker that has reported (0088/V), whatever its item's state: once `reportedStays` finds nothing, T3 itself doesn't say that it
 * goes on, its commit is on origin (merged or not) and nothing in it is unsaved. Null when it went, or would; else why it stays. Its `t3/…` branch stays:
 * T3 makes the checkout again on it when somebody writes to the thread, and it goes with the item's record.
 */
async function reportedGoes(root: string, yes: boolean, t: Worktree, id: string, c: ReportedContext, out: Out): Promise<string | null> {
  if (c.t3?.status.state !== "ok") {
    return "T3 could not be read, so a thread in it can't be ruled out";
  }
  if (t.branch !== null && ITEM_BRANCH.test(t.branch)) {
    return `it is the worktree of ${t.branch}`;
  }
  const why = c.held(t.path, t.branch) ?? reportedStays(root, t, id);
  if (why !== null) {
    return why;
  }
  // T3's own word besides its database's, as for every other child: a recorded thread is asked about, an unrecorded one looked for among the live ones.
  if (loadReviews(root).some((r) => r.thread === id)) {
    const where = await shown(c.run, root, id);
    const status = where?.status?.toLowerCase() ?? "";
    if (where === null || disputed.has(id) || LIVE.has(status)) {
      return where === null || disputed.has(id) ? "T3 didn't answer for the thread" : `T3 says it goes on (${status})`;
    }
  } else {
    const live = await c.live();
    if ("why" in live) {
      return `${live.why}, so a running thread in it can't be ruled out`;
    }
    const user = live.threads.find((l) => l.id === id || (l.folder !== null && norm(l.folder) === norm(t.path)));
    if (user !== undefined) {
      return `live thread ${user.id} uses the checkout`;
    }
  }
  const head = headOf(root, t.path);
  const off = notOnRemote(root, head, (tips ??= remoteTips(root))) ?? mayHaveStashed(root, t.path);
  if (off !== null) {
    return off;
  }
  if (!yes) {
    return worktreeKept(root, t.path, [head]);
  }
  const inUse = busy(root, t.path);
  if (inUse !== null) {
    return inUse;
  }
  const r = removeWorktree(root, t.path, [head], out.unlockable(t.path), new Map([[id, t.path]]), () => reportedStays(root, t, id) ?? movedSince(root, t.path, head) ?? mayHaveStashed(root, t.path));
  return r.removed ? null : r.why;
}

const REPORTED = "it has reported, its commit is on origin, nothing in it is unsaved";

/** The PM's checkers whose title names exactly item `id` (0088/I), recorded for a programme or not at all: their folders go with `braid clean <id>`, whatever the item's state. */
function checkersOf(root: string, id: string): Set<string> {
  const read = (stored ??= readNow());
  const records = loadReviews(root);
  return new Set("why" in read ? [] : [...read.threads.values()].filter((t) => checkedItem(t, records) === id).map((t) => t.id));
}

/**
 * `braid clean <id>` (0088/V): the checkouts of the item's checkers and, while it isn't finished (`reviewers`), of its recorded reviewers go once they have
 * reported, everything else of it stays. The records stay until it is finished.
 */
async function reviewersOf(root: string, yes: boolean, id: string, reviewers: boolean, listed: readonly Worktree[], homes: ReadonlySet<string>, c: ReportedContext, out: Out): Promise<void> {
  const checkers = checkersOf(root, id);
  const its = new Set([...checkers, ...(reviewers ? loadReviews(root).filter((r) => r.id === id && childRole(r) === "review").map((r) => r.thread) : [])]);
  for (const t of its.size === 0 ? [] : listed.slice(1)) {
    const thread = out.said.has(norm(t.path)) ? null : reviewerOf(root, t, homes);
    if (thread === null || !its.has(thread.id)) {
      continue;
    }
    const what = `${id}: ${checkers.has(thread.id) ? "checker" : "review"} thread ${thread.id}: checkout ${t.path}`;
    const why = await reportedGoes(root, yes, t, thread.id, c, out);
    out.lines.push(why === null ? `${yes ? "removed" : "would remove"} ${what} (${REPORTED})` : `keep ${what}: ${why}`);
    mark(out, t.path, why === null ? "removed" : "kept", why ?? undefined, id, true);
  }
}

const LIVE: ReadonlySet<string> = new Set(LIVE_STATUSES);
const DISPUTED = "T3 lists the thread as live but says it has no such thread";

/** Whether a PR merged on the clock's local day (or later); false when GitHub gave no merge time. */
export function mergedToday(mergedAt: string | undefined, now: Date): boolean {
  const at = mergedAt === undefined ? Number.NaN : Date.parse(mergedAt);
  if (Number.isNaN(at)) {
    return false;
  }
  const day = (d: Date): number => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return day(new Date(at)) >= day(now);
}

/**
 * Records Done for item `id` when its merged PR counts and the record lacks it; the line saying so (a warning when the push failed).
 * A run over every braid records only recent merges (`mergedRecently`); `braid clean <id>` records its item's whatever its age.
 */
function recordMergedDone(root: string, braid: Braid, id: string, pr: PullRequest, prs: ReadonlyMap<string, PullRequest>, named: boolean, now: Date): string[] {
  const life = loadLifecycle(root);
  if (doneOn(life.get(id)) || doneBlocked(life.get(id), pr.mergedAt) || countedMerge(braid, id, life, prs) === null || (!named && !mergedRecently(pr, now))) {
    return [];
  }
  progress(`pushing the record (${id} Done, to ${REQUESTS_BRANCH})`);
  const r = recordDone(root, id, pr.number, { mergedAt: pr.mergedAt ?? null });
  return r.commit === null ? [] : [`recorded ${id} Done on ${REQUESTS_BRANCH} (PR #${pr.number} merged)${r.warning === null ? "" : `; warning: ${r.warning}`}`];
}

/**
 * How an item ended, for clean: its PR merged, it was dropped (or its braid was), or its PR closed without a merge (0088/G), which ends it only once
 * it is Done (0088/O: until then its worktree, branch and children's checkouts stay); null: none of these, or a PR still open.
 */
type Ending =
  | { readonly kind: "merged"; readonly pr: PullRequest; readonly label: string }
  | { readonly kind: "dropped"; readonly pr: PullRequest | null; readonly label: string }
  | { readonly kind: "closed"; readonly pr: PullRequest; readonly label: string };

function endingOf(card: Pick<BraidCard | StrandCard, "pr" | "status" | "dropped">, braidDropped: boolean): Ending | null {
  const pr = card.pr;
  if (pr?.state === "merged") {
    return { kind: "merged", pr, label: `PR #${pr.number} merged` };
  }
  if (pr?.state === "open") {
    return null;
  }
  if (card.status === "Dropped" || card.dropped !== null || braidDropped) {
    return { kind: "dropped", pr, label: "dropped" };
  }
  return pr?.state === "closed" ? { kind: "closed", pr, label: `PR #${pr.number} closed without a merge` } : null;
}

/** Whether a commit is on a remote-tracking branch of `origin`. */
function onOrigin(root: string, commit: string): boolean {
  const r = git(root, ["for-each-ref", "--contains", commit, "--format=%(refname)", "refs/remotes/origin/"]);
  return r.status === 0 && r.stdout.split(/\r?\n/).some((l) => l.trim() !== "" && !l.trim().endsWith("/HEAD"));
}

/** Why a folder stays because a T3 thread has it, in any state; or because T3 can't be read. Null when neither. */
const listedFor = (t3: T3 | undefined, folder: string): string | null =>
  t3?.status.state === "ok" ? heldByThread(folder) : "T3 could not be read, so a thread in it can't be ruled out";

/** The read of the first braid, seen as braid `number`'s: the same GitHub, T3 and branches, that braid's own card. */
function worldOf(first: Awaited<ReturnType<typeof read>>, number: string, braids: readonly Braid[]): Awaited<ReturnType<typeof read>> {
  const braid = braids.find((b) => b.number === number);
  const card = first.cardsByNumber.get(number);
  if (braid === undefined || card === undefined) {
    throw new UsageError(`no braid ${number} (braid clean takes a braid number)`);
  }
  assertReadable(braid);
  return { ...first, braid, card };
}

/**
 * A read in which T3 gave no answer for a thread is no whole read: clean takes it as "T3 could not be read" (0097/J), so whatever rests on "no thread
 * is there" keeps its folder. The running threads it did find still hold theirs (`holder`).
 */
function wholeT3(w: Awaited<ReturnType<typeof read>>): Awaited<ReturnType<typeof read>> {
  if (w.t3.status.state !== "ok") {
    return w;
  }
  disputed = w.t3.disputed ?? new Set();
  // A read that ran out of its budget judges what it answered (0097/G): what it didn't reach holds folders as the unasked do, and isn't asked again.
  const far = new Set(w.t3.notReached ?? []);
  far.forEach((id) => {
    unreached.add(id);
    unanswered.add(id);
  });
  if (showMemo !== null || far.size > 0) {
    showMemo ??= new Map();
    for (const [id, where] of w.t3.answers ?? []) {
      showMemo.set(id, Promise.resolve(where));
    }
    for (const id of far) {
      showMemo.set(id, Promise.resolve(null));
    }
  }
  const ids = (w.t3.unanswered ?? []).filter((id) => !far.has(id));
  if (ids.length === 0) {
    return w;
  }
  ids.forEach((id) => unanswered.add(id));
  w.t3.notAsked?.forEach((id) => unasked.add(id));
  const reason = `it gave no answer for ${ids.length === 1 ? "thread" : `${ids.length} threads:`} ${ids.slice(0, 3).join(", ")}${ids.length > 3 ? ` and ${ids.length - 3} more` : ""}`;
  const not = w.t3.notAsked?.length ?? 0;
  return { ...w, t3: { ...w.t3, status: { state: "unavailable", reason: not === 0 ? reason : `${reason}; ${notAskedWords(not)}` } } };
}

/**
 * What the whole-project run takes beyond the readers (0088/H): `home` is `~/.braid`, handed in only by the CLI (as only `runBoard` adds the
 * notifier), so a run without it measures no size and prunes no artifact; `report` gets what the run kept, a dry run's too.
 */
export interface CleanExtras {
  readonly home?: string;
  /** Claude Code's temporary folder (`claudeTemp`), asked by the whole-project run alone; the CLI's only, so no other caller reaches the real one. */
  readonly claude?: () => ClaudeTemp;
  readonly report?: (r: CleanReport) => void;
}

/** How long a run may spend starting size walks: the board's sweep (`--yes`) more, a dry run less. A walk started finishes. */
export const SIZE_BUDGET_MS = { yes: 120_000, dry: 30_000 } as const;

/** What a test shortens or stands in for. */
interface CleanLimits {
  readonly gitLimitMs?: number;
  /** The total limit of the `thread show` calls after the read. */
  readonly showsLimitMs?: number;
  readonly beat?: () => Beat;
}

type CleanSources = Sources & CleanExtras & CleanLimits & { readonly live?: LiveCheckouts; readonly progress?: (line: string) => void; readonly pool?: number; /** The pool's worker module; a test hands in one that fails. */ readonly poolWorker?: URL; /** The command line sets it: a worker thread repeats the step while the main thread is blocked in git calls. */ readonly beatThread?: boolean };

export async function cleanCommand(root: string, args: readonly string[], src: CleanSources = {}, env: NodeJS.ProcessEnv = process.env, now: () => Date = () => new Date()): Promise<string> {
  return withGitLimitAsync(src.gitLimitMs ?? CLEAN_GIT_MS, () => cleanPasses(root, args, src, env, now));
}

async function cleanPasses(root: string, args: readonly string[], src: CleanSources, env: NodeJS.ProcessEnv, now: () => Date): Promise<string> {
  const yes = args.includes("--yes");
  normMemo = yes ? null : new Map();
  showMemo = yes ? null : new Map();
  mergedMemo = yes ? null : new Map();
  containsMemo = yes ? null : new Map();
  t3Memo = yes ? null : new Map();
  unanswered = new Set();
  unasked = new Set();
  unreached = new Set();
  // Both passes of a dry run count their `t3` processes against one limit (0097/P).
  src = { ...src, t3Budget: src.t3Budget ?? { left: null }, t3Partial: true };
  disputed = new Set();
  tips = null;
  threadFolders = new Map();
  stopped = new Set();
  stored = null;
  storeSaid = { answered: false, why: null };
  // A dry run reads and judges everything twice (0159/E): the first pass only learns which worktrees the checks are asked about (the checks are
  // the slow part and run in a pool of worker threads between the passes); the second pass is the run, with the same decisions and the same order.
  // `--yes` removes things one after the other, as before. A caller that hands in its own GitHub reader (a test) gets the plain run unless it asks for a pool.
  // A run of one item has few worktrees (a dozen at most), so each gets its own worker: 9 checks took 62 s with 6 workers and 36 s with 9 (0159/H).
  const one = args.some((a) => !a.startsWith("--"));
  const pool = src.pool ?? (yes || src.gh !== undefined ? 0 : one ? ITEM_POOL_SIZE : POOL_SIZE);
  let beatTimer: NodeJS.Timeout | undefined;
  let stopBeat: () => void = () => undefined;
  try {
    // A stretch with nothing to name still says it is alive: a line whenever 4 s passed without one, in every run (0159/F: `--yes` and a run of one item too).
    // From the command line a worker thread says it, so blocked synchronous git calls can't keep it from speaking; elsewhere (tests) a timer does.
    const told = src.progress;
    let lastLine = Date.now();
    const thread = told === undefined ? undefined : (src.beat?.() ?? (src.beatThread === true ? startThreadBeat() : undefined));
    stopBeat = () => thread?.stop();
    let step = "reading";
    let said = "";
    const say = told === undefined ? undefined : (line: string): void => {
      if (line === said) {
        return;
      }
      said = line;
      lastLine = Date.now();
      thread?.touch();
      // A worker's "checked <path>" reports, it names no step.
      if (!line.startsWith("checked ")) {
        step = line;
        thread?.step(line);
      }
      told(line);
    };
    const began = Date.now();
    beatTimer = told === undefined || thread !== undefined ? undefined : setInterval(() => {
      if (Date.now() - lastLine >= 4000) {
        lastLine = Date.now();
        told(`still ${step}, ${Math.round((Date.now() - began) / 1000)} s`);
      }
    }, 1000);
    beatTimer?.unref();
    src = say === undefined ? src : { ...src, progress: say };
    if (yes || pool <= 0) {
      return await cleanRun(root, args, src, env, now, false);
    }
    const pooled = new CheckPool(root, pool, (p) => src.progress?.(`checked ${p}`), src.poolWorker);
    wanted = pooled;
    const seed: { first?: Awaited<ReturnType<typeof read>> | undefined } = {};
    try {
      await cleanRun(root, args, { ...src, progress: (line) => (line.startsWith("checking ") || line.startsWith("removing ") ? undefined : src.progress?.(line)) }, env, now, true, seed);
      wanted = null;
      src.progress?.("waiting for the last checks (reading is done)");
      answers = await pooled.finish();
    } catch (e) {
      await pooled.stop();
      throw e;
    }
    // The first pass has just read GitHub, T3 and the branches: the second goes on with that read, and what it asks again comes from the caches it filled.
    return await cleanRun(root, args, { ...src, ...(src.gh === undefined && src.githubCacheMs === undefined ? { githubCacheMs: 120_000 } : {}), ...(src.t3 === undefined && src.t3CacheMs === undefined ? { t3CacheMs: 120_000 } : {}) }, env, now, false, seed);
  } finally {
    clearInterval(beatTimer);
    stopBeat();
    normMemo = null;
    showMemo = null;
    mergedMemo = null;
    containsMemo = null;
    t3Memo = null;
    wanted = null;
    answers = null;
    stored = null;
    readStored = () => ({ why: "it was not read" });
    lockKept = () => null;
  }
}

async function cleanRun(root: string, args: readonly string[], src: CleanSources, env: NodeJS.ProcessEnv, now: () => Date, planOnly: boolean, seed: { first?: Awaited<ReturnType<typeof read>> | undefined } = {}): Promise<string> {
  const yes = args.includes("--yes");
  const sizes = args.includes("--sizes");
  const claim = args.includes("--own-artifacts");
  const ids = args.filter((a) => a !== "--yes" && a !== "--sizes" && a !== "--own-artifacts");
  progress = src.progress ?? (() => undefined);
  // A dry run only says what would go: GitHub's and T3's answers up to 30 s old and a fetch of the record that recent are enough (`--fresh` asks now);
  // `--yes` removes things, so it reads everything now (0152/F).
  const age = yes || src.gh !== undefined ? undefined : readCacheMs();
  src = { ...src, noDoneDates: true, ...(age === undefined || src.githubCacheMs !== undefined ? {} : { githubCacheMs: age }), ...(age === undefined || src.t3 !== undefined || src.t3CacheMs !== undefined ? {} : { t3CacheMs: age }) };
  // T3's thread list and thread show answers of a dry run's two passes and of its read and its item loops are asked of T3 once each, failures included
  // (a thread T3 doesn't know answers with an error, which the short cache doesn't keep: a third of a big project's records, asked again each time).
  const callerT3 = src.t3;
  // A thread's `show` goes over the stored sign-in when there is one (0097/B; the t3 command line takes a second each, a minute or more in a big project); a caller's runner is asked as given.
  const showsOver = defaultSignIn(src.signIn, callerT3, src.signInStore);
  src = { ...src, ...(showsOver === null || src.signIn !== undefined ? {} : { signIn: showsOver }), t3: memoT3(withinTotal(signedShowRunner(showsOver, budgetedT3(src.t3 ?? runT3, src.t3Budget as T3Budget)), src.showsLimitMs ?? T3_LIMIT_MS)) };
  const m = ids.length <= 1 ? /^(\d{1,4})(?:\/([A-Z]{1,2}))?$/.exec(ids[0] ?? "0") : null;
  if (m === null || ids.some((a) => a.startsWith("--")) || (claim && ids.length > 0)) {
    throw new UsageError("usage: braid clean [<number>|<id>] [--yes] [--sizes] [--own-artifacts]  (a dry run unless --yes; --sizes measures the kept folders' sizes; --own-artifacts, without a number, records that ~/.braid/artifacts/<repo> is this project's alone, so old artifacts may be pruned)");
  }
  const only = ids.length === 0 ? null : { number: (m[1] ?? "").padStart(4, "0"), letter: m[2] ?? null };
  // A braid or strand of the working tree that can't be read is left out with one line; its worktrees and branches stay (nothing here judges them).
  const unreadable: FormatError[] = [];
  const live = only === null ? loadLiveBraids(root, undefined, undefined, unreadable) : [];
  if (only !== null) {
    // A braid or strand number or id names one braid: what can't be read in its own folders is said too, as in the whole-project run (0159/B, hnu4).
    loadTree(fsTree(root), unreadable);
    unreadable.splice(0, unreadable.length, ...unreadable.filter((e) => e.file.startsWith(`braids/${only.number}-`)));
  }
  const numbers = only === null ? live.map((b) => b.number) : [only.number];

  repoName(root);
  const worktreesRoot = norm(agentsDir(root, env));
  const main = mainBranch(root);
  progress("listing the worktrees");
  const listing = gitLateMark();
  const listed = worktrees(root);
  const slowList = listing();
  if (slowList !== null) {
    throw new UsageError(`${slowList}; nothing was cleaned`);
  }
  const here = norm(root);
  const out: Out = { lines: [], said: new Map(), needs: new Map(), kept: new Map(), orphans: { removed: 0, kept: 0 }, unlockable: () => false };
  const lines = out.lines;
  for (const e of unreadable) {
    lines.push(`skip ${e.file.replace(/\/brief\.md$/, "")}: can't read ${e.file}: ${e.message}; its worktrees and branches are kept`);
  }
  // A folder an earlier run's in-use check couldn't rename back isn't gone: back to its place before anything is judged (0088/S).
  lines.push(...listed.slice(1).flatMap((t) => restoreProbed(root, t.path, yes) ?? []));
  // braid had emptied the folder when an earlier run was stopped: only git's record and the submodules' git folders are left, and nobody can need them (0088/I).
  for (const t of listed.slice(1).filter((t) => recordLeft(root, t.path))) {
    const what = `what a stopped removal of ${t.path} left (git's record of it and its submodules' git folders)`;
    progress(yes ? `removing ${what}` : `checking ${t.path}`);
    // Not asked who has the folder, as before other removals: it is gone, and the thread that had it needs nothing of the record.
    const r = yes ? removeChecked(root, t.path) : null;
    if (r?.removed === false && stalled(r.why)) {
      stopped.add(t.path);
    }
    lines.push(r === null ? `would remove ${what}` : r.removed ? `removed ${what}` : `keep ${what}: ${r.why}`);
    if (r?.removed === true) {
      listed.splice(listed.indexOf(t), 1);
    }
  }
  /** Why T3 could not be read, for the note at the end. */
  let t3Down: string | null = null;
  // The second pass of a dry run goes on with the read the first pass made (seconds old), not a new one.
  let first: Awaited<ReturnType<typeof read>> | undefined = seed.first;
  // A T3 creation lock is lifted only when T3 was read and its live list (subagents too) names no thread in the folder; one read, only when such a lock exists.
  // A dry run judges it by the same rule (0159/C), with a live list as old as the one `rest` may use.
  const locked = listed.filter((t) => t.lock?.startsWith("t3-create-") === true);
  if (locked.length > 0) {
    progress("reading T3's live threads");
  }
  const liveList: Live | undefined = locked.length === 0 ? undefined : await (src.live ?? (age === undefined ? signedInLive() : cachedLive(root, signedInLive(), age)))();
  // The threads T3's list named must be in the database read, or it is not the one T3 uses.
  listedThreads = () => [...(first?.t3.states?.keys() ?? []), ...disputed];
  readStored = () => readStoredThreads(listedThreads());
  out.unlockable = (path) => liveList !== undefined && !("why" in liveList) && first?.t3.status.state === "ok" && !liveList.threads.some((l) => l.folder !== null && norm(l.folder) === norm(path));
  lockKept = (path) => {
    const lock = listed.find((t) => norm(t.path) === norm(path))?.lock;
    if (lock != null && !lock.startsWith("t3-create-")) {
      return notePublic(`its worktree is locked${lock === "" ? "" : ` (${lock})`}`, "its worktree is locked");
    }
    return lock == null || out.unlockable(path) ? null : lockedWhy(lock);
  };
  let homes = first === undefined ? new Set<string>([worktreesRoot]) : t3Homes(root, first.t3, worktreesRoot);
  /** One read of the records and T3's checkouts serves every merged item. */
  let others: Others | undefined;
  /** Braids with strands: their braid branch is where a strand's work merges. */
  const withStrands = new Set<string>();
  const local = (ref: BranchRef) => (ref.local ? ref.branch : ref.branch.replace(/^origin\//, ""));
  // A dry run asks T3 about a recorded thread the way its read did (an answer up to `t3CacheMs` old, which that read has just stored): asking each again, one after
  // the other, took 40 s in a big project (0159/F). `--yes` and a caller's own runner ask every time.
  const t3Run: T3Runner = noting(src.t3CacheMs === undefined || callerT3 !== undefined ? (src.t3 ?? runT3) : cachedT3(src.t3 ?? runT3, src.t3CacheMs));
  /** The whole-project run's second question about a thread T3 didn't answer for: asked of T3 itself, past the memo and the cache (0088/G); it counts against the limit on `t3` processes (0097/P). */
  const again: T3Runner = noting(budgetedT3(callerT3 ?? runT3, src.t3Budget as T3Budget));
  /** T3's live threads: a dry run may use a list up to 30 s old (the same short cache as T3's thread list); `--yes` asks T3 now. */
  const liveNow: LiveCheckouts = src.live ?? (age === undefined ? signedInLive() : cachedLive(root, signedInLive(), age));
  let liveAsked: Promise<Live> | undefined;
  const liveOnce: LiveCheckouts = () => (liveAsked ??= liveNow());
  for (const number of numbers) {
    // One read of the whole project serves every braid (it holds every braid's card); a read per braid took minutes on a project of hundreds (0152/F).
    // `braid clean <number>` reads only that braid (0159/F): its card, its PR states and its own recorded threads; the whole-project run keeps the one read of everything.
    if (first === undefined && only === null) {
      progress("reading T3, GitHub and the braids");
    }
    let w = first === undefined
      ? wholeT3(only === null ? await read(root, number, "clean", src, undefined, []) : await readItem(root, number, "clean", src, undefined, progress))
      : only === null ? worldOf(first, number, live) : first;
    if (first === undefined && only === null && w.t3.status.state !== "ok" && /didn't answer|gave no answer/.test(w.t3.status.reason)) {
      // The whole-project run (the board's hourly sweep among them) reads T3 once more when it didn't answer, before it keeps what T3 must rule
      // out (0088/G): a slow T3 kept checkouts that a second read clears. A T3 that isn't installed or running gets no second read (it would
      // only cost the read's git calls again), and a run of one item doesn't either: it must end in seconds (0097/B).
      const why = w.t3.status.reason;
      progress(`T3 could not be read (${why}); reading it once more`);
      t3Memo = t3Memo === null ? null : new Map();
      showMemo = showMemo === null ? null : new Map();
      unanswered = new Set();
      unreached = new Set();
      const second = wholeT3(await read(root, number, "clean", src, undefined, []));
      w = second.t3.status.state === "ok" ? second : { ...w, t3: { ...w.t3, status: { state: "unavailable", reason: /gave no answer/.test(why) ? why : `${why}; read twice` } } };
    }
    if (first === undefined) {
      first = w;
      homes = t3Homes(root, w.t3, worktreesRoot);
      if (showMemo !== null && w.t3.status.state === "ok") {
        await askAboutRecords(root, numbers, t3Run);
      }
    }
    if (w.card.strands.length > 0) {
      withStrands.add(number);
    }
    const held = holder(root, listed, here, w.t3);
    if (w.github.status.state !== "ok") {
      throw new UsageError(`GitHub could not be read (${w.github.status.reason}); merged PRs can't be told, nothing was cleaned`);
    }
    requireAnswered(w.github);
    const braidBranch = w.refs.find((r) => r.number === number && r.letter === null);
    const items = [
      { id: number, letter: null as string | null, card: w.card },
      ...w.card.strands.map((s) => ({ id: s.id, letter: s.id.slice(5), card: s })),
    ].filter((i) => only === null || only.letter === null || i.letter === only.letter);
    const braidDropped = w.card.status === "Dropped" || w.card.dropped !== null;
    for (const item of items) {
      const end = endingOf(item.card, braidDropped);
      // The whole-project run judges every reviewer's checkout once, in `rest`.
      if (only !== null) {
        const goesOn = end === null || (end.kind === "closed" && !finished(item.card.status));
        await reviewersOf(root, yes, item.id, goesOn, listed, homes, { held, t3: w.t3, live: liveOnce, run: t3Run }, out);
      }
      if (end === null) {
        continue;
      }
      if (yes && end.kind === "merged") {
        // 0174/A: a merge that makes the item Done is recorded as Done on braid-records, if the record lacks it.
        lines.push(...recordMergedDone(root, w.braid, item.id, end.pr, w.github.prs, only !== null, now()));
      }
      const mergedPr = end.kind === "merged" ? end.pr : null;
      const itemDone = end.kind !== "closed" || finished(item.card.status);
      const children = loadReviews(root).filter((r) => r.id === item.id);
      const own: Own = itemDone ? new Map(children.filter((r) => childRole(r) === "worker" || childRole(r) === "review").map((r) => [r.thread, r.folder ?? null])) : NOBODY;
      // A recorded child that goes on keeps the item's branch, wherever its checkout is.
      let going: string | null = null;
      // Asked again right before the item's worktree and before its branch goes. A sprinter's record of today isn't asked about, as in `reviewThreads`.
      const last = children.filter((r) => !(childRole(r) === "sprinter" && mergedToday(mergedPr?.mergedAt, now())));
      // A closed PR of an item that goes on leaves its children's checkouts and records for when the item finishes (0088/G, 0088/O).
      if (itemDone) {
        going = await reviewThreads(root, yes, item.id, end.label, mergedPr?.head, mergedPr?.mergedAt, now(), w.t3.status.state === "ok", t3Run, listed, held, (others ??= othersOf(root)), own, out, only === null ? again : undefined);
      }
      // A strand merges into its braid branch (and with it into main); a braid or story into main.
      const bases = item.letter === null || braidBranch === undefined ? [main] : [local(braidBranch), main];
      // A leftover reviewer checkout from before 0039 (`braid start <id> --review`, detached at the PR head) goes with the merged item, once its own commit is merged too.
      const revPath = norm(join(worktreesRoot, reviewFolder(number, item.letter)));
      const rev = mergedPr === null ? undefined : listed.find((t) => norm(t.path) === revPath && !out.said.has(revPath));
      if (rev !== undefined && mergedPr !== null) {
        const what = `${item.id}: review checkout ${rev.path} (${end.label})`;
        const safeHeads = mergedPr.head === undefined ? [] : [mergedPr.head];
        const heldBy = held(rev.path, null) ?? heldByThread(rev.path, own);
        let gone = !existsSync(rev.path);
        const goneLine = `${yes ? "dropped" : "would drop"} git's record of ${what}: its folder was already gone (moved or deleted)`;
        const why = heldBy ?? (!yes ? (worktreeKept(root, rev.path, safeHeads) ?? unmergedHead(root, rev.path, bases, mergedPr.head)) : gone ? null : busy(root, rev.path));
        if (why !== null) {
          lines.push(`skip ${what}: ${why}`);
          need(out, rev.path, heldBy === null ? why : null, item.id);
        } else if (!yes) {
          lines.push(gone ? goneLine : `would remove ${what}`);
        } else {
          const r = removeWorktree(root, rev.path, safeHeads, out.unlockable(rev.path), own, () => unmergedHead(root, rev.path, bases, mergedPr.head));
          gone = r.removed && r.gone === true;
          lines.push(gone ? goneLine : r.removed ? `removed ${what}` : `skip ${what}: ${r.why}`);
          if (!r.removed) {
            need(out, rev.path, r.why, item.id);
          }
        }
        const revLine = lines.at(-1) ?? "";
        mark(out, rev.path, revLine.startsWith("skip") ? "kept" : gone ? "gone" : "removed", revLine.startsWith(`skip ${what}: `) ? revLine.slice(`skip ${what}: `.length) : undefined, item.id);
      }
      for (const ref of w.refs.filter((r) => r.local && r.number === number && r.letter === item.letter)) {
        const late = gitLateMark();
        const listedTree = listed.find((t) => t.branch === ref.branch);
        const before = listedTree === undefined ? undefined : out.said.get(norm(listedTree.path));
        // A worktree already named on a line above (a recorded child's checkout on this branch) gets no second line: this one speaks of the branch.
        const tree = before === undefined ? listedTree : undefined;
        const named = only?.letter !== null && only?.letter !== undefined;
        let skip: string | null = null;
        let fromGit = false;
        // A braid branch is live until its braid is Done (its PR merged after its strands), whatever earlier PR from it merged (an early PR into main).
        const live = item.letter === null && !finished(w.card.status) ? `its braid is not Done (${w.card.status})` : null;
        if (live !== null) {
          skip = `${live}; the braid goes on`;
        } else if (!itemDone) {
          skip = `its item isn't Done or Dropped (${item.card.status}), so its worktree, its branch and its children's checkouts stay (but for a reviewer's or checker's that has reported)`;
        } else if (before === "kept") {
          skip = "its worktree is kept, as said above";
        } else if (going !== null) {
          skip = going;
        } else if (tree !== undefined && norm(tree.path) === here) {
          skip = "checked out in this checkout";
        } else if (held(tree?.path ?? null, ref.branch) !== null) {
          skip = held(tree?.path ?? null, ref.branch);
        } else if (mergedPr !== null && !mergedTip(root, ref.commit, bases, mergedPr.branch === ref.branch ? mergedPr.head : undefined)) {
          // `git branch -d` also accepts a branch merged into its upstream; that is not enough here. A PR from another branch of
          // the item (0228) says nothing about this one's commits: only the bases do.
          skip = notMerged(bases);
        } else if (mergedPr === null && !onOrigin(root, ref.commit)) {
          // A dropped item's or a closed PR's branch goes only when origin keeps its commits (0088/G).
          skip = "its tip is on no branch of origin: push it first, or delete it by hand";
        } else if (mergedPr === null && w.t3.status.state !== "ok") {
          // A dropped item's or a closed PR's worktree may still be a thread's: unlike a merged one's, it is kept until T3 is read (0088/G).
          skip = "T3 could not be read, so a thread in it can't be ruled out";
        } else if (tree !== undefined && (skip = heldByThread(tree.path, own)) !== null) {
          // set above: a T3 thread has it, idle or not (0088/K); only a finished item's own stopped children don't count
        } else if (tree !== undefined && !named && !norm(tree.path).startsWith(`${worktreesRoot}/`) && !isT3Checkout(tree.path, homes)) {
          skip = `its worktree ${tree.path} is not in the braid worktree folder (name the strand to clean it)`;
        } else if (tree !== undefined && !yes && (skip = worktreeKept(root, tree.path)) !== null) {
          fromGit = true;
        } else if (tree !== undefined && yes && existsSync(tree.path)) {
          skip = busy(root, tree.path);
          fromGit = skip !== null;
        }
        // A git that ran out of time reads as "not merged" and the like: the reason is the step and its limit.
        const slow = late();
        if (slow !== null) {
          skip = slowGit(slow);
          fromGit = false;
        }
        const what = `${item.id}: ${tree === undefined ? "" : `worktree ${tree.path} and `}branch ${ref.branch} (${end.label})`;
        let gone = tree !== undefined && !existsSync(tree.path);
        const went = (): string => (tree !== undefined && gone ? `${item.id}: branch ${ref.branch} (${end.label})${goneNote(tree.path, yes)}` : what);
        if (skip !== null) {
          lines.push(`skip ${what}: ${skip}`);
          if (tree !== undefined) {
            mark(out, tree.path, "kept", skip, item.id, live !== null || !itemDone);
            need(out, tree.path, fromGit ? skip : null, item.id);
          }
          continue;
        }
        if (!yes) {
          lines.push(`would remove ${went()}`);
          if (tree !== undefined) {
            mark(out, tree.path, gone ? "gone" : "removed");
          }
          continue;
        }
        if (tree !== undefined) {
          let woken: string | null = null;
          const r = removeWorktree(root, tree.path, [], out.unlockable(tree.path), own, () => (woken = childGoing(last)) ?? movedSince(root, tree.path, ref.commit));
          if (!r.removed) {
            lines.push(`skip ${what}: ${r.why}`);
            mark(out, tree.path, "kept", r.why, item.id);
            need(out, tree.path, woken === null ? r.why : null, item.id);
            continue;
          }
          gone = r.gone === true;
          mark(out, tree.path, gone ? "gone" : "removed");
        }
        /** The line for a branch that stays though its worktree went. */
        const keptBranch = (why: string): string =>
          `${tree === undefined || gone ? "" : `removed ${item.id}: worktree ${tree.path} (${end.label}); `}kept branch ${ref.branch} of ${item.id}: ${why}${tree !== undefined && gone ? goneNote(tree.path, yes) : ""}`;
        stored = readNow();
        const woken = childGoing(last);
        if (woken !== null) {
          lines.push(keptBranch(woken));
          continue;
        }
        // Merged by the check above (its tip in the base on origin, or the merged PR's head): forced, as `git branch -d` would compare with this checkout's HEAD.
        progress(`deleting branch ${ref.branch}`);
        const b = deleteBranchAt(root, ref.branch, ref.commit);
        lines.push(b.status === 0 ? `removed ${went()}` : keptBranch((b.stderr || b.stdout).trim().split("\n")[0] ?? ""));
      }
    }
    if (w.t3.status.state !== "ok") {
      t3Down = w.t3.status.reason;
    }
  }
  if (planOnly) {
    seed.first = first;
  }
  if (only === null) {
    const held = holder(root, listed, here, first?.t3);
    const braidBranches = (first?.refs ?? []).filter((r) => r.letter === null).map(local);
    plans(root, yes, src, first?.github, listed, here, held, [main, ...new Set(braidBranches)], out);
    const c: RestContext = { main, held, homes, worktreesRoot, withStrands, first, local, live: liveNow, run: t3Run, listed, bases: [main, ...new Set(braidBranches)] };
    await rest(root, yes, c, out);
    // The first pass of a dry run only learns which worktrees to check; the orphans are hashed once, in the run itself.
    if (!planOnly) {
      await orphans(root, yes, c, out);
    }
  }
  const extra = only === null && !planOnly ? finish(root, yes, claim, out, live, src, [...homes], now()) : "";
  // A folder kept for an unasked thread isn't among the run's needs, so the list isn't whole: the request is left as it is (0097/P).
  if (only === null && !planOnly) {
    progress("updating the cleanup request");
  }
  const asked = only !== null || planOnly ? "" : unreached.size > 0 ? `cleanup request left as it is: T3's reads ran out of time before every thread was reached, so the list of kept folders isn't whole\n` : unasked.size > 0 ? `cleanup request left as it is: ${notAskedWords(unasked.size)}, so the list of kept folders isn't whole\n` : ask(root, out, live, yes, now(), sizes, age);
  const removed = [...out.said.values()].filter((v) => v === "removed").length;
  const kept = [...out.said.values()].filter((v) => v === "kept").length;
  const count = removed + kept === 0 ? "" : yes ? `worktrees: ${removed} removed, ${kept} kept\n` : `worktrees: ${removed} would be removed, ${kept} kept\n`;
  const o = out.orphans;
  const orphanCount = o.removed + o.kept === 0 ? "" : `orphan folders: ${o.removed} ${yes ? "removed" : "would be removed"}, ${o.kept} kept\n`;
  // Ignored files are no work (`worktreeUnsafe`), so nothing else says that they go too.
  const ignored = removed + o.removed === 0 ? "" : `files git ignores (build output, node_modules, a local .env) ${yes ? "went" : "would go"} with each removed folder\n`;
  const { answered: byStore, why: storeWhy } = storeSaid;
  const nor = storeWhy === null ? "" : byStore ? `; at one point the database couldn't be read either (${storeWhy})` : `, and its database neither (${storeWhy})`;
  const notes = t3Down === null ? "" : `note: T3 could not be read (${t3Down})${byStore ? `; ${STORE_DECIDED} whether a thread has a merged item's or planning branch's worktree` : ""}${nor}\n`;
  const head = lines.length === 0 ? "nothing to clean\n" : `${lines.join("\n")}\n`;
  const half = stopped.size === 0 ? "" : `${stopped.size} folder${stopped.size === 1 ? "" : "s"} not fully deleted: the delete made no progress and was stopped; run the same command again to finish\n`;
  return `${head}${count}${half}${orphanCount}${ignored}${extra}${asked}${yes || lines.length === 0 ? "" : "dry run: run again with --yes to do it\n"}${notes}`;
}

/**
 * The end of a whole-project run (0088/H): with `~/.braid`, the kept folders', artifacts' and NuGet caches' sizes (cached, within a budget) and
 * the artifact prune, whose lines join the run's; then the report of what was kept, to the caller and, with `--yes`, to `.braid/leftovers.json`.
 * Returns the count lines.
 */
function finish(root: string, yes: boolean, claim: boolean, out: Out, braids: readonly Braid[], src: CleanExtras, homes: readonly string[], at: Date): string {
  let folders: Leftover[] = [...out.kept.values()];
  let storage: Storage | undefined;
  let artifacts: CleanReport["artifacts"];
  let lines = "";
  if (src.home !== undefined) {
    const repo = repoName(root);
    progress("measuring sizes (leftover folders, artifacts, NuGet caches)");
    const began = performance.now();
    const budget = yes ? SIZE_BUDGET_MS.yes : SIZE_BUDGET_MS.dry;
    const sizes = measure(storageAsks(src.home, repo, folders.filter((f) => f.bytes === undefined).map((f) => f.path)), { home: src.home, budgetMs: budget });
    const spent = performance.now() - began;
    folders = folders.map((f) => {
      const s = f.bytes === undefined ? sizes.get(f.path) : undefined;
      return s === undefined ? f : { ...f, bytes: s.bytes };
    });
    const home = src.home;
    const main = mainBranch(root);
    let offline: string | null | undefined;
    const fetchOnce = (): string | null => (offline === undefined ? (offline = fetchBranches(root)) : offline);
    progress(`checking old run artifacts in ${join(artifactsDir(home), repo)}`);
    const pruned = pruneArtifacts(root, {
      home, repo, braids, yes,
      now: at.getTime(),
      owner: (folder) => {
        const o = artifactOwner(home, folder, mainCheckout(root), { yes, claim });
        if (claim) {
          lines += o.state === "mine" ? `recorded: ${folder} is this project's alone\n` : `not recorded that ${folder} is this project's alone: ${o.why}\n`;
        }
        return o;
      },
      keep: () => artifactsKeep(root, main),
      fetch: fetchOnce,
      since: finishedSince(main),
      cited: (numbers) => citations(root, repo, numbers),
      record: (p) => recordPruned(root, p),
    });
    out.lines.push(...pruned.lines);
    if (claim && lines === "") {
      lines = `not recorded: there is no ${join(artifactsDir(home), repo)} yet\n`;
    }
    artifacts = pruned.held === undefined ? { removed: pruned.removed, kept: pruned.kept, bytes: pruned.bytes } : { removed: 0, kept: pruned.kept + pruned.removed, bytes: 0 };
    storage = storageOf(src.home, repo, sizes);
    if (pruned.held !== undefined) {
      lines += `artifacts: nothing would be removed (${pruned.held}); without that, ${pruned.removed} (${humanBytes(pruned.bytes)}) would be, ${pruned.kept} kept\n`;
    } else if (pruned.removed + pruned.kept > 0) {
      lines += `artifacts: ${pruned.removed} ${yes ? "removed" : "would be removed"}${pruned.bytes > 0 ? ` (${humanBytes(pruned.bytes)})` : ""}, ${pruned.kept} kept\n`;
    }
    if (src.claude !== undefined) {
      progress("looking through Claude's scratchpads");
      const pads = scratchpads(root, { home, temp: src.claude(), yes, now: at.getTime(), fetch: fetchOnce, budgetMs: { check: budget, sizes: Math.max(0, budget - spent), remove: budget } });
      out.lines.push(...pads.lines);
      lines += pads.section;
    }
  }
  const report: CleanReport = { at: at.toISOString(), folders, homes, ...(storage === undefined ? {} : { storage }), ...(artifacts === undefined ? {} : { artifacts }) };
  src.report?.(report);
  if (yes) {
    try {
      writeLeftovers(root, report);
    } catch (error) {
      lines += `note: .braid/leftovers.json can't be written (${error instanceof Error ? error.message : String(error)}); braid doctor and the board show the last one\n`;
    }
  }
  return lines;
}

/** Claude's scratchpads (0088/X) with T3's database, the project's texts and the record of deletions. */
function scratchpads(root: string, o: Pick<ScratchpadOptions, "home" | "temp" | "yes" | "now" | "fetch" | "budgetMs">): ScratchpadResult {
  const project = mainCheckout(root);
  let since = new Date();
  return cleanScratchpads({
    ...o,
    helpers: () => {
      if (o.yes) {
        // The reads by id before the removals go on from this one.
        since = new Date();
        stored = readNow();
      }
      const now = (stored ??= readNow());
      return "why" in now ? now : helperChats([...now.threads.values()].flatMap((t) => helperOf(t, project, threadFolder) ?? []));
    },
    goesOn: (thread) => childGoesOn((stored ??= readNow()), thread),
    again: (chat, helper) => {
      const before = (stored ??= readNow());
      const now = "why" in before ? before : readThread(helper.thread, before.threads, since, listedThreads());
      if (now !== null && "why" in now) {
        storeSaid.why = now.why;
        return { why: childGoesOn(now, helper.thread) ?? now.why };
      }
      if (now !== null && now.goes !== null) {
        return { why: now.goes };
      }
      const still = now === null ? null : helperOf(now, project, threadFolder);
      const chats = still === null ? new Map<string, HelperChat>() : helperChats([still]);
      return "why" in chats ? chats : (chats.get(chat) ?? { why: "T3's database no longer ties the chat to that helper alone" });
    },
    cited: (numbers) => citations(root, "", numbers, SCRATCHPAD_PATH),
    record: (p) => recordPruned(root, p),
    progress,
  });
}

/**
 * The project's one cleanup request (0085/C): what clean kept for a reason only the user can settle, from the lines of this run, which get the
 * request's handle. It opens on the newest braid among the folders' items (an open one stays where it is), else on the project's newest Done braid, else none.
 * A dry run writes nothing. Only a run over every braid sees the whole list, so a run with a number leaves the request alone. Returns the summary line.
 */
function ask(root: string, out: Out, braids: readonly Braid[], yes: boolean, at: Date, sizes: boolean, fetchAge?: number): string {
  const needs = [...out.needs.values()];
  // The newest braid among the kept folders' items; with none, the project's newest Done braid, never a running one (it would be marked as needing the user).
  const id = needs.flatMap((n) => (n.item === null ? [] : [n.item.slice(0, 4)])).sort().reverse()[0]
    ?? braids.filter((b) => finished(b.brief.status)).map((b) => b.number).sort().reverse()[0];
  // Sizes only on request (`--sizes`), each folder measured once: the walk is slow in a large project, and the finished item's folders are rarely the question.
  // An orphan folder's size is measured with its line (0088/G): it is the question there.
  const measured = needs.map((n) => ({ path: n.path, why: n.why, item: n.item, ...(n.size !== undefined ? { size: n.size } : sizes ? { size: folderSize(n.path) } : {}) }));
  // With a request open already, it is refreshed or withdrawn whatever the project's braids are: it has its own item.
  const running = new Set(braids.filter((b) => !finished(b.brief.status)).map((b) => b.number));
  const done = syncCleanupRequest(root, measured, id ?? "", !yes, at, fetchAge, running);
  if (done.did === "none") {
    return "";
  }
  if (done.did === "no braid") {
    return "no cleanup request opened: no kept folder belongs to a braid and the project has no Done braid to put it on\n";
  }
  const handle = "handle" in done ? done.handle : "";
  for (const n of needs) {
    out.lines[n.line] = `${out.lines[n.line] ?? ""} (${yes ? "asked you" : "would ask you"}${handle === "" ? "" : `: ${handle}`})`;
  }
  const total = sizes || measured.some((x) => x.size !== undefined) ? `, ${human(measured.reduce((n, x) => n + (x.size ?? 0), 0))}` : "";
  const verb = { opened: ["opened", "open"], updated: ["updated", "update"], moved: [`moved to ${id?.slice(0, 4)}`, "move"], kept: ["unchanged", "keep"], closed: ["closed (nothing left to clean)", "close"] }[done.did];
  const line = yes ? `cleanup request ${handle} ${verb[0]}` : `would ${verb[1]} the cleanup request${handle === "" ? "" : ` ${handle}`}`;
  const warn = "warning" in done && done.warning !== null ? `\n${done.warning}` : "";
  return `${line}${needs.length === 0 ? "" : `: ${needs.length} folder${needs.length === 1 ? "" : "s"} only you can settle${total}`}${warn}\n`;
}

interface RestContext {
  readonly main: string;
  readonly held: Held;
  readonly homes: ReadonlySet<string>;
  readonly worktreesRoot: string;
  readonly withStrands: ReadonlySet<string>;
  readonly first: Awaited<ReturnType<typeof read>> | undefined;
  readonly local: (ref: BranchRef) => string;
  /** T3's live threads, subagents included at any depth. */
  readonly live: LiveCheckouts;
  /** Asks T3 about one thread. */
  readonly run: T3Runner;
  /** The worktrees listed at the start; a dry run changes none, so it reads the list once. */
  readonly listed: readonly Worktree[];
  /** The branches a finished planning checkout's work may be merged into: the main branch and every braid branch. */
  readonly bases: readonly string[];
}

/**
 * After the items and plans: every other worktree of the repository but the main checkout gets one line. An unrecorded T3 subagent
 * checkout (`t3-*` in a T3 folder, `t3Homes`) is removed when `t3Kept` finds nothing against it; any other is kept, named with why.
 */
async function rest(root: string, yes: boolean, c: RestContext, out: Out): Promise<void> {
  const records = loadReviews(root);
  let live: Live | undefined;
  const liveOnce = async (): Promise<Live> => {
    if (live === undefined) {
      progress("reading T3's live threads");
      live = await c.live();
    }
    return live;
  };
  let programmes: readonly PlanRead[] | undefined;
  // A dry run asks which remote branches contain each unrecorded T3 checkout's HEAD all at once, 6 processes at a time and without blocking the process:
  // one after the other that was 0.15 s each for dozens of checkouts, with the heartbeat unable to speak meanwhile (0159/F).
  if (containsMemo !== null) {
    const heads = new Set<string>();
    for (const t of c.listed.slice(1)) {
      if (!out.said.has(norm(t.path)) && isT3Checkout(t.path, c.homes) && existsSync(t.path)) {
        const head = commitByFiles(t.path, "HEAD");
        if (head !== null && head !== undefined && head !== "" && !containsMemo.has(head)) {
          heads.add(head);
        }
      }
    }
    if (heads.size > 0) {
      progress(`asking git which remote branches hold ${heads.size} checkout${heads.size === 1 ? "" : "s"}`);
    }
    await inPool([...heads], async (head) => {
      const r = await gitAsync(root, ["for-each-ref", "--contains", head, "--format=%(refname)", "refs/remotes/"]);
      if (r.status === 0) {
        containsMemo?.set(head, r.stdout);
      }
    });
  }
  for (const t of (yes ? worktrees(root) : c.listed).slice(1)) {
    if (out.said.has(norm(t.path))) {
      continue;
    }
    const record = records.find((r) => r.folder !== undefined && norm(r.folder) === norm(t.path));
    // A programme's record has no PR, and a merged item's may be here too (its sprinter's, the day of the merge): only an item's PR that isn't merged is the reason.
    const open = record !== undefined && !record.id.startsWith("pm/") && c.first?.github.prs.get(record.id)?.state !== "merged";
    const recorded = record === undefined ? null : `the checkout of ${childRole(record)} thread ${record.thread} of ${record.id}, ${open ? "whose PR is not merged" : "whose record is kept"}`;
    // A reviewer's or checker's that has reported goes whatever its item's state, merged or not (0088/V); any other thread's is judged as before.
    const reviewer = reviewerOf(root, t, c.homes);
    const stays = reviewer === null ? null : await reportedGoes(root, yes, t, reviewer.id, { held: c.held, t3: c.first?.t3, live: liveOnce, run: c.run }, out);
    if (reviewer !== null && stays === null) {
      const of = records.find((r) => r.thread === reviewer.id);
      out.lines.push(`${yes ? "removed" : "would remove"} ${of === undefined ? "unrecorded T3 " : ""}checkout ${t.path} (of ${of === undefined ? "reviewer or checker" : "review"} thread ${reviewer.id}${of === undefined ? "" : ` of ${of.id}`}: ${REPORTED})`);
      mark(out, t.path, "removed");
      continue;
    }
    const heldBy = c.held(t.path, t.branch);
    const ofItem = itemWhy(t, c);
    let why = heldBy ?? recorded ?? ofItem;
    // Kept because its work goes on (0088/H): a thread holds it, a record or an unfinished item names it, or a T3 thread has it. Not a leftover.
    let active = heldBy !== null || recorded !== null || (ofItem !== null && /isn't finished|planning PR is not merged/.test(ofItem));
    let asks = false;
    const t3 = why === null && isT3Checkout(t.path, c.homes);
    if (why === null && !existsSync(t.path)) {
      // Clean leaves such an entry to git, but a prune would lose what only the record holds (0088/S).
      why = worktreeKept(root, t.path);
      asks = t3 && why !== null;
      why ??= `its folder is gone (${t.lock === null ? "" : "git worktree unlock, then "}git worktree prune drops the entry)`;
    } else if (t3) {
      const live = await liveOnce();
      // A folder any T3 thread has, running or not (an idle coordinator's), is that thread's whatever its work says (0159/B, 0088/K).
      why = t3Kept(root, t, c, live) ?? heldByThread(t.path);
      active ||= why?.startsWith("live thread ") === true;
      asks = why === "its HEAD is on no remote branch";
      if (why === null && !yes) {
        why = worktreeKept(root, t.path);
        asks = why !== null;
      } else if (why === null) {
        why = busy(root, t.path);
        if (why === null) {
          const r = removeWorktree(root, t.path, [], out.unlockable(t.path));
          why = r.removed ? null : r.why;
        }
        asks = why !== null;
      }
    } else if (why === null && finishedKind(t, c.worktreesRoot) !== null) {
      if (programmes === undefined) {
        progress("reading the programmes' plans");
        programmes = await readPlans(root).catch(() => []);
      }
      why = finishedWhy(root, t, c, programmes);
      if (why === null && !yes) {
        why = worktreeKept(root, t.path);
        asks = why !== null;
      } else if (why === null) {
        why = busy(root, t.path);
        if (why === null) {
          const r = removeWorktree(root, t.path, [], out.unlockable(t.path));
          why = r.removed ? null : r.why;
        }
        asks = why !== null;
      }
    } else if (why === null) {
      why = norm(dirname(t.path)) === c.worktreesRoot ? "in the braid worktree folder, but no record or branch ties it to a finished item" : "not a braid worktree (no record, not in a braid worktree folder)";
    }
    const kind = finishedKind(t, c.worktreesRoot);
    const what = t3 ? `unrecorded T3 checkout ${t.path}` : t.path;
    if (why === null) {
      out.lines.push(`${yes ? "removed" : "would remove"} ${what} (${kind === "pm" ? "its programme is finished, pushed, no thread holds it; the branch pm/ stays" : kind === "plan" ? "its planning work is merged, pushed, no thread holds it" : "pushed, merged, no running thread"})`);
      mark(out, t.path, "removed");
    } else {
      // Why the rule for a reported reviewer didn't let it go, unless that is the reason already given.
      out.lines.push(`keep ${what}: ${why}${stays === null || why.includes(stays) ? "" : `; as a reviewer's or checker's it stays because ${stays}`}`);
      mark(out, t.path, "kept", why, null, active || why.startsWith(STORE_SAYS) || /^programme (running|held)/.test(why));
      need(out, t.path, asks ? why : null, null);
    }
  }
}

/**
 * The orphan folders (0088/G, src/braids/leftovers.ts): folders in the braid worktree folder, and `t3-*` folders in the folders T3 makes checkouts
 * in, that git no longer lists. One goes when it holds no work (empty, or linked to this repository's gone admin folder with every file on a commit of
 * `origin`), T3 was read, no T3 thread has it, and no process holds it; with `--yes` it is deleted. Every other one is kept and named with
 * its size, and one only the user can settle goes into the cleanup request.
 */
async function orphans(root: string, yes: boolean, c: RestContext, out: Out): Promise<void> {
  const common = commonDir(root);
  if (common === null) {
    return;
  }
  const homes: Home[] = [{ dir: c.worktreesRoot, all: true }, ...[...c.homes].filter((h) => h !== c.worktreesRoot).map((dir) => ({ dir, all: false }))];
  const listed = (yes ? worktrees(root) : c.listed).map((t) => t.path);
  const found = orphanCandidates(homes, [root, ...listed], common);
  if (found.length === 0) {
    return;
  }
  progress(`checking ${found.length} folder${found.length === 1 ? "" : "s"} git no longer lists`);
  let trees: Set<string> | undefined;
  let live: Live | undefined;
  for (const o of found) {
    progress(`checking ${o.path}`);
    const late = gitLateMark();
    let why = orphanKept(common, o, () => (trees ??= originTrees(root)));
    const asks = why !== null;
    why ??= orphanTooNew(o);
    if (why === null) {
      if (live === undefined) {
        progress("reading T3's live threads");
        live = await c.live();
      }
      why = c.held(o.path, null) ?? listedFor(c.first?.t3, o.path);
      if (why === null && "why" in live) {
        why = `${live.why}, so a running thread in it can't be ruled out`;
      } else if (why === null && !("why" in live)) {
        const user = live.threads.find((l) => l.folder !== null && norm(l.folder) === norm(o.path));
        why = user === undefined ? null : `live thread ${user.id} uses the folder`;
      }
      if (why === null && yes) {
        why = busy(root, o.path) ?? heldNow(o.path);
        const slow = late();
        why = slow === null ? why : slowGit(slow);
        if (why === null) {
          progress(`removing ${o.path}`);
          why = removeOrphan(o.path);
        }
      }
    }
    const what = `orphan folder ${o.path}`;
    const how = o.kind === "empty" ? "empty" : "not a worktree git lists; its files match a commit on origin";
    if (why === null) {
      out.lines.push(`${yes ? "removed" : "would remove"} ${what} (${how})`);
      out.orphans.removed += 1;
    } else {
      const size = asks ? folderSize(o.path) : undefined;
      out.lines.push(`keep ${what}${size === undefined ? "" : ` (${human(size)})`}: ${why}`);
      out.orphans.kept += 1;
      out.kept.set(norm(o.path), { path: o.path, item: null, why, orphan: true, ...(size === undefined ? {} : { bytes: size }) });
      need(out, o.path, asks ? why : null, null, size);
    }
  }
}

/**
 * A PM plan worktree (`pm-<slug>` on `pm/<slug>`) or a finished planning one (`plan-<slug>` in the braid worktree folder, on no branch any more) (0159/D).
 * A `plan-` folder still on its `plan/` or braid branch is the sweeps' above, or kept with `itemWhy`.
 */
function finishedKind(t: Worktree, worktreesRoot: string): "pm" | "plan" | null {
  if (t.branch !== null && t.branch.startsWith("pm/") && basename(t.path).startsWith("pm-")) {
    return "pm";
  }
  return t.branch === null && basename(t.path).startsWith("plan-") && norm(dirname(t.path)) === worktreesRoot ? "plan" : null;
}

/**
 * Why a PM or planning worktree stays, or null when it may go. A PM worktree goes only when its programme's plan is `done` or `stopped`, its commits are on
 * `origin/pm/<slug>`, and no thread holds it (T3 read; no listed thread, in any state, has it); the record branch `pm/<slug>` is never deleted. A detached
 * planning one goes when its commit is in the main branch or a braid branch on origin. Uncommitted work is `removeWorktree`'s check.
 */
function finishedWhy(root: string, t: Worktree, c: RestContext, programmes: readonly PlanRead[]): string | null {
  const user = listedFor(c.first?.t3, t.path);
  if (user !== null) {
    return user;
  }
  const head = commitByFiles(t.path, "HEAD") ?? git(t.path, ["rev-parse", "--verify", "--quiet", "HEAD"]).stdout.trim();
  if (head === "") {
    return "its HEAD can't be read";
  }
  if (t.branch === null) {
    // A detached commit is no branch tip, so `mergedTip` can't list it: ask each base on origin whether it holds the commit.
    return c.bases.some((b) => git(root, ["merge-base", "--is-ancestor", head, `refs/remotes/origin/${b}`]).status === 0) ? null : `its commit is in no braid branch on origin and not in origin/${c.bases[0] ?? "main"}`;
  }
  const slug = t.branch.slice("pm/".length);
  const read = programmes.find((p) => p.slug === slug);
  if (read?.plan == null) {
    return `its programme's plan can't be read${read?.error == null ? "" : ` (${read.error})`}`;
  }
  if (read.plan.state !== "done" && read.plan.state !== "stopped") {
    // The readers take origin/pm/<slug> when it is ahead of the local branch (0162/B): the reason names where the state came from.
    const source = read.branch.startsWith("origin/") ? `${read.branch} says ` : "";
    return `${source}programme ${read.plan.state}`;
  }
  const pushed = git(root, ["merge-base", "--is-ancestor", head, `refs/remotes/origin/${t.branch}`]);
  if (pushed.status !== 0) {
    return `its commits are not on origin/${t.branch}`;
  }
  // The PM may have moved the plan on origin past a stale local ref (and works here without T3 binding the folder): both must say finished.
  const remote = git(root, ["show", `refs/remotes/origin/${t.branch}:${planPath(slug)}`]);
  let state: string;
  try {
    state = parsePlan(remote.stdout, planPath(slug)).state;
  } catch {
    return `origin/${t.branch}'s plan can't be read`;
  }
  return state === "done" || state === "stopped" ? null : `origin/${t.branch} says programme ${state}`;
}

/** Why a worktree on an item's or a planning branch stays when clean didn't name it above: its item isn't finished. Null for any other branch. */
function itemWhy(t: Worktree, c: RestContext): string | null {
  if (t.branch === null) {
    return null;
  }
  if (t.branch.startsWith("plan/")) {
    return "its planning PR is not merged";
  }
  const ref = c.first?.refs.find((r) => c.local(r) === t.branch);
  if (ref === undefined) {
    return null;
  }
  const id = ref.letter === null ? ref.number : `${ref.number}/${ref.letter}`;
  const lane = c.first?.cards.get(id)?.lane;
  return lane === undefined ? `the branch of ${id}, which no brief here describes` : lane === "Done" ? `its item ${id} has no merged PR` : `its item ${id} isn't finished (${lane})`;
}

/**
 * Why an unrecorded T3 subagent checkout stays, or null when it may go: T3 was read, its HEAD is on a remote branch, and on a branch its work
 * is merged (in `origin/<main>`, in a braid branch with strands, or in the branch of a merged PR); a detached checkout counts once its commit
 * is pushed. A running listed or recorded thread using it was ruled out by `held`; any live thread, subagents at any depth, here from T3's
 * own live list (unreadable: kept); uncommitted or unpushed work in it or a submodule is `removeWorktree`'s check.
 */
function t3Kept(root: string, t: Worktree, c: RestContext, live: Live): string | null {
  if (c.first?.t3.status.state !== "ok") {
    return `T3 could not be read, so a running thread in it can't be ruled out`;
  }
  if ("why" in live) {
    return `${live.why}, so a running subagent thread in it can't be ruled out`;
  }
  const user = live.threads.find((l) => l.folder !== null && norm(l.folder) === norm(t.path));
  if (user !== undefined) {
    return `live thread ${user.id} uses the checkout`;
  }
  const head = commitByFiles(t.path, "HEAD") ?? git(t.path, ["rev-parse", "--verify", "--quiet", "HEAD"]).stdout.trim();
  if (head === "") {
    return "its HEAD can't be read";
  }
  // `for-each-ref`, not `branch -r`: it is no write to a read run's memo; `%(refname)` because the short form of `origin/HEAD` is `origin`.
  const remotesOf = (): string => {
    const known = containsMemo?.get(head);
    if (known !== undefined) {
      return known;
    }
    const text = git(root, ["for-each-ref", "--contains", head, "--format=%(refname)", "refs/remotes/"]).stdout;
    containsMemo?.set(head, text);
    return text;
  };
  const remotes = remotesOf().split(/\r?\n/).map((l) => l.trim().replace(/^refs\/remotes\//, "")).filter((l) => l !== "" && !l.endsWith("/HEAD"));
  if (remotes.length === 0) {
    return nameless("its HEAD is on no remote branch");
  }
  if (t.branch === null) {
    return null;
  }
  // The item loops' test: in origin/<main> or a braid branch with strands (it contains HEAD), or at or behind a merged PR's head; a branch pushed past the PR's head is not merged.
  const prHeads = new Map([...(c.first?.github.prs.values() ?? [])].filter((p) => p.state === "merged" && p.branch !== undefined && p.head !== undefined).map((p) => [p.branch as string, p.head as string]));
  const merged = remotes.some((r) => {
    const name = r.replace(/^origin\//, "");
    const braid = BRAID_BRANCH.exec(name)?.[1];
    const prHead = prHeads.get(name);
    return r.startsWith("origin/") && (name === c.main || (braid !== undefined && c.withStrands.has(braid)) || (prHead !== undefined && mergedTip(root, head, [], prHead)));
  });
  return merged ? null : `its work is not merged (HEAD is on ${remotes.join(", ")}, not in origin/${c.main}, a braid branch, or at or behind a merged PR's head)`;
}
