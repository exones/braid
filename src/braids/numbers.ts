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

/** How many times a fetch that lost a ref's lock to another process here is run. */
export const FETCH_TRIES = 5;

/**
 * Whether a fetch failed on a ref of this clone that another Git process was moving (the board, another `braid`): the remote was reached, so
 * the fetch is run again and never read as offline (0191/A). The words are Git's own (`LC_ALL=C`), older and newer.
 */
export const refLocked = (stderr: string): boolean => /cannot lock ref|incorrect old value provided|reference already exists|unable to create '[^\n]*\.lock'/i.test(stderr);

/** Brings remote-tracking branches up to date when the repository has a remote; what went wrong, or null. */
export function fetchProblem(root: string): string | null {
  if (!isRepository(root)) {
    return null;
  }
  const remotes = git(root, ["remote"]);
  if (remotes.status !== 0 || remotes.stdout.trim() === "") {
    return null;
  }
  const fetch = () => gitSync(root, ["fetch", "--all", "--quiet"], { maxBuffer: GIT_MAX_BUFFER, env: { LC_ALL: "C" } });
  let r = fetch();
  for (let tries = 1; r.status !== 0 && refLocked(r.stderr) && tries < FETCH_TRIES; tries++) {
    r = fetch();
  }
  if (r.status === 0) {
    return null;
  }
  const reason = (r.stderr || r.error?.message || "").trim().split("\n")[0]?.trim() ?? "";
  return `git fetch failed${reason === "" ? "" : `: ${reason}`}`;
}

/** `fetchProblem` for a command that stops on a failed fetch. */
export function fetchRemotes(root: string): void {
  const problem = fetchProblem(root);
  if (problem !== null) {
    throw new GitError(`${problem}; run with --no-fetch to check only the branches this clone knows`);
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
