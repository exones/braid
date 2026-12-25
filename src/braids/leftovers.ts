// Orphan folders (0088/G): folders in a repository's worktree folders that `git worktree list` no longer lists, such as a checkout whose admin
// folder (`.git/worktrees/<name>`) was pruned while its files stayed, often because Windows still held one of them. A folder goes only when braid
// can show it holds no work: it is empty, or it is linked to this repository's gone admin folder, every file that isn't ignored matches the tree
// of a commit on `origin`, and no repository in an ignored folder holds work (0088/Q). Anything else is kept and named. Keep over remove: a false keep costs a later run, a false removal costs work.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { GIT_MAX_BUFFER, gitSync } from "./gitio.js";
import { BUSY, PROBE, UNOPENED, ignoredRepository, nameless, newLink, notePublic, publicWhy } from "./remove-worktree.js";
import { normPath as norm } from "./worktrees.js";

/** A folder braid looks in: every subfolder of it (`all`, the braid worktree folder) or only its `t3-*` ones (a folder T3 makes checkouts in). */
export interface Home {
  readonly dir: string;
  readonly all: boolean;
}

/** What a candidate folder is. */
export type OrphanKind =
  /** Holds no file: nothing, or only empty folders. */
  | "empty"
  /** Its `.git` file links to this repository's admin folder, which is gone or now another checkout's. */
  | "linked"
  /** A `<name>.braid-probe` that clean's in-use check couldn't rename back, of no worktree git lists (0088/S): never removed. */
  | "probe"
  /** It holds a `.git` folder: a repository of its own. */
  | "repository"
  /** It has no `.git` link, or one that can't be read: braid can't tell whose it is. */
  | "unlinked";

export interface Orphan {
  readonly path: string;
  readonly kind: OrphanKind;
}

/** The repository's common git dir (`.git` of the main checkout), absolute; null when git can't say. */
export function commonDir(root: string): string | null {
  const r = gitSync(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const dir = r.status === 0 ? r.stdout.trim() : "";
  return dir === "" ? null : dir;
}

/** The `gitdir:` a `.git` file names, absolute; null when it isn't a file or names none. */
function linkOf(folder: string): string | null {
  try {
    const dot = join(folder, ".git");
    if (!statSync(dot).isFile()) {
      return null;
    }
    const named = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(dot, "utf8"))?.[1];
    return named === undefined ? null : isAbsolute(named) ? named : resolve(folder, named);
  } catch {
    return null;
  }
}

/**
 * The orphan candidates of the repository whose common git dir is `common`: the subfolders of `homes` (only `t3-*` ones where `all` is false) that
 * aren't `listed` worktrees, hold none, and aren't a live checkout of this repository after all. A folder linked to another repository's admin
 * folder is not this project's and is left out; so is the `<name>.braid-probe` of a listed worktree (clean renames it back).
 */
