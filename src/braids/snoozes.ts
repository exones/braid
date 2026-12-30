// The snooze record's reads and writes (0183/C): `snoozes/` on `braid-records`, through the record's one writer, lock and fetch
// (src/braids/gitbranch.ts), as the holds (src/braids/holdrecord.ts). The format and the rules are pure, in src/braids/snooze.ts.
// An older braid lists only its own folders and commits on top of the branch's tree, so it keeps these files when it writes.
import { Worker } from "node:worker_threads";
import { catBatch } from "./gitio.js";
import { currentFiles, currentFilesAsync, readBlobs, tips, tipsAsync, tipsKey, writeBranch, type BranchView, type WriteResult } from "./gitbranch.js";
import { REQUESTS } from "./requests.js";
import { LockError } from "./state.js";
import { lastOf, parseSnoozeFile, serialiseSnoozeFile, snoozePath, SNOOZES_FOLDER, type SnoozeEvent, type SnoozeFile, type SnoozeMap, type ToldEvent } from "./snooze.js";

/** What the record says of the snoozes: each file, by what it is of, and the last user event of each. A file that can't be read is left out: its question shows. */
export interface SnoozesRead {
  readonly files: ReadonlyMap<string, SnoozeFile>;
  readonly last: SnoozeMap;
}

export const NO_SNOOZES: SnoozesRead = { files: new Map(), last: new Map() };

const isSnoozePath = (path: string): boolean => path.startsWith(`${SNOOZES_FOLDER}/`);

function snoozesIn(paths: readonly string[], texts: readonly (string | null | undefined)[]): SnoozesRead {
  const files = new Map<string, SnoozeFile>();
  const last = new Map<string, SnoozeEvent>();
  paths.forEach((path, i) => {
    const text = texts[i];
    const f = text == null ? null : parseSnoozeFile(path, text);
    if (f === null) {
      return;
    }
    files.set(f.of, f);
    const e = lastOf(f);
    if (e !== null) {
      last.set(f.of, e);
    }
  });
  return { files, last };
}

const cache = new Map<string, { key: string; read: SnoozesRead; primed: boolean }>();

/** Every snooze now, from the local refs of `braid-records` (no fetch). No repository, no branch or a Git failure: none, so every question shows. */
export function loadSnoozes(root: string): SnoozesRead {
  const cached = cache.get(root);
  if (cached?.primed === true) {
    return cached.read;
  }
  try {
    const at = tips(root, REQUESTS);
    const key = tipsKey(at);
    if (cached !== undefined && cached.key === key) {
      return cached.read;
    }
    const files = [...currentFiles(root, REQUESTS, at)].filter(([path]) => isSnoozePath(path));
    const read = snoozesIn(files.map(([p]) => p), readBlobs(root, files.map(([, blob]) => blob)));
    cache.set(root, { key, read, primed: false });
    return read;
  } catch {
    return NO_SNOOZES;
  }
}

/** The running board's read of the snoozes, once per refresh and action without blocking: `loadSnoozes` answers from it until the next. */
export async function primeSnoozes(root: string): Promise<void> {
  try {
    const at = await tipsAsync(root, REQUESTS);
    const key = tipsKey(at);
    const cached = cache.get(root);
    if (cached !== undefined && cached.key === key) {
      cache.set(root, { ...cached, primed: true });
      return;
    }
    const files = [...(await currentFilesAsync(root, REQUESTS, at))].filter(([path]) => isSnoozePath(path));
    const texts = await catBatch(root, files.map(([, blob]) => blob));
    cache.set(root, { key, read: snoozesIn(files.map(([p]) => p), texts), primed: true });
  } catch {
    // left unprimed: the next read asks Git
  }
}

/** The view's snoozes (a write sees the branch as fetched). */
export function viewSnoozes(view: BranchView): SnoozesRead {
  const paths = view.paths().filter(isSnoozePath);
  return snoozesIn(paths, view.readMany(paths));
}

/** The file with `events` appended, as the view has it (a file that can't be read is written anew). */
function appended(view: BranchView, of: string, events: readonly (SnoozeEvent | ToldEvent)[]): [string, string] {
  const path = snoozePath(of);
  const text = view.read(path);
  const old = text === null ? null : parseSnoozeFile(path, text);
  return [path, serialiseSnoozeFile({ of, events: [...(old?.events ?? []), ...events] })];
}

/** Records the user's snooze of `of` (a request's code or `pm/<slug>`) until `until` (ISO), or its bring-back (`until: null`); `click`: the board's click it comes from. */
export function writeSnooze(root: string, of: string, until: string | null, at: string, via: "board" | "cli", click?: string): WriteResult {
  const w = writeBranch(root, REQUESTS, (view) => ({ files: new Map([appended(view, of, [{ at, by: "user", until, via }])]), message: until === null ? `snooze: bring back ${of}` : `snooze: ${of} until ${until}`, click }));
  cache.delete(root);
  return w;
}

/** Records that the board told `threads` of the snooze recorded at `snoozedAt`. */
export function writeTold(root: string, of: string, snoozedAt: string, threads: readonly string[], at: string): WriteResult {
  const w = writeBranch(root, REQUESTS, (view) => {
    const known = viewSnoozes(view).files.get(of)?.events ?? [];
    const fresh = threads.filter((t) => !known.some((e) => e.by === "board" && e.told === t && e.for === snoozedAt));
    return fresh.length === 0 ? { files: new Map(), message: "" } : { files: new Map([appended(view, of, fresh.map((t) => ({ at, by: "board" as const, told: t, for: snoozedAt })))]), message: `snooze: told ${of}` };
  });
  cache.delete(root);
  return w;
}

/** A snooze write as its thread gets it, and what comes back. */
export type SnoozeWrite = { readonly told: false; readonly args: Parameters<typeof writeSnooze> } | { readonly told: true; readonly args: Parameters<typeof writeTold> };
export type Written = { readonly done: WriteResult } | { readonly failed: string };

/**
 * `writeSnooze` or `writeTold` for the board, in a worker thread (0097/D). Not an asynchronous write on the board's own thread: that one
 * holds the record's lock over its awaits, and an action that then waits for the lock synchronously (a Hold, a move) stops the thread the
 * holder needs, so both hang until the wait gives up after a minute. A holder in another thread goes on.
 */
export function snoozeOffThread(write: SnoozeWrite): Promise<WriteResult> {
  return new Promise<WriteResult>((done, fail) => {
    const worker = new Worker(new URL("./snooze-worker.js", import.meta.url), { workerData: write });
    worker.once("message", (w: Written) => ("done" in w ? done(w.done) : fail(new LockError(w.failed))));
    worker.once("error", fail);
    worker.once("exit", (code) => fail(new LockError(`the snooze write stopped without an answer (exit ${code})`)));
  }).finally(() => cache.delete(write.args[0]));
}
