// Pauses: braids held back for a provider's usage limit, kept in `.braid/pauses.json` of the main checkout
// (found from any worktree), one record per braid. `braid pause` and `braid resume` write it, and the running board
// for provider limits (`by: board`, 0064 and 0074/C: `claimPauses`, `patchPauses`, `clearPause`); the board and `braid status` read it. A missing file is no pauses. A damaged or unreadable one reads as no pauses with a note, for display
// only: what decides a go text or a release reads `knownPauses` (the answer is then "unknown"), and no write ever overwrites such a file.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { locked, mainCheckout } from "./requests.js";
import { LockError } from "./state.js";

export const PAUSERS = ["coordinator", "pm", "board"] as const;
export type Pauser = (typeof PAUSERS)[number];

/** Who held a braid (a hold's optional `who`): the user, the PM or a coordinator. Older records have none: `by` says it. */
export const HOLDERS = ["user", "pm", "coordinator"] as const;
export type Holder = (typeof HOLDERS)[number];

export const REASONS = ["limit", "hold"] as const;
export type Reason = (typeof REASONS)[number];

/** A thread the board's pause reached: a coordinator, worker, reviewer (any recorded thread) or PM thread from the snapshot; `child` only in older records. */
export interface PauseTarget {
  readonly thread: string;
  readonly kind: "coordinator" | "worker" | "reviewer" | "researcher" | "pm" | "child";
  /** The item (`0064/C`) of a worker or reviewer, the braid of a coordinator, the braids (`0064,0065`) of a PM; a child's parent item. */
  readonly item: string;
  /** The project (T3's folder) the thread is in, for `t3 thread send`. */
  readonly project?: string;
  /** The thread's T3 link, when the snapshot had one. */
  readonly link?: string | null;
}

/** A target without its `Paused:` line when the count ended: still working, stopped without the line, its send failed, or T3 couldn't show it. */
export interface NoAnswer {
  readonly item: string;
  readonly thread: string;
  readonly link: string | null;
  readonly why: "working" | "no line" | "send failed" | "unread";
}

/** What came of the board's pause texts (0074/C): sent by code, the replies counted from the threads. */
export interface Replies {
  /** When the board sent the texts (ISO). */
  readonly sent: string;
  /** `pausing` while the board counts (up to 10 min); `paused` (every target answered), `partial` (some didn't) or `failed` (none could be sent). */
  readonly outcome: "pausing" | "paused" | "partial" | "failed";
  /** Targets that answered, and the number counted (the PM is told, not counted). */
  readonly answered: number;
  readonly total: number;
  /** The threads whose `Paused:` line came. */
  readonly got: readonly string[];
  /** The threads whose send failed twice. */
  readonly failed: readonly string[];
  readonly noAnswer: readonly NoAnswer[];
  /** Why it failed; null otherwise. */
  readonly reason: string | null;
  /** A hold: the board is sending its texts right now, so not every thread is told yet (0086/F). */
  readonly sending?: boolean;
}

/**
 * A resume under way (0074/D): asked for (the Resume now button, `braid resume --limit`, the timer, early resume), tried, and
 * kept while a send fails, so the acting board retries it at each refresh until it is delivered.
 */
export interface Resuming {
  /** Why: `timer` (the resume time came), `early` (a fresh reading is under the threshold), `gone` (the window no longer applies), `now` (the user's button), `cli`. */
  readonly why: string;
  /** When the resume began (ISO). */
  readonly at: string;
  /** True: the board sends each agent its resume text and clears the record. False: it asks the PM (or the pausing thread), who resumes. */
  readonly direct: boolean;
  /** When the PM (or the pausing thread) got the ask; null until then. */
  readonly askedAt: string | null;
  /** Since when a send has failed; null while none has. While set, the acting board retries at each refresh. */
  readonly failedSince: string | null;
  /** The last try (ISO); null: asked for and not tried yet. */
  readonly lastTry: string | null;
  /** The last failure's first line; null when none. */
  readonly error: string | null;
}

