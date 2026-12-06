// The calibration (0132/D): effective usage turned into "% of a provider's window". Per provider window and reset period the
// snapshots are cut at the points where the percentage changed; each stretch between two change points gives a factor
// (percent gained per unit of effective usage the database saw in it). A stretch where the percentage rose with no usage
// seen is excluded (not fitted) and its percent is the *unseen share*: usage the database can't see (another machine on the
// account, a provider it doesn't read). A stretch where the percentage fell (a reset) is excluded too. The factor is
// sum(percent) over sum(usage) of the kept stretches; its spread is the quartiles of the stretches' own factors, each weighted by the usage it saw (a short stretch counts little), and the
// number of stretches it rests on is reported with it.
import type { DatabaseSync } from "node:sqlite";
import { SCOPED_WINDOWS } from "../braids/limits.js";
import { dataFingerprint } from "./fingerprint.js";
import { pushTo } from "./group.js";
import { readEffective } from "./stats.js";

export interface Point {
  readonly at: number;
  readonly usedPct: number;
  readonly resetsAt: number | null;
}

export interface Usage {
  readonly at: number;
  readonly effective: number;
}

export interface Calibration {
  readonly provider: string;
  readonly window: string;
  /** Percent of the window per unit of effective usage; null when fewer than `MIN_STRETCHES` stretches are usable. */
  readonly factor: number | null;
  /** The quartiles of the stretches' own factors (same unit). */
  readonly low: number | null;
  readonly high: number | null;
  /** Stretches (pairs of change points) the factor rests on. */
  readonly stretches: number;
  readonly snapshots: number;
  /** Stretches left out: the percentage rose with no usage seen, or fell. */
  readonly excluded: { readonly noUsage: number; readonly fell: number };
  /** The share of the percent gained that no seen usage explains, 0 to 1; null with no gain at all. */
  readonly unseenShare: number | null;
  /** Why there is no factor, else null. */
  readonly note: string | null;
}

export const MIN_STRETCHES = 1;

const WEEK_MS = 7 * 86_400_000;
/** The windows that run one week (`seven_day`, `seven_day_fable`): their usage is 0 at the start of each period, which is its reset time minus a week. */
const weekly = (window: string): boolean => /^seven_day/.test(window);

/** The reset period a point belongs to: its reset time to the 5 minute, so jitter in `resetsAt` does not split a period. */
const period = (p: Point): number => (p.resetsAt === null ? -1 : Math.round(p.resetsAt / 300_000));

/** The q-quantile of values weighted by `weight` (each value sits at the middle of its share of the total weight, between neighbours interpolated). A short stretch has a noisy factor and little weight, so it can't pull the spread away from the point. */
const quantile = (sorted: readonly { readonly value: number; readonly weight: number }[], q: number): number => {
  const total = sorted.reduce((s, x) => s + x.weight, 0);
  let cum = 0;
  const at = sorted.map((x) => {
    const pos = (cum + x.weight / 2) / total;
    cum += x.weight;
    return { pos, value: x.value };
  });
  const first = at[0] as { pos: number; value: number };
  if (q <= first.pos) {
    return first.value;
  }
  for (let i = 1; i < at.length; i++) {
    const a = at[i - 1] as { pos: number; value: number };
    const b = at[i] as { pos: number; value: number };
    if (q <= b.pos) {
      return a.value + ((b.value - a.value) * (q - a.pos)) / (b.pos - a.pos);
    }
  }
  return (at[at.length - 1] as { value: number }).value;
};

