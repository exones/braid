// Removing one worktree of this repository without losing work, also when it has checked-out submodules
// (`git worktree remove` refuses those without `--force`). The checks come first; nothing is deleted before they passed. braid deletes the folder
// itself (`delete-folder.ts`, 0097/G), with its submodules (0088/I); one with a lock is left to `git worktree remove --force`.
import { copyFileSync, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { GIT_MAX_BUFFER, gitLateMark, gitSync, type GitSyncOptions } from "./gitio.js";
import type { DeleteJob } from "./delete-folder.js";
import { normPath as norm } from "./worktrees.js";

interface Out {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  /** The spawn error's message (such as ENOBUFS), when the process couldn't run or finish. */
  readonly error?: string;
  readonly signal?: string | null;
}

function git(cwd: string, args: readonly string[], options: Pick<GitSyncOptions, "input" | "env" | "timeout"> = {}): Out {
  // Output grows with the repository (`ls-files --stage` passes 1 MB, Node's default, in a large one): the 256 MB the other readers use.
  // `status` in git's own English words, so that its warning below is found whatever the user's language is.
  const r = gitSync(cwd, args, { maxBuffer: GIT_MAX_BUFFER, ...options, ...(args[0] === "status" ? { env: { ...options.env, LC_ALL: "C" } } : {}) });
  const base = { status: r.error === undefined ? r.status : null, signal: r.signal, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
  // `status` succeeds and only warns about a folder it can't open, and lists no file in it: that answer is no answer.
  if (args[0] === "status" && UNOPENED.test(base.stderr)) {
    return { ...base, status: 1, stderr: "git could not open a folder in it, so new files there would not show" };
  }
  return r.error === undefined ? base : { ...base, error: r.error.message };
}

/** Makes `git worktree remove` fail for a path, for tests. */
let fault: ((path: string) => boolean | string) | undefined;

/** Sets or clears the test hook that makes the removal fail. */
export function failRemovalForTest(hook: ((path: string) => boolean | string) | undefined): void {
  fault = hook;
}

/** What a test adds to the stderr of the half-deleted folder's `git status`. */
let statusWarning = "";

/** Sets or clears (`""`) a warning git would give while it reads a half-deleted folder, for tests. */
export function warnStatusForTest(text: string): void {
  statusWarning = text;
}

/** Why a git call failed, as one short line: the spawn error's message first, else git's first line of stderr; never stdout. */
export function failureReason(r: { readonly stderr: string; readonly error?: string; readonly status?: number | null; readonly signal?: string | null }): string {
  // Exit 0 is no failure: a caller that reaches here with it (git said nothing and succeeded, but the check failed) gets "no message", not "exit 0".
  const code = r.status === 0 || r.status === undefined || r.status === null ? "no message from git" : `exit ${r.status}`;
  const line = ((r.error ?? "") || r.stderr).trim().split(/\r?\n/)[0] || (r.signal ? `signal ${r.signal}` : code);
  return line.length > 200 ? `${line.slice(0, 199)}…` : line;
}

const first = failureReason;

/** Whether something that isn't a folder is at `path`, a link included, whatever it points to; also when it can't be looked at. */
function isFile(path: string): boolean {
  try {
    return !lstatSync(path).isDirectory();
  } catch (error) {
    // Only these two say that nothing is there.
    return !["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "");
  }
}

/** Whether anything is at `path`, a link to nothing included; also when it can't be looked at. */
function present(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch (error) {
    return !["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "");
  }
}

/** What may be published of each reason: the cleanup request is on a public branch. */
const publicReasons = new Map<string, string>();

/** Published for a reason nobody gave a public text: it may name a file, a folder, a branch, a tag or a lock's words. */
const PRIVATE_REASON = "braid can't remove it (run `braid clean` for the reason)";

/** What may be published of `why`: only what `notePublic` or `nameless` said of it, so a new reason is private until somebody does (0097/B). */
export const publicWhy = (why: string): string => publicReasons.get(why) ?? PRIVATE_REASON;

/** Registers what may be published of `why`; a check done in a worker thread hands it on. */
export function notePublic(why: string, published: string): string {
  publicReasons.set(why, published);
  return why;
}

/** A reason that names nothing: published as it is. */
export const nameless = (why: string): string => notePublic(why, why);

/**
 * The first link in the new folders of the checkout at `dir` that git doesn't ignore, by its path in `dir`; null when there is none (0088/P). `git status`
 * lists no folder without a file, and takes a Windows junction for a folder: one to nothing or to an empty folder doesn't show. `listed` is
 * `git ls-files --others --directory`, which names those folders (ending in `/`) without going into them; only they are walked, never through a link nor into an
 * ignored folder. What can't be looked at counts as a link. `ask` runs git on the checkout; `scratch`: the root `temp/` is disposable.
 */
export function newLink(dir: string, listed: readonly string[], ask: (args: readonly string[], input: string) => { readonly status: number | null; readonly stdout: string }, scratch: boolean): string | null {
  let level = listed.filter((p) => p.endsWith("/") && !(scratch && p.startsWith("temp/") && !isFile(join(dir, "temp")))).map((p) => p.slice(0, -1));
  while (level.length > 0) {
    const inside: string[] = [];
    for (const p of level) {
      try {
        if (lstatSync(join(dir, p)).isSymbolicLink()) {
          return p;
        }
        inside.push(...readdirSync(join(dir, p), { withFileTypes: true }).filter((e) => e.isSymbolicLink() || e.isDirectory()).map((e) => `${p}/${e.name}`));
      } catch {
        return p;
      }
    }
    if (inside.length === 0) {
      return null;
    }
    // Exit 1: none of them is ignored.
    const r = ask(["check-ignore", "-z", "--stdin"], `${inside.join("\0")}\0`);
    if (r.status !== 0 && r.status !== 1) {
      return inside[0] as string;
    }
    const ignored = new Set(r.stdout.split("\0"));
    level = inside.filter((p) => !ignored.has(p));
  }
  return null;
}

/** What the reasons call a repository inside the folder: by its name in the terminal; `published` names nothing. */
interface Kind {
  readonly named: (name: string) => string;
  readonly published: string;
}
const SUBMODULE: Kind = { named: (name) => `submodule ${name}`, published: "a submodule of it" };
const IGNORED: Kind = { named: (name) => `the repository ${name} in an ignored folder`, published: "a repository in an ignored folder of it" };

/** What of one checkout is still to be looked through for repositories (`ignoredRepository`); `name` is the checkout's in the reasons, `""` for the outermost. */
interface Unread {
  readonly dir: string;
  readonly name: string;
  /** Its ignored folders: walked. */
  readonly folders: readonly string[];
  /** Its tracked files. Git names an ignored folder with one in it by its other files, or not at all: each folder above them is looked at for a `.git`, not walked. */
  readonly tracked: readonly string[];
  /** The root `temp/` is disposable (D0154.1): not looked into. */
  readonly scratch: boolean;
}

/** Every folder that holds one of these files, at any depth. */
function foldersOf(files: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const f of files) {
    for (let i = f.lastIndexOf("/"); i > 0 && !out.has(f.slice(0, i)); i = f.lastIndexOf("/", i - 1)) {
      out.add(f.slice(0, i));
    }
  }
  return out;
}

/** The ignored folders a NUL-separated `git status --ignored=matching` names: each by its top, nothing inside it. */
const ignoredIn = (porcelainZ: string): string[] => porcelainZ.split("\0").filter((e) => e.startsWith("!! ") && e.endsWith("/")).map((e) => e.slice(3, -1));
const notIgnored = (e: string): boolean => !e.startsWith("!! ");

/**
 * Why a repository inside the folder `outer` that git says nothing of keeps it, or null (0088/Q): git deletes ignored folders whole, a clone in them too. Each ignored
 * folder is searched for a `.git`, never through a link nor in a `node_modules`; a repository found is judged as a submodule is, what git ignores in it
 * after it. A folder that can't be opened keeps it too. This walks the disk (about 0.15 ms a folder), so it comes after every other check.
 */
export function ignoredRepository(outer: string, unread: readonly Unread[]): string | null {
  const queue = [...unread];
  const judged = new Set<string>();
  const judge = (at: string, name: string): string | null => {
    if (judged.has(at)) {
      return null;
    }
    judged.add(at);
    return repositoryUnsafe(at, name, { outer, later: queue });
  };
  for (const { dir, name, folders, tracked, scratch } of queue) {
    const looked = (p: string): boolean => !(scratch && (p === "temp" || p.startsWith("temp/")));
    for (const p of [...foldersOf(tracked)].filter(looked)) {
      const why = existsSync(join(dir, p, ".git")) ? judge(join(dir, p), name === "" ? p : `${name}/${p}`) : null;
      if (why !== null) {
        return why;
      }
    }
    const stack = folders.filter((p) => looked(p) && !p.split("/").includes("node_modules"));
    while (stack.length > 0) {
      const p = stack.pop() as string;
      const at = join(dir, p);
      const shown = name === "" ? p : `${name}/${p}`;
      let entries;
      try {
        // A link, also a Windows junction, is no folder here.
        if (!lstatSync(at).isDirectory()) {
          continue;
        }
        entries = readdirSync(at, { withFileTypes: true });
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code ?? "";
        if (code === "ENOENT") {
          continue;
        }
        return notePublic(`its ignored folder ${shown} can't be read (${code})`, "an ignored folder of it can't be read");
      }
      if (entries.some((e) => e.name.toLowerCase() === ".git")) {
        const why = judge(at, shown);
        if (why !== null) {
          return why;
        }
        continue;
      }
      // Taken from the end: the same first find on every system.
      for (const e of entries.sort((a, b) => (a.name < b.name ? 1 : -1))) {
        if (e.isDirectory() && e.name !== "node_modules") {
          stack.push(`${p}/${e.name}`);
        }
      }
    }
  }
  return null;
}

/** `submoduleUnsafe` for a repository found in an ignored folder. With a broken `.git`, git run there would answer for the checkout around it. */
function repositoryUnsafe(dir: string, name: string, within: Within): string | null {
  const top = git(dir, ["rev-parse", "--show-toplevel"]);
  if (top.status !== 0 || norm(top.stdout.trim()) !== norm(dir)) {
    return notePublic(`${IGNORED.named(name)} can't be read (${top.status === 0 ? "git there answers for another checkout" : first(top)})`, `${IGNORED.published} can't be read`);
  }
  return submoduleUnsafe(dir, name, within, IGNORED);
}

/** The folder to be removed, and where the checks of what is in it add what is left to look through. */
interface Within {
  readonly outer: string;
  readonly later: Unread[];
}

/** What one listing of a checkout gives: its initialised submodules, its tracked files, and the new files and folders git names (`newLink`). */
interface Listed {
  readonly subs: readonly string[];
  readonly tracked: readonly string[];
  readonly fresh: readonly string[];
}

/**
 * The gitlinks of the checkout at `dir`, as paths relative to `dir`, whose folder holds a `.git` (initialised submodules), and what is new in it; or the
 * reason to keep it: a submodule folder without `.git` that holds files, which `git status` doesn't report and `--force` would delete.
 */
function submodules(dir: string, name = "", kind: Kind = SUBMODULE): Listed | { readonly why: string } {
  // One process for the index and the new folders: a checkout can have many submodules.
  const r = git(dir, ["ls-files", "-z", "--stage", "-v", "--cached", "--others", "--directory", "--exclude-standard"]);
  if (r.status !== 0) {
    return { why: name === "" ? notePublic(`its worktree can't be read (${first(r)})`, "its worktree can't be read") : notePublic(`${kind.named(name)} can't be read (${first(r)})`, `${kind.published} can't be read`) };
  }
  const all = r.stdout.split("\0");
  // `? ` is what isn't in the index.
  const entries = all.filter((e) => !e.startsWith("? "));
  // `-v` writes a lower-case tag for assume-unchanged (which `core.ignoreStat` sets) and `S` for skip-worktree: `status` doesn't look at such a
  // file. A sparse checkout's `S` entries aren't on disk, so only one that is there may hide work.
  if (entries.some((e) => /^[a-z] /.test(e) || (e.startsWith("S ") && isFile(join(dir, e.slice(e.indexOf("\t") + 1)))))) {
    const hides = "has files git is told not to check for changes (assume-unchanged or skip-worktree)";
    return { why: name === "" ? nameless(`its worktree ${hides}`) : notePublic(`${kind.named(name)} ${hides}`, `${kind.published} ${hides}`) };
  }
  const links = entries
    .filter((e) => /^\S 160000 /.test(e))
    .map((e) => e.slice(e.indexOf("\t") + 1));
  for (const p of links) {
    const folder = join(dir, p);
    if (!existsSync(join(folder, ".git")) && existsSync(folder) && readdirSync(folder).length > 0) {
      return { why: notePublic(`submodule folder ${name === "" ? p : `${name}/${p}`} is not initialised but holds files`, "a submodule folder of it is not initialised but holds files") };
    }
  }
  return { subs: links.filter((p) => existsSync(join(dir, p, ".git"))), tracked: entries.map((e) => e.slice(e.indexOf("\t") + 1)), fresh: all.filter((e) => e.startsWith("? ")).map((e) => e.slice(2)) };
}

/** The git dir of the checkout at `dir`, by its files; null when they don't tell. */
function gitDirOf(dir: string): string | null {
  try {
    const dot = join(dir, ".git");
    if (statSync(dot).isDirectory()) {
      return dot;
    }
    const named = /^gitdir:\s*(.+)$/m.exec(readFileSync(dot, "utf8"))?.[1]?.trim();
    return named === undefined ? null : resolve(dir, named);
  } catch {
    return null;
  }
}

/**
 * What a checkout with this git dir "has" when git is in the middle of something there (0088/S), or null: an operation that isn't finished, or changes git
 * holds aside for one (an autostash). `git status` may show neither, and only files in this git dir name them. ORIG_HEAD, FETCH_HEAD and AUTO_MERGE
 * stay after a finished operation and mean nothing.
 */
function unfinished(gitDir: string | null): string | null {
  if (gitDir === null || !existsSync(join(gitDir, "HEAD"))) {
    return "a git folder that can't be read";
  }
  const at = (...names: string[]): boolean => names.some((n) => present(join(gitDir, n)));
  const operation = at("rebase-apply/applying") ? "an am"
    : at("rebase-merge", "rebase-apply") ? "a rebase"
    : at("MERGE_HEAD") ? "a merge"
    : at("CHERRY_PICK_HEAD") ? "a cherry-pick"
    : at("REVERT_HEAD") ? "a revert"
    : at("sequencer") ? "a cherry-pick or revert"
    : at("BISECT_LOG", "BISECT_START") ? "a bisect" : null;
  const aside = at("rebase-merge/autostash", "rebase-apply/autostash", "MERGE_AUTOSTASH") ? "changes git holds aside (an autostash)" : null;
  return operation === null ? aside : `${operation} that isn't finished${aside === null ? "" : `, with ${aside}`}`;
}

/**
 * Whether the files of a submodule's git dir show it has no stash, so no `git` process needs to be asked (0159/H): a plain git dir with refs in
 * files, no `refs/stash` in it or in `packed-refs`. Anything else (a reftable, a linked git dir, an unreadable file) is false: ask git.
 */
function stashAbsent(gitDir: string | null): boolean {
  try {
    if (gitDir === null || !existsSync(join(gitDir, "HEAD")) || existsSync(join(gitDir, "commondir")) || existsSync(join(gitDir, "reftable")) || existsSync(join(gitDir, "refs", "stash"))) {
      return false;
    }
    const packed = join(gitDir, "packed-refs");
    return !existsSync(packed) || !/ refs\/stash\r?$/m.test(readFileSync(packed, "utf8"));
  } catch {
    return false;
  }
}

/**
 * A worktree of the repository at `dir` that is there or locked (its drive may be away), outside `outer`, when the git dir it needs goes with `outer` (0088/Q): its index and its own commits are in that git
 * dir. Null when there is none; one inside `outer` is judged where it lies. A submodule's git dir always goes. By files, unless they show worktrees.
 */
function usedOutside(dir: string, outer: string, kind: Kind): string | null {
  const gitDir = gitDirOf(dir);
  if (gitDir !== null && !existsSync(join(gitDir, "commondir")) && !existsSync(join(gitDir, "worktrees"))) {
    return null;
  }
  const common = commonDirOf(dir);
  if (common === "") {
    return "or git can't say so";
  }
  return kind === SUBMODULE || inside(common, outer) ? worktreeOutside(common, outer) : null;
}

const inside = (p: string, outer: string): boolean => norm(p).startsWith(`${norm(outer)}/`);

/** The first worktree of the repository with this common git dir that is there or locked, and not in `outer`. */
const worktreeOutside = (common: string, outer: string): string | null =>
  worktreeRecords(common).find((r) => (existsSync(r.folder) || existsSync(join(r.record, "locked"))) && !inside(r.folder, outer))?.folder ?? null;

/**
 * The reason to keep the submodule at `dir` (shown as `name`) and those inside it, or null when nothing in them would be lost, but for what git ignores in them,
 * which is added to `within.later`.
 */
function submoduleUnsafe(dir: string, name: string, within: Within, kind: Kind = SUBMODULE): string | null {
  const nested = submodules(dir, name, kind);
  if ("why" in nested) {
    return nested.why;
  }
  // Inner submodules first, so the line names the innermost one with the work.
  for (const p of nested.subs) {
    const why = submoduleUnsafe(join(dir, p), `${name}/${p}`, within);
    if (why !== null) {
      return why;
    }
  }
  /** The reason with the submodule's name (and more) for the terminal, and without any for the public request. */
  const kept = (rest: string, published = rest): string => notePublic(`${kind.named(name)} ${rest}`, `${kind.published} ${published}`);
  const open = unfinished(gitDirOf(dir));
  if (open !== null) {
    return kept(`has ${open}`);
  }
  // `--null` is `-z`.
  const status = git(dir, ["status", "--porcelain", "--null", "--untracked-files=all", "--ignored=matching", "--ignore-submodules=none"]);
  if (status.status !== 0) {
    return kept(`can't be read (${first(status)})`, "can't be read");
  }
  if (status.stdout.split("\0").some((e) => e !== "" && notIgnored(e)) || newLink(dir, nested.fresh, (args, input) => git(dir, args, { input }), false) !== null) {
    return kept("has uncommitted changes or untracked files");
  }
  within.later.push({ dir, name, folders: ignoredIn(status.stdout), tracked: nested.tracked, scratch: false });
  const outside = usedOutside(dir, within.outer, kind);
  if (outside !== null) {
    return kept(`has a worktree of its own outside the folder (${outside})`, "has a worktree of its own outside the folder");
  }
  return onlyThere(gitDirOf(dir), (args) => git(dir, args), kept, kind);
}

/** Why the refs of a repository keep it: a stash, or a commit or tag that is on none of its remotes; null when there is none. `ask` runs git on it. */
function onlyThere(gitDir: string | null, ask: (args: readonly string[]) => Out, kept: (rest: string, published?: string) => string, kind: Kind = SUBMODULE): string | null {
  // Its stash and branches live in its git dir under the worktree's: they go with the worktree.
  if (!stashAbsent(gitDir) && ask(["rev-parse", "--verify", "--quiet", "refs/stash"]).status === 0) {
    return kept("has a stash");
  }
  // One walk answers for HEAD, the branches and the tags together (0159/H): the two below run only when it finds something, to say which, or fails.
  const lost = ask(["rev-list", "-n", "1", "HEAD", "--branches", "--tags", "--not", "--remotes"]);
  if (lost.status === 0 && lost.stdout.trim() === "") {
    return null;
  }
  const ahead = ask(["rev-list", "HEAD", "--branches", "--not", "--remotes"]);
  if (ahead.status !== 0) {
    // A fresh `git init`: HEAD names no commit and no ref does, and the status above shows no file. A broken ref is only a warning, so git must say nothing.
    const any = kind === IGNORED ? ask(["rev-list", "-n", "1", "--all"]) : null;
    if (any?.status === 0 && `${any.stdout}${any.stderr}`.trim() === "") {
      return null;
    }
    return kept(`can't be read (${first(ahead)})`, "can't be read");
  }
  if (ahead.stdout.trim() !== "") {
    const heads = ask(["for-each-ref", "--format=%(refname:short)", "refs/heads"]).stdout.split(/\r?\n/).filter((b) => b !== "");
    const branch = heads.find((b) => ask(["rev-list", "-n", "1", b, "--not", "--remotes"]).stdout.trim() !== "");
    return kept(`has commits that are on no remote${branch === undefined ? "" : ` (branch ${branch})`}`, "has commits that are on no remote");
  }
  // Tags live in the submodule's git dir too and go with the worktree; `--branches` above doesn't see them (0159/B, qaam).
  const tagged = ask(["rev-list", "--tags", "--not", "--remotes"]);
  if (tagged.status !== 0) {
    return kept(`can't be read (${first(tagged)})`, "can't be read");
  }
  if (tagged.stdout.trim() !== "") {
    const tags = ask(["for-each-ref", "--format=%(refname:short)", "refs/tags"]).stdout.split(/\r?\n/).filter((t) => t !== "");
    const tag = tags.find((t) => ask(["rev-list", "-n", "1", t, "--not", "--remotes"]).stdout.trim() !== "");
    return kept(`has a tag on a commit that is on no remote${tag === undefined ? "" : ` (tag ${tag})`}`, "has a tag on a commit that is on no remote");
  }
  return null;
}

/** Whether a porcelain entry is a plain modification (` M`, `M `, `MM`); a merge conflict (`U` either side, `AA`, `DD`) is not. */
export const plainChange = (entry: string): boolean => /^( M|M |MM) /.test(entry);

/** Whether the commit checked out in the repository at `dir` is on one of its remote-tracking refs. */
function onRemote(dir: string): boolean {
  const r = git(dir, ["rev-list", "-n", "1", "HEAD", "--not", "--remotes"]);
  return r.status === 0 && r.stdout.trim() === "";
}

/**
 * The entries of `git status --porcelain -z` that are work: an ignored entry isn't, an untracked file or folder under the root `temp/` (the gate's scratch) or an
 * untracked empty file is disposable and left out; a changed tracked file, or any other untracked one, stays. A link is never an empty file,
 * whatever it points to, and an entry that can't be looked at stays.
 */
function realChanges(dir: string, porcelainZ: string): string[] {
  const out: string[] = [];
  const parts = porcelainZ.split("\0").filter((e) => e !== "");
  for (let i = 0; i < parts.length; i++) {
    const e = parts[i] as string;
    if (/^[RC]/.test(e) || e[1] === "R" || e[1] === "C") {
      i += 1; // the original path of a rename or copy follows as its own entry
    }
    if (!notIgnored(e)) {
      continue;
    }
    if (e.startsWith("?? ")) {
      const rel = e.slice(3);
      if (rel === "temp/" || rel.startsWith("temp/")) {
        continue;
      }
      try {
        // `lstat`: a link is work whatever it points at, nothing or an empty file too.
        const st = lstatSync(join(dir, rel));
        if (st.isFile() && st.size === 0) {
          continue;
        }
      } catch {
        // gone meanwhile, or a name that can't be looked at: keep; a later run sees what is there
      }
    }
    out.push(e);
  }
  return out;
}

const NO_BRANCH_NO_REMOTE = nameless("its worktree has commits on no branch and no remote");
const HALF = "its folder is half deleted";
/** A reason to keep a half-deleted folder, saying that it is one. */
const halfWhy = (why: string): string => (why.startsWith(HALF) ? why : notePublic(`${HALF}: ${why}`, `${HALF}: ${publicWhy(why)}`));
const HALF_NO_BRANCH = halfWhy(NO_BRANCH_NO_REMOTE);
/** The one reason that `safe` (heads that are safe) can lift: every other reason of `worktreeKept` is the same whatever `safe` holds. */
export const safeLifts = (why: string | null): boolean => why === NO_BRANCH_NO_REMOTE || why === HALF_NO_BRANCH;

/**
 * Why the worktree at `path` of the repository at `root` must stay, or null when removing it loses nothing: no uncommitted change or
 * untracked file in it or in any initialised submodule (nested ones too), its HEAD in this checkout's HEAD, on a local branch, a remote-tracking ref or
 * one of `safe` (such as a merged PR's head), nothing `unfinished` in it or in a submodule, and every submodule's HEAD on one of its remote-tracking refs (a submodule's own branches go with the worktree's git dir). Ignored files are not work,
 * but a repository in one that holds some keeps the worktree (`ignoredRepository`).
 * A submodule that can't be read counts as unsafe.
 */
export function worktreeUnsafe(root: string, path: string, safe: readonly string[] = []): string | null {
  // Submodules first: the worktree's own status fails on a broken one, and the line should name it.
  const all = submodules(path);
  if ("why" in all) {
    return all.why;
  }
  const { subs, tracked, fresh } = all;
  const later: Unread[] = [];
  for (const p of subs) {
    const why = submoduleUnsafe(join(path, p), p, { outer: path, later });
    if (why !== null) {
      return why;
    }
  }
  const open = unfinished(gitDirOf(path));
  if (open !== null) {
    return nameless(`its worktree has ${open}`);
  }
  const status = git(path, ["status", "--porcelain", "-z", "--untracked-files=all", "--ignored=matching", "--ignore-submodules=none"]);
  if (status.status !== 0) {
    return notePublic(`its worktree can't be read (${first(status)})`, "its worktree can't be read");
  }
  // The submodules above are clean, so a changed one is its pointer: the superproject records another commit than the one checked out. A pointer
  // that moved to a commit a remote has holds no work (the commit stays there), so it doesn't count as a change.
  const changes = realChanges(path, status.stdout).filter((l) => !(plainChange(l) && subs.includes(l.slice(3)) && onRemote(join(path, l.slice(3)))));
  if (changes.length > 0 || newLink(path, fresh, (args, input) => git(path, args, { input }), true) !== null) {
    const moved = changes.map((l) => l.slice(3)).filter((f) => subs.includes(f));
    return moved.length > 0 ? notePublic(`the submodule pointer of ${moved[0]} changed and is not committed`, "a submodule pointer of it changed and is not committed") : nameless("its worktree has uncommitted changes or untracked files");
  }
  return headUnsafe(root, git(path, ["rev-parse", "--verify", "--quiet", "HEAD"]).stdout.trim(), safe) ?? ignoredRepository(path, [{ dir: path, name: "", folders: ignoredIn(status.stdout), tracked, scratch: true }, ...later]);
}

/** The common git dir of the repository at `root`, absolute; empty when git can't say. */
const commonDirOf = (root: string): string => git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).stdout.trim();

/** Each worktree record of the repository with this common git dir (`.git/worktrees/<name>`) with the folder its `gitdir` names. */
function worktreeRecords(common: string): { readonly record: string; readonly folder: string }[] {
  const records = common === "" ? "" : join(common, "worktrees");
  if (records === "" || !existsSync(records)) {
    return [];
  }
  return readdirSync(records).flatMap((name) => {
    try {
      // `gitdir` may be relative to the record (`worktree.useRelativePaths`).
      return [{ record: join(records, name), folder: dirname(resolve(records, name, readFileSync(join(records, name, "gitdir"), "utf8").trim())) }];
    } catch {
      return []; // a record that can't be read ties nothing
    }
  });
}

/** Whether a folder is there without its `.git`: what a removal that stopped part-way leaves. */
const lostDotGit = (folder: string): boolean => existsSync(folder) && !existsSync(join(folder, ".git"));

/**
 * The git dir of the worktree record of `path` when a removal of it stopped part-way (0097/B): the folder is there without its `.git`, and one of
 * this repository's records still names it. Null otherwise; only such a folder is one this code may finish.
 */
export function halfDeleted(root: string, path: string): string | null {
  return lostDotGit(path) ? (worktreeRecords(commonDirOf(root)).find((r) => norm(r.folder) === norm(path))?.record ?? null) : null;
}

/** The records of this repository that name `path` as their folder. */
const recordsOf = (root: string, path: string): string[] => worktreeRecords(commonDirOf(root)).filter((r) => norm(r.folder) === norm(path)).map((r) => r.record);

/**
 * By normalised folder: the branch a worktree is on that git lists as detached, because a rebase, or a bisect that moved HEAD, took it off the branch until it
 * ends (0088/S). `git branch -D` refuses such a branch too. `unread`: a folder whose branch can't be told, because a file that would name it can't be read.
 */
export function branchesAside(root: string): { readonly branches: ReadonlyMap<string, string>; readonly unread: string | null } {
  const branches = new Map<string, string>();
  let unread: string | null = null;
  for (const { record, folder } of worktreeRecords(commonDirOf(root))) {
    for (const [file, name] of [["rebase-merge/head-name", /^refs\/heads\/(.+)$/m], ["rebase-apply/head-name", /^refs\/heads\/(.+)$/m], ["BISECT_START", /^(?:refs\/heads\/)?(.+)$/m]] as const) {
      let text: string;
      try {
        text = readFileSync(join(record, file), "utf8");
      } catch (error) {
        // Not there, or gone just now: no such operation.
        if (!["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) {
          unread ??= folder;
        }
        continue;
      }
      const branch = name.exec(text)?.[1]?.trim();
      // A bisect that began detached names its commit.
      if (branch !== undefined && !/^[0-9a-f]{40,64}$/.test(branch)) {
        branches.set(norm(folder), branch);
        break;
      }
    }
  }
  return { branches, unread };
}

/** The commit a checkout is on now, by `git`; by its record for a half-deleted one and one whose folder is gone; empty when it can't be read. */
export function headOf(root: string, path: string): string {
  const record = present(path) ? halfDeleted(root, path) : (recordsOf(root, path)[0] ?? null);
  const r = record === null ? git(path, ["rev-parse", "--verify", "--quiet", "HEAD"]) : git(root, [`--git-dir=${record}`, "rev-parse", "--verify", "--quiet", "HEAD"]);
  return r.stdout.trim();
}

/** Whether the folder and the one above it are gone: a drive or share that isn't there looks so, and the folder may come back (0097/B). */
export const folderAway = (path: string): boolean => !existsSync(path) && !existsSync(dirname(path));

/** The end of the name that clean's in-use check (`inUse`) gives a folder for a moment. */
export const PROBE = ".braid-probe";

/** What `inUse` says of a folder that can't be renamed. It passes by itself, so it is not for the user to settle. */
export const IN_USE = "still in use, retry later";

/** Whether `<path>.braid-probe` is the folder of the worktree at `path`, by its `.git` link: to git's record of it, or to one of this repository that is gone when it has none. */
function isProbed(root: string, path: string): boolean {
  const link = gitDirOf(`${path}${PROBE}`);
  if (link === null) {
    return false;
  }
  const records = recordsOf(root, path);
  return records.length > 0 ? records.some((r) => norm(r) === norm(link)) : !present(link) && norm(dirname(link)) === norm(join(commonDirOf(root), "worktrees"));
}

/**
 * Why a worktree stays while something is at `<path>.braid-probe`; null when nothing is (0088/S). Its folder, left there by an in-use check, asks nobody: a
 * later run renames it back. When something else took its place, or the `.braid-probe` folder isn't known to be this worktree's, only the user can settle it.
 */
export function probedWhy(root: string, path: string): string | null {
  const probe = `${path}${PROBE}`;
  if (!present(probe)) {
    return null;
  }
  const ours = isProbed(root, path);
  const taken = present(path);
  if (ours && !taken) {
    return `${BUSY}: braid's check whether it is in use renamed its folder to ${probe} and didn't rename it back`;
  }
  if (!present(probe)) {
    return `${BUSY}: its folder is back at its place`; // another run's check ended meanwhile
  }
  const text = (at: string, aside: string): string => ours
    ? `braid's check whether it is in use renamed its folder to ${aside}, and something else is at ${at} now: move that away, and the next run renames the folder back`
    : `${aside} is there, and it isn't known to be this worktree's folder: rename it or move it away`;
  return notePublic(text(path, probe), text("its place", ours ? `its name with ${PROBE}` : `a folder of its name with ${PROBE}`));
}

/** Renames a probed folder back, trying again for a moment; whether something is at `path` then (another run may have renamed it back). */
function renameBack(path: string): boolean {
  for (let i = 0; ; i++) {
    try {
      renameSync(`${path}${PROBE}`, path);
      return true;
    } catch {
      if (i === 5 || present(path)) {
        return present(path);
      }
      pause(retryPause / 5);
    }
  }
}

/** Why the folder is in use, or null when it can be renamed and back: on Windows a process using it as working directory prevents that. */
export function inUse(root: string, path: string): string | null {
  const left = probedWhy(root, path);
  if (left !== null) {
    return left;
  }
  try {
    renameSync(path, `${path}${PROBE}`);
  } catch {
    return IN_USE;
  }
  return renameBack(path) ? null : `${IN_USE}: its folder couldn't be renamed back and is now ${path}${PROBE}`;
}

/** Renames the folder of the worktree at `path` back when an earlier run's in-use check left it aside, never another folder (0088/S). The line that says so; null when none is there. */
export function restoreProbed(root: string, path: string, yes: boolean): string | null {
  if (present(path) || !present(`${path}${PROBE}`)) {
    return null;
  }
  if (!isProbed(root, path)) {
    return `keep ${path}${PROBE}: it isn't known to be the folder of the worktree at ${path}, so it isn't renamed to that`;
  }
  const what = `${path}${PROBE} back to ${path} (an earlier braid clean left it so while it checked whether it is in use)`;
  return !yes ? `would rename ${what}` : renameBack(path) ? `renamed ${what}` : `keep ${path}${PROBE}: it can't be renamed back to ${path} now, so the folder and every record of it stay`;
}

/** Why a folder that isn't at `path` isn't gone; null when it is. Another run's in-use check may have it aside right now: looked for before and after its place. */
const notGone = (root: string, path: string): string | null => probedWhy(root, path) ?? (present(path) ? `${BUSY}: its folder is back at its place` : probedWhy(root, path));

/**
 * Why git's record of the worktree at `path`, whose folder isn't there, must stay, or null when nothing depends on it (0088/S). The folder may have been
 * moved, and then its commit, its index and what git holds aside are named by the record alone. It goes when its HEAD is safe as a folder's must be, its
 * index is as HEAD, nothing is `unfinished` in it, it holds no submodule's git dir, and it is neither locked nor `folderAway`. T3's
 * creation lock is the caller's to judge, as for a folder that is there.
 */
function goneKept(root: string, path: string, safe: readonly string[]): string | null {
  const there = notGone(root, path);
  if (there !== null) {
    return there;
  }
  const kept = (rest: string, pruning = ""): string => {
    const text = (at: string): string => `its folder is not at ${at} (deleted, or moved by hand), and git's record of it ${rest}: run \`git worktree repair\` in the folder if it was moved, or \`git worktree prune\` if nothing of it is needed${pruning}`;
    return notePublic(text(path), text("its place"));
  };
  if (folderAway(path)) {
    return kept("may be of a drive or share that isn't there");
  }
  const records = recordsOf(root, path);
  if (records.length === 0) {
    // None: another run dropped it, unless git still lists it.
    const list = git(root, ["worktree", "list", "--porcelain"]);
    return list.status !== 0 || [...list.stdout.matchAll(/^worktree (.+)$/gm)].some((m) => norm(m[1] ?? "") === norm(path)) ? kept("can't be read") : null;
  }
  const needed = recordNeeded(root, records, safe);
  // Looked for whatever else keeps the record: the line must name where the folder went, and a prune would untie it (0088/U).
  const moved = movedBeside(path, records);
  if (moved !== null) {
    const also = needed === null ? "" : `, and git's record of it ${needed.rest}`;
    const text = (at: string, folder: string): string => `its folder is not at ${at}, and ${folder} is linked to git's record of it, so it may have been moved or copied there${also}: run \`git worktree repair\` in it`;
    return notePublic(text(path, `the folder ${moved} beside it`), text("its place", "a folder beside it"));
  }
  return needed === null ? null : kept(needed.locked ? `${needed.rest} (\`git worktree unlock\` first)` : needed.rest, needed.pruning);
}

/** What in git's records of a gone worktree depends on them, or null: the first of what `goneKept` names. */
function recordNeeded(root: string, records: readonly string[], safe: readonly string[]): { readonly rest: string; readonly pruning?: string; readonly locked?: boolean } | null {
  for (const record of records) {
    const locked = join(record, "locked");
    if (existsSync(locked) && !/^t3-create-/.test(readFileSync(locked, "utf8"))) {
      return { rest: "is locked", locked: true };
    }
    // braid emptied the folder itself, after its checks (0088/I): it wasn't moved, and nothing of the record is needed.
    if (present(join(record, ASIDE))) {
      continue;
    }
    const run = (args: readonly string[]): Out => git(root, [`--git-dir=${record}`, ...args]);
    const head = run(["rev-parse", "--verify", "--quiet", "HEAD"]).stdout.trim();
    if (head === "") {
      return { rest: "names no commit that can be read" };
    }
    if (headUnsafe(root, head, safe) !== null) {
      return { rest: "has commits on no branch and no remote", pruning: `; pruning leaves commit ${head.slice(0, 9)} on no branch` };
    }
    const open = unfinished(record);
    if (open !== null) {
      return { rest: `has ${open}` };
    }
    // Exit 1: they differ. A worktree made with `--no-checkout` has no index.
    const staged = existsSync(join(record, "index")) ? run(["diff-index", "--cached", "--quiet", "--ignore-submodules=none", "HEAD", "--"]).status : 0;
    if (staged !== 0) {
      return { rest: staged === 1 ? "has staged changes that are not committed" : "has an index that can't be read" };
    }
    if (present(join(record, "modules"))) {
      return { rest: "holds the git folders of its submodules" };
    }
  }
  return null;
}

/**
 * The folder directly beside `path` whose `.git` names one of `records`: the worktree, moved by hand (0088/U). Null when none does; a folder that
 * can't be read proves nothing either way, and one moved further off isn't seen.
 */
function movedBeside(path: string, records: readonly string[]): string | null {
  const names = new Set(records.map(norm));
  let beside: string[];
  try {
    beside = readdirSync(dirname(path), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(dirname(path), e.name));
  } catch {
    return null;
  }
  return beside.find((folder) => {
    const link = gitDirOf(folder);
    return link !== null && names.has(norm(link));
  }) ?? null;
}

/**
 * Drops git's record of the worktree at `path`, whose folder is gone, as `git worktree prune` would, once `goneKept` found nothing against it. Only
 * this record: a prune drops every folder's that lacks its `.git`, and a half-deleted one is finished by its record (0097/B).
 */
function dropGoneRecord(root: string, path: string): Removal {
  const there = notGone(root, path);
  if (there !== null) {
    return { removed: false, why: there };
  }
  const failed = recordsOf(root, path).map(dropRecord).find((r) => r.status !== 0);
  return failed === undefined ? { removed: true, gone: true } : { removed: false, why: `${BUSY} (git's record of it: ${first(failed)})` };
}

/** Whether a removal braid stopped left only git's record of the worktree at `path`, with its submodules' git folders: the next run finishes it first (0088/I). */
export const recordLeft = (root: string, path: string): boolean => !present(path) && recordsOf(root, path).some((r) => present(join(r, ASIDE)));

/** How many file names a refusal of a half-deleted folder lists. */
const NAMED = 5;

/**
 * Why a half-deleted worktree must stay, or null when what is left of it holds no work: read through its record's index and HEAD, the files
 * that are gone are no loss (they are in the commit), and everything still there must be as committed or ignored (by the committed root
 * `.gitignore`, which may be gone from disk, by the folder's own and the repository's `info/exclude`). Nothing else is disposable here, not
 * the `temp/` folder or an empty file, and no config or index flag may hide a change: the user's `core.excludesFile` is replaced, the settings
 * that skip the file system are off, and `assume-unchanged` and `skip-worktree` are cleared in a copy of the index. Each submodule is read the same
 * way through its git dir in the record, whose commits, tags and stash must be on its remotes (0088/I). A lock other than T3's creation lock says the
 * folder is wanted: such a folder stays. Every reason says that the folder is half deleted.
 */
function halfDeletedUnsafe(root: string, path: string, gitDir: string, safe: readonly string[]): string | null {
  const why = halfUnsafe(root, path, gitDir, safe);
  return why === null ? null : halfWhy(why);
}

function halfUnsafe(root: string, path: string, gitDir: string, safe: readonly string[]): string | null {
  // Only T3's creation lock is one the removal may lift (`removeWorktree`); git itself keeps any other locked worktree. Read from the record, as git's list may name the folder otherwise.
  const locked = join(gitDir, "locked");
  const lock = existsSync(locked) ? readFileSync(locked, "utf8").trim() : null;
  if (lock !== null && !/^t3-create-/.test(lock)) {
    return notePublic(`its worktree is locked${lock === "" ? "" : ` (${lock})`}`, "its worktree is locked");
  }
  const open = unfinished(gitDir);
  if (open !== null) {
    return nameless(`${HALF} and it has ${open}`);
  }
  const all = moduleDirs(root, gitDir);
  const later: Unread[] = [];
  // Inner submodules first, as in a whole worktree.
  for (const m of [...all].reverse()) {
    const why = halfSubmoduleUnsafe(root, path, m, all, later);
    if (why !== null) {
      return why;
    }
  }
  const kept = (rest: string, published = rest): string => notePublic(`${HALF} and ${rest}`, `${HALF} and ${published}`);
  const files = halfFiles(root, path, gitDir, "", all, later, kept);
  if (files !== null) {
    return files;
  }
  const head = git(root, [`--git-dir=${gitDir}`, "rev-parse", "--verify", "--quiet", "HEAD"]).stdout.trim();
  return headUnsafe(root, head, safe) ?? ignoredRepository(path, later);
}

/** The git dir of a submodule in a worktree's record, and the folder it says its files are in (null: none, such as after a `deinit`). */
interface ModuleDir {
  readonly gitDir: string;
  /** Its path in the worktree, else its place in the record: for the reasons. */
  readonly name: string;
  readonly folder: string | null;
  /** Something is there that is no git dir braid can read. */
  readonly broken: boolean;
}

/** Every submodule git dir in the worktree record `record` (`modules/<name>`, a nested one's in its parent's), outer ones before those in them. */
function moduleDirs(root: string, record: string): ModuleDir[] {
  const out: ModuleDir[] = [];
  const top = join(record, "modules");
  const look = [top];
  for (const dir of look) {
    const shown = relative(top, dir).replaceAll("\\", "/").replaceAll("/modules/", "/");
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        out.push({ gitDir: dir, name: shown, folder: null, broken: true });
      }
      continue;
    }
    if (entries.some((e) => e.name === "HEAD")) {
      const folder = workTreeOf(root, dir);
      out.push({ gitDir: dir, name: shown, folder, broken: false });
      look.push(join(dir, "modules"));
    } else if (entries.some((e) => !e.isDirectory())) {
      out.push({ gitDir: dir, name: shown, folder: null, broken: true });
    } else {
      // A submodule's name may have a slash.
      look.push(...entries.map((e) => join(dir, e.name)));
    }
  }
  return out;
}

/** `core.worktree` of a submodule's git dir, absolute; a sparse one keeps it in `config.worktree`. */
function workTreeOf(root: string, gitDir: string): string | null {
  for (const file of ["config.worktree", "config"].map((f) => join(gitDir, f)).filter((f) => existsSync(f))) {
    const at = git(root, ["config", "--file", file, "core.worktree"]).stdout.trim();
    if (at !== "") {
      return resolve(gitDir, at);
    }
  }
  return null;
}

/** `submoduleUnsafe` for a submodule of the half-deleted worktree at `path`, read through its git dir `m`: its own `.git` or folder may be gone. */
function halfSubmoduleUnsafe(root: string, path: string, m: ModuleDir, all: readonly ModuleDir[], later: Unread[]): string | null {
  // By its last parts: the two paths may be spelled differently.
  const name = m.folder !== null && inside(m.folder, path) ? m.folder.split(/[\\/]/).slice(-norm(m.folder).slice(norm(path).length + 1).split("/").length).join("/") : m.name;
  const kept = (rest: string, published = rest): string => notePublic(`${HALF} and ${SUBMODULE.named(name)} ${rest}`, `${HALF} and ${SUBMODULE.published} ${published}`);
  if (m.broken) {
    return kept("has a git folder that can't be read");
  }
  if (m.folder !== null && !inside(m.folder, path)) {
    return kept(`has its files outside the folder (${m.folder})`, "has its files outside the folder");
  }
  const open = unfinished(m.gitDir);
  if (open !== null) {
    return kept(`has ${open}`);
  }
  // With a work tree that is there: git stops at a `core.worktree` that is gone.
  const ask = (args: readonly string[]): Out => git(root, [`--git-dir=${m.gitDir}`, `--work-tree=${path}`, ...args]);
  if (m.folder !== null && present(m.folder)) {
    const files = halfFiles(root, m.folder, m.gitDir, name, all, later, kept);
    if (files !== null) {
      return files;
    }
  } else if (existsSync(join(m.gitDir, "index")) && ask(["diff-index", "--cached", "--quiet", "--ignore-submodules=dirty", "HEAD", "--"]).status !== 0) {
    return kept("has staged changes that are not committed, or an index that can't be read");
  }
  const outside = worktreeOutside(m.gitDir, path);
  if (outside !== null) {
    return kept(`has a worktree of its own outside the folder (${outside})`, "has a worktree of its own outside the folder");
  }
  return onlyThere(m.gitDir, ask, kept);
}

/**
 * Why what is still in the checkout at `dir` keeps a half-deleted folder, or null: a changed or new file, or files in the folder of a submodule whose git dir
 * isn't among `all`. The checkout is the worktree (`name` empty) or a submodule of it. What git ignores in it is added to `later`.
 */
function halfFiles(root: string, dir: string, gitDir: string, name: string, all: readonly ModuleDir[], later: Unread[], kept: (rest: string, published?: string) => string): string | null {
  const read = halfRead(root, dir, gitDir);
  if ("unread" in read) {
    return kept(`can't be read (${read.unread})`, "can't be read");
  }
  for (const p of read.links) {
    const at = join(dir, p);
    // A file or link in its place shows as work below.
    if (!present(at) || isFile(at)) {
      continue;
    }
    const m = all.find((x) => x.folder !== null && norm(x.folder) === norm(at));
    const link = present(join(at, ".git")) ? gitDirOf(at) : undefined;
    if ((m === undefined || (link !== undefined && (link === null || norm(link) !== norm(m.gitDir)))) && filesIn(at).size > 0) {
      const shown = name === "" ? p : `${name}/${p}`;
      return notePublic(`${HALF} and ${SUBMODULE.named(shown)} holds files, but git's record of the worktree has no git folder for them, so they can't be checked`, `${HALF} and ${SUBMODULE.published} holds files that can't be checked`);
    }
  }
  // The worktree's own submodule pointer that moved is no work, as in a whole one: the commit it is on must be on a remote.
  const work = read.changed.filter((e) => !(name === "" && plainChange(e) && read.links.includes(e.slice(3)))).map((e) => e.slice(3));
  if (work.length > 0) {
    const names = work.slice(0, NAMED).join(", ");
    return kept(`holds uncommitted or untracked files: ${names}${work.length > NAMED ? `, … (${work.length} in all)` : ""}`, `holds ${work.length} uncommitted or untracked file${work.length === 1 ? "" : "s"}`);
  }
  later.push({ dir, name, folders: read.ignored, tracked: read.tracked, scratch: false });
  return null;
}

/** What is still in a checkout, read through its git dir alone, as `halfDeletedUnsafe` says: `changed` as `git status` lists it, `links` its submodules' paths. Or why it can't be read. */
function halfRead(root: string, path: string, gitDir: string): { readonly unread: string } | { readonly changed: readonly string[]; readonly links: readonly string[]; readonly ignored: readonly string[]; readonly tracked: readonly string[] } {
  const scratch = mkdtempSync(join(tmpdir(), "braid-half-"));
  try {
    const excludes = join(scratch, "exclude");
    const index = join(scratch, "index");
    if (existsSync(join(gitDir, "index"))) {
      copyFileSync(join(gitDir, "index"), index);
    }
    const options = { env: { GIT_INDEX_FILE: index } };
    const at = halfView(path, gitDir, excludes);
    const run = (args: readonly string[], input?: string): Out => git(root, [...at, ...args], input === undefined ? options : { ...options, input });
    writeFileSync(excludes, run(["show", ":.gitignore"]).stdout);
    const staged = run(["ls-files", "-z", "--stage"]);
    const flagged = run(["ls-files", "-z", "-v"]);
    if (staged.status !== 0 || flagged.status !== 0) {
      return { unread: first(staged.status !== 0 ? staged : flagged) };
    }
    const links = linksIn(staged.stdout);
    // `-v` writes a lower-case tag for assume-unchanged and `S` for skip-worktree.
    const hidden = flagged.stdout.split("\0").filter((e) => /^([a-z]|S) /.test(e)).map((e) => e.slice(2));
    if (hidden.length > 0) {
      // One flag per call: `update-index` applies only one of them when given both.
      for (const flag of ["--no-assume-unchanged", "--no-skip-worktree"]) {
        const cleared = run(["update-index", flag, "-z", "--stdin"], `${hidden.join("\0")}\0`);
        if (cleared.status !== 0) {
          return { unread: first(cleared) };
        }
      }
    }
    // In git's own words, whatever its language, as the warning below is matched by them. The submodules' own files are read through their git dirs.
    const status = git(root, [...at, "status", "--porcelain", "-z", "--untracked-files=all", "--ignored=matching", "--no-renames", "--ignore-submodules=dirty"], { env: { ...options.env, LC_ALL: "C" } });
    // git exits 0 when it can't open a folder, and leaves that folder's new files out: no answer (0097/B).
    const unopened = `${status.stderr}${statusWarning}`.split(/\r?\n/).find((l) => l.includes("could not open directory"));
    if (status.status !== 0 || unopened !== undefined) {
      return { unread: unopened ?? first(status) };
    }
    const changed = status.stdout.split("\0").filter((e) => e !== "" && notIgnored(e) && !e.startsWith(" D "));
    if (changed.length === 0) {
      const fresh = run(["ls-files", "-z", "--others", "--directory", "--exclude-standard"]);
      if (fresh.status !== 0) {
        return { unread: first(fresh) };
      }
      const link = newLink(path, fresh.stdout.split("\0"), run, false);
      changed.push(...(link === null ? [] : [`?? ${link}`]));
    }
    return { changed, links, ignored: ignoredIn(status.stdout), tracked: staged.stdout.split("\0").map((e) => e.slice(e.indexOf("\t") + 1)) };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** The submodule paths in what `git ls-files -z --stage` gave. */
const linksIn = (stagedZ: string): string[] => stagedZ.split("\0").filter((e) => e.startsWith("160000 ")).map((e) => e.slice(e.indexOf("\t") + 1));

/** How a half-deleted folder is read: through its record, with the committed root `.gitignore` (in `excludes`) for the user's global one. */
const halfView = (path: string, gitDir: string, excludes: string): string[] => [
  ...["core.ignoreStat=false", "core.fsmonitor=false", "core.untrackedCache=false", "core.checkStat=default", `core.excludesFile=${excludes}`].flatMap((c) => ["-c", c]),
  `--git-dir=${gitDir}`,
  `--work-tree=${path}`,
];

/**
 * What of a folder that passed every check the half-deleted check would keep it for, once its `.git` is gone: the root `temp/`, empty files and
 * what only the user's global ignore file ignores. These are deleted first. Null when git can't say.
 */
function disposable(root: string, path: string, gitDir: string): string[] | null {
  const scratch = mkdtempSync(join(tmpdir(), "braid-half-"));
  try {
    const excludes = join(scratch, "exclude");
    const at = halfView(path, gitDir, excludes);
    writeFileSync(excludes, git(root, [...at, "show", ":.gitignore"]).stdout);
    const r = git(root, [...at, "ls-files", "-z", "--others", "--directory", "--exclude-standard"]);
    return r.status === 0 ? r.stdout.split("\0").filter((p) => p !== "") : null;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** A folder delete that deleted nothing more for this long is given up; a test changes it, and slows or sticks the delete. */
export const DELETE_STALL_MS = 120_000;
let deleteTest: Partial<Pick<DeleteJob, "stallMs" | "pauseMs" | "stuckAfter" | "stuckAt" | "stuckBefore">> = {};
export function setDeleteForTest(set: typeof deleteTest = {}): void {
  deleteTest = set;
}

/**
 * What `modules` in git's record of a worktree is called once braid's removal emptied the worktree's folder (0088/I). Until then the submodules' git
 * dirs are whole and judge what is left; from then on nothing depends on them, and a git dir deleted halfway is read by nobody.
 */
const ASIDE = "modules.braid-deleting";

/** Deletes the folder, then, when it went, its submodules' git dirs and git's record of it. */
function deleteFolder(path: string, record: string, first: readonly string[]): Out {
  const modules = join(record, "modules");
  const r = runDelete({ path: resolve(path), first, ...(present(modules) ? { modules: { from: modules, to: join(record, ASIDE) } } : {}) });
  return r.status === 0 ? dropRecord(record) : r;
}

/** Deletes git's record of a worktree whose folder is gone; the git dirs of its submodules first, which can be large. */
function dropRecord(record: string): Out {
  const aside = join(record, ASIDE);
  const r = present(aside) ? runDelete({ path: aside, first: [] }) : null;
  if (r !== null && r.status !== 0) {
    return r;
  }
  try {
    rmSync(record, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
  } catch (error) {
    return { status: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error) };
  }
  return { status: 0, stdout: "", stderr: "" };
}

/** Deletes a folder in a process of braid's own (`delete-folder.ts`). */
function runDelete(what: Pick<DeleteJob, "path" | "first" | "modules">): Out {
  const job: DeleteJob = { ...what, stallMs: DELETE_STALL_MS, ...deleteTest };
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("./delete-folder.js", import.meta.url)), JSON.stringify(job)], { cwd: tmpdir(), encoding: "utf8", windowsHide: true });
  if (r.stdout?.includes("stalled") === true) {
    return { status: 1, stdout: "", stderr: `${STALLED} for ${job.stallMs / 1000} s` };
  }
  if (r.status !== 0) {
    return { status: 1, stdout: "", stderr: r.stderr ?? "", ...(r.error === undefined ? {} : { error: r.error.message }) };
  }
  return { status: 0, stdout: "", stderr: "" };
}

const STALLED = "nothing more of its folder was deleted";
/** Whether a removal stopped because its delete made no progress. */
export const stalled = (why: string): boolean => why.startsWith(`${BUSY}: ${STALLED}`);

/** A checkout in a worktree to be deleted: the worktree (`name` empty) or a submodule at `name` in it. */
interface Checkout {
  readonly dir: string;
  readonly name: string;
  readonly gitDir: string;
}

/**
 * The worktree at `path` and every submodule checked out in it, or null when a stop would leave a submodule the half-deleted check can't read: its git dir
 * isn't in the worktree's record, or doesn't name its folder.
 */
function checkoutsIn(root: string, path: string, gitDir: string): Checkout[] | null {
  const all = moduleDirs(root, gitDir);
  const out: Checkout[] = [{ dir: path, name: "", gitDir }];
  for (const c of out) {
    const staged = git(c.dir, ["ls-files", "-z", "--stage"]);
    if (staged.status !== 0) {
      return null;
    }
    for (const p of linksIn(staged.stdout)) {
      const dir = join(c.dir, p);
      if (!present(join(dir, ".git"))) {
        continue;
      }
      const link = gitDirOf(dir);
      const m = link === null ? undefined : all.find((x) => norm(x.gitDir) === norm(link));
      if (m?.folder == null || norm(m.folder) !== norm(dir)) {
        return null;
      }
      out.push({ dir, name: c.name === "" ? p : `${c.name}/${p}`, gitDir: m.gitDir });
    }
  }
  return out;
}

/**
 * Deletes the checked folder itself, so that a stop leaves a folder the next run finishes (0097/G). Left to `git worktree remove`: a folder with a
 * submodule `checkoutsIn` can't tell, one under a lock, and one reached through a link or not named by its own record.
 */
function removeChecked(root: string, path: string): Out {
  const late = gitLateMark();
  const gitDir = gitDirOf(path);
  const own = gitDir !== null && !lstatSync(path).isSymbolicLink() && recordsOf(root, path).some((r) => norm(r) === norm(gitDir)) && !existsSync(join(gitDir, "locked"));
  const lists = (own ? checkoutsIn(root, path, gitDir) : null)?.map((c) => disposable(root, c.dir, c.gitDir)?.map((p) => (c.name === "" ? p : `${c.name}/${p}`)) ?? null);
  const first = lists === undefined || lists.includes(null) ? null : lists.flatMap((l) => l ?? []);
  const slow = late();
  if (slow !== null) {
    return { status: 1, stdout: "", stderr: slow };
  }
  // No time limit: a folder delete takes what it takes.
  return first === null ? git(root, ["worktree", "remove", "--force", path], { timeout: 0 }) : deleteFolder(path, gitDir as string, first);
}

/** Why the commit checked out in a worktree (`head`) keeps it, or null. */
function headUnsafe(root: string, head: string, safe: readonly string[]): string | null {
  if (head !== "" && !safe.includes(head) && git(root, ["merge-base", "--is-ancestor", head, "HEAD"]).status !== 0) {
    // A local branch keeps its commits: branches live in the shared repository, and clean deletes one only with `git branch -d` or when its tip is safe.
    const ahead = git(root, ["rev-list", head, "--not", "--remotes", "--branches"]);
    if (ahead.status !== 0 || ahead.stdout.trim() !== "") {
      return NO_BRANCH_NO_REMOTE;
    }
  }
  return null;
}

/**
 * Why `path` is not a linked worktree of the repository at `root` that may be removed, or null when it is one: listed by
 * `git worktree list` but not first (the main checkout), not `root` itself (the caller's checkout), its own top level (so git run there
 * can't walk up into another checkout), with its own git dir under the same common dir as `root`, and with no other worktree of the repository inside it,
 * whatever that one's state: its own rules decide about it (0088/Q). The forced removal runs only after this.
 */
export function notLinkedWorktree(root: string, path: string): string | null {
  const p = norm(path);
  if (p === norm(root)) {
    return nameless("it is this checkout");
  }
  const folders = [...git(root, ["worktree", "list", "--porcelain"]).stdout.matchAll(/^worktree (.+)$/gm)].map((m) => m[1] ?? "");
  const listed = folders.map(norm);
  if (listed[0] === p) {
    return nameless("it is the main checkout");
  }
  if (!listed.includes(p)) {
    return nameless("it is not a worktree of this repository");
  }
  const inner = folders.find((f, i) => listed[i]?.startsWith(`${p}/`) && existsSync(f));
  if (inner !== undefined) {
    // The request tells the user to delete the folder by hand: that would take the inner one's work.
    return notePublic(`another worktree of this repository is inside it: ${inner}`, "another worktree of this repository is inside it and would go with it: settle that one first");
  }
  // Without its `.git`, git run there answers for another checkout; the record that names the folder says whose it is (0097/B).
  if (halfDeleted(root, path) !== null) {
    return null;
  }
  const here = git(path, ["rev-parse", "--path-format=absolute", "--show-toplevel", "--git-dir", "--git-common-dir"]);
  const own = git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const [top, dir, common] = here.stdout.trim().split(/\r?\n/).map(norm);
  if (here.status !== 0 || own.status !== 0 || top !== p || dir === undefined || common === undefined || dir === common || common !== norm(own.stdout.trim())) {
    return nameless("its folder is not a linked worktree of this repository (git there answers for another checkout)");
  }
  return null;
}

/** What a git call that ran out of its time (`withGitLimit`) keeps: whatever it was about. It passes by itself. */
export const slowGit = (late: string): string => notePublic(`${BUSY}: ${late}`, `${BUSY}: git didn't finish in time`);

/** Why `removeWorktree` would keep the worktree at `path`, or git's record of one whose folder is gone; null when it would remove it. Read-only, for a dry run. */
export function worktreeKept(root: string, path: string, safe: readonly string[] = []): string | null {
  const late = gitLateMark();
  const why = keptBy(root, path, safe);
  // Many checks take a git that gave nothing for "not there": after one ran out of time, no answer of theirs counts.
  const slow = late();
  return slow === null ? why : slowGit(slow);
}

function keptBy(root: string, path: string, safe: readonly string[]): string | null {
  if (!present(path)) {
    return goneKept(root, path, safe);
  }
  const probed = probedWhy(root, path);
  if (probed !== null) {
    return probed;
  }
  const no = notLinkedWorktree(root, path);
  if (no !== null) {
    return no;
  }
  const half = halfDeleted(root, path);
  return half === null ? worktreeUnsafe(root, path, safe) : halfDeletedUnsafe(root, path, half, safe);
}

/** `gone`: the folder was gone before (moved or deleted), and only git's record of it was dropped. */
export type Removal = { readonly removed: true; readonly gone?: true } | { readonly removed: false; readonly why: string };

/** The reason a removal that may succeed later carries: a folder Windows (or a tool) still holds. It is not for the user to settle. */
export const BUSY = "busy, retry later";

/** Git's warning for a folder it can't open (a path past Windows' 260 characters without `core.longpaths`, no permission); it still exits 0. */
export const UNOPENED = /^warning: could not open directory/m;

/** How every reason src/t3/thread-folders.ts gives starts: a T3 thread has the folder, or may have it. Not for the user to settle here either. */
export const STORE_SAYS = "T3's database";
/** What clean's note says when T3's command line didn't answer and its database did; the board's sweep looks for it. */
export const STORE_DECIDED = "T3's database alone decided";

const holdsFolder = /directory not empty|being used by another process|resource busy|device or resource busy|ebusy|eperm|access is denied|permission denied/i;

/** The reason of the lock of the worktree at `path`, or null when it has none. */
function lockReason(root: string, path: string, text = git(root, ["worktree", "list", "--porcelain"]).stdout): string | null {
  const p = norm(path);
  for (const block of text.split(/\r?\n\r?\n/)) {
    const m = /^worktree (.+)$/m.exec(block);
    if (m !== null && norm(m[1] ?? "") === p) {
      const l = /^locked(?: (.*))?$/m.exec(block);
      return l === null ? null : (l[1] ?? "");
    }
  }
  return null;
}

/** The T3 creation lock (`t3-create-<id>`) on the worktree at `path`: its reason, or null when it has none or another one. */
export function t3CreateLock(root: string, path: string): string | null {
  const reason = lockReason(root, path);
  return reason !== null && /^t3-create-/.test(reason) ? reason : null;
}

/** Why a folder under a T3 creation lock stays when no live check ruled out a thread in it: it passes by itself, so it asks the user nothing (0159/C). */
export const lockedWhy = (lock: string): string => `${BUSY}: locked by T3's creation (${lock}), and no live check ruled out a thread in it`;

/** A short pause, for a folder the system lets go of a moment after its last user. */
function pause(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Removes the folder git emptied but for links: on Windows `git worktree remove` succeeds and leaves an ignored junction (a linked `node_modules`)
 * with its folder. `unlink` takes only the link, never what it points to. When anything but links and folders is left, nothing is touched.
 */
function removeLinks(path: string): void {
  const links: string[] = [];
  const folders = [path];
  try {
    for (const dir of folders) {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = lstatSync(p);
        if (!st.isSymbolicLink() && !st.isDirectory()) {
          return;
        }
        (st.isSymbolicLink() ? links : folders).push(p);
      }
    }
    links.forEach((p) => unlinkSync(p));
    folders.reverse().forEach((p) => rmdirSync(p));
  } catch {
    // Still held: the caller sees that the folder is there.
  }
}

/** Every file and link under `dir` with its size and last write, no link followed; null for what can't be looked at. */
function filesIn(dir: string): Map<string, string | null> {
  const out = new Map<string, string | null>();
  const folders = [dir];
  const look = (path: string, how: () => void): void => {
    try {
      how();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        out.set(path, null);
      }
    }
  };
  for (const d of folders) {
    look(d, () => {
      for (const name of readdirSync(d)) {
        const p = join(d, name);
        look(p, () => {
          const st = lstatSync(p);
          if (st.isDirectory()) {
            folders.push(p);
          } else {
            out.set(p, `${st.size} ${st.mtimeMs}`);
          }
        });
      }
    });
  }
  return out;
}

/** Pause before the one retry of a busy folder; a test sets it to 0. */
let retryPause = 1500;
export function setRetryPauseForTest(ms: number): void {
  retryPause = ms;
}

/**
 * Removes the linked worktree at `path` once `notLinkedWorktree` and `worktreeUnsafe` find nothing against it, with its submodules and their git dirs under
 * `.git/worktrees/<name>/modules` (`removeChecked`), or, for a folder left half deleted, what is left of it and its record.
 * No `git submodule deinit`: it edits `submodule.<name>.*` in the repository's shared config, which de-registers the submodule in the main
 * checkout and every other worktree too. A `t3-create-` lock is lifted first (the caller has checked that no live thread uses the folder);
 * any other lock stays and is the reason. A folder that is still held (Windows' "Directory not empty") is retried once after a pause, unless a
 * file in it was written meanwhile (0088/P: by the files on disk, as a half-removed folder reads as changed to git), then kept as `busy, retry later`. "removed" only when the folder is gone; a later run checks again and finishes. `held` is the caller's own last
 * check, asked right before each attempt, after the slow checks here: a reason keeps the folder (0088/K).
 */
export function removeWorktree(root: string, path: string, safe: readonly string[] = [], unlock = false, held: () => string | null = () => null, onDelete: () => void = () => undefined): Removal {
  // Told before the checks: one that was there is never dropped as gone, and the other way round.
  const gone = !present(path);
  const late = gitLateMark();
  const found = worktreeKept(root, path, safe) ?? held();
  const slow = late();
  const why = slow === null ? found : slowGit(slow);
  if (why !== null) {
    return { removed: false, why };
  }
  if (gone) {
    const list = git(root, ["worktree", "list", "--porcelain"]);
    if (list.status !== 0) {
      return { removed: false, why: `${BUSY}: git's list of worktrees can't be read (${first(list)}), so a lock on its record can't be ruled out` };
    }
    const left = lockReason(root, path, list.stdout);
    return left !== null && /^t3-create-/.test(left) && !unlock ? { removed: false, why: lockedWhy(left) } : dropGoneRecord(root, path);
  }
  if (!present(path)) {
    return { removed: false, why: `${BUSY}: its folder left its place while it was checked` };
  }
  // A creation lock is T3's; it is lifted only when the caller read T3 and found no live thread owning the folder (`unlock`), and put back if the removal then fails.
  const lock = t3CreateLock(root, path);
  if (lock !== null) {
    if (!unlock) {
      return { removed: false, why: lockedWhy(lock) };
    }
    git(root, ["worktree", "unlock", path]);
  }
  const relock = (): void => {
    if (lock !== null && existsSync(path) && lockReason(root, path) === null) {
      git(root, ["worktree", "lock", "--reason", lock, path]);
    }
  };
  // Run from `root` on the one worktree verified above; nothing runs inside another checkout.
  // Git refuses a folder without its `.git`: a half-deleted one is deleted here, with its record.
  const attempt = (): Out => {
    const failed = fault?.(path) ?? false;
    if (failed !== false) {
      return { status: 1, stdout: "", stderr: failed === true ? "remove failed (test)" : failed };
    }
    // The folder first: a delete stopped again leaves the record, so the next run still knows whose the folder is.
    const record = halfDeleted(root, path);
    if (record === null && recordLeft(root, path)) {
      // The folder went at the first try, and something held a file of its record.
      return recordsOf(root, path).map(dropRecord).find((r) => r.status !== 0) ?? { status: 0, stdout: "", stderr: "" };
    }
    return record === null ? removeChecked(root, path) : deleteFolder(path, record, []);
  };
  const half = halfDeleted(root, path) !== null;
  onDelete();
  let r = attempt();
  if (r.status !== 0 && holdsFolder.test(`${r.stderr} ${r.error ?? ""}`)) {
    const before = filesIn(path);
    pause(retryPause);
    const now = held() ?? ([...filesIn(path)].some(([p, is]) => is === null || is !== before.get(p)) ? nameless(`${BUSY}: a file in it was written while it was being removed`) : null);
    if (now !== null) {
      relock();
      return { removed: false, why: now };
    }
    r = attempt();
  }
  // No `git worktree prune`: it drops the record of every folder without its `.git`, and a half-deleted one is finished by its record (0097/B).
  if (r.status !== 0) {
    relock();
    // git's line and a failed delete's message name files, folders or a lock's words.
    const busy = r.stderr.startsWith(STALLED) ? `${BUSY}: ${r.stderr}, so braid stopped; the same command finishes it` : holdsFolder.test(`${r.stderr} ${r.error ?? ""}`) ? `${BUSY} (${first(r)})` : null;
    const why = busy ?? `worktree not removed (${first(r)})`;
    return { removed: false, why: notePublic(why, half ? "worktree not removed (its half-deleted folder couldn't be deleted)" : "worktree not removed (git couldn't remove it)") };
  }
  if (existsSync(path)) {
    removeLinks(path);
  }
  if (existsSync(path)) {
    relock();
    return { removed: false, why: `${BUSY} (its folder is still there)` };
  }
  // Another run's in-use check had it aside just then.
  const aside = probedWhy(root, path);
  if (aside !== null) {
    return { removed: false, why: aside };
  }
  return { removed: true };
}