/** An older record's 🚦 steering part (0064), read into `replies`. */
interface OldSteering {
  readonly started: string;
  readonly outcome: Replies["outcome"];
  readonly answered?: number | null;
  readonly total?: number;
  readonly noAnswer?: readonly string[];
  readonly reason?: string | null;
}

export interface Pause {
  /** The braid number: `0061`. */
  readonly braid: string;
  /** `limit`: a provider's usage window (0061); `hold`: the user's or the PM's deliberate pause. A record without it is a limit. */
  readonly reason?: Reason;
  /** A hold's words (the user's own); null or absent for a limit. */
  readonly words?: string | null;
  /** The provider instance (`Claude_Everix`), as `BRAID.md` `models` and T3's caches name it; null for a hold. */
  readonly provider: string | null;
  /** The window down to its threshold (`five_hour`) and its label (`Session`); null when not known (`--until` without a reading). */
  readonly window: string | null;
  readonly label: string | null;
  /** The window's usage when paused, 0 to 100; null when not known. */
  readonly usedPercent: number | null;
  /** When the window resets (ISO); null when not known. */
  readonly resetsAt: string | null;
  /** When work resumes (ISO): the reset plus the buffer, or `--until`. */
  readonly resumeAt: string | null;
  /** The scheduled resume task's id (T3 `schedule_task`); null when none was given. */
  readonly task: string | null;
  /** The pausing thread: the coordinator's or the PM's, which the resume task wakes. */
  readonly thread: string;
  /** The kind of thread that recorded it; always one of today's `PAUSERS`, so an older `braid` keeps reading the record (0086/C). */
  readonly by: Pauser;
  /** A hold: who held it (`user`, `pm`, `coordinator`); absent in older records, where `by` says it. */
  readonly who?: Holder;
  /** A hold: what it waits for ("the T3 restart", "the user's go"); absent or null when not said. */
  readonly waitsFor?: string | null;
  /** A hold made for a programme (`braid pause --programme <slug>`): its slug; `braid resume --programme` clears only these. */
  readonly programme?: string;
  /** A hold made by Hold all (0086/F): when it was pressed (ISO). Go all releases these and no other record. */
  readonly all?: string;
  /**
   * The second holder of a braid that Hold all also holds (0086/F): who and why only. The record's own fields are the first holder;
   * `targets`, `replies`, `stop`, `live` and `limit` belong to the braid, whoever holds it. Lifting one holder leaves the other.
   */
  readonly heldAll?: Pause;
  /** A Hold all hold: the board's last look at T3's live list (signed in): its threads and their delegated children still running. */
  readonly live?: { readonly at: string; readonly still: readonly StopThread[] };
  /** When it was paused (ISO). */
  readonly at: string;
  /** `by: board`: the threads it paused (the resume sends to each). */
  readonly targets?: readonly PauseTarget[];
  /** `by: board`: the pause texts' replies (an older record's `steering` part is read into it). */
  readonly replies?: Replies;
  /** `by: board`: the threads already sent their resume message (a failed send is retried for the others only). */
  readonly resumed?: readonly string[];
  /** A resume under way (0074/D); absent while none is. */
  readonly resuming?: Resuming;
  /** The board's stop of the braid's working threads through T3's MCP (0080/E); absent when it stopped nothing (signed out). */
  readonly stop?: Stop;
  /** A hold placed over a limit pause (0086/E): that limit record, kept under the hold and put back by its Go. */
  readonly limit?: Pause;
  /** In memory only: a hold read from an older plan's `hold:` / `state: held` (`holdsOf`), with no record the board could act on. */
  readonly fromPlan?: true;
}

/** A thread of a braid as the stop names it on the card. */
export interface StopThread {
  readonly item: string;
  readonly thread: string;
  /** Why T3 refused the stop (refused only). */
  readonly why?: string;
}

/**
 * The board's stop (0080/E): the working top-level threads it interrupted with `stop: true` before its texts (children stop with their
 * parent), those T3 refused and why, and the threads of the braid still running at the last live list after it.
 */
export interface Stop {
  /** When the board stopped them (ISO). */
  readonly at: string;
  readonly stopped: readonly string[];
  readonly refused: readonly StopThread[];
  readonly still: readonly StopThread[];
  /** Whether the "still working" push went (once, 2 minutes after the stop). */
  readonly pushed: boolean;
}

