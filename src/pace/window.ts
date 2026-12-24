// The pace of a window and a provider (0135, decisions 1 to 3 and S1, S4, S5): pure. For a window, budget used = used ÷ aim
// (the aim is the threshold minus `aim` points), elapsed = 1 − time to the reset ÷ the window's length, and the gap = elapsed −
// budget used, in points. A passed reset reads as a new window (0 and 0). A window with no reset or no length has no pace. A
// provider's gap is the lowest among its windows; a window shorter than a day counts only when it is over pace.
import type { ProviderReading, WindowReading } from "../braids/limits.js";

export type Band = "wildly-under" | "under" | "on" | "over" | "considerably-over";

export interface Bands {
  /** Above this gap: under pace. */
  readonly under: number;
  /** Below this (negative) gap: over pace. */
  readonly over: number;
  readonly considerablyOver: number;
  readonly wildlyUnder: number;
}

export const DEFAULT_BANDS: Bands = { under: 5, over: -5, considerablyOver: -15, wildlyUnder: 20 };

/** A window shorter than this sets the provider's gap only when it is over pace (S5). */
export const SHORT_WINDOW_MINS = 24 * 60;

export function bandOf(gap: number, bands: Bands = DEFAULT_BANDS): Band {
  if (gap > bands.wildlyUnder) {
    return "wildly-under";
  }
  if (gap > bands.under) {
    return "under";
  }
  if (gap < bands.considerablyOver) {
    return "considerably-over";
  }
  if (gap < bands.over) {
    return "over";
  }
  return "on";
}

export interface WindowPace {
  readonly id: string;
  readonly kind: WindowReading["kind"];
  readonly monthly?: boolean;
  /** The percent used the pace aims at (the threshold minus `aim` points). */
  readonly aim: number;
  /** The share of the aim used, in percent (0 to 100 and past). */
  readonly budgetUsed: number;
  /** The share of the window passed, in percent (clamped 0 to 100). */
  readonly elapsed: number;
  /** elapsed − budget used, in points: positive is under pace. */
  readonly gap: number;
  readonly band: Band;
  readonly windowMins: number;
  /** True when a short window (under a day) only slows: it sets the provider's gap only when it is over pace. */
  readonly short: boolean;
}

/** One window's pace at `now` with the aim `aimPoints` below its threshold; null when it has no pace (no reset or no length). */
export function windowPace(w: WindowReading, now: Date, aimPoints: number, bands: Bands = DEFAULT_BANDS): WindowPace | null {
  if (w.resetsAt === null || w.windowMins === null || w.windowMins <= 0) {
    return null;
  }
  const aim = Math.max(1, w.threshold - aimPoints);
  const past = w.reset || Date.parse(w.resetsAt) <= now.getTime();
  // A passed reset is a new window: used 0 and elapsed 0 until T3 refreshes (S4), never +100.
  const used = past ? 0 : w.usedPercent;
  const elapsed = past ? 0 : Math.min(1, Math.max(0, 1 - (Date.parse(w.resetsAt) - now.getTime()) / (w.windowMins * 60_000)));
  const budgetUsed = (100 * used) / aim;
  const gap = 100 * elapsed - budgetUsed;
  return { id: w.id, kind: w.kind, ...(w.monthly === true ? { monthly: true } : {}), aim, budgetUsed, elapsed: 100 * elapsed, gap, band: bandOf(gap, bands), windowMins: w.windowMins, short: w.windowMins < SHORT_WINDOW_MINS };
}

export interface ProviderPace {
  readonly instanceId: string;
  /** Every window that has a pace. */
  readonly windows: readonly WindowPace[];
  /** The provider's gap: the tighter window's; null when no window has a pace, or the reading is unknown or too old. */
  readonly gap: number | null;
  readonly band: Band | null;
  /** The window that sets the gap; null with no gap. */
  readonly window: string | null;
  /** When T3 checked the reading (ISO); null when never. */
  readonly checkedAt: string | null;
  /** Why there is no pace; null when there is one. */
  readonly why: string | null;
}

/**
 * A provider's pace from its reading (read with `pace-stale` as its staleness, so an older reading is `unknown`): the lowest
 * gap among its windows, a short window counting only when over pace.
 */
export function providerPace(reading: ProviderReading, now: Date, aimPoints: number, bands: Bands = DEFAULT_BANDS): ProviderPace {
  const base = { instanceId: reading.instanceId, checkedAt: reading.checkedAt };
  if (reading.verdict === "unknown") {
    return { ...base, windows: [], gap: null, band: null, window: null, why: reading.reason ?? "no reading" };
  }
  const windows = reading.windows.flatMap((w) => {
    const p = windowPace(w, now, aimPoints, bands);
    return p === null ? [] : [p];
  });
  if (windows.length === 0) {
    return { ...base, windows, gap: null, band: null, window: null, why: "no window shows a reset and a length" };
  }
  // A short window only slows; with no longer window it decides alone.
  const long = windows.filter((w) => !w.short || w.gap < bands.over);
  const counted = long.length === 0 ? windows : long;
  const tight = counted.reduce((a, b) => (b.gap < a.gap ? b : a));
  return { ...base, windows, gap: tight.gap, band: tight.band, window: tight.id, why: null };
}
