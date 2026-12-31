// How fast a usage window is really spent, and where that ends (0135/C): pure. The input is only the window's used percent, never
// tokens or prices. T3 gives whole percents, so the times at which the value stepped carry the speed: a step lies between the last
// reading with the old value and the first with the new one, which makes the speed a range. The readings are kept as runs of one
// value (`[used, first seen, last seen]`): at most 101 in a window, enough for the speed and for the panel's line.

const HOUR = 3_600_000;

/** One whole percent as it was read: the value, and the times (ms) of its first and last reading. */
export type Run = readonly [used: number, from: number, to: number];

/** What is kept of one window (in `pace.json`). */
export interface Measure {
  /** The window's reset (ms); null while T3 shows none (nothing used yet). */
  readonly resetsAt: number | null;
  readonly runs: readonly Run[];
}

export interface Reading {
  readonly used: number;
  readonly resetsAt: number | null;
  /** When T3 took it (ms). */
  readonly at: number;
}

/** Two resets closer than this are the same one: T3's time of a reset may differ by moments between readings. */
export const SAME_RESET_MS = 10 * 60_000;

/** A window shorter than this never changes the number of places. */
export const LONG_WINDOW_MINS = 24 * 60;

/** The most hours the speed looks back. */
export const LOOK_BACK_HOURS = 24;

/** The aim is never closer than this many points to the pause's threshold. */
export const PAUSE_GAP = 3;

/** The whole percent of a reading; T3's own division may give 28.999999999999996 for 29. */
const whole = (used: number): number => Math.floor(used + 1e-6);

const lastOf = (m: Measure): Run | undefined => m.runs[m.runs.length - 1];

/** The newest value read; null with nothing read. */
export const usedOf = (m: Measure): number | null => lastOf(m)?.[0] ?? null;

export interface Added {
  readonly measure: Measure;
  /** The measuring started again: a new window, or a value that fell two points or more with the same reset; null otherwise. */
  readonly event: "new-window" | "reading-drop" | null;
}

/**
 * Adds one reading. An older or equal one changes nothing, unless the last one lies in the future (the clock was set back): then the
 * measuring starts again, as it does for another reset and for a value that fell by two points or more. One point down is noise.
 */
export function addReading(was: Measure | undefined, r: Reading, now: number): Added {
  const used = whole(r.used);
  const fresh: Measure = { resetsAt: r.resetsAt, runs: [[used, r.at, r.at]] };
  const last = was === undefined ? undefined : lastOf(was);
  if (was === undefined || last === undefined || last[2] > now + 60_000) {
    return { measure: fresh, event: null };
  }
  if (r.at <= last[2]) {
    return { measure: was, event: null };
  }
  const same = was.resetsAt === null || r.resetsAt === null ? was.resetsAt === r.resetsAt : Math.abs(r.resetsAt - was.resetsAt) <= SAME_RESET_MS;
  if (!same) {
    // A window whose reset passed, or came early, is a new one; one that gets its first reset, whose reset moved back or that was
    // never used (its reset moves along) only measures anew.
    const next = was.resetsAt !== null && (r.at >= was.resetsAt - SAME_RESET_MS || (r.resetsAt !== null && r.resetsAt > was.resetsAt));
    return { measure: fresh, event: next && last[0] > 0 ? "new-window" : null };
  }
  if (used < last[0] - 1) {
    return { measure: fresh, event: "reading-drop" };
  }
  // T3's whole percents go back and forth between two neighbours at a step, so one point down keeps the value: it may then read one
  // point high for a while, which is the careful side. A slow real fall still shows, as each reading is compared with the kept value.
  const runs: Run[] = used <= last[0] ? [...was.runs.slice(0, -1), [last[0], last[1], r.at]] : [...was.runs, [used, r.at, r.at]];
  return { measure: { resetsAt: was.resetsAt, runs }, event: null };
}

export interface Speed {
  /** The first and the last reading measured (ms); `since` is the change of places when nothing was read after it. */
  readonly since: number;
  readonly until: number;
  /** The hours between them. */
  readonly hours: number;
  /** Percent an hour, both ends; null while fewer than the needed hours are measured. */
  readonly low: number | null;
  readonly high: number | null;
}