export interface PausesRead {
  readonly pauses: readonly Pause[];
  /** Why the file was read as no pauses (or some records were left out); null when it read cleanly or is missing. */
  readonly note: string | null;
}

export function pausesFile(root: string): string {
  return join(mainCheckout(root), ".braid", "pauses.json");
}

/** A pause's reason; a record without one is a limit. */
export const reasonOf = (p: Pick<Pause, "reason">): Reason => p.reason ?? "limit";

/** Who held a hold: its `who`, else the thread kind that recorded it. */
export const holderOf = (p: Pick<Pause, "who" | "by">): Holder | "board" => p.who ?? p.by;

const isIso = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
const strOrNull = (v: unknown): v is string | null => v === null || typeof v === "string";

function valid(v: unknown): v is Pause {
  if (typeof v !== "object" || v === null) {
    return false;
  }
  const p = v as Record<string, unknown>;
  return (
    typeof p.braid === "string" &&
    /^\d{4}$/.test(p.braid) &&
    (p.reason === undefined || (REASONS as readonly unknown[]).includes(p.reason)) &&
    (p.reason === "hold" ? p.provider === null && p.resumeAt === null && typeof p.words === "string" && p.words !== "" : typeof p.provider === "string" && p.provider !== "" && isIso(p.resumeAt)) &&
    strOrNull(p.window) &&
    strOrNull(p.label) &&
    (p.usedPercent === null || typeof p.usedPercent === "number") &&
    (p.resetsAt === null || isIso(p.resetsAt)) &&
    strOrNull(p.task) &&
    typeof p.thread === "string" &&
    (PAUSERS as readonly unknown[]).includes(p.by) &&
    isIso(p.at) &&
    (p.waitsFor === undefined || strOrNull(p.waitsFor)) &&
    (p.programme === undefined || (typeof p.programme === "string" && p.programme !== "")) &&
    (p.all === undefined || isIso(p.all)) &&
    (p.heldAll === undefined || valid(p.heldAll)) &&
    (p.targets === undefined || (Array.isArray(p.targets) && p.targets.every((t: unknown) => typeof t === "object" && t !== null && typeof (t as PauseTarget).thread === "string" && typeof (t as PauseTarget).item === "string"))) &&
    (p.steering === undefined || (typeof p.steering === "object" && p.steering !== null && typeof (p.steering as OldSteering).outcome === "string" && isIso((p.steering as OldSteering).started))) &&
    (p.replies === undefined || (typeof p.replies === "object" && p.replies !== null && typeof (p.replies as Replies).outcome === "string" && isIso((p.replies as Replies).sent)))
  );
}

/** A record as stored: an older one's `steering` part becomes `replies` (its counts and its no-answer names); a `who` this version doesn't know is dropped, not the record. */
function upgrade(p: Pause & { readonly steering?: OldSteering }): Pause {
  const { steering, ...all } = p;
  const rest: Pause = all.who === undefined || (HOLDERS as readonly unknown[]).includes(all.who) ? all : (({ who: _who, ...r }) => r)(all);
  if (steering === undefined || rest.replies !== undefined) {
    return rest;
  }
  const noAnswer = (steering.noAnswer ?? []).map((item): NoAnswer => ({ item, thread: "", link: null, why: "working" }));
  return { ...rest, replies: { sent: steering.started, outcome: steering.outcome, answered: steering.answered ?? 0, total: steering.total ?? 0, got: [], failed: [], noAnswer, reason: steering.reason ?? null } };
}

/** Reads the file: missing is no pauses; unreadable JSON or not a list is no pauses with a note; bad records are left out with a note. */
export function readPausesFile(file: string): PausesRead {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    return { pauses: [], note: (error as NodeJS.ErrnoException).code === "ENOENT" ? null : `${file} could not be read` };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { pauses: [], note: `${file} is not valid JSON (${(error as Error).message})` };
  }
  if (!Array.isArray(parsed)) {
    return { pauses: [], note: `${file} is not a list of pauses` };
  }
  const pauses = parsed.filter(valid).map(upgrade);
  const bad = parsed.length - pauses.length;
  return { pauses, note: bad === 0 ? null : `${file}: ${bad} record${bad === 1 ? "" : "s"} not readable, left out` };
}

