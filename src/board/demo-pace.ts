// The pace in `braid board --demo` (0135/B): a provider under, on, over and far over pace beside the paused one, the launches
// that wait for a slot (on real data none wait until 0135/C) and a fixed decision list. The numbers come from the same pace
// functions as a real read; no file is read.
import type { ProviderReading, WindowReading } from "../braids/limits.js";
import type { LoggedRow } from "../pace/log.js";
import type { PaceMode } from "../pace/state.js";
import { providerPace, windowPace } from "../pace/window.js";
import type { PaceBoard, PaceProviderView, WaitingLaunch } from "./pace-view.js";

const MIN = 60_000;
/** The demo's machine thresholds: 2% left, so the pace aims at 93% used. */
export const DEMO_LEFT = 2;
const AIM = 5;

/** A window of `used` percent with `gone` percent of its length passed. */
export function demoWindow(id: string, kind: WindowReading["kind"], label: string, used: number, gone: number, now: Date): WindowReading {
  const windowMins = kind === "session" ? 300 : 7 * 24 * 60;
  const threshold = 100 - DEMO_LEFT;
  return { id, kind, label, usedPercent: used, threshold, leftPercent: 100 - used, thresholdLeft: DEMO_LEFT, resetsAt: new Date(now.getTime() + windowMins * MIN * (1 - gone / 100)).toISOString(), reset: false, windowMins, over: used >= threshold };
}

interface Slots {
  readonly slots: number;
  readonly inUse: number;
  readonly paused?: boolean;
  readonly resumed?: boolean;
  readonly waiting?: readonly WaitingLaunch[];
  readonly decisions?: readonly LoggedRow[];
  readonly unslotted?: number;
}

/** One provider's pace from its demo reading and slots, as the server builds it. */
export function demoProvider(reading: ProviderReading, s: Slots, now: Date): PaceProviderView {
  const pace = providerPace(reading, now, AIM);
  return {
    instanceId: reading.instanceId,
    pace,
    ageMinutes: reading.checkedAt === null ? null : (now.getTime() - Date.parse(reading.checkedAt)) / MIN,
    frozen: false,
    slots: s.slots,
    inUse: s.inUse,
    inUseAt: now.toISOString(),
    reserved: 0,
    free: Math.max(0, s.slots - s.inUse),
    acting: true,
    paused: s.paused === true,
    unslottedShare: s.unslotted ?? null,
    resumedAt: s.resumed === true ? now.toISOString() : null,
    windows: reading.windows.flatMap((w) => {
      const p = windowPace(w, now, AIM);
      return p === null ? [] : [{ ...p, label: w.label, used: w.usedPercent, left: 100 - w.usedPercent, thresholdLeft: w.thresholdLeft, resetsAt: w.resetsAt }];
    }),
    decisions: s.decisions ?? [],
    waiting: s.waiting ?? [],
  };
}

export function demoRow(minutesAgo: number, provider: string, kind: string, extra: Partial<LoggedRow> = {}, now: Date = new Date()): LoggedRow {
  return { at: now.getTime() - minutesAgo * MIN, provider, kind, window: null, gap: null, band: null, slotsBefore: null, slotsAfter: null, inUse: null, project: "demo", braid: null, strand: null, role: null, thread: null, stage: null, rank: null, waitMs: null, budgetUsed: null, elapsed: null, usedBefore: null, usedAfter: null, ...extra };
}

/** The demo's waiting launches: braids of the demo with nothing running. */
export function demoWaiting(shadow: boolean, now: Date): WaitingLaunch[] {
  const since = (min: number): string => new Date(now.getTime() - min * MIN).toISOString();
  const wait = (braid: string, strand: string | null, title: string, role: WaitingLaunch["role"], stage: WaitingLaunch["stage"], place: number, min: number): WaitingLaunch => ({ braid, strand, title, project: "demo", programme: "release-notes", role, stage, place, since: since(min), shadow });
  return [wait("0041", "0041/A", "Sample invoice layout", "reviewer", "finishing", 1, 120), wait("0042", "0042/A", "Sample help pages", "worker", "continuing", 2, 20)];
}

function demoDecisions(mode: PaceMode, now: Date): LoggedRow[] {
  const row = (ago: number, kind: string, extra: Partial<LoggedRow> = {}): LoggedRow => demoRow(ago, "Claude_Backup", kind, extra, now);
  const week = (budgetUsed: number, elapsed: number, before: number, after: number, band: string): Partial<LoggedRow> => ({ window: "seven_day", budgetUsed, elapsed, gap: elapsed - budgetUsed, band, slotsBefore: before, slotsAfter: after });
  return [
    mode === "on" ? row(5, "queued", { braid: "0042", strand: "A", role: "worker", stage: "continuing", rank: 2 }) : row(5, "would-queue", { braid: "0042", strand: "A", role: "worker", slotsBefore: 3, inUse: 4 }),
    row(20, "move", week(58.4, 48, 4, 3, "over")),
    row(55, "granted", { braid: "0002", strand: "A", role: "reviewer" }),
    row(150, "move", week(39, 46, 3, 4, "under")),
    row(165, "reading-drop", { window: "seven_day", usedBefore: 71, usedAfter: 0, slotsBefore: 3, slotsAfter: 3 }),
  ];
}

/** The demo's pace: `on` by default (launches wait), `shadow` (they would), `off` (nothing). */
export function demoPace(readings: { readonly paused: ProviderReading; readonly on: ProviderReading; readonly reset: ProviderReading; readonly over: ProviderReading; readonly far: ProviderReading; readonly resumed: ProviderReading }, mode: PaceMode, now: Date): PaceBoard {
  const base = { thresholds: { sessionLeft: DEMO_LEFT, weeklyLeft: DEMO_LEFT }, readAt: now.toISOString(), error: null, settings: { aim: AIM, staleMs: 60 * MIN, reservationMs: 20 * MIN }, traced: true };
  if (mode === "off") {
    return { ...base, mode, traced: false, providers: [] };
  }
  const waiting = demoWaiting(mode === "shadow", now);
  return {
    ...base,
    mode,
    providers: [
      demoProvider(readings.paused, { slots: 1, inUse: 0, paused: true }, now),
      demoProvider(readings.on, { slots: 2, inUse: 2 }, now),
      demoProvider(readings.reset, { slots: 4, inUse: 3 }, now),
      demoProvider(readings.over, { slots: 3, inUse: 4, waiting, decisions: demoDecisions(mode, now), unslotted: 0.48 }, now),
      demoProvider(readings.far, { slots: 1, inUse: 1 }, now),
      demoProvider(readings.resumed, { slots: 3, inUse: 3, resumed: true }, now),
    ],
  };
}
