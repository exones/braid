// Which braid numbers and strand letters are taken. A number or letter counts as taken
// when it is in the working tree, in the braids/ folder of any other worktree of the
// repository (committed or not: a new folder there is invisible to git log), or anywhere
// under braids/ in the history of a local or remote-tracking branch (not other refs, such
// as T3's checkpoints under refs/t3), including folders deleted since. So a number used on
// another branch or in a sibling worktree, or given once and removed, is never handed out again.
import { compareLetters, letterAfter } from "./letters.js";
import { GIT_MAX_BUFFER, gitSync } from "./gitio.js";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { BRAID_FOLDER, STRAND_FOLDER } from "./store.js";

export class GitError extends Error {
  override name = "GitError";
}

export interface Taken {
  readonly numbers: ReadonlySet<number>;
  /** Letters per braid number (`0002`). */
  readonly letters: ReadonlyMap<string, ReadonlySet<string>>;
}

function git(root: string, args: readonly string[]) {
  return gitSync(root, args, { maxBuffer: GIT_MAX_BUFFER });
}

function isRepository(root: string): boolean {
  const r = git(root, ["rev-parse", "--is-inside-work-tree"]);
  return r.status === 0 && r.stdout.trim() === "true";
}

/** How long a fetch or an `ls-remote` here may run before it is killed. */
export const FETCH_LIMIT_MS = 60_000;

/** How many times a failed fetch is run while the remote answers. */
export const FETCH_TRIES = 5;

/** The wait in ms before try `tries + 1` of a fetch: short, longer each time, and random, so processes that got in each other's way don't meet again. */
export const fetchPause = (tries: number): number => Math.round(tries * (50 + Math.random() * 150));

/** The repository's remotes; none outside a repository. */
function remotesOf(root: string): string[] {
  const listed = isRepository(root) ? git(root, ["remote"]) : null;
  return listed?.status === 0 ? listed.stdout.split(/\r?\n/).filter((r) => r !== "") : [];
}

const timedOut = (r: { readonly error?: Error | undefined }): boolean => (r.error as (Error & { code?: unknown }) | undefined)?.code === "ETIMEDOUT";

const reasonOf = (r: { readonly stderr: string; readonly error?: Error | undefined }, limitMs: number): string =>
  timedOut(r) ? `it didn't finish within ${limitMs / 1000} s` : ((r.stderr || r.error?.message || "").trim().split("\n")[0]?.trim() ?? "");

/** One fetch of `origin`, where braid's branches are (without a remote of that name, of all of them); what went wrong, or null. */
function fetchOnce(root: string, remotes: readonly string[], limitMs: number): { readonly why: string; readonly late: boolean } | null {
  const r = gitSync(root, ["fetch", remotes.includes("origin") ? "origin" : "--all", "--quiet"], { timeout: limitMs });
  if (r.status === 0) {
    return null;
  }
  const said = reasonOf(r, limitMs);
  return { why: `git fetch failed${said === "" ? "" : `: ${said}`}`, late: timedOut(r) };
}

/** Why `git fetch` failed; `offline`: `origin` doesn't answer, with its own reason. */
export interface FetchProblem {
  readonly why: string;
  readonly offline: string | null;
}

/**
 * Brings remote-tracking branches up to date for `braid new`, which must know whether `origin` is away; what went wrong, or null. A fetch can
 * fail in this clone with the remote there (another Git process moves a ref or writes the same object), and Git's words don't tell which it
 * was. So the remote is asked after the first failure, and the fetch is run again only when it answers: it is never waited for more than twice
 * (0191/A). A fetch that ran out of time isn't run again.
 */
export function fetchProblem(root: string, limitMs: number = FETCH_LIMIT_MS): FetchProblem | null {
  const remotes = remotesOf(root);
  if (remotes.length === 0) {
    return null;
  }
  for (let tries = 1; ; tries++) {
    const failed = fetchOnce(root, remotes, limitMs);
    if (failed === null) {
      return null;
    }
    const { why } = failed;
    if (tries === 1) {
      for (const remote of remotes.includes("origin") ? ["origin"] : remotes) {
        const asked = gitSync(root, ["ls-remote", remote, "HEAD"], { timeout: limitMs });
        if (asked.status !== 0) {
          return { why, offline: remote === "origin" ? reasonOf(asked, limitMs) : null };
        }
      }
    }
    if (failed.late || tries >= FETCH_TRIES) {
      return { why, offline: null };
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, fetchPause(tries));
  }
}

