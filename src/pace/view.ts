// The pace as `braid pace` and the board show it (0135): one computation for both, so the two can't differ. Per provider the workers
// and reviewers use (and any `pace.json` already names): its windows from T3's caches with their speed and forecast, the places and
// what takes them from `pace.json`, and who acts. Read only.
import { join } from "node:path";
import { ACTING_STALE_MS, actingDir, live, providerKey, readLease } from "../board/acting.js";
import { LISTED, type PaceBoard, type PaceProviderView, type PaceWindowView } from "../board/pace-view.js";
import { t3Home } from "../braids/limits.js";
import { machineProjects, readMachineLimits, type MachineLimits } from "../braids/machine-limits.js";
import { loadLifecycle } from "../braids/lifecycle.js";
import { childRole, loadReviews } from "../braids/reviews.js";
import { braidHome } from "../notify/config.js";
import { projectName, takenNow } from "./gate.js";
import { readPaceLog, type LoggedRow } from "./log.js";
import { BETWEEN_MS, type TakenPlace } from "./places.js";
import { linesOf, pacedProviders, pacedWindows, paceReading, workerProviders, type PacedWindow } from "./read.js";
import { PaceFileError, providerState, readPace, type PaceFile } from "./state.js";
import { deciding } from "./tick.js";

export interface PaceViewOptions {
  readonly caches?: string;
  readonly now: Date;
  readonly home: string;
  readonly alive?: (pid: number) => boolean;
  /** The strands whose PR GitHub shows merged, with when (ms), by project: a kept place is named before the strand's `done` record (0135/N). Absent: the records only. */
  readonly merged?: ReadonlyMap<string, ReadonlyMap<string, number>>;
}

const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());

/** One window as the page and the command show it; without a fresh reading its speed and forecast are not known. */
export function windowView(p: PacedWindow, fresh: boolean, now: Date): PaceWindowView {
  const { window: w, speed, forecast: f, measure } = p;
  const resets = measure.resetsAt;
  const known = fresh && speed.low !== null && speed.high !== null;
  const ready = speed.since + p.needs * 3_600_000;
  return {
    id: w.id,
    label: w.label,
    kind: w.kind,
    monthly: w.monthly === true,
    long: p.long,
    used: w.usedPercent,
    left: 100 - w.usedPercent,
    thresholdLeft: w.thresholdLeft,
    startsAt: resets === null ? null : iso(resets - p.mins * 60_000),
    resetsAt: iso(resets),
    aim: p.aim,
    speed: known ? { low: speed.low as number, high: speed.high as number } : null,
    hours: speed.hours,
    needs: p.needs,
    knownAt: !fresh || known || !Number.isFinite(ready) || ready <= now.getTime() ? null : iso(ready),
    lasts: fresh ? p.lasts : null,
    forecast: known && f !== null ? { low: f.low, high: f.high, reachedFrom: iso(f.reachedFrom), reachedTo: iso(f.reachedTo) } : null,
    line: measure.runs.flatMap(([used, from, to]) => (from === to ? [[from, used] as const] : [[from, used] as const, [to, used] as const])),
  };
}

/**
 * The places a braid keeps between two strands (0135/K), worked out from the records, so nothing of it is stored: a strand with no
 * start and no worker on record, beside one done under 20 minutes ago. Nobody works on it yet.
 */
function keptPlaces(root: string, home: string, now: Date, merged: PaceViewOptions["merged"]): (places: readonly TakenPlace[]) => TakenPlace[] {
  const paths = new Map([[projectName(root, home), root], ...machineProjects(home, root).map((p) => [p.name, p.root] as const)]);
  return (places) =>
    places.filter((t) => {
      const path = paths.get(t.project);
      if (path === undefined || !t.id.includes("/")) {
        return false;
      }
      try {
        const life = loadLifecycle(path);
        const braid = t.id.slice(0, t.id.indexOf("/") + 1);
        const lately = (at: number): boolean => now.getTime() - at < BETWEEN_MS;
        const done =
          [...life].some(([id, l]) => id.startsWith(braid) && l.events.some((e) => e.kind === "done" && lately(Date.parse(e.at)))) ||
          [...(merged?.get(t.project) ?? [])].some(([id, at]) => id.startsWith(braid) && id !== t.id && lately(at));
        return done && life.get(t.id)?.events.some((e) => e.kind === "started") !== true && !loadReviews(path).some((r) => r.id === t.id && childRole(r) === "worker");
      } catch {
        return false;
      }
    });
}

