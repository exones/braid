// Lifecycle: when an item was started and accepted, on the record branch `braid-records` beside the requests
// (decided in 0075, q-5asx). One JSON file per item, `lifecycle/<item>.json` (`0075-A.json` for `0075/A`), whose
// `events` list only grows; it is written through the record's one writer, lock and fetch (src/braids/gitbranch.ts),
// so a code branch's head never moves for bookkeeping. 0174/A: Done is a `done` event too, recorded where a merge is seen
// (`braid accept`, `braid clean --yes`, the board's step after a read, `braid edit --status Done`); an item merged before it
// has none and still reads Done from its merged PR (`statusOf`).
// 0162/A: the moves made from any checkout (`braid backlog`, `braid drop`, its undo) are events here too, which win
// over an older stored status until the brief catches up at its branch's next commit.
import type { PullRequest } from "../board/github.js";
import { finished, statusWord, type Status } from "./brief.js";
import { catBatch } from "./gitio.js";
import { currentFiles, currentFilesAsync, lockedBranchAsync, NotPushedError, readBlobs, tips, tipsAsync, tipsKey, writeBranch, writeBranchUnlocked, writeBranchUnlockedAsync, type BranchChange, type BranchView, type WriteResult } from "./gitbranch.js";
import { nextNumber, type Taken } from "./numbers.js";
import { isHandoffPath, LIFECYCLE_FOLDER, REQUESTS } from "./requests.js";

export { LIFECYCLE_FOLDER };

/**
 * `started`: `braid start` made the item's branch; `accepted`: `braid accept` accepted it at a reviewed head;
 * `backlog`, `planned`, `dropped`: the item was moved to that state (`braid backlog`, `braid drop` and its `--undo`,
 * `braid edit --status`), `why` the public reason of a drop; `done`: the item's PR merged and made it Done (0174/A), `pr`
 * its number and `merge` the merge commit when it was read; `reserved`: `braid new` took the braid's number for `folder`
 * (0191/A), before the folder was created. `reserved` is no move and no activity: an item with only this event reads as if it had no lifecycle.
 */
export type LifeEvent =
  | { readonly kind: "reserved"; readonly at: string; readonly thread: string | null; readonly folder: string }
  | { readonly kind: "started"; readonly at: string; readonly thread: string | null; readonly branch: string }
  | { readonly kind: "accepted"; readonly at: string; readonly head: string; readonly review: string; readonly thread: string | null; readonly programme?: string }
  | { readonly kind: "backlog" | "planned"; readonly at: string; readonly thread: string | null }
  | { readonly kind: "dropped"; readonly at: string; readonly why: string; readonly thread: string | null }
  | { readonly kind: "done"; readonly at: string; readonly pr: number; readonly merge: string | null; readonly thread: string | null };

/** The events that set where an item stands: the moves, and `started`. */
export type MoveEvent = Extract<LifeEvent, { readonly kind: "started" | "backlog" | "planned" | "dropped" }>;

const MOVES: ReadonlySet<string> = new Set(["started", "backlog", "planned", "dropped"]);

/** The item's last move (the events are in time order); undefined when it has none. */
export const lastMove = (life: Lifecycle | undefined): MoveEvent | undefined => life?.events.findLast((e): e is MoveEvent => MOVES.has(e.kind));

const FINALS: ReadonlySet<string> = new Set(["done", "backlog", "planned", "dropped"]);

/** Whether the record carries Done (0174/A): its last `done`, `backlog`, `planned` or `dropped` event is `done`, so a later move wins. */
export const doneOn = (life: Lifecycle | null | undefined): boolean => life?.events.findLast((e) => FINALS.has(e.kind))?.kind === "done";

