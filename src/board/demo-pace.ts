// The pace in `braid board --demo` (0135/C): the five states of the approved panel (it lasts, too fast, room left, just after a reset,
// no fresh reading) beside a paused provider. The numbers come from the same pace functions as a real read; no file is read.
import type { ProviderReading, WindowReading } from "../braids/limits.js";
import type { LoggedRow } from "../pace/log.js";
import type { TakenPlace } from "../pace/places.js";
import { pacedWindows } from "../pace/read.js";
import type { Run } from "../pace/speed.js";
import { DEFAULT_SETTINGS, NEW_PROVIDER, type Asked, type PaceMode, type PlacesChange } from "../pace/state.js";
import { windowView } from "../pace/view.js";
import type { PaceBoard, PaceProviderView } from "./pace-view.js";

const MIN = 60_000;
const HOUR = 60 * MIN;
/** The demo's machine thresholds: 2% left, so the aim of 95% is in force. */
export const DEMO_LEFT = 2;

/** A window of `used` percent, `gone` hours after its start. */
export function demoWindow(id: string, kind: WindowReading["kind"], label: string, used: number, gone: number, now: Date): WindowReading {
  const windowMins = kind === "session" ? 300 : 7 * 24 * 60;
  const threshold = 100 - DEMO_LEFT;
  return { id, kind, label, usedPercent: used, threshold, leftPercent: 100 - used, thresholdLeft: DEMO_LEFT, resetsAt: new Date(now.getTime() + windowMins * MIN - gone * HOUR).toISOString(), reset: false, windowMins, over: used >= threshold };
}

/** The readings of a use that went through these points (hours since the window's start, percent used), one run per whole percent; `gap` hours without a reading lie between two of them. */
export function demoRuns(points: readonly (readonly [hours: number, used: number])[], start: number, gap: number): Run[] {
  const last = points[points.length - 1] ?? [0, 0];
  const reached = (used: number): number => {
    const i = points.findIndex(([, u], at) => at > 0 && u >= used);
    const [h1, u1] = points[i] ?? last;
    const [h0, u0] = points[i - 1] ?? [0, 0];
    return u1 === u0 ? h0 : h0 + ((used - u0) / (u1 - u0)) * (h1 - h0);
  };
  return Array.from({ length: last[1] + 1 }, (_, used): Run => {
    const from = used === 0 ? 0 : reached(used);
    const to = used === last[1] ? last[0] : reached(used + 1);
    const cut = Math.min(gap, to - from) / 2;
    return [used, start + (used === 0 ? from : from + cut) * HOUR, start + (used === last[1] ? Math.max(to, from + cut) : to - cut) * HOUR];
  });
}

export interface DemoPlaces {
  /** The week's points; the last one is now, or the last reading. */
  readonly week: readonly (readonly [hours: number, used: number])[];
  readonly places: number;
  readonly taken: readonly TakenPlace[];
  readonly next?: TakenPlace;
  readonly quiet?: readonly TakenPlace[];
  readonly change?: PlacesChange;
  readonly asked?: Asked;
  readonly changes?: readonly LoggedRow[];
}

/** One provider's pace from its demo reading, as the server builds it. */
export function demoProvider(reading: ProviderReading, d: DemoPlaces, now: Date): PaceProviderView {
  const checked = reading.checkedAt === null ? now.getTime() : Date.parse(reading.checkedAt);
  const ageMinutes = (now.getTime() - checked) / MIN;
  const fresh = ageMinutes * MIN <= DEFAULT_SETTINGS.staleMs;
  const windows = Object.fromEntries(
    reading.windows.map((w) => {
      const resetsAt = Date.parse(w.resetsAt ?? "");
      const start = resetsAt - (w.windowMins ?? 0) * MIN;
      const points = w.id === "seven_day" ? d.week : [[0, 0] as const, [(checked - start) / HOUR, w.usedPercent] as const];
      return [w.id, { resetsAt, runs: demoRuns(points, start, w.kind === "session" ? 0.05 : 1.4) }];
    }),
  );
  const paced = pacedWindows({ ...NEW_PROVIDER, windows }, { checkedAt: reading.checkedAt, ageMinutes, fresh, measured: true, why: null, windows: reading.windows }, DEFAULT_SETTINGS, now);
  return {
    instanceId: reading.instanceId,
    runsWorkers: true,
    measured: true,
    checkedAt: reading.checkedAt,
    ageMinutes,
    fresh,
    acting: true,
    places: d.places,
    change: d.change ?? null,
    taken: d.taken,
    next: d.next ?? null,
    quiet: d.quiet ?? [],
    takenAt: now.toISOString(),
    unread: [],
    asked: d.asked ?? null,
    decides: "seven_day",
    windows: paced.map((w) => windowView(w, fresh, now)),
    changes: d.changes ?? [],
  };
}