export function paceViews(root: string, pace: PaceFile, machine: MachineLimits, opts: PaceViewOptions): PaceProviderView[] {
  const { home, now } = opts;
  const caches = opts.caches ?? join(t3Home(), "caches");
  const lines = linesOf([...new Set([root, ...machineProjects(home, root).map((p) => p.root)])]);
  const workers = workerProviders(lines);
  const keptOf = keptPlaces(root, home, now, opts.merged);
  return [...new Set([...pacedProviders(lines), ...Object.keys(pace.providers)])].map((id) => {
    const reading = paceReading(id, lines, machine, pace.settings, now, caches, root);
    const s = providerState(pace, id);
    const held = takenNow(s, now.getTime());
    const windows = pacedWindows(s, reading, pace.settings, now);
    const runsWorkers = workers.includes(id);
    return {
      instanceId: id,
      runsWorkers,
      measured: reading.measured,
      checkedAt: reading.checkedAt,
      ageMinutes: reading.ageMinutes,
      fresh: reading.fresh,
      acting: live(readLease(join(actingDir(home), `${providerKey(id)}.json`)), now, ACTING_STALE_MS, opts.alive),
      places: runsWorkers ? s.places : null,
      change: runsWorkers ? s.change : null,
      taken: held,
      // Only the pace that acts keeps places; the records are read once per provider.
      ...((kept) => (kept.length > 0 ? { kept } : {}))(runsWorkers && pace.mode === "on" ? keptOf(held) : []),
      // A quiet item launched since the count holds a place.
      quiet: s.quiet.filter((q) => !held.some((t) => t.project === q.project && t.id === q.id)),
      next: s.next,
      takenAt: s.takenAt,
      unread: s.unread,
      asked: s.asked,
      decides: runsWorkers ? (deciding(windows)?.window.id ?? null) : null,
      windows: windows.map((w) => windowView(w, reading.fresh, now)),
      changes: [],
    };
  });
}

/** How many of the log's rows the board shows per provider, and how far back it looks for them. */
export const CHANGES_SHOWN = 8;
const CHANGES_BACK_MS = 14 * 24 * 3_600_000;

/** The pace for the board. Never writes pace state. */
export function paceBoard(root: string, opts: PaceViewOptions): PaceBoard {
  const { home, now } = opts;
  const machine = readMachineLimits(home, root);
  const base = { thresholds: { sessionLeft: machine.sessionLeft, weeklyLeft: machine.weeklyLeft }, readAt: now.toISOString() };
  let pace: PaceFile;
  try {
    pace = readPace(home);
  } catch (error) {
    if (!(error instanceof PaceFileError)) {
      throw error;
    }
    return { ...base, mode: null, error: error.message, settings: null, traced: false, providers: [] };
  }
  const { settings } = pace;
  if (pace.mode === "off") {
    return { ...base, mode: "off", error: null, settings, traced: false, providers: [] };
  }
  let rows: LoggedRow[] | null = null;
  try {
    rows = readPaceLog(now.getTime() - CHANGES_BACK_MS, home, true);
  } catch {
    rows = null;
  }
  const providers = paceViews(root, pace, machine, opts).map((v) => ({
    ...v,
    changes: (rows ?? []).filter((r) => !r.old && r.provider === v.instanceId && LISTED.has(r.event)).slice(-CHANGES_SHOWN).reverse(),
  }));
  return { ...base, mode: pace.mode, error: null, settings, traced: rows !== null, providers };
}

export const paceHome = (home: string | undefined): string => home ?? braidHome();