/**
 * Whether the item's last move stands against a new `done` (0174/A review), read as `statusOf` reads moves (`lastMove`,
 * `started` included): a `dropped` or `backlog` that is still the last move (a drop wins even over a merged PR, D0162.1;
 * a later `braid start` lifts it); and, for an item that was Done and moved again (planned, maybe started), any merge but
 * one after that move (`mergedAt`, the PR's merge time; unknown counts as before it), so the old merged PR doesn't make
 * the reopened item Done. For an item Done by its PR alone (no `done` event, 0174/B), a `planned` move made after the merge
 * stands against that merge; with its merge time unknown nothing does. `statusOf` counts a merged PR by the same rule. `explicit` (`braid edit --status Done`): only a drop or a
 * backlog stands. Callers check `doneOn` first.
 */
export function doneBlocked(life: Lifecycle | null | undefined, mergedAt?: string | null, explicit = false): boolean {
  const events = life?.events ?? [];
  const i = events.findLastIndex((e) => MOVES.has(e.kind));
  const move = events[i];
  if (move === undefined) {
    return false;
  }
  if (move.kind === "dropped" || move.kind === "backlog") {
    return true;
  }
  if (explicit) {
    return false;
  }
  const merged = Date.parse(mergedAt ?? "");
  if (!events.slice(0, i).some((e) => e.kind === "done")) {
    return events.some((e) => e.kind === "planned" && merged <= Date.parse(e.at));
  }
  return Number.isNaN(merged) || merged <= Date.parse(move.at);
}

export interface Lifecycle {
  readonly id: string;
  readonly events: readonly LifeEvent[];
}

/** `lifecycle/0075-A.json` for `0075/A`. */
export const lifecyclePath = (id: string): string => `${LIFECYCLE_FOLDER}/${id.replace("/", "-")}.json`;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);

function eventOf(v: unknown): LifeEvent | null {
  if (!isObj(v) || typeof v["at"] !== "string") {
    return null;
  }
  if (v["kind"] === "reserved" && typeof v["folder"] === "string") {
    return { kind: "reserved", at: v["at"], thread: strOrNull(v["thread"]), folder: v["folder"] };
  }
  if (v["kind"] === "started" && typeof v["branch"] === "string") {
    return { kind: "started", at: v["at"], thread: strOrNull(v["thread"]), branch: v["branch"] };
  }
  if (v["kind"] === "accepted" && typeof v["head"] === "string") {
    return { kind: "accepted", at: v["at"], head: v["head"], review: typeof v["review"] === "string" ? v["review"] : "", thread: strOrNull(v["thread"]), ...(typeof v["programme"] === "string" ? { programme: v["programme"] } : {}) };
  }
  if (v["kind"] === "backlog" || v["kind"] === "planned") {
    return { kind: v["kind"], at: v["at"], thread: strOrNull(v["thread"]) };
  }
  if (v["kind"] === "dropped") {
    return { kind: "dropped", at: v["at"], why: typeof v["why"] === "string" ? v["why"] : "", thread: strOrNull(v["thread"]) };
  }
  if (v["kind"] === "done" && typeof v["pr"] === "number") {
    return { kind: "done", at: v["at"], pr: v["pr"], merge: strOrNull(v["merge"]), thread: strOrNull(v["thread"]) };
  }
  // A kind a newer CLI added: skipped, the rest still read.
  return null;
}

/** The lifecycle a file holds; null when it doesn't parse or its id doesn't match its name. */
export function parseLifecycle(path: string, text: string): Lifecycle | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(v) || typeof v["id"] !== "string" || lifecyclePath(v["id"]) !== path) {
    return null;
  }
  const events = (Array.isArray(v["events"]) ? v["events"] : []).map(eventOf).filter((e): e is LifeEvent => e !== null);
  return { id: v["id"], events };
}

export const serialiseLifecycle = (l: Lifecycle): string => `${JSON.stringify({ id: l.id, events: l.events }, null, 2)}\n`;

