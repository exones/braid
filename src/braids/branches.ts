// Live copies: a braid or strand being worked on lives on its own branch, so its brief there
// is newer than the copy in the working tree. Branch names (docs/braids-format.md):
// `braid/0006-<slug>` for a braid and `braid/0006/A-<slug>` for a strand, local or on a remote.
import { finished } from "./brief.js";
import { FormatError } from "./frontmatter.js";
import { GIT_MAX_BUFFER, catBatch, catBatchSync, gitAsync, gitSync, gitWrites, isReadRun, type GitOut } from "./gitio.js";
import { ancestryMap, blobMap, KeptMap, OID } from "./kept.js";
import {
  BRAID_FOLDER,
  byRunOrder,
  fsTree,
  loadBraid,
  loadItem,
  assertReadable,
  loadTree,
  warnUnreadable,
  LOG_FILE,
  STRAND_FOLDER,
  type Braid,
  type Item,
  type Source,
  type Strand,
  type Tree,
} from "./store.js";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { commitByFiles, gitDirsByFiles } from "./repo.js";
import { limited, readWorkingTree } from "./worktree.js";

export const BRAID_BRANCH = /^braid\/(\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const STRAND_BRANCH = /^braid\/(\d{4})\/([A-Z]{1,2})-[a-z0-9]+(?:-[a-z0-9]+)*$/;

function git(root: string, args: readonly string[]) {
  return gitSync(root, args, { maxBuffer: GIT_MAX_BUFFER });
}

/** A braid or strand branch, local or remote-tracking. */
export interface BranchRef {
  /** As Git shows it: `braid/0006/A-x` or `origin/braid/0006/A-x`. */
  readonly branch: string;
  readonly commit: string;
  /** Committer time in seconds. */
  readonly time: number;
  readonly local: boolean;
  readonly number: string;
  /** The strand letter; null for a braid branch. */
  readonly letter: string | null;
  /** A local branch whose branch is gone on origin (0174/B): no remote has one of its name though origin has been fetched. */
  readonly gone?: true;
}

/** Every local and remote-tracking branch whose name is a braid or strand branch; with `only`, that braid number's. */
export function braidBranches(root: string, only?: string): BranchRef[] {
  if (primed !== null && primed.root === root && primed.only === only) {
    return parseBranchRefs(primed.refs, only);
  }
  if (isReadRun()) {
    const known = branchMemo.get(`${root}\0${only ?? ""}`);
    if (known !== undefined && known.writes === gitWrites()) {
      return parseBranchRefs(known.stdout, only);
    }
  }
  const writes = gitWrites();
  const r = git(root, refArgs(only));
  if (r.status === 0 && isReadRun()) {
    branchMemo.set(`${root}\0${only ?? ""}`, { writes, stdout: r.stdout });
  }
  return r.status !== 0 ? [] : parseBranchRefs(r.stdout, only);
}

/** The branch listing of this read-only run, kept until a command that may write runs (0152/I). */
const branchMemo = new Map<string, { readonly writes: number; readonly stdout: string }>();

/** What `loadLiveBraidsAsync` already read without blocking (the branch listing and HEAD), for the synchronous loader it then runs in the same turn. */
let primed: { readonly root: string; readonly only: string | undefined; readonly refs: string; readonly head: string | null } | null = null;

function refPatterns(only?: string): string[] {
  return only === undefined
      ? // `*` doesn't match `/`: these are exactly the braid and strand branch shapes on any remote.
        ["refs/heads/braid/", "refs/remotes/*/braid/*", "refs/remotes/*/braid/*/*"]
      : [`refs/heads/braid/${only}-*`, `refs/heads/braid/${only}/*`, `refs/remotes/*/braid/${only}-*`, `refs/remotes/*/braid/${only}/*`];
}

function refArgs(only?: string): string[] {
  // Every ref of origin too: whether origin has been fetched, and so whether a local branch is gone there.
  return ["for-each-ref", "--format=%(refname)%00%(objectname)%00%(committerdate:unix)%00%(tree)", ...refPatterns(only), "refs/remotes/origin"];
}

/** The strand branches of braid `number`, local and remote-tracking. */
const strandPatterns = (number: string) => [`refs/heads/braid/${number}/*`, `refs/remotes/*/braid/${number}/*`];

function parseBranchRefs(stdout: string, only?: string): BranchRef[] {
  const refs: BranchRef[] = [];
  const lines = stdout.split("\n");
  const originFetched = lines.some((l) => l.startsWith("refs/remotes/origin/"));
  const remoteNames = new Set(lines.flatMap((l) => /^refs\/remotes\/[^/]+\/(braid\/[^\0]+)/.exec(l)?.[1] ?? []));
  for (const line of lines) {
    const [ref = "", commit = "", time = "0", tree = ""] = line.split("\0");
    const local = ref.startsWith("refs/heads/");
    const remote = /^refs\/remotes\/([^/]+)\/(braid\/.+)$/.exec(ref);
    const name = local ? ref.slice("refs/heads/".length) : remote?.[2];
    if (name === undefined) {
      continue;
    }
    const strand = STRAND_BRANCH.exec(name);
    const braid = BRAID_BRANCH.exec(name);
    const number = strand?.[1] ?? braid?.[1];
    if (number === undefined || (only !== undefined && number !== only)) {
      continue;
    }
    if (tree.length === EMPTY_TREE.length) {
      treeIds.set(commit, tree);
    }
    refs.push({
      branch: local ? name : `${remote?.[1] ?? ""}/${name}`,
      commit,
      time: Number(time),
      local,
      number,
      letter: strand?.[2] ?? null,
      ...(local && originFetched && !remoteNames.has(name) ? { gone: true as const } : {}),
    });
  }
  return refs;
}

interface Entry {
  readonly name: string;
  readonly isDir: boolean;
  /** The object's id: a file's text is cached by it, so the same text in many commits is read once. */
  readonly oid: string;
}

// Trees and file texts per commit. Commits never change, so these live as long as the process.
/** A commit's `braids/` listing by folder; kept between read-only runs, an empty one (a failed read) is not. */
const trees = new KeptMap<Map<string, Entry[]>>({
  file: "tree-cache.json",
  key: OID,
  store: (map) => (map.size === 0 ? null : [...map].map(([dir, list]) => [dir, list.map((e) => [e.name, e.isDir ? 1 : 0, e.oid])])),
  load: (stored) => {
    if (!Array.isArray(stored)) {
      return undefined;
    }
    const map = new Map<string, Entry[]>();
    for (const item of stored as unknown[]) {
      const [dir, list] = Array.isArray(item) ? (item as [unknown, unknown]) : [];
      if (typeof dir !== "string" || !Array.isArray(list)) {
        return undefined;
      }
      const entries: Entry[] = [];
      for (const e of list as unknown[]) {
        const [name, isDir, oid] = Array.isArray(e) ? (e as [unknown, unknown, unknown]) : [];
        if (typeof name !== "string" || (isDir !== 0 && isDir !== 1) || typeof oid !== "string" || !OID.test(oid)) {
          return undefined;
        }
        entries.push({ name, isDir: isDir === 1, oid });
      }
      map.set(dir, entries);
    }
    return map.size === 0 ? undefined : map;
  },
  entries: 400,
  bytes: 4_000_000,
});
const blobs = blobMap<string | null>();
/** Whether a commit is in another, by `<commit>:<target>`; a read-only run also keeps it between runs (src/braids/ancestry.ts). */
const merged = ancestryMap();
/** A commit's tree id, as the branch listing gave it (`%(tree)`), so the tree listings need no `rev-parse` (0152/I). */
const treeIds = new Map<string, string>();

function parseTree(stdout: string): Map<string, Entry[]> {
  const map = new Map<string, Entry[]>();
  for (const record of stdout.split("\0")) {
    const m = /^\d+ (\w+) (\w+)	(.+)$/s.exec(record);
    if (!m) {
      continue;
    }
    const path = m[3] ?? "";
    const cut = path.lastIndexOf("/");
    const dir = cut < 0 ? "" : path.slice(0, cut);
    const list = map.get(dir) ?? [];
    list.push({ name: path.slice(cut + 1), isDir: m[1] === "tree", oid: m[2] ?? "" });
    map.set(dir, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }
  return map;
}

const treeArgs = (commit: string) => ["ls-tree", "-r", "-t", "-z", commit, "--", "braids"];

/** The id of the empty tree: what a commit's `braids/` listing is a diff against. */
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

/**
 * Lists the `braids/` trees of every commit not cached yet with two `git` processes in all (`rev-parse` for the tree ids,
 * `diff-tree --stdin` against the empty tree), not an `ls-tree` per commit: the same entries as `treeArgs` gives. Any
 * failure leaves the commits uncached, and `folders` then reads them one at a time as before.
 */
function prefetchTreeListings(root: string, commits: readonly string[]): void {
  const wanted = [...new Set(commits)].filter((c) => !trees.has(c));
  if (wanted.length < 2) {
    return;
  }
  const unknown = wanted.filter((c) => !treeIds.has(c));
  if (unknown.length > 0) {
    const ids = git(root, ["rev-parse", ...unknown.map((c) => `${c}^{tree}`)]);
    const found = ids.stdout.split("\n").filter((l) => l !== "");
    if (ids.status !== 0 || found.length !== unknown.length || found.some((t) => t.length !== EMPTY_TREE.length)) {
      return;
    }
    unknown.forEach((c, i) => treeIds.set(c, found[i] ?? ""));
  }
  const wantedTrees = wanted.map((c) => treeIds.get(c) ?? "");
  const r = gitSync(root, ["diff-tree", "--stdin", "-r", "-t", "-z", "--no-renames", "--", "braids"], { maxBuffer: GIT_MAX_BUFFER, input: wantedTrees.map((t) => `${EMPTY_TREE} ${t}\n`).join("") });
  if (r.status !== 0) {
    return;
  }
  // Per tree id, the records `ls-tree -r -t -z` would give.
  const lists = new Map<string, string[]>();
  let current: string[] | undefined;
  const tokens = r.stdout.split("\0");
  for (let i = 0; i < tokens.length; i++) {
    const header = /^\w+ (\w+)\n/.exec(tokens[i] ?? "");
    let meta = tokens[i] ?? "";
    if (header !== null) {
      current = [];
      lists.set(header[1] ?? "", current);
      meta = meta.slice(header[0].length);
    }
    const m = /^:\d+ (\d+) \w+ (\w+) A$/.exec(meta);
    if (m === null || current === undefined) {
      continue;
    }
    current.push(`${m[1]} ${m[1] === "040000" ? "tree" : "blob"} ${m[2]}\t${tokens[++i] ?? ""}`);
  }
  if (r.stdout !== "" && lists.size === 0) {
    return; // output that parsed to nothing: leave the commits uncached, `folders` reads them one by one
  }
  wanted.forEach((commit, i) => {
    trees.set(commit, parseTree((lists.get(wantedTrees[i] ?? "") ?? []).join("\0")));
  });
}

function folders(root: string, commit: string): Map<string, Entry[]> {
  const cached = trees.get(commit);
  if (cached !== undefined) {
    return cached;
  }
  const r = git(root, treeArgs(commit));
  const map = r.status === 0 ? parseTree(r.stdout) : new Map<string, Entry[]>();
  trees.set(commit, map);
  return map;
}

/** The files under `braids/` at `source.commit`, read with `git ls-tree` and `git cat-file`. */
export function gitTree(root: string, source: Source): Tree {
  return {
    source,
    list: (dir) => folders(root, source.commit).get(dir) ?? [],
    read(file) {
      const cut = file.lastIndexOf("/");
      const dir = cut < 0 ? "" : file.slice(0, cut);
      const name = file.slice(cut + 1);
      const entry = (folders(root, source.commit).get(dir) ?? []).find((e) => e.name === name && !e.isDir);
      if (entry === undefined) {
        return null;
      }
      if (!blobs.has(entry.oid)) {
        const r = git(root, ["cat-file", "blob", entry.oid]);
        blobs.set(entry.oid, r.status === 0 ? r.stdout : null);
      }
      return blobs.get(entry.oid) ?? null;
    },
  };
}

/** The tree an item was read from. */
export function treeOf(root: string, item: Item): Tree {
  return item.source === null ? fsTree(root) : gitTree(root, item.source);
}

/** Whether `commit` is already in HEAD; then the working tree has its copy, or a newer one. */
function inHead(root: string, head: string, commit: string): boolean {
  const key = `${commit}:${head}`;
  let value = merged.get(key);
  if (value === undefined) {
    const r = git(root, ["merge-base", "--is-ancestor", commit, head]);
    value = r.status === 0;
    merged.set(key, value, keepAnswer(root, value, r.status));
  }
  return value;
}

const tipsIn = new Map<string, { readonly tips: ReadonlySet<string>; readonly whole: boolean }>();

/**
 * Whether `tip`, the tip of a local branch (it must be one: a commit that is no branch tip is never listed), is in the commit `head`. The
 * first question for a `head` lists every local branch tip that is in it with one `git for-each-ref --merged` (`braid clean` asks it
 * for hundreds of branches), which says the same as `git merge-base --is-ancestor` for each. Never kept between runs.
 */
export function branchTipIn(root: string, head: string, tip: string): boolean {
  const key = `${root}\0${head}`;
  let listed = tipsIn.get(key);
  if (listed === undefined) {
    const r = git(root, ["for-each-ref", `--merged=${head}`, "--format=%(objectname)", "refs/heads/"]);
    listed = { tips: new Set(r.status === 0 ? r.stdout.split("\n").map((l) => l.trim()).filter((l) => l !== "") : []), whole: r.status === 0 };
    tipsIn.set(key, listed);
  }
  // The listing says no for a branch tip as `merge-base --is-ancestor` does; a failed listing asks alone.
  return listed.tips.has(tip) || (!listed.whole && inHead(root, head, tip));
}

/** Whether a strand's commit is already in its braid branch's tip, so the braid branch has its copy or a newer one. */
function inBraid(root: string, tip: string | undefined, commit: string): boolean {
  return tip !== undefined && inHead(root, tip, commit);
}

/**
 * The `git for-each-ref --merged` call that answers at once, for every ref matching `patterns`, whether its tip is
 * in `target`; null when the answer for every one of `commits` is already cached.
 */
function mergedArgs(target: string, commits: readonly string[], patterns: readonly string[]): string[] | null {
  return commits.every((c) => merged.has(`${c}:${target}`))
    ? null
    : ["for-each-ref", `--merged=${target}`, "--format=%(objectname)", ...patterns];
}

/**
 * Whether an ancestry answer goes to the file kept between runs: a yes always (a commit in another stays in it); a no only when
 * Git said so by exit 1 in a repository that is not shallow (a shallow clone says no for a commit its cut-off hides, and yes
 * after `--unshallow`), never a failed call (exit 128, no exit code).
 */
export function keepAnswer(root: string, yes: boolean, status: number | null): boolean {
  if (yes) {
    return true;
  }
  const dirs = gitDirsByFiles(root);
  return status === 1 && dirs !== null && !existsSync(join(dirs.common, "shallow"));
}

/** Caches the answer of `mergedArgs`: a commit it lists is in `target`, any other of `commits` is not. */
// A commit the listing leaves out is not in the target (each is the tip of a ref matching the patterns, as `mergedArgs` says), kept like exit 1 of `merge-base --is-ancestor`: not in a shallow clone, and only after the listing succeeded (a failed call returns above).
function noteMerged(root: string, target: string, commits: readonly string[], r: GitOut): void {
  if (r.status !== 0) {
    return; // inHead then asks one commit at a time
  }
  const listed = new Set(r.stdout.split("\n").filter((line) => line !== ""));
  for (const c of commits) {
    merged.set(`${c}:${target}`, listed.has(c), keepAnswer(root, listed.has(c), 1));
  }
}

/**
 * Whether each of `commits` is in `target`, with one `git for-each-ref --merged` instead of a `merge-base` per
 * commit; the answers go to the `inHead` cache. Each commit must be the tip of a ref matching `patterns`.
 */
function markMerged(root: string, target: string, commits: readonly string[], patterns: readonly string[]): void {
  const args = mergedArgs(target, commits, patterns);
  if (args !== null) {
    noteMerged(root, target, commits, git(root, args));
  }
}

async function markMergedAsync(root: string, target: string, commits: readonly string[], patterns: readonly string[]): Promise<void> {
  const args = mergedArgs(target, commits, patterns);
  if (args !== null) {
    noteMerged(root, target, commits, await gitAsync(root, args));
  }
}

/** What a read-only run keeps between runs (src/braids/kept.ts). */
function attachKept(root: string): void {
  merged.attach(root);
  trees.attach(root);
  blobs.attach(root);
}

/** Per braid with a braid branch: its number, that branch's tip and the tips of its strand branches among `refs`. */
function strandTips(refs: readonly BranchRef[], braidTips: ReadonlyMap<string, string>): [string, string, string[]][] {
  const out: [string, string, string[]][] = [];
  for (const [number, tip] of braidTips) {
    const commits = refs.filter((r) => r.letter !== null && r.number === number).map((r) => r.commit);
    if (commits.length > 0) {
      out.push([number, tip, commits]);
    }
  }
  return out;
}

/** Reads every `brief.md` in these commits' trees (only those under the folder `under`, when given) that isn't cached yet, through one `git cat-file --batch`. */
function prefetchBriefs(root: string, commits: readonly string[], under?: string): void {
  prefetchTreeListings(root, commits);
  const wanted = new Set<string>();
  for (const commit of new Set(commits)) {
    for (const [dir, list] of folders(root, commit)) {
      if (under !== undefined && dir !== under.slice(0, -1) && !dir.startsWith(under)) {
        continue;
      }
      for (const e of list) {
        if (!e.isDir && e.name === "brief.md" && !blobs.has(e.oid)) {
          wanted.add(e.oid);
        }
      }
    }
  }
  const ids = [...wanted];
  catBatchSync(root, ids).forEach((text, i) => {
    if (text !== null) {
      blobs.set(ids[i] ?? "", text);
    }
  });
}

/** Per braid number or strand id, the branch to read the brief from: one not gone on origin before a gone one, then the newest commit, a local branch on a tie. Its stored status is only the fallback of `statusOf` (src/braids/lifecycle.ts): the record and the PRs decide first. */
function winners(refs: readonly BranchRef[]): BranchRef[] {
  const best = new Map<string, BranchRef>();
  for (const ref of refs) {
    const key = ref.letter === null ? ref.number : `${ref.number}/${ref.letter}`;
    const other = best.get(key);
    const newer = other !== undefined && (ref.time > other.time || (ref.time === other.time && ref.local && !other.local));
    if (other === undefined || (ref.gone === other.gone ? newer : other.gone === true)) {
      best.set(key, ref);
    }
  }
  return [...best.values()];
}

function braidFolder(tree: Tree, number: string): string | null {
  const entry = tree.list("braids").find((e) => e.isDir && BRAID_FOLDER.exec(e.name)?.[1] === number);
  return entry === undefined ? null : `braids/${entry.name}`;
}

function strandFolder(tree: Tree, dir: string, letter: string): string | null {
  const entry = tree.list(dir).find((e) => e.isDir && STRAND_FOLDER.exec(e.name)?.[1] === letter);
  return entry === undefined ? null : `${dir}/${entry.name}`;
}

/** Whether `ref` belongs to a braid or strand whose working-tree folder was skipped (`skipped` holds the errors, whose file is `braids/<number>-<slug>[/<letter>-<slug>]/brief.md`). */
function unreadable(skipped: readonly FormatError[] | undefined, ref: BranchRef): boolean {
  return (skipped ?? []).some((e) => {
    const m = /^braids\/(\d{4})-[^/]+(?:\/([A-Z]{1,2})-[^/]+)?(?:\/|$)/.exec(e.file);
    return m !== null && m[1] === ref.number && (m[2] === undefined || m[2] === ref.letter);
  });
}

/** A failed load on a branch only means that branch's copy is not used. */
function attempt<T>(load: () => T): T | null {
  try {
    return load();
  } catch (error) {
    if (error instanceof FormatError) {
      return null;
    }
    throw error;
  }
}

interface Slot {
  item: Item;
  strands: Map<string, Strand>;
}

/**
 * The braids of the working tree with live copies from braid and strand branches: a strand's
 * brief comes from its strand branch, else from its braid's branch, else from the working tree;
 * a braid's own brief from its braid branch, else the working tree. Branches already in HEAD
 * are skipped, and so is a branch whose copy is missing or malformed. Braids and strands that
 * exist only on a branch are added. With `only`, just that braid number's branches are read. With `skipped`, a braid or
 * strand of the working tree that can't be read is left out and its error added to the list instead of stopping the load; with `keep` too
 * (the board), it stays as a stand-in item with `unreadable` set, and no branch copy replaces it. A local branch gone on origin
 * (`BranchRef.gone`, 0174/B) overrides nothing: its copy only adds a braid or strand that no other source has.
 */
export function loadLiveBraids(root: string, only?: string, working: Tree = fsTree(root), skipped?: FormatError[], keep = false): Braid[] {
  attachKept(root);
  const slots = new Map<string, Slot>();
  // Without a list (the commands about one item, 0153) the unreadable items stay as stand-ins, are warned about once, and, as with a list,
  // never get a branch copy. With `only`, the braid the command acts on must be readable.
  const own = skipped ?? [];
  for (const braid of loadTree(working, own, keep || skipped === undefined)) {
    slots.set(braid.number, { item: braid, strands: new Map(braid.strands.map((s) => [s.letter, s])) });
  }
  const head = primed !== null && primed.root === root && primed.only === only ? primed.head : headOf(root);
  // Only each item's newest copy is checked against HEAD: if it is merged, the older ones are too old.
  const all = braidBranches(root, only);
  const newest = winners(all);
  // The newest commit on any branch of each braid: what a stale Working braid is judged by (src/braids/stale.ts).
  const committed = new Map<string, number>();
  for (const r of all) {
    committed.set(r.number, Math.max(committed.get(r.number) ?? 0, r.time));
  }
  const braidTips = new Map(newest.filter((r) => r.letter === null).map((r) => [r.number, r.commit]));
  if (head !== null) {
    markMerged(root, head, newest.map((r) => r.commit), refPatterns(only));
  }
  const open = newest.filter((ref) => head === null || !inHead(root, head, ref.commit));
  for (const [number, tip, commits] of strandTips(open, braidTips)) {
    markMerged(root, tip, commits, strandPatterns(number));
  }
  prefetchBriefs(root, open.map((r) => r.commit));
  const refs = open
    // A merged strand branch stays on the remote and can be older than its braid branch's copy: that copy wins.
    .filter((ref) => ref.letter === null || !inBraid(root, braidTips.get(ref.number), ref.commit))
    // An item skipped as unreadable in the working tree (clean's path) is not added back from a branch copy: its worktrees and branches stay as they are.
    .filter((ref) => !unreadable(own, ref));
  const tree = (ref: BranchRef) => gitTree(root, { branch: ref.branch, commit: ref.commit });

  // Branches gone on origin come last and only fill gaps: `main` or another branch says more (0174/B).
  /** Strands only a gone braid branch gave: a gone strand branch's newer copy replaces them. */
  const fromGone = new Set<string>();
  for (const gone of [false, true]) {
    const pass = refs.filter((r) => (r.gone === true) === gone);
    for (const ref of pass.filter((r) => r.letter === null)) {
      const t = tree(ref);
      const dir = braidFolder(t, ref.number);
      const braid = dir === null ? null : attempt(() => loadBraid(t, dir, ref.number));
      if (braid === null) {
        continue;
      }
      const had = slots.get(ref.number);
      const slot = had ?? { item: braid, strands: new Map<string, Strand>() };
      if (!gone) {
        slot.item = braid;
      }
      for (const strand of braid.strands) {
        // A strand unreadable in the working tree keeps its stand-in, though its braid's branch has a copy of it.
        if (!unreadable(own, { ...ref, letter: strand.letter }) && !(gone && slot.strands.has(strand.letter))) {
          slot.strands.set(strand.letter, strand);
          if (gone) {
            fromGone.add(`${ref.number}/${strand.letter}`);
          }
        }
      }
      slots.set(ref.number, slot);
    }

    for (const ref of pass) {
      const letter = ref.letter;
      if (letter === null || (gone && slots.get(ref.number)?.strands.has(letter) === true && !fromGone.has(`${ref.number}/${letter}`))) {
        continue;
      }
      const t = tree(ref);
      const dir = braidFolder(t, ref.number);
      const sdir = dir === null ? null : strandFolder(t, dir, letter);
      const strand = sdir === null ? null : attempt(() => loadItem(t, sdir, `${ref.number}/${letter}`));
      if (dir === null || strand === null) {
        continue;
      }
      let slot = slots.get(ref.number);
      if (slot === undefined) {
        const item = attempt(() => loadItem(t, dir, ref.number));
        if (item === null) {
          continue;
        }
        slot = { item, strands: new Map() };
        slots.set(ref.number, slot);
      }
      slot.strands.set(letter, { ...strand, letter });
    }
  }

  if (skipped === undefined) {
    warnUnreadable(own, working.source);
    const target = only === undefined ? undefined : slots.get(only)?.item;
    if (target !== undefined) {
      assertReadable(target);
    }
  }
  return [...slots.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([number, slot]) => {
      const at = committed.get(number);
      return { ...slot.item, number, strands: [...slot.strands.values()].sort(byRunOrder), ...(at === undefined ? {} : { committed: at }) };
    });
}

function headOf(root: string): string | null {
  const byFiles = commitByFiles(root, "HEAD");
  if (byFiles !== null) {
    return byFiles;
  }
  const r = git(root, ["rev-parse", "--verify", "--quiet", "HEAD"]);
  return r.status === 0 ? r.stdout.trim() : null;
}

async function inHeadAsync(root: string, head: string, commit: string): Promise<boolean> {
  const key = `${commit}:${head}`;
  let value = merged.get(key);
  if (value === undefined) {
    const r = await gitAsync(root, ["merge-base", "--is-ancestor", commit, head]);
    value = r.status === 0;
    merged.set(key, value, keepAnswer(root, value, r.status));
  }
  return value;
}

/** Reads, without blocking, the trees of these commits and the briefs, reports and logs in them into the caches the synchronous loader reads. */
async function prefetchTrees(root: string, all: readonly string[]): Promise<void> {
  const commits = [...new Set(all)].filter((c) => !trees.has(c));
  await limited(commits, async (commit) => {
    const r = await gitAsync(root, treeArgs(commit));
    trees.set(commit, r.status === 0 ? parseTree(r.stdout) : new Map());
  });
  // The briefs, reports and logs are what the board reads; the same text in many commits has one id.
  const wanted = new Set<string>();
  for (const commit of new Set(all)) {
    for (const list of trees.get(commit)?.values() ?? []) {
      for (const e of list) {
        if (!e.isDir && (e.name === "brief.md" || e.name === "report.md" || LOG_FILE.test(e.name)) && !blobs.has(e.oid)) {
          wanted.add(e.oid);
        }
      }
    }
  }
  const ids = [...wanted];
  const texts = await catBatch(root, ids);
  ids.forEach((id, i) => {
    const text = texts[i];
    if (text !== null && text !== undefined) {
      blobs.set(id, text);
    }
  });
}

/**
 * Reads, without blocking and with one `git cat-file --batch` process, what `loadLiveBraids` will need: the
 * merge checks, the trees of the branches it reads and the briefs, reports and logs in them. It fills the caches the
 * synchronous loader reads, so that one then runs no `git` process per file.
 */
async function prefetchLive(root: string, only?: string): Promise<typeof primed> {
  attachKept(root);
  const listed = await gitAsync(root, refArgs(only));
  if (listed.status !== 0) {
    return null;
  }
  const headResult = await gitAsync(root, ["rev-parse", "--verify", "--quiet", "HEAD"]);
  const head = headResult.status === 0 ? headResult.stdout.trim() : null;
  const newest = winners(parseBranchRefs(listed.stdout, only));
  if (head !== null) {
    await markMergedAsync(root, head, newest.map((r) => r.commit), refPatterns(only));
    await limited(newest, (ref) => inHeadAsync(root, head, ref.commit).then(() => undefined));
  }
  const braidTips = new Map(newest.filter((r) => r.letter === null).map((r) => [r.number, r.commit]));
  const open = newest.filter((ref) => head === null || !merged.get(`${ref.commit}:${head}`));
  await limited(strandTips(open, braidTips), ([number, tip, commits]) => markMergedAsync(root, tip, commits, strandPatterns(number)));
  await limited(
    open.filter((ref) => ref.letter !== null && braidTips.has(ref.number)),
    (ref) => inHeadAsync(root, braidTips.get(ref.number) ?? "", ref.commit).then(() => undefined),
  );
  await prefetchTrees(root, open.map((r) => r.commit));
  return { root, only, refs: listed.stdout, head };
}

/** The last braids `loadLiveBraidsAsync` loaded per root, with what they were loaded from. */
const loaded = new Map<string, { readonly working: Tree; readonly key: string; readonly braids: readonly Braid[] }>();

/**
 * `loadLiveBraids` without blocking the process: the same braids, with the working tree read by `readWorkingTree`
 * (`tree`: a read already made) and Git read through one `git cat-file --batch`. When neither the working tree nor a
 * branch tip or HEAD changed since the last call, that call's braids are returned and nothing is loaded.
 */
export async function loadLiveBraidsAsync(root: string, only?: string, tree: Promise<Tree> = readWorkingTree(root), keep = false): Promise<Braid[]> {
  const working = await tree;
  const state = await prefetchLive(root, only);
  const slot = `${root}\0${only ?? ""}\0${keep}`;
  const key = state === null ? null : `${state.refs}\0${state.head ?? ""}`;
  const had = loaded.get(slot);
  if (had !== undefined && had.working === working && had.key === key) {
    return [...had.braids];
  }
  primed = state;
  try {
    const braids = loadLiveBraids(root, only, working, keep ? [] : undefined, keep);
    if (key !== null) {
      loaded.set(slot, { working, key, braids });
    }
    return [...braids];
  } finally {
    primed = null;
  }
}

const PLAN_PATTERNS = ["refs/heads/plan/", "refs/remotes/*/plan/*"];

/** Local and remote-tracking `plan/<slug>` branches (a planning branch's name holds no braid number). */
function planBranches(root: string): { branch: string; commit: string; time: number; local: boolean }[] {
  const r = git(root, planArgs);
  return r.status !== 0 ? [] : parsePlanRefs(r.stdout);
}

const planArgs = ["for-each-ref", "--format=%(refname)%00%(objectname)%00%(committerdate:unix)%00%(tree)", ...PLAN_PATTERNS];

function parsePlanRefs(stdout: string): { branch: string; commit: string; time: number; local: boolean }[] {
  const refs: { branch: string; commit: string; time: number; local: boolean }[] = [];
  for (const line of stdout.split("\n")) {
    const [ref = "", commit = "", time = "0", tree = ""] = line.split("\0");
    const local = ref.startsWith("refs/heads/");
    const remote = /^refs\/remotes\/([^/]+)\/(plan\/.+)$/.exec(ref);
    const name = local ? ref.slice("refs/heads/".length) : remote === null ? undefined : `${remote[1] ?? ""}/${remote[2] ?? ""}`;
    if (name !== undefined) {
      if (tree.length === EMPTY_TREE.length) {
        treeIds.set(commit, tree);
      }
      refs.push({ branch: name, commit, time: Number(time), local });
    }
  }
  // Newest first, a local branch on a tie: the first copy of a braid wins.
  return refs.sort((a, b) => b.time - a.time || Number(b.local) - Number(a.local));
}

/**
 * Every braid braid can see, in number order, Done ones too: what `loadLiveBraids` reads, plus
 * braids found only on a `plan/` branch not merged into HEAD. A `plan/` copy never overrides a
 * copy from the working tree or a braid branch. With `only`, just that braid number's branches
 * are read, and the `plan/` branches only when no other source has it.
 */
export function loadKnownBraids(root: string, only?: string): Braid[] {
  attachKept(root);
  const braids = loadLiveBraids(root, only);
  const known = new Set(braids.map((b) => b.number));
  if (only !== undefined && known.has(only)) {
    return braids;
  }
  const head = primed !== null && primed.root === root ? primed.head : headOf(root);
  const plans = planBranches(root);
  if (head !== null) {
    markMerged(root, head, plans.map((r) => r.commit), PLAN_PATTERNS);
  }
  const unmerged = plans.filter((ref) => head === null || !inHead(root, head, ref.commit));
  prefetchBriefs(root, unmerged.map((r) => r.commit));
  for (const ref of unmerged) {
    const t = gitTree(root, { branch: ref.branch, commit: ref.commit });
    for (const entry of t.list("braids")) {
      const number = entry.isDir ? BRAID_FOLDER.exec(entry.name)?.[1] : undefined;
      if (number === undefined || known.has(number) || (only !== undefined && number !== only)) {
        continue;
      }
      const braid = attempt(() => loadBraid(t, `braids/${entry.name}`, number));
      if (braid !== null) {
        known.add(number);
        braids.push(braid);
      }
    }
  }
  return braids.sort((a, b) => (a.number < b.number ? -1 : a.number > b.number ? 1 : 0));
}

/**
 * Braid `number` as each open plan has it, newest first: the `plan/` branches whose own commits change its brief and that neither HEAD
 * nor the braid's branch has yet. While a planning PR is open, the braid branch still holds the Outline, and `loadKnownBraids` reads that.
 */
export function openPlanCopies(root: string, number: string, main: string): Braid[] {
  const base = [`origin/${main}`, main].find((ref) => verifiedCommit(root, ref) !== null);
  if (base === undefined) {
    return [];
  }
  const head = headOf(root);
  const braidRefs = [`refs/heads/braid/${number}-*`, `refs/remotes/*/braid/${number}-*`];
  return planBranches(root).flatMap((plan) => {
    // Exit 1: the plan's own commits change the brief (a plan of another braid, or one `main` has, changes nothing here).
    const open =
      git(root, ["diff", "--quiet", `${base}...${plan.commit}`, "--", `:(glob)braids/${number}-*/brief.md`]).status === 1 &&
      (head === null || !inHead(root, head, plan.commit)) &&
      git(root, ["for-each-ref", "--count=1", "--contains", plan.commit, ...braidRefs]).stdout.trim() === "";
    const braid = open ? braidAt(root, plan.branch, number, plan.commit) : null;
    return braid === null ? [] : [braid];
  });
}

/** The commit `ref` names, or null when there is none: from the ref's file when that says, else `git rev-parse` (0152/I). */
export function verifiedCommit(root: string, ref: string): string | null {
  const byFiles = ref.startsWith("origin/") || ref.startsWith("refs/remotes/") ? commitByFiles(root, ref) : null;
  if (byFiles !== null) {
    return byFiles;
  }
  const r = git(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  return r.status === 0 ? r.stdout.trim() : null;
}

/** Braid `number` as a ref (`origin/main`) has it, or null when the ref or the braid isn't there. */
export function braidAt(root: string, ref: string, number: string, known?: string): Braid | null {
  const commit = known ?? verifiedCommit(root, ref);
  if (commit === null) {
    return null;
  }
  const t = gitTree(root, { branch: ref, commit });
  const dir = braidFolder(t, number);
  if (dir !== null) {
    prefetchBriefs(root, [commit], `${dir}/`);
  }
  return dir === null ? null : attempt(() => loadBraid(t, dir, number));
}

/** `braidAt` without blocking the process: the tree and the files it reads are fetched first, then the synchronous reader runs on the caches. */
export async function braidAtAsync(root: string, ref: string, number: string): Promise<Braid | null> {
  const r = await gitAsync(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  if (r.status !== 0) {
    return null;
  }
  await prefetchTrees(root, [r.stdout.trim()]);
  const t = gitTree(root, { branch: ref, commit: r.stdout.trim() });
  const dir = braidFolder(t, number);
  return dir === null ? null : attempt(() => loadBraid(t, dir, number));
}

/** Every braid whose status is not Done or Dropped, wherever it lives (`loadKnownBraids`); `status` reads each braid (default: its stored status). */
export function loadOpenBraids(root: string, status: (braids: readonly Braid[]) => Braid[] = (b) => [...b]): Braid[] {
  return status(loadKnownBraids(root)).filter((b) => !finished(b.brief.status));
}