/** The hold file can't be read or parsed (0086/F): nothing is released or overwritten. A `LockError`, so every command and action says it. */
export class PausesError extends LockError {
  constructor(note: string) {
    super(`the hold file is unreadable, so nothing changed: ${note}. Repair the file, then try again`);
  }
}

/** The records as stored, for a write over them: refused when anything of the file can't be read, as the write would drop it. */
function stored(file: string): readonly Pause[] {
  const { pauses, note } = readPausesFile(file);
  if (note !== null) {
    throw new PausesError(note);
  }
  return pauses;
}

export type KnownPauses = { readonly pauses: readonly Pause[]; readonly note: null } | { readonly pauses: null; readonly note: string };

/**
 * The records, for a decision to send a go text or to release (0086/F): read under the writers' lock, so no write is half done, and
 * "unknown" (`pauses: null`, with why) when the file can't be read or parsed, in whole or in part. Never "no hold".
 */
export function knownPauses(root: string): KnownPauses {
  try {
    const file = pausesFile(root);
    const { pauses, note } = locked(file, () => readPausesFile(file), "the pauses store");
    return note === null ? { pauses, note } : { pauses: null, note };
  } catch (error) {
    return { pauses: null, note: error instanceof Error ? error.message : String(error) };
  }
}

/** `knownPauses`, refusing (`PausesError`) when unknown. */
export function readablePauses(root: string): readonly Pause[] {
  const known = knownPauses(root);
  if (known.pauses === null) {
    throw new PausesError(known.note);
  }
  return known.pauses;
}

