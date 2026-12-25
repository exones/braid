// The readings the pace is computed from (0135): per provider, T3's cache read with the machine thresholds, for the models of the
// roles that do the items' work (workers and reviewers) in any of the given projects, so a window scoped to another role's model
// doesn't set the pace. And each window's speed and forecast, computed once for the rule, `braid pace` and the board.
import { join } from "node:path";
import { DEFAULT_LIMITS, NOT_MEASURED, readLimits, readModelLines, readProvider, t3Home, type ModelLine, type ProviderReading, type WindowReading } from "../braids/limits.js";
import { withMachine, type MachineLimits } from "../braids/machine-limits.js";
import { addReading, aimInForce, forecastOf, lastingSpeed, LONG_WINDOW_MINS, neededHours, speedOf, type Added, type Forecast, type Measure, type Speed } from "./speed.js";
import { isWorker } from "./taken.js";
import type { PaceSettings, ProviderState } from "./state.js";

const works = (l: ModelLine): boolean => isWorker(l) || l.role === "reviewer" || l.role.startsWith("reviewer.");

/** The model lines of every project, a project whose `BRAID.md` can't be read left out. */
export function linesOf(roots: readonly string[]): ModelLine[] {
  return roots.flatMap((root) => {
    try {
      return readModelLines(root);
    } catch {
      // One project that can't be read must not take the others' pace with it.
      return [];
    }
  });
}

/** The providers the workers and reviewers use, in the order met. */
export const pacedProviders = (lines: readonly ModelLine[]): string[] => [...new Set(lines.filter(works).map((l) => l.instanceId))];

/** The providers that run workers: only these have places. */
export const workerProviders = (lines: readonly ModelLine[]): string[] => [...new Set(lines.filter(isWorker).map((l) => l.instanceId))];

export interface PaceReading {
  readonly checkedAt: string | null;
  /** The reading's age in minutes; null without one. */
  readonly ageMinutes: number | null;
  /** The reading is no older than `pace-stale`. */
  readonly fresh: boolean;
  /** False when T3 says it cannot measure the provider. */
  readonly measured: boolean;
  /** Why there is no reading; null with one. */
  readonly why: string | null;
  /** The windows as they stood when T3 read them, whatever the reading's age. */
  readonly windows: readonly WindowReading[];
}

/** One provider's reading for the pace: for its workers' and reviewers' models (for all its models when neither uses it). */
export function paceReading(instanceId: string, lines: readonly ModelLine[], machine: Pick<MachineLimits, "sessionLeft" | "weeklyLeft">, settings: PaceSettings, now: Date, caches: string = join(t3Home(), "caches"), root: string | null = null): PaceReading {
  let base = DEFAULT_LIMITS;
  if (root !== null) {
    try {
      base = readLimits(root);
    } catch {
      base = DEFAULT_LIMITS;
    }
  }
  const limits = { ...withMachine(base, machine), stale: Math.max(1, settings.staleMs / 60_000) };
  const own = lines.filter((l) => l.instanceId === instanceId);
  const mine = own.filter(works);
  const read = (at: Date): ProviderReading => readProvider(caches, instanceId, mine.length > 0 ? mine : own, limits, at);
  const today = read(now);
  const { checkedAt } = today;
  // As it stood when it was read: a stale reading still draws its line, and a reset passed since then doesn't read as 0% used.
  const then = checkedAt === null ? today : read(new Date(checkedAt));
  const ageMinutes = checkedAt === null ? null : (now.getTime() - Date.parse(checkedAt)) / 60_000;
  return { checkedAt, ageMinutes, fresh: ageMinutes !== null && ageMinutes * 60_000 <= settings.staleMs, measured: today.reason?.startsWith(NOT_MEASURED) !== true, why: then.windows.length > 0 ? null : then.reason, windows: then.windows };
}

/** The window's length: T3's, else the usual one of its kind. */
const minsOf = (w: WindowReading): number => w.windowMins ?? (w.kind === "weekly" ? 7 * 24 * 60 : 300);

export interface PacedWindow {
  readonly window: WindowReading;
  readonly mins: number;
  /** Long enough (a day or more) to change the places. */
  readonly long: boolean;
  readonly measure: Measure;
  readonly event: Added["event"];
  /** The value read before this reading; null at the first. */
  readonly before: number | null;
  /** The aim in force for it (percent used). */
  readonly aim: number;
  readonly speed: Speed;
  /** The hours the speed needs. */
  readonly needs: number;
  readonly forecast: Forecast | null;
  readonly lasts: number | null;
}

/** Each window of a reading with what was kept of it, its speed and its forecast. */
export function pacedWindows(state: ProviderState, reading: PaceReading, settings: PaceSettings, now: Date): PacedWindow[] {
  const at = reading.checkedAt === null ? Number.NaN : Date.parse(reading.checkedAt);
  const ms = now.getTime();
  const after = state.change === null || state.change.from === null ? null : Math.min(ms, Date.parse(state.change.at));
  return reading.windows.map((window) => {
    const was = state.windows[window.id];
    const { measure, event } = addReading(was, { used: window.usedPercent, resetsAt: window.resetsAt === null ? null : Date.parse(window.resetsAt), at }, ms);
    const mins = minsOf(window);
    const aim = aimInForce(settings.aim, window.threshold);
    const needs = neededHours(settings.hours, mins);
    const speed = speedOf(measure, after, needs);
    return { window, mins, long: mins >= LONG_WINDOW_MINS, measure, event, before: was?.runs.at(-1)?.[0] ?? null, aim, speed, needs, forecast: forecastOf(measure, speed, aim, ms), lasts: lastingSpeed(measure, aim, ms) };
  });
}