/** Two versions of one file (an offline write replayed over a remote one): both event lists, each event once, in time order. */
export function mergeLifecycle(path: string, ours: string, theirs: string): string {
  const a = parseLifecycle(path, ours);
  const b = parseLifecycle(path, theirs);
  if (b === null) {
    return ours;
  }
  if (a === null) {
    return theirs;
  }
  const seen = new Set<string>();
  const events = [...b.events, ...a.events].filter((e) => {
    const k = JSON.stringify(e);
    return seen.has(k) ? false : (seen.add(k), true);
  });
  events.sort((x, y) => x.at.localeCompare(y.at));
  return serialiseLifecycle({ id: b.id, events });
}

/** Every item's lifecycle from the local refs (no fetch), by item id; a record without `lifecycle/` gives none. */
export function loadLifecycle(root: string): ReadonlyMap<string, Lifecycle> {
  let at: ReturnType<typeof tips>;
  try {
    at = tips(root, REQUESTS);
  } catch {
    // Not a repository: no record.
    return new Map();
  }
  const key = tipsKey(at);
  const cached = cache.get(root);
  if (cached !== undefined && cached.key === key) {
    return cached.map;
  }
  const all = [...currentFiles(root, REQUESTS, at)];
  const files = all.filter(([path]) => path.startsWith(`${LIFECYCLE_FOLDER}/`));
  const texts = readBlobs(root, files.map(([, blob]) => blob), all.filter(([path]) => !path.startsWith(`${LIFECYCLE_FOLDER}/`) && !isHandoffPath(path)).map(([, blob]) => blob));
  const map = byId(files.map(([path]) => path), texts);
  cache.set(root, { key, map, whole: map.size === files.length });
  return map;
}

/** The lifecycles these files hold, by item id; a file that doesn't parse is left out. */
function byId(paths: readonly string[], texts: readonly (string | null)[]): ReadonlyMap<string, Lifecycle> {
  const map = new Map<string, Lifecycle>();
  paths.forEach((path, i) => {
    const l = texts[i] == null ? null : parseLifecycle(path, texts[i]);
    if (l !== null) {
      map.set(l.id, l);
    }
  });
  return map;
}

/** `loadLifecycle` from a write's view of the record branch (0097/H). */
export function viewLifecycle(view: BranchView): ReadonlyMap<string, Lifecycle> {
  const paths = view.paths().filter((path) => path.startsWith(`${LIFECYCLE_FOLDER}/`));
  return byId(paths, view.readMany(paths));
}

/** `loadLifecycle` for a reader that must not miss an event (the artifact prune, 0088/H): null when the record, or one file of it, can't be read. */
export function loadLifecycleWhole(root: string): ReadonlyMap<string, Lifecycle> | null {
  // A map cached by a reader that doesn't say whether it was whole, or before the record stopped being readable, is no answer here.
  cache.delete(root);
  try {
    const map = loadLifecycle(root);
    return cache.get(root)?.whole === true ? map : null;
  } catch {
    return null;
  }
}

/** `loadLifecycle` for the board, read without blocking the process. */
export async function loadLifecycleAsync(root: string): Promise<ReadonlyMap<string, Lifecycle>> {
  let at: Awaited<ReturnType<typeof tipsAsync>>;
  try {
    at = await tipsAsync(root, REQUESTS);
  } catch {
    return new Map();
  }
  const key = tipsKey(at);
  const cached = cache.get(root);
  if (cached !== undefined && cached.key === key) {
    return cached.map;
  }
  const files = [...(await currentFilesAsync(root, REQUESTS, at))].filter(([path]) => path.startsWith(`${LIFECYCLE_FOLDER}/`));
  const texts = await catBatch(root, files.map(([, blob]) => blob));
  const map = byId(files.map(([path]) => path), texts);
  cache.set(root, { key, map });
  return map;
}

const cache = new Map<string, { key: string; map: ReadonlyMap<string, Lifecycle>; whole?: boolean }>();

