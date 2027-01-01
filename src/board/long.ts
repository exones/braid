// Long turns (0086/J, docs/board.md "Long turn"): a thread whose turn has run for an hour, or past the runtime it declared,
// is marked. Pure: the cards (src/board/model.ts) and the programmes (src/board/programme.ts) read it. A turn's start is T3's
// own when the read says it, else the first refresh that saw the run (the alarm clock).
import type { LongRun } from "../braids/longruns.js";
import type { BrokeMark } from "./climb.js";
import { clock } from "./pause.js";
import type { T3 } from "./t3.js";

/** How long one turn may run before it is marked. */
export const LONG_MS = 60 * 60_000;

/** How long a thread on a long turn must have done nothing visible before anyone is told: one that works is only marked on its card. */
export const QUIET_MS = 15 * 60_000;

/** A thread whose turn is long: what the card says, and what one push is keyed on (the thread and the run). */
export interface LongTurn {
  readonly thread: string;
  readonly run: string;
  /** When the turn began, or was first seen (ISO). */
  readonly since: string;
  readonly text: string;
  readonly link: string | null;
  /** The declared time it ran past (ISO), when it declared one. */
  readonly past?: string;
  /** True while the thread did something in the last `QUIET_MS`: the card marks the turn, and nobody is told. */
  readonly working?: true;
  /** The card's line of the alarm's climb (src/board/climb.ts). */
  readonly told?: string;
  readonly alarm?: BrokeMark;
}

/** What `longTurnOf` needs of the board's signals. */
export interface LongSignals {
  readonly now: Date;
  /** When the board first saw this run of the thread (ISO); null when it hadn't. Absent: never. */
  readonly turnSeen?: (thread: string, run: string) => string | null;
  /** The declared long runs by thread. Absent: none. */
  readonly longRuns?: ReadonlyMap<string, LongRun>;
}

/** `72 min` as "1 h 12 min". */
export function turnSpan(ms: number): string {
  const min = Math.floor(ms / 60_000);
  const [h, m] = [Math.floor(min / 60), min % 60];
  return h === 0 ? `${m} min` : `${h} h${m === 0 ? "" : ` ${m} min`}`;
}

/**
 * The long turn of `thread`, named `who` ("0086/J worker"), or null. `saw` is called for every turn under way, so the clock
 * notes its first sighting. A turn waiting on a question or an approval isn't marked: it waits on the user. A declared run
 * of this turn holds the mark off until its time; it never makes it earlier.
 */
export function longTurnOf(thread: string, who: string, t3: T3, sig: LongSignals, saw: (thread: string, run: string) => void): LongTurn | null {
  const turn = t3.turns?.get(thread);
  if (turn === undefined) {
    return null;
  }
  saw(thread, turn.run);
  const since = turn.startedAt ?? sig.turnSeen?.(thread, turn.run) ?? null;
  const ran = since === null ? 0 : sig.now.getTime() - Date.parse(since);
  if (since === null || !(ran >= LONG_MS) || turn.pending > 0) {
    return null;
  }
  const declared = sig.longRuns?.get(thread);
  const mine = declared !== undefined && declared.run === turn.run ? declared : undefined;
  if (mine !== undefined && sig.now.getTime() < Date.parse(mine.until)) {
    return null;
  }
  const past = mine === undefined ? "" : ` (past its declared run until ${clock(mine.until, sig.now)}${mine.what === "" ? "" : `: ${mine.what}`})`;
  const working = turn.activeAt !== undefined && sig.now.getTime() - Date.parse(turn.activeAt) < QUIET_MS;
  return { thread, run: turn.run, since, link: turn.link, ...(mine === undefined ? {} : { past: mine.until }), ...(working ? { working } : {}), text: `Long turn: the ${who}, ${turnSpan(ran)} on one turn${past}` };
}