/** The speed since `after` (the last change of places, ms; null: none), over at most the last 24 hours, once `needHours` are measured. */
export function speedOf(m: Measure, after: number | null, needHours: number): Speed {
  const until = lastOf(m)?.[2] ?? after ?? 0;
  const start = Math.max(after ?? Number.NEGATIVE_INFINITY, until - LOOK_BACK_HOURS * HOUR);
  const runs = m.runs.filter((r) => r[2] >= start).map((r): Run => [r[0], Math.max(r[1], start), r[2]]);
  const first = runs[0];
  const last = runs[runs.length - 1];
  if (first === undefined || last === undefined) {
    return { since: start, until: Math.max(until, start), hours: 0, low: null, high: null };
  }
  const since = first[1];
  const hours = (until - since) / HOUR;
  if (hours < needHours || hours <= 0) {
    return { since, until, hours, low: null, high: null };
  }
  const second = runs[1];
  const before = runs[runs.length - 2];
  if (runs.length < 3 || second === undefined || before === undefined) {
    // Fewer than two steps: the points counted, one either way.
    const points = last[0] - first[0];
    return { since, until, hours, low: Math.max(0, points - 1) / hours, high: (points + 1) / hours };
  }
  // From the first step (between `first`'s last reading and `second`'s first) to the last one, `points` apart.
  const points = last[0] - second[0];
  const longest = (last[1] - first[2]) / HOUR;
  const shortest = (before[2] - second[1]) / HOUR;
  // Since the first step fewer than `points + 1` were used, so a stop in the work shows before the next step.
  const cap = (points + 1) / ((until - second[1]) / HOUR);
  return { since, until, hours, low: Math.min(points / longest, cap), high: Math.min(shortest > 0 ? points / shortest : Number.POSITIVE_INFINITY, cap) };
}

export interface Forecast {
  /** The percent used at the reset, both ends (past 100 when the speed would go on past the limit). */
  readonly low: number;
  readonly high: number;
  /** When the aim is reached (ms): at the higher speed, then at the lower one; null when that end stays within it until the reset. */
  readonly reachedFrom: number | null;
  readonly reachedTo: number | null;
}

/** Where `used` ends at the reset at this speed, from the last reading on; null with no speed, no reset, or a reset already passed. */
export function forecastOf(m: Measure, speed: Speed, aim: number, now: number): Forecast | null {
  const used = usedOf(m);
  if (used === null || speed.low === null || speed.high === null || m.resetsAt === null || m.resetsAt <= now) {
    return null;
  }
  const hours = Math.max(0, m.resetsAt - speed.until) / HOUR;
  const at = (s: number): number => used + s * hours;
  const reached = (s: number): number | null => (used >= aim ? speed.until : at(s) > aim + 1e-9 ? speed.until + ((aim - used) / s) * HOUR : null);
  return { low: at(speed.low), high: at(speed.high), reachedFrom: reached(speed.high), reachedTo: reached(speed.low) };
}

/** The speed (percent an hour) that uses exactly up to the aim at the reset; null with no reset, a passed one, or the aim already reached. */
export function lastingSpeed(m: Measure, aim: number, now: number): number | null {
  const used = usedOf(m);
  const until = lastOf(m)?.[2];
  return used === null || until === undefined || m.resetsAt === null || m.resetsAt <= now || used >= aim ? null : (aim - used) / ((m.resetsAt - until) / HOUR);
}

/** The aim in force: the setting, but never closer than 3 points to where the agents are paused (`threshold`, percent used). */
export const aimInForce = (aimUsed: number, threshold: number): number => Math.max(1, Math.min(aimUsed, threshold - PAUSE_GAP));

/** The hours a window's speed needs: the setting, or a fifth of a window shorter than a day (an hour of a 5-hour session). */
export const neededHours = (hours: number, windowMins: number): number => (windowMins < LONG_WINDOW_MINS ? Math.min(hours, windowMins / 300) : hours);