/** Appends one event to the item's file on the record branch, pushed at once (offline: kept locally, as requests are). */
export function recordEvent(root: string, id: string, event: LifeEvent): WriteResult {
  const path = lifecyclePath(id);
  return writeBranch(root, REQUESTS, (view) => {
    const text = view.read(path);
    const old = text === null ? null : parseLifecycle(path, text);
    const next: Lifecycle = { id, events: [...(old?.events ?? []), event] };
    return { files: new Map([[path, serialiseLifecycle(next)]]), message: `docs(record): ${id} ${event.kind}` };
  });
}

/** The braid number of a lifecycle file, a strand's too; null for any other path. */
const numberOfPath = (path: string): number | null => {
  const m = /^lifecycle\/(\d{4})(?:-[A-Z]+)?\.json$/.exec(path);
  return m === null ? null : Number(m[1]);
};

/**
 * Picks the number of a new braid, one above the highest taken one and the highest on the record, and reserves it on origin with a
 * `reserved` event (0191/A). The pick runs inside the write, so when another clone wrote first it is made again on what that clone wrote.
 * `folderOf` names the braid's folder for a number (null: none left) and may refuse by throwing; nothing is written then. `unreserved`:
 * why it can't be reserved, when that is known before (null: try). Call it holding the record's lock (`lockedBranch`), and create the
 * folder under the same lock. The answer's `unreserved` is why the number isn't reserved, null when it is; `warning` is what the write said (late commits it took in, 0191/B), for the command to say.
 */
export function reserveNumber(root: string, taken: Taken, folderOf: (number: string | null) => string, thread: string | null, unreserved: string | null): { readonly folder: string; readonly unreserved: string | null; readonly unsure?: true; readonly warning?: string } {
  const pick = (paths: Iterable<string>): string => folderOf(nextNumber({ ...taken, numbers: new Set([...taken.numbers, ...[...paths].flatMap((p) => numberOfPath(p) ?? [])]) }));
  if (unreserved !== null) {
    return { folder: pick(currentFiles(root, REQUESTS).keys()), unreserved };
  }
  let folder: string | null = null;
  try {
    const { warning } = writeBranchUnlocked(
      root,
      REQUESTS,
      (view) => {
        folder = pick(view.paths());
        const id = folder.slice(0, 4);
        const event: LifeEvent = { kind: "reserved", at: new Date().toISOString(), thread, folder };
        return { files: new Map([[lifecyclePath(id), serialiseLifecycle({ id, events: [event] })]]), message: `docs(record): ${id} reserved` };
      },
      // On the remote tip when a worktree has the record checked out: that must not stop a plan.
      { mustPush: true, checkedOut: "remote" },
    );
    return { folder: folder ?? "", unreserved: null, ...(warning === null ? {} : { warning }) };
  } catch (error) {
    if (!(error instanceof NotPushedError)) {
      throw error;
    }
    // The last pick stays: if the push did arrive and only its answer was lost, the number is reserved for this very folder.
    return { folder: folder ?? pick(currentFiles(root, REQUESTS).keys()), unreserved: error.why, ...(error.unsure ? { unsure: true as const } : {}) };
  }
}

/**
 * How old a merge the bulk writers (the board's step, `braid clean --yes` over every braid) still record as `done`: an older
 * merged item reads Done from its PR as before, so a first run after an upgrade doesn't write one commit per item ever merged.
 */
export const DONE_RECENT_MS = 14 * 24 * 60 * 60_000;

/** Whether a merged PR merged within `DONE_RECENT_MS` of `now`; false without a merge time. */
export const mergedRecently = (pr: PullRequest, now: Date): boolean => {
  const at = Date.parse(pr.mergedAt ?? "");
  return !Number.isNaN(at) && now.getTime() - at <= DONE_RECENT_MS;
};

