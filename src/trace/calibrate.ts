// The weekly allowance (0132/D, 0201/D): what a stretch of work took of the provider's weekly window, in points (percent) of it.
// Between two changes of the provider's percentage the points gained are shared out by usage: a call's part is its share of the
// counted usage the database saw in that stretch, and a programme's, role's or day's points are the sum of its calls' parts.
// So a range's points are what was really gained in it, over as many windows as it spans; no factor over all history is used.
// A new window starts, at 0, when the reset time moves to a later one or the percentage falls by more than 1 point; a fall of 1 is
// rounding, and climbing back gains nothing. What can't be shared out is said, never guessed: points gained while no usage was
// seen (another computer on the account), and usage before the first snapshot or after a window's newest change.
import type { DatabaseSync } from "node:sqlite";
import { SCOPED_WINDOWS } from "../braids/limits.js";
import { dataFingerprint } from "./fingerprint.js";
import { readUsage } from "./stats.js";

export interface Point {
  readonly at: number;
  readonly usedPct: number;
  readonly resetsAt: number | null;
}

export interface Usage {
  readonly at: number;
  readonly effective: number;
}

/** The time between two changes of the percentage: the points gained at its end and the counted usage seen after `from`, up to and with `to`. */
export interface Stretch {
  readonly from: number;
  readonly to: number;
  /** Which window it lies in, counted from the first snapshot's. */
  readonly window: number;
  readonly points: number;
  readonly used: number;
}

export interface Allowance {
  readonly provider: string;
  readonly window: string;
  readonly snapshots: number;
  /** In time order, never overlapping. */
  readonly stretches: readonly Stretch[];
}

/** One part of the usage (a programme, a role, a day) in a range. */
export interface Share {
  readonly points: number;
  /** The usage that counts toward the window, and how much of it lies in no stretch and so has no points. */
  readonly counted: number;
  readonly unshared: number;
  /** For the whole computer: the windows that gained points in the range, and the points gained in it with no usage seen. */
  readonly windows: number;
  readonly unseen: number;
}

const WEEK_MS = 7 * 86_400_000;
/** `resetsAt` jitters by a second or two between snapshots; a later window is days later. */
const RESET_JITTER_MS = 300_000;
/** A provider instance whose newest snapshot is within a day of the newest one of all is still in use. */
const IN_USE_MS = 86_400_000;
/** Two ranges are compared in points only when at least this part of each one's counted usage has points (see `comparable`). */
export const MIN_SHARED = 0.9;

/** The stretches of a weekly window from its snapshots and the usage that counts toward it; both lists in any order. */
export function stretchesOf(points: readonly Point[], usage: readonly Usage[]): Stretch[] {
  const sorted = [...points].sort((a, b) => a.at - b.at);
  const first = sorted[0];
  if (first === undefined) {
    return [];
  }
  const gains: Omit<Stretch, "used">[] = [];
  let window = 0;
  let reset = first.resetsAt;
  let high = first.usedPct;
  let from = first.at;
  let prev = first;
  for (const p of sorted.slice(1)) {
    const later = p.resetsAt !== null && reset !== null && p.resetsAt > reset + RESET_JITTER_MS;
    if (later || p.usedPct < prev.usedPct - 1) {
      window += 1;
      high = 0;
      // A regular reset is a week before the next one. An extra one lies between two snapshots: points already gained since then belong to that time.
      const start = later ? (p.resetsAt as number) - WEEK_MS : Number.NaN;
      from = start > prev.at && start <= p.at ? start : p.usedPct > 0 ? prev.at : p.at;
      reset = p.resetsAt;
    } else {
      reset ??= p.resetsAt;
    }
    if (p.usedPct > high) {
      gains.push({ from, to: p.at, window, points: p.usedPct - high });
      high = p.usedPct;
      from = p.at;
    }
    prev = p;
  }
  const calls = [...usage].sort((a, b) => a.at - b.at);
  let i = 0;
  return gains.map((g) => {
    let used = 0;
    for (; i < calls.length && (calls[i] as Usage).at <= g.to; i++) {
      const u = calls[i] as Usage;
      used += u.at > g.from ? u.effective : 0;
    }
    return { ...g, used };
  });
}

/** Whether a call's model counts toward a provider's window: the provider's family, and a scoped window's own models. */
export function countsFor(provider: string, window: string, model: string): boolean {
  const p = provider.toLowerCase();
  const family = p.includes("claude") ? /^claude-/ : p.includes("codex") ? /^(?:gpt|o\d|codex)/ : null;
  if (family === null || !family.test(model.toLowerCase())) {
    return false;
  }
  const scope = SCOPED_WINDOWS[window];
  if (scope === undefined) {
    return true;
  }
  return scope.only !== undefined ? scope.only.test(model.toLowerCase()) : scope.except === undefined || !scope.except.test(model.toLowerCase());
}

/** A call's part of the weekly allowance: its points, and its usage when it lies in no stretch. Null for a call that doesn't count toward the window. */
export function partOf(a: Allowance, c: Usage & { readonly model: string }): { readonly points: number; readonly unshared: number } | null {
  if (!countsFor(a.provider, a.window, c.model)) {
    return null;
  }
  let lo = 0;
  let hi = a.stretches.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((a.stretches[mid] as Stretch).to < c.at) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  const s = a.stretches[lo];
  return s === undefined || c.at <= s.from || s.used <= 0 ? { points: 0, unshared: c.effective } : { points: (s.points * c.effective) / s.used, unshared: 0 };
}

