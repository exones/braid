// The places (0135/C): how many stories and strands are worked on at once, and the rule that changes the number. Pure (no Node.js):
// the page uses it too. What takes a place is in taken.ts.
import type { Forecast } from "./speed.js";

/** A started item holds no place once nothing has worked on it for this long (0135/M); the board's 24 hours (`STALE_MS`) stay for its stale mark and for who goes on without a free place. */
export const QUIET_MS = 2 * 60 * 60_000;

/** A story or strand that takes a place. */
export interface TakenPlace {
  /** The served project's name, as the board's page names it. */
  readonly project: string;
  /** `0135/C`, or `0033` for a story. */
  readonly id: string;
  /** Counted because a sign of its last work couldn't be read (0135/L). */
  readonly unchecked?: true;
}

export interface PlaceRule {
  /** Points under the aim at which a place more may help. */
  readonly room: number;
  /** The least hours between two changes. */
  readonly hours: number;
  readonly min: number;
  readonly max: number;
}

/** One long window as the rule reads it: its aim in force, and its forecast (null: not known yet). */
export interface LongWindow {
  readonly aim: number;
  readonly forecast: Forecast | null;
}

export interface RuleInput {
  readonly places: number | null;
  /** The places taken over every served project; null when one of them couldn't be counted. */
  readonly taken: number | null;
  readonly changedAt: number | null;
  readonly now: number;
  /** The provider is paused for its limit. */
  readonly paused: boolean;
  /** The last reading is recent enough (`pace-stale`). */
  readonly fresh: boolean;
  readonly windows: readonly LongWindow[];
  /** The share (0 to 1) of the measured time in which every place was taken. */
  readonly fullShare: number;
}

/**
 * Why the places changed or stayed: `start` (the first number), `bounds` (`min` or `max` was set past it), `fewer` and `more` change them;
 * the others keep them.
 */
export const VERDICTS = ["start", "bounds", "fewer", "more", "count-unknown", "paused", "no-reading", "measuring", "too-soon", "at-min", "at-max", "room-free", "steady"] as const;
export type Verdict = (typeof VERDICTS)[number];

const EPS = 1e-9;

export const middle = (f: Forecast): number => (f.low + f.high) / 2;
/** The whole range above the aim: at this speed the aim is reached before the reset. */
export const above = (f: Forecast, aim: number): boolean => f.low > aim + EPS;
/** Room left: the middle more than `room` points under the aim, and the whole range under it. */
export const roomLeft = (f: Forecast, aim: number, room: number): boolean => middle(f) < aim - room - EPS && f.high < aim - EPS;

/** One step of the rule: the number of places after it, and why. */
export function decide(input: RuleInput, rule: PlaceRule): { readonly places: number | null; readonly why: Verdict } {
  const { places, taken, windows } = input;
  const within = (n: number): number => Math.min(rule.max, Math.max(rule.min, n));
  const keep = (why: Verdict): { places: number | null; why: Verdict } => ({ places, why });
  if (places === null) {
    return taken === null ? keep("count-unknown") : { places: within(taken), why: "start" };
  }
  if (within(places) !== places) {
    return { places: within(places), why: "bounds" };
  }
  if (taken === null) {
    return keep("count-unknown");
  }
  if (input.paused) {
    return keep("paused");
  }
  if (!input.fresh || windows.length === 0) {
    return keep("no-reading");
  }
  const known = windows.flatMap((w) => (w.forecast === null ? [] : [{ aim: w.aim, forecast: w.forecast }]));
  const over = known.some((w) => above(w.forecast, w.aim));
  if (!over && known.length < windows.length) {
    return keep("measuring");
  }
  const room = !over && known.every((w) => roomLeft(w.forecast, w.aim, rule.room));
  if (!over && !room) {
    return keep("steady");
  }
  if (input.changedAt !== null && input.now - input.changedAt < rule.hours * 3_600_000) {
    return keep("too-soon");
  }
  if (over) {
    return places <= rule.min ? keep("at-min") : { places: places - 1, why: "fewer" };
  }
  if (input.fullShare <= 0.5 + EPS) {
    return keep("room-free");
  }
  return places >= rule.max ? keep("at-max") : { places: places + 1, why: "more" };
}

/** A span of time (ms) in which every place was taken. */
export type Span = readonly [from: number, to: number];

/** Adds a span, joined to the last one when they touch; spans that ended before `keepFrom` go. */
export function addSpan(spans: readonly Span[], span: Span, keepFrom: number): Span[] {
  const last = spans[spans.length - 1];
  const joined: Span[] = last !== undefined && span[0] <= last[1] ? [...spans.slice(0, -1), [last[0], Math.max(last[1], span[1])]] : [...spans, span];
  return joined.filter((s) => s[1] >= keepFrom);
}

/** The share of `from` to `to` the spans cover. */
export function shareOf(spans: readonly Span[], from: number, to: number): number {
  const covered = spans.reduce((sum, s) => sum + Math.max(0, Math.min(to, s[1]) - Math.max(from, s[0])), 0);
  return to <= from ? 0 : covered / (to - from);
}
