// Removing one worktree of this repository without losing work, also when it has checked-out submodules
// (`git worktree remove` refuses those without `--force`). The checks come first; `--force` only after they passed.
import { copyFileSync, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { GIT_MAX_BUFFER, gitSync } from "./gitio.js";
import { normPath as norm } from "./worktrees.js";

interface Out {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  /** The spawn error's message (such as ENOBUFS), when the process couldn't run or finish. */
  readonly error?: string;
  readonly signal?: string | null;
}

function git(cwd: string, args: readonly string[], options: { readonly input?: string; readonly env?: NodeJS.ProcessEnv } = {}): Out {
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
 * Whether the files of the submodule at `dir` show it has no stash, so no `git` process needs to be asked (0159/H): a plain git dir with refs in
 * files, no `refs/stash` in it or in `packed-refs`. Anything else (a reftable, a linked git dir, an unreadable file) is false: ask git.
 */
function stashAbsent(dir: string): boolean {
  try {
    const gitDir = gitDirOf(dir);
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
  const within = (p: string): boolean => norm(p).startsWith(`${norm(outer)}/`);
  const common = commonDirOf(dir);
  if (common === "") {
    return "or git can't say so";
  }
  return kind === SUBMODULE || within(common) ? (worktreeRecords(common).find((r) => (existsSync(r.folder) || existsSync(join(r.record, "locked"))) && !within(r.folder))?.folder ?? null) : null;
}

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
  // Its stash and branches live in its git dir under the worktree's: they go with the worktree.
  if (!stashAbsent(dir) && git(dir, ["rev-parse", "--verify", "--quiet", "refs/stash"]).status === 0) {
    return kept("has a stash");
  }
  // One walk answers for HEAD, the branches and the tags together (0159/H): the two below run only when it finds something, to say which, or fails.
  const lost = git(dir, ["rev-list", "-n", "1", "HEAD", "--branches", "--tags", "--not", "--remotes"]);
  if (lost.status === 0 && lost.stdout.trim() === "") {
    return null;
  }
  const ahead = git(dir, ["rev-list", "HEAD", "--branches", "--not", "--remotes"]);
  if (ahead.status !== 0) {
    // A fresh `git init`: HEAD names no commit and no ref does, and the status above shows no file. A broken ref is only a warning, so git must say nothing.
    const any = kind === IGNORED ? git(dir, ["rev-list", "-n", "1", "--all"]) : null;
    if (any?.status === 0 && `${any.stdout}${any.stderr}`.trim() === "") {
      return null;
    }
    return kept(`can't be read (${first(ahead)})`, "can't be read");
  }
  if (ahead.stdout.trim() !== "") {
    const heads = git(dir, ["for-each-ref", "--format=%(refname:short)", "refs/heads"]).stdout.split(/\r?\n/).filter((b) => b !== "");
    const branch = heads.find((b) => git(dir, ["rev-list", "-n", "1", b, "--not", "--remotes"]).stdout.trim() !== "");
    return kept(`has commits that are on no remote${branch === undefined ? "" : ` (branch ${branch})`}`, "has commits that are on no remote");
  }
  // Tags live in the submodule's git dir too and go with the worktree; `--branches` above doesn't see them (0159/B, qaam).
  const tagged = git(dir, ["rev-list", "--tags", "--not", "--remotes"]);
  if (tagged.status !== 0) {
    return kept(`can't be read (${first(tagged)})`, "can't be read");
  }
  if (tagged.stdout.trim() !== "") {
    const tags = git(dir, ["for-each-ref", "--format=%(refname:short)", "refs/tags"]).stdout.split(/\r?\n/).filter((t) => t !== "");
    const tag = tags.find((t) => git(dir, ["rev-list", "-n", "1", t, "--not", "--remotes"]).stdout.trim() !== "");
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

/** The one reason that `safe` (heads that are safe) can lift: every other reason of `worktreeUnsafe` is the same whatever `safe` holds. */
export const NO_BRANCH_NO_REMOTE = nameless("its worktree has commits on no branch and no remote");

/**
 * Why the worktree at `path` of the repository at `root` must stay, or null when removing it loses nothing: no uncommitted change or
 * untracked file in it or in any initialised submodule (nested ones too), its HEAD in this checkout's HEAD, on a local branch, a remote-tracking ref or
 * one of `safe` (such as a merged PR's head), and every submodule's HEAD on one of its remote-tracking refs (a submodule's own branches go with the worktree's git dir). Ignored files are not work,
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
function halfDeleted(root: string, path: string): string | null {
  return lostDotGit(path) ? (worktreeRecords(commonDirOf(root)).find((r) => norm(r.folder) === norm(path))?.record ?? null) : null;
}

/** The commit a checkout is on now, by `git`, a half-deleted one's by its record; empty when it can't be read. */
export function headOf(root: string, path: string): string {
  const half = halfDeleted(root, path);
  const r = half === null ? git(path, ["rev-parse", "--verify", "--quiet", "HEAD"]) : git(root, [`--git-dir=${half}`, "rev-parse", "--verify", "--quiet", "HEAD"]);
  return r.stdout.trim();
}

/** Whether the folder and the one above it are gone: a drive or share that isn't there looks so, and the folder may come back (0097/B). */
export const folderAway = (path: string): boolean => !existsSync(path) && !existsSync(dirname(path));

/**
 * Drops the record of the worktree at `path`, whose folder is gone, as `git worktree prune` would (not a locked one, and not one that is `folderAway`). Only
 * this record: a prune drops every folder's that lacks its `.git`, and a half-deleted one is finished by its record (0097/B).
 */
export function dropGoneRecord(root: string, path: string): void {
  if (existsSync(path) || folderAway(path)) {
    return;
  }
  for (const r of worktreeRecords(commonDirOf(root))) {
    if (norm(r.folder) === norm(path) && !existsSync(join(r.record, "locked"))) {
      rmSync(r.record, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    }
  }
}

/** How many file names a refusal of a half-deleted folder lists. */
const NAMED = 5;

/**
 * Why a half-deleted worktree must stay, or null when what is left of it holds no work: read through its record's index and HEAD, the files
 * that are gone are no loss (they are in the commit), and everything still there must be as committed or ignored (by the committed root
 * `.gitignore`, which may be gone from disk, by the folder's own and the repository's `info/exclude`). Nothing else is disposable here, not
 * the `temp/` folder or an empty file, and no config or index flag may hide a change: the user's `core.excludesFile` is replaced, the settings
 * that skip the file system are off, and `assume-unchanged` and `skip-worktree` are cleared in a copy of the index. Submodules keep their own
 * commits in the record, and a lock other than T3's creation lock says the folder is wanted: such a folder stays.
 */
function halfDeletedUnsafe(root: string, path: string, gitDir: string, safe: readonly string[]): string | null {
  // Only T3's creation lock is one the removal may lift (`removeWorktree`); git itself keeps any other locked worktree. Read from the record, as git's list may name the folder otherwise.
  const locked = join(gitDir, "locked");
  const lock = existsSync(locked) ? readFileSync(locked, "utf8").trim() : null;
  if (lock !== null && !/^t3-create-/.test(lock)) {
    return notePublic(`its worktree is locked${lock === "" ? "" : ` (${lock})`}`, "its worktree is locked");
  }
  const scratch = mkdtempSync(join(tmpdir(), "braid-half-"));
  try {
    const excludes = join(scratch, "exclude");
    const index = join(scratch, "index");
    if (existsSync(join(gitDir, "index"))) {
      copyFileSync(join(gitDir, "index"), index);
    }
    const options = { env: { GIT_INDEX_FILE: index } };
    const at = [
      ...["core.ignoreStat=false", "core.fsmonitor=false", "core.untrackedCache=false", "core.checkStat=default", `core.excludesFile=${excludes}`].flatMap((c) => ["-c", c]),
      `--git-dir=${gitDir}`,
      `--work-tree=${path}`,
    ];
    const run = (args: readonly string[], input?: string): Out => git(root, [...at, ...args], input === undefined ? options : { ...options, input });
    writeFileSync(excludes, run(["show", ":.gitignore"]).stdout);
    const staged = run(["ls-files", "-z", "--stage"]);
    const flagged = run(["ls-files", "-z", "-v"]);
    if (staged.status !== 0 || flagged.status !== 0) {
      return notePublic(`its worktree can't be read (${first(staged.status !== 0 ? staged : flagged)})`, "its worktree can't be read");
    }
    if (staged.stdout.split("\0").some((e) => e.startsWith("160000 "))) {
      return nameless("its folder is half deleted and it has submodules, whose commits can't be checked");
    }
    // `-v` writes a lower-case tag for assume-unchanged and `S` for skip-worktree.
    const hidden = flagged.stdout.split("\0").filter((e) => /^([a-z]|S) /.test(e)).map((e) => e.slice(2));
    if (hidden.length > 0) {
      // One flag per call: `update-index` applies only one of them when given both.
      for (const flag of ["--no-assume-unchanged", "--no-skip-worktree"]) {
        const cleared = run(["update-index", flag, "-z", "--stdin"], `${hidden.join("\0")}\0`);
        if (cleared.status !== 0) {
          return notePublic(`its worktree can't be read (${first(cleared)})`, "its worktree can't be read");
        }
      }
    }
    // In git's own words, whatever its language, as the warning below is matched by them.
    const status = git(root, [...at, "status", "--porcelain", "-z", "--untracked-files=all", "--ignored=matching", "--no-renames"], { env: { ...options.env, LC_ALL: "C" } });
    // git exits 0 when it can't open a folder, and leaves that folder's new files out: no answer (0097/B).
    const unopened = `${status.stderr}${statusWarning}`.split(/\r?\n/).find((l) => l.includes("could not open directory"));
    if (status.status !== 0 || unopened !== undefined) {
      return notePublic(`its worktree can't be read (${unopened ?? first(status)})`, "its worktree can't be read");
    }
    const work = status.stdout.split("\0").filter((e) => e !== "" && notIgnored(e) && !e.startsWith(" D ")).map((e) => e.slice(3));
    if (work.length === 0) {
      const fresh = run(["ls-files", "-z", "--others", "--directory", "--exclude-standard"]);
      if (fresh.status !== 0) {
        return notePublic(`its worktree can't be read (${first(fresh)})`, "its worktree can't be read");
      }
      const link = newLink(path, fresh.stdout.split("\0"), run, false);
      work.push(...(link === null ? [] : [link]));
    }
    if (work.length > 0) {
      const names = work.slice(0, NAMED).join(", ");
      return notePublic(
        `its folder is half deleted and holds uncommitted or untracked files: ${names}${work.length > NAMED ? `, … (${work.length} in all)` : ""}`,
        `its folder is half deleted and holds ${work.length} uncommitted or untracked file${work.length === 1 ? "" : "s"}`,
      );
    }
    const head = run(["rev-parse", "--verify", "--quiet", "HEAD"]).stdout.trim();
    return headUnsafe(root, head, safe) ?? ignoredRepository(path, [{ dir: path, name: "", folders: ignoredIn(status.stdout), tracked: staged.stdout.split("\0").map((e) => e.slice(e.indexOf("\t") + 1)), scratch: false }]);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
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

/** Why `removeWorktree` would keep the worktree at `path`, or null when it would remove it; read-only, for a dry run. */
export function worktreeKept(root: string, path: string, safe: readonly string[] = []): string | null {
  const no = notLinkedWorktree(root, path);
  if (no !== null) {
    return no;
  }
  const half = halfDeleted(root, path);
  return half === null ? worktreeUnsafe(root, path, safe) : halfDeletedUnsafe(root, path, half, safe);
}

export type Removal = { readonly removed: true } | { readonly removed: false; readonly why: string };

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
function lockReason(root: string, path: string): string | null {
  const p = norm(path);
  const text = git(root, ["worktree", "list", "--porcelain"]).stdout;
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
 * Removes the linked worktree at `path` once `notLinkedWorktree` and `worktreeUnsafe` find nothing against it: `git worktree remove --force`
 * (which takes the worktree's submodules and their git dirs under `.git/worktrees/<name>/modules` with it), or, for a folder left half deleted, its folder and record.
 * No `git submodule deinit`: it edits `submodule.<name>.*` in the repository's shared config, which de-registers the submodule in the main
 * checkout and every other worktree too. A `t3-create-` lock is lifted first (the caller has checked that no live thread uses the folder);
 * any other lock stays and is the reason. A folder that is still held (Windows' "Directory not empty") is retried once after a pause, unless a
 * file in it was written meanwhile (0088/P: by the files on disk, as a half-removed folder reads as changed to git), then kept as `busy, retry later`. "removed" only when the folder is gone; a later run checks again and finishes. `held` is the caller's own last
 * check, asked right before each attempt, after the slow checks here: a reason keeps the folder (0088/K).
 */
export function removeWorktree(root: string, path: string, safe: readonly string[] = [], unlock = false, held: () => string | null = () => null): Removal {
  const why = worktreeKept(root, path, safe) ?? held();
  if (why !== null) {
    return { removed: false, why };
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
  // Git refuses a folder without its `.git`: a half-deleted one is deleted here, and the prune below drops its record.
  const attempt = (): Out => {
    const failed = fault?.(path) ?? false;
    if (failed !== false) {
      return { status: 1, stdout: "", stderr: failed === true ? "remove failed (test)" : failed };
    }
    const record = halfDeleted(root, path);
    if (record === null) {
      return git(root, ["worktree", "remove", "--force", path]);
    }
    try {
      // The folder first: a delete stopped again leaves the record, so the next run still knows whose the folder is.
      rmSync(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
      rmSync(record, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
      return { status: 0, stdout: "", stderr: "" };
    } catch (error) {
      return { status: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error) };
    }
  };
  const half = halfDeleted(root, path) !== null;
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
    const why = holdsFolder.test(`${r.stderr} ${r.error ?? ""}`) ? `${BUSY} (${first(r)})` : `worktree not removed (${first(r)})`;
    return { removed: false, why: notePublic(why, half ? "worktree not removed (its half-deleted folder couldn't be deleted)" : "worktree not removed (git couldn't remove it)") };
  }
  if (existsSync(path)) {
    removeLinks(path);
  }
  if (existsSync(path)) {
    relock();
    return { removed: false, why: `${BUSY} (its folder is still there)` };
  }
  return { removed: true };
}