export function orphanCandidates(homes: readonly Home[], listed: readonly string[], common: string): Orphan[] {
  const known = new Set(listed.map(norm));
  const admins = norm(join(common, "worktrees"));
  const out: Orphan[] = [];
  const seen = new Set<string>();
  for (const home of homes) {
    let entries;
    try {
      entries = readdirSync(home.dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (!e.isDirectory() || (!home.all && !e.name.startsWith("t3-"))) {
        continue;
      }
      const path = join(home.dir, e.name);
      const p = norm(path);
      const probe = e.name.endsWith(PROBE);
      if (probe && known.has(norm(path.slice(0, -PROBE.length)))) {
        continue;
      }
      if (seen.has(p) || known.has(p) || [...known].some((k) => k.startsWith(`${p}/`))) {
        continue;
      }
      seen.add(p);
      const kind = kindOf(path, admins);
      if (kind !== null) {
        out.push({ path, kind: probe ? "probe" : kind });
      }
    }
  }
  return out;
}

/** The kind of a folder git doesn't list, or null when it isn't this repository's orphan (another repository's, or a live checkout git lists by another spelling). */
function kindOf(path: string, admins: string): OrphanKind | null {
  let names: string[];
  try {
    names = readdirSync(path);
  } catch {
    return "unlinked";
  }
  if (names.length === 0 || !holdsFile(path)) {
    return "empty";
  }
  const dot = join(path, ".git");
  try {
    if (statSync(dot).isDirectory()) {
      return "repository";
    }
  } catch {
    return "unlinked";
  }
  const link = linkOf(path);
  if (link === null) {
    return "unlinked";
  }
  if (norm(dirname(link)) !== admins) {
    return null;
  }
  // The admin folder is still there and links back here: a live worktree of this repository (git lists it, by another spelling of the path).
  // Or to a folder beside this one that isn't there: this is that worktree, moved by hand, and the run says `git worktree repair` (0088/U).
  try {
    const back = readFileSync(join(link, "gitdir"), "utf8").trim();
    const named = dirname(isAbsolute(back) ? back : resolve(link, back));
    if (norm(named) === norm(path) || (!existsSync(named) && norm(dirname(named)) === norm(dirname(path)))) {
      return null;
    }
  } catch {
    // gone: the orphan this looks for
  }
  return "linked";
}

/** Whether a file (or a link, or anything else that isn't a folder) is anywhere under `dir`; an unreadable folder counts as one. Stops at the first. */
function holdsFile(dir: string): boolean {
  const stack = [dir];
  while (stack.length > 0) {
    let entries;
    try {
      entries = readdirSync(stack.pop() as string, { withFileTypes: true });
    } catch {
      return true;
    }
    for (const e of entries) {
      if (!e.isDirectory()) {
        return true;
      }
      stack.push(join(e.parentPath, e.name));
    }
  }
  return false;
}

/** The trees of the commits on `origin`'s remote-tracking refs, read once per run. */
export function originTrees(root: string): Set<string> {
  const r = gitSync(root, ["log", "--remotes=origin", "--format=%T"], { maxBuffer: GIT_MAX_BUFFER });
  return new Set(r.status === 0 ? r.stdout.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== "") : []);
}

/**
 * The tree of the files of `folder` that aren't ignored, by this repository's rules (its config, `info/exclude` and the folder's `.gitignore` files),
 * leaving out the root `temp/` (the gate's scratch, as `removeWorktree` does). Hashed through a temporary index and object folder: the repository
 * gets no write, and its objects are read through an alternate. Null, with the reason, when git can't hash it.
 */