/** The calibration of one window from its snapshots and the usage the database saw; both lists in any order. */
export function calibrate(provider: string, window: string, points: readonly Point[], usage: readonly Usage[]): Calibration {
  const sortedUsage = [...usage].sort((a, b) => a.at - b.at);
  const sum = (from: number, to: number): number => {
    let s = 0;
    for (const u of sortedUsage) {
      if (u.at > to) {
        break;
      }
      if (u.at > from) {
        s += u.effective;
      }
    }
    return s;
  };
  const byPeriod = new Map<number, Point[]>();
  for (const p of [...points].sort((a, b) => a.at - b.at)) {
    pushTo(byPeriod, period(p), p);
  }
  // A weekly window starts each period at 0%: that start is a known point, so one snapshot already gives a stretch (the whole period so far).
  if (weekly(window)) {
    for (const list of byPeriod.values()) {
      const first = list[0] as Point;
      if (first.resetsAt !== null && first.resetsAt - WEEK_MS < first.at) {
        list.unshift({ at: first.resetsAt - WEEK_MS, usedPct: 0, resetsAt: first.resetsAt });
      }
    }
  }
  const factors: { pct: number; used: number }[] = [];
  let noUsage = 0;
  let fell = 0;
  let unseenPct = 0;
  let gainedPct = 0;
  for (const list of byPeriod.values()) {
    // The change points: the first snapshot, and each snapshot whose percentage differs from the one before.
    const marks: Point[] = [];
    list.forEach((p, i) => {
      if (i === 0 || p.usedPct !== (list[i - 1] as Point).usedPct) {
        marks.push(p);
      }
    });
    for (let i = 1; i < marks.length; i++) {
      const a = marks[i - 1] as Point;
      const b = marks[i] as Point;
      const gained = b.usedPct - a.usedPct;
      if (gained < 0) {
        fell += 1;
        continue;
      }
      const used = sum(a.at, b.at);
      gainedPct += gained;
      if (used <= 0) {
        noUsage += 1;
        unseenPct += gained;
        continue;
      }
      factors.push({ pct: gained, used });
    }
  }
  const totalPct = factors.reduce((s, f) => s + f.pct, 0);
  const totalUsed = factors.reduce((s, f) => s + f.used, 0);
  const own = factors.map((f) => ({ value: f.pct / f.used, weight: f.used })).sort((a, b) => a.value - b.value);
  const base = { provider, window, stretches: factors.length, snapshots: points.length, excluded: { noUsage, fell }, unseenShare: gainedPct > 0 ? unseenPct / gainedPct : null };
  if (factors.length < MIN_STRETCHES) {
    return { ...base, factor: null, low: null, high: null, note: `${factors.length} usable stretch${factors.length === 1 ? "" : "es"} between snapshots (needs ${MIN_STRETCHES}); the percentage has changed too rarely, or with no usage seen` };
  }
  // The point is the weighted median, the same weighting as the spread, so it always lies inside the quartiles (the pooled ratio can fall outside them).
  return { ...base, factor: own.length < 2 ? totalPct / totalUsed : quantile(own, 0.5), low: own.length < 2 ? null : quantile(own, 0.25), high: own.length < 2 ? null : quantile(own, 0.75), note: null };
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

/** Every provider window with snapshots, calibrated against the effective usage of the models that count toward it. */
export function calibrateAll(db: DatabaseSync): Calibration[] {
  const rows = db.prepare("SELECT provider, window, at, used_pct, resets_at FROM limits WHERE used_pct IS NOT NULL ORDER BY at").all() as unknown as { provider: string; window: string; at: number; used_pct: number; resets_at: number | null }[];
  const groups = new Map<string, Point[]>();
  for (const r of rows) {
    pushTo(groups, `${r.provider}\u0000${r.window}`, { at: r.at, usedPct: r.used_pct, resetsAt: r.resets_at });
  }
  if (groups.size === 0) {
    return [];
  }
  // From a week before the earliest reset: a weekly window starts each period at 0%, so its usage is counted from the period start.
  const first = Math.min(...rows.map((r) => (r.resets_at === null ? r.at : Math.min(r.at, r.resets_at - 7 * 86_400_000))));
  const last = rows[rows.length - 1]?.at ?? 0;
  const calls = readEffective(db, { since: new Date(first), until: new Date(last + 1) }).calls;
  return [...groups].map(([key, points]) => {
    const [provider = "", window = ""] = key.split("\u0000");
    return calibrate(provider, window, points, calls.filter((c) => countsFor(provider, window, c.model)).map((c) => ({ at: c.at, effective: c.effective })));
  });
}

let keptCalibration: { key: string; value: Calibration[] } | null = null;

/** `calibrateAll`, kept in the process until the database file changes: it reads every call from a week before the first limit snapshot, which the board's Metrics page asked for on every request (0141). The CLI and the tests call `calibrateAll`. */
export function calibrateAllKept(db: DatabaseSync): Calibration[] {
  const key = dataFingerprint(db);
  if (key !== null && keptCalibration?.key === key) {
    return keptCalibration.value;
  }
  const value = calibrateAll(db);
  keptCalibration = key === null ? null : { key, value };
  return value;
}

/** The Claude weekly window's calibration, the one `braid stats --window` uses: `seven_day` first, else any weekly-looking window. */
export function claudeWeekly(list: readonly Calibration[]): Calibration | null {
  const claude = list.filter((c) => c.provider.toLowerCase().includes("claude"));
  return claude.find((c) => c.window === "seven_day") ?? claude.find((c) => /seven_day$|week/i.test(c.window)) ?? null;
}