/** Brings remote-tracking branches up to date when there is a remote, for a command that stops on a failed fetch whatever its cause: one fetch, and no remote is asked why. */
export function fetchRemotes(root: string, limitMs: number = FETCH_LIMIT_MS): void {
  const remotes = remotesOf(root);
  const failed = remotes.length === 0 ? null : fetchOnce(root, remotes, limitMs);
  if (failed !== null) {
    throw new GitError(`${failed.why}; run with --no-fetch to check only the branches this clone knows`);
  }
}

function add(map: Map<string, Set<string>>, number: string, letter: string): void {
  const set = map.get(number) ?? new Set<string>();
  set.add(letter);
  map.set(number, set);
}

const PATH = /(?:^|\/)braids\/(\d{4})-[a-z0-9]+(?:-[a-z0-9]+)*(?:\/([A-Z]{1,2})-[a-z0-9]+(?:-[a-z0-9]+)*(?:\/|$))?/;

/** Reads the braid folders and their strand folders under `<dir>/braids`; a missing or unreadable folder adds nothing. */
function readFolder(dir: string, numbers: Set<number>, letters: Map<string, Set<string>>): void {
  try {
    const base = join(dir, "braids");
    if (!existsSync(base)) {
      return;
    }
    for (const entry of readdirSync(base)) {
      const match = BRAID_FOLDER.exec(entry);
      const folder = join(base, entry);
      if (!match || !statSync(folder).isDirectory()) {
        continue;
      }
      const number = match[1] ?? "";
      numbers.add(Number(number));
      for (const inner of readdirSync(folder)) {
        const strand = STRAND_FOLDER.exec(inner);
        if (strand && statSync(join(folder, inner)).isDirectory()) {
          add(letters, number, strand[1] ?? "");
        }
      }
    }
  } catch {
    // A worktree that vanished or can't be read must not stop `braid new`.
  }
}

/** The checkout folders of the repository's other worktrees (`git worktree list --porcelain`). */
function otherWorktrees(root: string): string[] {
  const r = git(root, ["worktree", "list", "--porcelain"]);
  if (r.status !== 0) {
    return [];
  }
  const self = resolve(root);
  const same = (a: string, b: string) => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);
  return r.stdout
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => line.slice("worktree ".length).trim())
    .filter((path) => path !== "" && !same(resolve(path), self));
}

export function takenIds(root: string): Taken {
  const numbers = new Set<number>();
  const letters = new Map<string, Set<string>>();
  readFolder(root, numbers, letters);
  if (isRepository(root)) {
    for (const other of otherWorktrees(root)) {
      readFolder(other, numbers, letters);
    }
    const r = git(root, ["log", "--branches", "--remotes", "--format=", "--name-only", "--", "braids"]);
    if (r.status !== 0) {
      throw new GitError(`git log failed: ${(r.stderr || r.error?.message || "").trim()}`);
    }
    for (const line of r.stdout.split("\n")) {
      const match = PATH.exec(line.trim());
      if (!match) {
        continue;
      }
      const number = match[1] ?? "";
      numbers.add(Number(number));
      if (match[2] !== undefined) {
        add(letters, number, match[2]);
      }
    }
  }
  return { numbers, letters };
}

/** The next braid number: one above the highest taken (gaps are not filled). */
export function nextNumber(taken: Taken): string | null {
  const next = Math.max(0, ...taken.numbers) + 1;
  return next > 9999 ? null : String(next).padStart(4, "0");
}

/** The next strand letter for braid `number`: one after the highest taken. */
export function nextLetter(taken: Taken, number: string): string | null {
  const used = [...(taken.letters.get(number) ?? [])].sort(compareLetters);
  return letterAfter(used.at(-1));
}