/** What a `done` write knows of the merge: the merge commit and time when read, the writer's thread, and whether the user asked for it (`braid edit --status Done`). */
export interface DoneWrite {
  readonly merge?: string | null;
  readonly mergedAt?: string | null;
  readonly thread?: string | null;
  readonly explicit?: boolean;
}

/** The `done` write: nothing when the record already carries Done (another writer saw the merge first), or a move stands against it (`doneBlocked`), as read under the lock. */
function doneChange(id: string, pr: number, w: DoneWrite): (view: BranchView) => BranchChange {
  const path = lifecyclePath(id);
  return (view) => {
    const text = view.read(path);
    const old = text === null ? null : parseLifecycle(path, text);
    if (doneOn(old) || doneBlocked(old, w.mergedAt, w.explicit === true)) {
      return { files: new Map(), message: "" };
    }
    const event: LifeEvent = { kind: "done", at: new Date().toISOString(), pr, merge: w.merge ?? null, thread: w.thread ?? null };
    return { files: new Map([[path, serialiseLifecycle({ id, events: [...(old?.events ?? []), event] })]]), message: `docs(record): ${id} done` };
  };
}

/**
 * A merged strand's `accepted` and `done` as one change of its lifecycle file (0097/N), for the write that also closes its requests:
 * `accepted` null when it is recorded already; `done` as `recordDone` would judge it. No files when neither is due; `done`: whether it is written.
 */
export function acceptedDoneChange(view: BranchView, id: string, accepted: LifeEvent | null, pr: number, w: DoneWrite): { readonly files: Map<string, string>; readonly done: boolean } {
  const path = lifecyclePath(id);
  const text = view.read(path);
  const old = (text === null ? null : parseLifecycle(path, text))?.events ?? [];
  const events = accepted === null ? old : [...old, accepted];
  const due = doneChange(id, pr, w)({ ...view, read: (p) => (p === path ? serialiseLifecycle({ id, events }) : view.read(p)) }).files;
  return due.size > 0 ? { files: new Map(due), done: true } : { files: new Map(accepted === null ? [] : [[path, serialiseLifecycle({ id, events })]]), done: false };
}

/**
 * Records that the item is Done from its merged PR #`pr` (0174/A), one call that checks and writes under the record's
 * lock: a record that carries Done already, or whose last move stands against it (`doneBlocked`), is left alone
 * (`commit` null). The caller has checked that the merge counts (`countedMerge`).
 */
export function recordDone(root: string, id: string, pr: number, w: DoneWrite = {}): WriteResult {
  return writeBranch(root, REQUESTS, doneChange(id, pr, w));
}

/** `recordDone` for the board, without blocking the process. */
export function recordDoneAsync(root: string, id: string, pr: number, w: DoneWrite = {}): Promise<WriteResult> {
  return lockedBranchAsync(root, REQUESTS, () => writeBranchUnlockedAsync(root, REQUESTS, doneChange(id, pr, w)));
}

/** What an item reads as: its status, and the head it was accepted at while its PR waits for the merge (else null). */
export interface ItemStatus {
  readonly status: Status;
  readonly accepted: string | null;
}

/**
 * An item's status, one rule for every reader (0075/B, 0162/A). The stored word is read through `statusWord` (an old
 * word such as `To Do` reads as its new one). A `done` event no later move follows (`doneOn`, 0174/A) reads Done before
 * anything else. The item's last move on the record (`lastMove`) decides first: `dropped`
 * reads Dropped and `backlog` Backlog, whatever the brief or PR says; `planned` lifts a stored Backlog or Dropped to
 * Planned. A stored Backlog or Dropped stays while the record holds no move of its own (`backlog`, `planned`,
 * `dropped`), as Outline did: a `started` event alone doesn't lift it. Then: a merged PR is Done; a stored Done is
 * Done, except next to a PR closed without merging (Planned) or an open PR (stamped by an older CLI before the merge:
 * accepted at that head); a merged PR the item was reopened after (`doneBlocked`, 0174/B) doesn't count, and after a
 * `planned` move it then reads Planned; nor does a stored Done of a reopened item, which reads Planned or, once started again,
 * Working (also with no PR found); an `accepted` event at the open PR's head waits for the merge; a `started` event or a stored
 * Working is Working; else the stored status. `pr` is the item's PR as the board picks it (open, else newest merged,
 * else newest closed); for a braid with strands, pass it only when `goalMerged` says its merge counts. `review`: the
 * item has an open review request; a stored Done whose PR the lookup didn't find then reads Planned, so the request
 * decides the lane and the merge is never dropped (0068, 0069/A, as before 0075).
 */