export function demoRow(hoursAgo: number, provider: string, event: string, extra: Partial<LoggedRow> = {}, now: Date = new Date()): LoggedRow {
  return { at: now.getTime() - hoursAgo * HOUR, provider, event, why: null, window: "seven_day", placesBefore: null, placesAfter: null, taken: null, speedLow: null, speedHigh: null, forecastLow: null, forecastHigh: null, usedBefore: null, usedAfter: null, waitMs: null, project: null, braid: null, strand: null, role: null, old: false, ...extra };
}

/** The demo's readings by the state each shows. */
export type DemoReadings = Readonly<Record<"paused" | "lasts" | "fast" | "room" | "reset" | "stale", ProviderReading>>;

/** The week's points of each state: hours since its start, percent used. The last point is the reading. */
export const DEMO_WEEK: Readonly<Record<keyof DemoReadings, readonly (readonly [number, number])[]>> = {
  paused: [[0, 0], [100, 72]],
  lasts: [[0, 0], [14, 11], [24, 16], [40, 25], [56, 34.6], [80, 47]],
  fast: [[0, 0], [8, 7], [16, 15], [40, 31]],
  room: [[0, 0], [20, 12], [50, 20], [76, 26], [100, 38]],
  reset: [[0, 0], [2, 4]],
  stale: [[0, 0], [14, 11], [24, 16], [40, 25], [60, 36], [80, 47]],
};

/** The demo's pace; with `on` a braid waits for the place of the fast provider (0135/J), `off` shows nothing. */
export function demoPace(readings: DemoReadings, mode: PaceMode, now: Date): PaceBoard {
  const base = { mode, thresholds: { sessionLeft: DEMO_LEFT, weeklyLeft: DEMO_LEFT }, readAt: now.toISOString(), error: null, settings: DEFAULT_SETTINGS };
  if (mode === "off") {
    return { ...base, traced: false, providers: [] };
  }
  const ago = (hours: number): string => new Date(now.getTime() - hours * HOUR).toISOString();
  const demo = (...ids: string[]): TakenPlace[] => ids.map((id) => ({ project: "demo", id }));
  const api: TakenPlace = { project: "api", id: "0001" };
  const row = (hours: number, state: keyof DemoReadings, event: string, extra: Partial<LoggedRow>): LoggedRow => demoRow(hours, readings[state].instanceId, event, extra, now);
  const moved = (why: "fewer" | "more", from: number, to: number): Partial<LoggedRow> => ({ why, placesBefore: from, placesAfter: to });
  return {
    ...base,
    traced: true,
    providers: [
      demoProvider(readings.paused, { week: DEMO_WEEK.paused, places: 1, taken: [] }, now),
      demoProvider(readings.lasts, { week: DEMO_WEEK.lasts, places: 3, taken: [...demo("0001/B", "0002"), api], changes: [row(33, "lasts", "places", moved("fewer", 4, 3))] }, now),
      demoProvider(readings.reset, { week: DEMO_WEEK.reset, places: 2, taken: demo("0004/A", "0006"), changes: [row(2, "reset", "new-window", { placesBefore: 2, placesAfter: 2 })] }, now),
      demoProvider(readings.fast, { week: DEMO_WEEK.fast, places: 2, taken: [...demo("0005/A"), { project: "demo", id: "0009/A", back: true as const }, api], ...(mode === "on" ? { next: { project: "demo", id: "0035" } } : {}), change: { at: ago(0), from: 3, to: 2, why: "fewer" }, changes: [row(0, "fast", "places", moved("fewer", 3, 2))] }, now),
      demoProvider(readings.stale, { week: DEMO_WEEK.stale, places: 3, taken: demo("0041/A", "0042/A"), asked: { at: ago(0.2), by: "board", done: ago(0.19), why: "no-answer" }, changes: [row(0.6, "stale", "no-reading", { why: "no-reading", placesBefore: 3, placesAfter: 3 })] }, now),
      demoProvider(readings.room, { week: DEMO_WEEK.room, places: 3, taken: demo("0007/A", "0007/B"), quiet: [{ project: "demo", id: "0003/A", since: ago(3), why: "user" }, { project: "demo", id: "0011", since: ago(26) }], change: { at: ago(0), from: 2, to: 3, why: "more" }, changes: [row(0, "room", "places", moved("more", 2, 3)), row(15, "room", "room-free", { why: "room-free", placesBefore: 2, placesAfter: 2 })] }, now),
    ],
  };
}
