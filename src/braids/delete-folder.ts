// Deletes one checked folder, as its own process (0097/G, `removeWorktree`): a delete that stops making progress can hang in the system, and only a
// process can be given up for certain. It has no total limit. After `stallMs` in which nothing more was deleted it says `stalled` and ends itself.
// A link is deleted, never followed. The order leaves a folder the next run finishes wherever it stops: the files the half-deleted check would keep
// (`first`: the root `temp/`, empty and globally ignored files), then `.git`, then the rest, the ignore rules last. The git folders of its submodules
// (`modules`, in git's record of the worktree) are needed to judge what is left, so one rename sets them aside, only when no file is left (0088/I).
import { writeSync } from "node:fs";
import { chmod, lstat, readdir, rename, rmdir, unlink } from "node:fs/promises";
import { join, sep } from "node:path";

export interface DeleteJob {
  readonly path: string;
  /** Paths in the folder, with `/`, deleted before its `.git`. */
  readonly first: readonly string[];
  readonly stallMs: number;
  /** The folder with its submodules' git folders, and the name it gets once the deleted folder holds no file. */
  readonly modules?: { readonly from: string; readonly to: string };
  /** For tests: a wait before each deletion, and the number of deletions after which the next one never ends. */
  readonly pauseMs?: number;
  readonly stuckAfter?: number;
  /** For tests: the delete never goes on from just before, or just after, the `.git` file or the rename of `modules`. */
  readonly stuckAt?: "before-git" | "after-git" | "before-modules" | "after-modules";
  /** For tests: the delete never goes on before this file of the folder. */
  readonly stuckBefore?: string;
}

const job = JSON.parse(process.argv[2] ?? "") as DeleteJob;
let deleted = 0;
let last = Date.now();
setInterval(() => {
  if (Date.now() - last >= job.stallMs) {
    writeSync(1, "stalled\n");
    // This process only: the stuck call may keep a normal exit waiting.
    process.kill(process.pid, "SIGKILL");
  }
}, Math.min(1000, job.stallMs / 4));

/** A name as the system gives it: bytes where a name needn't be text. */
type Name = string | Buffer;
const bytes = process.platform !== "win32";
const under = (dir: Name, name: Name): Name => (typeof dir === "string" && typeof name === "string" ? join(dir, name) : Buffer.concat([Buffer.from(dir), Buffer.from(sep), Buffer.from(name)]));
const gone = (error: unknown): boolean => ["ENOENT", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "");
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Waits for good where a test says so; the stall timer ends the process. */
const stick = (stuck: boolean): Promise<unknown> => (stuck ? new Promise<never>(() => undefined) : Promise.resolve());

async function drop(remove: () => Promise<void>): Promise<void> {
  await stick(job.stuckAfter !== undefined && deleted >= job.stuckAfter);
  if (job.pauseMs !== undefined) {
    await wait(job.pauseMs);
  }
  for (let tries = 0; ; tries++) {
    try {
      await remove();
      break;
    } catch (error) {
      if (gone(error)) {
        return;
      }
      if (tries === 3 || !["EBUSY", "EPERM", "ENOTEMPTY", "EACCES"].includes((error as NodeJS.ErrnoException).code ?? "")) {
        throw error;
      }
      await wait(200);
    }
  }
  deleted += 1;
  last = Date.now();
}

const entries = async (dir: Name): Promise<Name[]> => {
  const names: Name[] = bytes ? await readdir(dir, { encoding: "buffer" }) : await readdir(dir);
  return names.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
};

const RULES = new Set([".gitignore", ".gitattributes"]);

/** Removes what is at `path`. With `rules`, ignore and attribute files are collected there and stay, with the folders that hold them and the outermost one. */
async function remove(path: Name, inner: boolean, rules?: { readonly file: Name; readonly depth: number }[], depth = 0): Promise<boolean> {
  let folder: boolean;
  try {
    const st = await lstat(path);
    folder = st.isDirectory() && !st.isSymbolicLink();
  } catch (error) {
    if (gone(error)) {
      return true;
    }
    throw error;
  }
  if (!folder) {
    await stick(job.stuckBefore !== undefined && path.toString() === join(job.path, job.stuckBefore));
    await drop(() => unlink(path));
    return true;
  }
  let names = await entries(path);
  // A repository inside is made none in one step first: one deleted halfway can't be read, and would keep the folder for good. A submodule's `.git`
  // and a linked worktree's are files.
  if (inner && names.some((n) => n.toString() === ".git")) {
    const git = under(path, ".git");
    if ((await lstat(git)).isDirectory()) {
      await rename(git, under(path, ".git.braid-deleting")).catch(() => undefined);
    } else {
      await drop(() => unlink(git));
    }
    names = await entries(path);
  }
  let empty = rules === undefined || depth > 0;
  for (const name of names) {
    const child = under(path, name);
    if (rules !== undefined && RULES.has(name.toString().toLowerCase()) && !(await lstat(child)).isDirectory()) {
      rules.push({ file: child, depth });
      empty = false;
    } else if (!(await remove(child, true, rules, depth + 1))) {
      empty = false;
    }
  }
  if (empty) {
    // Windows refuses a folder marked read-only: the mark goes, and `drop` tries again.
    await drop(() => rmdir(path).catch(async (error: unknown) => {
      if (!bytes && (error as NodeJS.ErrnoException).code === "EPERM") {
        await chmod(path, 0o666).catch(() => undefined);
      }
      throw error;
    }));
  }
  return empty;
}

/** Removes one of `first`: the first link on the way there goes instead, so nothing is deleted through it. */
async function removeFirst(relative: string): Promise<void> {
  let at = job.path;
  const parts = relative.split("/").filter((p) => p !== "" && p !== "." && p !== "..");
  for (const [i, part] of parts.entries()) {
    at = join(at, part);
    const st = await lstat(at).catch(() => null);
    if (st === null) {
      return;
    }
    if (st.isSymbolicLink() || i === parts.length - 1) {
      await remove(at, true);
      return;
    }
  }
}

try {
  for (const relative of job.first) {
    await removeFirst(relative);
  }
  await stick(job.stuckAt === "before-git");
  await drop(() => unlink(join(job.path, ".git"))).catch((error: unknown) => {
    // A folder here is no linked worktree's `.git`; it goes with the rest.
    if (!["EISDIR", "EPERM"].includes((error as NodeJS.ErrnoException).code ?? "")) {
      throw error;
    }
  });
  await stick(job.stuckAt === "after-git");
  const rules: { file: Name; depth: number }[] = [];
  await remove(job.path, false, rules);
  for (const r of rules.sort((a, b) => b.depth - a.depth)) {
    await drop(() => unlink(r.file));
  }
  await stick(job.stuckAt === "before-modules");
  if (job.modules !== undefined) {
    const { from, to } = job.modules;
    await drop(() => rename(from, to));
  }
  await stick(job.stuckAt === "after-modules");
  await remove(job.path, false);
  process.exit(0);
} catch (error) {
  writeSync(2, `${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