export function statusOf(storedWord: Status, life: Lifecycle | undefined, pr: PullRequest | null, review = false): ItemStatus {
  // A caller that still holds an older word (an object built before 0162, a test's) reads the same.
  const stored = statusWord(storedWord) ?? storedWord;
  const events = life?.events ?? [];
  const move = lastMove(life);
  if (doneOn(life)) {
    return { status: "Done", accepted: null };
  }
  if (move?.kind === "dropped" || move?.kind === "backlog") {
    return { status: move.kind === "dropped" ? "Dropped" : "Backlog", accepted: null };
  }
  if (stored === "Backlog" || stored === "Dropped") {
    if (move?.kind === "planned") {
      return { status: "Planned", accepted: null };
    }
    if (!events.some((e) => e.kind === "backlog" || e.kind === "planned" || e.kind === "dropped")) {
      return { status: stored, accepted: null };
    }
  }
  if (pr?.state === "merged") {
    if (!doneBlocked(life, pr.mergedAt)) {
      return { status: "Done", accepted: null };
    }
    if (move?.kind === "planned") {
      return { status: "Planned", accepted: null };
    }
  }
  // Reopened: a brief still stamped Done doesn't make it Done again, relaunched or not (0174/B).
  if (stored === "Done" && pr?.state !== "open" && doneBlocked(life, pr?.mergedAt)) {
    return { status: move?.kind === "planned" ? "Planned" : "Working", accepted: null };
  }
  const accepted = pr?.state === "open" ? events.findLast((e) => e.kind === "accepted" && pr.head !== undefined && pr.head.startsWith(e.head.toLowerCase())) : undefined;
  if (stored === "Done") {
    if (pr?.state === "open") {
      // A started move on the record means the item was relaunched after its Done: only an `accepted` event at this
      // head counts as accepted, never the stored word (0187/A, mipi). Without a started event it is an older stamp.
      if (events.some((e) => e.kind === "started")) {
        return { status: "Working", accepted: accepted !== undefined && accepted.kind === "accepted" ? accepted.head : null };
      }
      return { status: "Working", accepted: pr.head ?? "" };
    }
    return pr?.state === "closed" || (pr === null && review) ? { status: "Planned", accepted: null } : { status: "Done", accepted: null };
  }
  if (accepted !== undefined && accepted.kind === "accepted") {
    return { status: "Working", accepted: accepted.head };
  }
  return { status: stored === "Working" || move?.kind === "started" ? "Working" : stored, accepted: null };
}

/**
 * Whether a braid's merged PR into main makes it Done: every strand was Done by then, its PR merged no later than
 * the braid's (a strand stored Done without a merged PR counts as Done before it). An early PR from the braid branch,
 * merged while strands are still open or merged later, doesn't (inbox 2026-11-24-dsyv).
 */
export function goalMerged(pr: PullRequest | null, strands: readonly { readonly status: Status; readonly pr: PullRequest | null }[]): boolean {
  if (pr?.state !== "merged") {
    return false;
  }
  // Without its merge time the merge can't be placed after the strands', so it isn't the braid's merge.
  const at = pr.mergedAt ?? "";
  if (at === "") {
    return false;
  }
  return strands.every((s) => {
    if (s.pr?.state === "merged") {
      return (s.pr.mergedAt ?? "") <= at;
    }
    // A dropped strand doesn't hold the braid's merge (0162/A: `finished`).
    return finished(s.status);
  });
}