function writePauses(file: string, list: readonly Pause[]): void {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(list, null, 2)}\n`);
  renameSync(tmp, file);
}

/**
 * Changes the whole list under the lock: `change` gets the records as stored and returns the new list (null: leave the file alone)
 * and what to return. For changes of several records at once (`holdProgramme`, `goProgramme`).
 */
export function editPauses<T>(root: string, change: (list: readonly Pause[]) => { readonly next: readonly Pause[] | null; readonly out: T }): T {
  const file = pausesFile(root);
  return locked(
    file,
    () => {
      const { next, out } = change(stored(file));
      if (next !== null) {
        writePauses(file, next);
      }
      return out;
    },
    "the pauses store",
  );
}

export function loadPauses(root: string): PausesRead {
  return readPausesFile(pausesFile(root));
}

/** The same pause apart from when it was recorded. */
function same(a: Pause, b: Pause): boolean {
  return JSON.stringify({ ...a, at: "" }) === JSON.stringify({ ...b, at: "" });
}

/**
 * Records a braid's pause, replacing an earlier one of the same braid. `unchanged`: the same pause was already
 * recorded (the file is left alone). A damaged file is left as it is (`PausesError`).
 */
export function setPause(root: string, pause: Pause): "recorded" | "updated" | "unchanged" {
  const file = pausesFile(root);
  return locked(
    file,
    () => {
      const list = stored(file);
      const old = list.find((p) => p.braid === pause.braid);
      if (old !== undefined && same(old, pause)) {
        return "unchanged";
      }
      writePauses(file, [...list.filter((p) => p.braid !== pause.braid), pause]);
      return old === undefined ? "recorded" : "updated";
    },
    "the pauses store",
  );
}

/**
 * The board's claim (0064): adds each record whose braid has none yet, in one `locked()` call, and returns those it added. A braid
 * with any record (a hold, another board's or a coordinator's pause) is left alone, so a second board or a later refresh adds nothing.
 */
export function claimPauses(root: string, records: readonly Pause[]): Pause[] {
  if (records.length === 0) {
    return [];
  }
  const file = pausesFile(root);
  return locked(
    file,
    () => {
      const { pauses: list, note } = readPausesFile(file);
      if (note !== null) {
        return [];
      }
      const added = records.filter((r) => !list.some((p) => p.braid === r.braid));
      if (added.length > 0) {
        writePauses(file, [...list, ...added]);
      }
      return added;
    },
    "the pauses store",
  );
}

/** The board's own records: what `patchPauses` changes unless told otherwise. */
export const byBoard = (p: Pause): boolean => p.by === "board";

/** Changes the board's records of these braids under the lock (`change` gets each and returns the new one); records of others, or not `by: board` (`which`: a hold), stay. Returns the new records. */
export function patchPauses(root: string, braids: readonly string[], change: (p: Pause) => Pause, which: (p: Pause) => boolean = byBoard): Pause[] {
  const file = pausesFile(root);
  return locked(
    file,
    () => {
      const { pauses: list, note } = readPausesFile(file);
      if (note !== null) {
        return [];
      }
      const out: Pause[] = [];
      const next = list.map((p) => {
        if (!which(p) || !braids.includes(p.braid)) {
          return p;
        }
        const n = change(p);
        out.push(n);
        return n;
      });
      if (out.length > 0) {
        writePauses(file, next);
      }
      return out;
    },
    "the pauses store",
  );
}

/**
 * `.braid/resumed.json`: per provider, when a resume was asked for by hand (Resume now, `braid resume --limit`); and per programme
 * (`programme:<slug>` keys, 0086/C), when its hold was last let go, after which an older plan's own hold no longer reads.
 */
export function resumedFile(root: string): string {
  return join(mainCheckout(root), ".braid", "resumed.json");
}

/** When a resume of `provider` was last asked for by hand (ms), or 0. A file that can't be read is none. */
export function resumedAt(root: string, provider: string): number {
  try {
    const parsed: unknown = JSON.parse(readFileSync(resumedFile(root), "utf8"));
    const v = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>)[provider] : undefined;
    return typeof v === "string" && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : 0;
  } catch {
    return 0;
  }
}

/**
 * Records that a resume of these providers was asked for by hand at `at` (0074/D): the board pauses them again only on a reading
 * checked after it, so T3's cache from before a reset can't undo the click. A later time only moves it forward.
 */
export function markResumed(root: string, providers: readonly string[], at: Date): void {
  if (providers.length === 0) {
    return;
  }
  const file = resumedFile(root);
  locked(
    file,
    () => {
      let map: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
        map = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
      } catch {
        // missing or damaged: start over
      }
      for (const p of providers) {
        const old = typeof map[p] === "string" ? Date.parse(map[p]) : 0;
        if (!(old >= at.getTime())) {
          map[p] = at.toISOString();
        }
      }
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, `${JSON.stringify(map, null, 2)}\n`);
      renameSync(tmp, file);
    },
    "the pauses store",
  );
}

/** Changes one braid's limit record of any pauser under the lock (`change` gets it and returns the new one); null when it has none (a hold is never changed). */
export function patchPause(root: string, braid: string, change: (p: Pause) => Pause): Pause | null {
  const file = pausesFile(root);
  return locked(
    file,
    () => {
      const { pauses: list, note } = readPausesFile(file);
      if (note !== null) {
        return null;
      }
      const old = list.find((p) => p.braid === braid && reasonOf(p) === "limit");
      if (old === undefined) {
        return null;
      }
      const next = change(old);
      writePauses(file, list.map((p) => (p === old ? next : p)));
      return next;
    },
    "the pauses store",
  );
}

/**
 * Clears a braid's pause; returns the record cleared, or null when it wasn't paused (nothing is written). With `only`, a record
 * it rejects is left alone and null returned: the board and `braid resume --limit` clear a limit pause only, never a hold.
 */
export function clearPause(root: string, braid: string, only: (p: Pause) => boolean = () => true): Pause | null {
  const file = pausesFile(root);
  if (!readPausesFile(file).pauses.some((p) => p.braid === braid && only(p))) {
    return null;
  }
  return locked(
    file,
    () => {
      const { pauses: list, note } = readPausesFile(file);
      if (note !== null) {
        return null;
      }
      const found = list.find((p) => p.braid === braid) ?? null;
      const old = found !== null && only(found) ? found : null;
      if (old !== null) {
        writePauses(file, list.filter((p) => p.braid !== braid));
      }
      return old;
    },
    "the pauses store",
  );
}