export function folderTree(common: string, folder: string): { readonly tree: string } | { readonly why: string } {
  const tmp = mkdtempSync(join(tmpdir(), "braid-orphan-"));
  try {
    const objects = join(tmp, "objects");
    mkdirSync(objects);
    const env = {
      GIT_DIR: common,
      GIT_WORK_TREE: folder,
      GIT_INDEX_FILE: join(tmp, "index"),
      GIT_OBJECT_DIRECTORY: objects,
      GIT_ALTERNATE_OBJECT_DIRECTORIES: join(common, "objects"),
      // Git's own English words: the warning below is matched.
      LC_ALL: "C",
    };
    for (const args of [["add", "-A"], ["rm", "-r", "-q", "--cached", "--ignore-unmatch", "--", "temp"]]) {
      const r = gitSync(folder, args, { env, maxBuffer: GIT_MAX_BUFFER });
      // A folder `add` can't open is only a warning, and its files are left out of the tree: that tree would say nothing about them.
      if (UNOPENED.test(r.stderr ?? "")) {
        return { why: "git could not open a folder in it, so its files can't be checked" };
      }
      if (r.status !== 0) {
        return { why: `git can't hash its files (${(r.error?.message ?? r.stderr ?? "").trim().split(/\r?\n/)[0] || `exit ${r.status}`})` };
      }
    }
    // `add` records a submodule (or any nested repository) as one pointer and never reads its files: work in it would not show in the tree.
    const staged = gitSync(folder, ["ls-files", "-s"], { env, maxBuffer: GIT_MAX_BUFFER });
    if (staged.status !== 0) {
      return { why: `git can't read its files (${(staged.stderr ?? "").trim().split(/\r?\n/)[0] || `exit ${staged.status}`})` };
    }
    const nested = /^160000 \S+ \d+\t(.+)$/m.exec(staged.stdout)?.[1];
    if (nested !== undefined) {
      return { why: `it holds a submodule or nested repository (${nested}), whose files braid can't check without its git folder` };
    }
    // Nor does `add` see a new folder that holds only a link to nothing or to an empty folder (0088/P).
    const fresh = gitSync(folder, ["ls-files", "-z", "--others", "--directory", "--exclude-standard"], { env, maxBuffer: GIT_MAX_BUFFER });
    if (fresh.status !== 0 || newLink(folder, fresh.stdout.split("\0"), (args, input) => gitSync(folder, args, { env, input, maxBuffer: GIT_MAX_BUFFER }), true) !== null) {
      return { why: "it holds a new folder with a link in it, or one git can't list" };
    }
    const w = gitSync(folder, ["write-tree"], { env });
    const tree = w.status === 0 ? w.stdout.trim() : "";
    return tree === "" ? { why: `git can't hash its files (${(w.stderr ?? "").trim().split(/\r?\n/)[0] || `exit ${w.status}`})` } : { tree };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Why a repository in an ignored folder of the orphan `folder` keeps it, or null (0088/Q). Without an index git names every ignored folder. */
function ignoredWork(common: string, folder: string): string | null {
  const tmp = mkdtempSync(join(tmpdir(), "braid-orphan-"));
  try {
    const env = { GIT_DIR: common, GIT_WORK_TREE: folder, GIT_INDEX_FILE: join(tmp, "index"), LC_ALL: "C" };
    const r = gitSync(folder, ["ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--directory"], { env, maxBuffer: GIT_MAX_BUFFER });
    if (r.status !== 0 || UNOPENED.test(r.stderr ?? "")) {
      return nameless("git can't list its ignored folders");
    }
    // A folder is listed with the ones in it: the outer one is enough.
    const tops: string[] = [];
    for (const p of r.stdout.split("\0").filter((e) => e.endsWith("/")).sort()) {
      if (!tops.some((t) => p.startsWith(t))) {
        tops.push(p);
      }
    }
    return ignoredRepository(folder, [{ dir: folder, name: "", folders: tops.map((p) => p.slice(0, -1)), tracked: [], scratch: true }]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** An empty orphan goes only once its folders are this old: T3 or git may have just made it and be about to fill it. */
export const EMPTY_MIN_AGE_MS = 10 * 60_000;

/** The newest change time (mtime: a new folder has a new one) of `dir` and the folders under it; now when one can't be read. */
function newestChange(dir: string): number {
  let newest = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const d = stack.pop() as string;
    try {
      const st = statSync(d);
      newest = Math.max(newest, st.mtimeMs);
      for (const e of readdirSync(d, { withFileTypes: true })) {
        if (e.isDirectory()) {
          stack.push(join(d, e.name));
        }
      }
    } catch {
      return Date.now();
    }
  }
  return newest;
}

/** Why an orphan stays because it may come back by itself (an empty one changed lately): not a question for the user. Null otherwise. */
export function orphanTooNew(o: Orphan, now: number = Date.now()): string | null {
  return o.kind === "empty" && now - newestChange(o.path) < EMPTY_MIN_AGE_MS ? `${BUSY}: empty, but changed in the last ${EMPTY_MIN_AGE_MS / 60_000} minutes (T3 or git may be making it)` : null;
}

/**
 * Why an orphan stays, or null when it holds no work: empty, or linked here with every file on a commit of `origin` (ignored files are not work,
 * as for a worktree), no submodule or nested repository in it, and none with work in an ignored folder.
 */
export function orphanKept(common: string, o: Orphan, trees: () => ReadonlySet<string>): string | null {
  switch (o.kind) {
    case "empty":
      return null;
    case "probe":
      return nameless("not a worktree git lists; braid clean renamed it while it checked whether it is in use, and couldn't rename it back");
    case "repository":
      return nameless("not a worktree git lists, and it holds a repository of its own (a .git folder)");
    case "unlinked":
      return nameless("not a worktree git lists, and it has no .git link, so braid can't tell what it holds");
    case "linked": {
      const t = folderTree(common, o.path);
      if ("why" in t) {
        return notePublic(`not a worktree git lists, and ${t.why}`, "not a worktree git lists, and its files can't be checked");
      }
      if (!trees().has(t.tree)) {
        return nameless("not a worktree git lists, and its files match no commit on origin");
      }
      const work = ignoredWork(common, o.path);
      return work === null ? null : notePublic(`not a worktree git lists, and ${work}`, `not a worktree git lists, and ${publicWhy(work)}`);
    }
  }
}

/** Removes an orphan folder; null when it is gone, else why it stays (`busy, retry later`, as a held worktree's). */
export function removeOrphan(path: string): string | null {
  try {
    rmSync(path, { recursive: true, force: true, maxRetries: 2, retryDelay: 500 });
  } catch (error) {
    return `${BUSY} (${error instanceof Error ? error.message.split(/\r?\n/)[0] : String(error)})`;
  }
  return existsSync(path) ? `${BUSY} (its folder is still there)` : null;
}