type Readable = { readonly number: string; readonly unreadable?: unknown; readonly brief: { readonly status: Status }; readonly strands: readonly { readonly letter: string; readonly unreadable?: unknown; readonly brief: { readonly status: Status } }[] };

/**
 * The merged PR that makes item `id` of `braid` Done (0174/A), or null: a strand's or a story's own merged PR, a braid's
 * only when `goalMerged` counts it (an early PR from the braid branch doesn't). What every writer of `done` checks.
 */
export function countedMerge(braid: Readable, id: string, life: ReadonlyMap<string, Lifecycle>, prs: ReadonlyMap<string, PullRequest>): PullRequest | null {
  const pr = prs.get(id) ?? null;
  if (pr?.state !== "merged") {
    return null;
  }
  if (id !== braid.number || braid.strands.length === 0) {
    return pr;
  }
  const st = braidStatuses(braid, life, prs);
  const strands = braid.strands.map((s) => {
    const sid = `${braid.number}/${s.letter}`;
    return { status: st.get(sid)?.status ?? s.brief.status, pr: prs.get(sid) ?? null };
  });
  return goalMerged(pr, strands) ? pr : null;
}

/** The statuses of a braid and its strands, by item id (`0075`, `0075/A`), from the record, the PRs and the stored statuses. */
export function braidStatuses(
  braid: { readonly number: string; readonly unreadable?: unknown; readonly brief: { readonly status: Status }; readonly strands: readonly { readonly letter: string; readonly unreadable?: unknown; readonly brief: { readonly status: Status } }[] },
  life: ReadonlyMap<string, Lifecycle>,
  prs: ReadonlyMap<string, PullRequest>,
  reviews: ReadonlySet<string> = new Set(),
): Map<string, ItemStatus> {
  const out = new Map<string, ItemStatus>();
  const strands = braid.strands.map((s) => {
    const id = `${braid.number}/${s.letter}`;
    const pr = prs.get(id) ?? null;
    // A stand-in for a brief braid can't read (`Item.unreadable`) keeps its stored value: no record or PR makes it Done.
    const st = s.unreadable === undefined ? statusOf(s.brief.status, life.get(id), pr, reviews.has(id)) : { status: s.brief.status, accepted: null };
    out.set(id, st);
    return { status: st.status, pr };
  });
  const own = prs.get(braid.number) ?? null;
  // A braid's merge counts only when its strands were Done by then; otherwise it is read without that PR.
  const counted = braid.strands.length === 0 || own?.state !== "merged" || goalMerged(own, strands) ? own : null;
  out.set(braid.number, braid.unreadable === undefined ? statusOf(braid.brief.status, life.get(braid.number), counted, reviews.has(braid.number)) : { status: braid.brief.status, accepted: null });
  return out;
}

/** A braid with each item's `brief.status` replaced by what it reads as (`braidStatuses`); the rest unchanged. */
export function withStatuses<B extends { readonly number: string; readonly unreadable?: unknown; readonly brief: { readonly status: Status }; readonly strands: readonly { readonly letter: string; readonly unreadable?: unknown; readonly brief: { readonly status: Status } }[] }>(
  braid: B,
  life: ReadonlyMap<string, Lifecycle>,
  prs: ReadonlyMap<string, PullRequest>,
): B {
  const st = braidStatuses(braid, life, prs);
  const set = <T extends { readonly brief: { readonly status: Status } }>(item: T, id: string): T => {
    const s = st.get(id)?.status ?? item.brief.status;
    return s === item.brief.status ? item : { ...item, brief: { ...item.brief, status: s } };
  };
  return { ...set(braid, braid.number), strands: braid.strands.map((s) => set(s, `${braid.number}/${s.letter}`)) };
}