/** What the whole computer gained in a range: the number of windows with points, and the points with no usage seen (counted where the change was read). */
export function gainedIn(a: Allowance, since: Date, until: Date): Pick<Share, "windows" | "unseen"> {
  const from = since.getTime();
  const to = until.getTime();
  const windows = new Set(a.stretches.filter((s) => s.to >= from && s.from < to).map((s) => s.window));
  const unseen = a.stretches.filter((s) => s.used <= 0 && s.to >= from && s.to < to).reduce((n, s) => n + s.points, 0);
  return { windows: windows.size, unseen };
}

/** The share of the weekly allowance these calls of a range took: the one sum behind the page, `braid stats --window` and the comparison. */
export function shareOf(a: Allowance, calls: readonly (Usage & { readonly model: string })[], range: { readonly since: Date; readonly until: Date }): Share {
  let points = 0;
  let counted = 0;
  let unshared = 0;
  for (const c of calls) {
    const part = partOf(a, c);
    if (part !== null) {
      points += part.points;
      counted += c.effective;
      unshared += part.unshared;
    }
  }
  return { points, counted, unshared, ...gainedIn(a, range.since, range.until) };
}

/**
 * Whether ranges can be compared in points: each has some, and at least MIN_SHARED of its usage could be shared out. Else the part
 * without points would read as less usage, and its days would have no figure though effective usage gives one.
 */
export const comparable = (shares: readonly Share[]): boolean => shares.every((s) => s.points > 0 && s.unshared <= (1 - MIN_SHARED) * s.counted);

/** The part of a range's counted usage that has points, as a whole percentage rounded down; null when no call counts toward the window. */
export const sharedPct = (s: Share): number | null => (s.counted === 0 ? null : Math.floor(100 * (1 - s.unshared / s.counted)));

/** What a range's points leave out, in words; "" for nothing. */
export const leftOut = (s: Share): string =>
  [...(s.unshared > 0 ? [`${((100 * s.unshared) / s.counted).toFixed(1)}% of its usage, which could not be shared out`] : []), ...(s.unseen > 0 ? [`${pointsText(s.unseen)} points gained with no usage seen`] : [])].join(" and ");

/** "of the weekly allowance", with the number of windows when there is more than one: then more than 100 points explain themselves. */
export const ofAllowance = (windows: number): string => `of the weekly allowance${windows > 1 ? `, over ${windows} windows` : ""}`;

export const pointsText = (n: number): string => (n >= 10 ? n.toFixed(1) : n.toFixed(2));

/** The Claude provider instances' snapshots of the weekly window (`seven_day`, else a weekly-looking one), each with its first and newest time. */
function instancesOf(db: DatabaseSync): { provider: string; window: string; first: number; last: number }[] {
  const all = (db.prepare("SELECT provider, window, MIN(at) AS first, MAX(at) AS last FROM limits WHERE used_pct IS NOT NULL GROUP BY provider, window ORDER BY first").all() as unknown as { provider: string; window: string; first: number; last: number }[]).filter((w) => w.provider.toLowerCase().includes("claude"));
  const window = (all.find((w) => w.window === "seven_day") ?? all.find((w) => /seven_day$|week/i.test(w.window)))?.window;
  return all.filter((w) => w.window === window);
}

/**
 * The Claude weekly window with its stretches, or null with no snapshot of one. Of several provider instances the one in use longest
 * counts; the time before its first snapshot is read from the instance used then (it was renamed, or another took over), each cut
 * into stretches by itself, so no point is gained by going from one to the other.
 */
export function weeklyAllowance(db: DatabaseSync): Allowance | null {
  const all = instancesOf(db);
  const newest = Math.max(...all.map((w) => w.last));
  const main = all.find((w) => w.last >= newest - IN_USE_MS);
  if (main === undefined) {
    return null;
  }
  const read = db.prepare("SELECT at, used_pct AS usedPct, resets_at AS resetsAt FROM limits WHERE provider = ? AND window = ? AND used_pct IS NOT NULL AND at < ? ORDER BY at");
  // Usage before the first snapshot or after the last is in no stretch.
  const usage = readUsage(db, new Date(Math.min(...all.map((w) => w.first))), new Date(main.last + 1)).filter((c) => countsFor(main.provider, main.window, c.model));
  let points = read.all(main.provider, main.window, main.last + 1) as unknown as Point[];
  let snapshots = points.length;
  let stretches = stretchesOf(points, usage);
  for (const w of all.filter((o) => o !== main).sort((a, b) => b.last - a.last)) {
    const start = points[0] as Point;
    const older = read.all(w.provider, w.window, start.at) as unknown as Point[];
    const end = older[older.length - 1];
    if (end === undefined) {
      continue;
    }
    const before = stretchesOf(older, usage);
    // The same reset time goes on in the same window: the instance was renamed.
    const same = end.resetsAt !== null && start.resetsAt !== null && Math.abs(end.resetsAt - start.resetsAt) <= RESET_JITTER_MS;
    const shift = (before[before.length - 1]?.window ?? 0) + (same ? 0 : 1);
    stretches = [...before, ...stretches.map((s) => ({ ...s, window: s.window + shift }))];
    snapshots += older.length;
    points = older;
  }
  return { provider: main.provider, window: main.window, snapshots, stretches };
}

let kept: { readonly key: string; readonly value: Allowance | null } | null = null;

/** `weeklyAllowance`, kept in the process until the database file changes: it reads every call since the first limit snapshot, which the board's Metrics page asked for on every request (0141). The CLI and the tests call `weeklyAllowance`. */
export function weeklyAllowanceKept(db: DatabaseSync): Allowance | null {
  const key = dataFingerprint(db);
  if (key !== null && kept?.key === key) {
    return kept.value;
  }
  const value = weeklyAllowance(db);
  kept = key === null ? null : { key, value };
  return value;
}
