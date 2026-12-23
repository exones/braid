// The pace as `braid pace` and the board show it (0135, decisions 17 and S11): one computation for both, so the two can't differ.
// Per provider of the slotted roles (and any `pace.json` already names): its windows' pace from T3's caches with the machine
// thresholds, the slots, the agents in use and the reservations from `pace.json`, and who acts. Read only.
import { join } from "node:path";
import { ACTING_STALE_MS, actingDir, live, providerKey, readLease } from "../board/acting.js";
import type { PaceBoard, PaceProviderView, PaceWindowView } from "../board/pace-view.js";
import { t3Home, type ProviderReading } from "../braids/limits.js";
import { machineProjects, readMachineLimits, type MachineLimits } from "../braids/machine-limits.js";
import { braidHome } from "../notify/config.js";
import { readPaceLog, unslottedShare, type LoggedRow } from "./log.js";
import { linesOf, paceOf, paceReading, slottedProviders } from "./read.js";
import { PaceFileError, providerState, readPace, type PaceFile } from "./state.js";
import { windowPace } from "./window.js";

export interface PaceViewOptions {
  readonly caches?: string;
  readonly now: Date;
  readonly home: string;
  readonly alive?: (pid: number) => boolean;
}

/** A window's pace with what the page prints beside it; `at` is the time the pace is computed for (the reading's, when frozen). */
function windowsOf(reading: ProviderReading, aimPoints: number, pace: PaceFile, at: Date): PaceWindowView[] {
  return reading.windows.flatMap((w) => {
    const p = windowPace(w, at, aimPoints, pace.settings.bands);
    if (p === null) {
      return [];
    }
    const used = w.reset || Date.parse(w.resetsAt ?? "") <= at.getTime() ? 0 : w.usedPercent;
    return [{ ...p, label: w.label, used, left: 100 - used, thresholdLeft: w.thresholdLeft, resetsAt: w.resetsAt }];
  });
}

export function paceViews(root: string, pace: PaceFile, machine: MachineLimits, opts: PaceViewOptions): PaceProviderView[] {
  const { home, now } = opts;
  const caches = opts.caches ?? join(t3Home(), "caches");
  const roots = [...new Set([root, ...machineProjects(home, root).map((p) => p.root)])];
  const lines = linesOf(roots);
  const ids = [...new Set([...slottedProviders(lines), ...Object.keys(pace.providers)])];
  let shares: Map<string, number> | null = null;
  try {
    shares = unslottedShare(now.getTime(), 24, home);
  } catch {
    shares = null;
  }
  return ids.map((id) => {
    const reading = paceReading(id, lines, machine, pace.settings, now, caches, root);
    const p = paceOf(reading, pace.settings, now);
    const s = providerState(pace, id);
    const open = s.reservations.filter((r) => now.getTime() - Date.parse(r.at) < pace.settings.reservationMs).length;
    const ageMinutes = reading.checkedAt === null ? null : (now.getTime() - Date.parse(reading.checkedAt)) / 60_000;
    const frozen = ageMinutes !== null && ageMinutes * 60_000 > pace.settings.staleMs;
    // Frozen (older than `pace-stale`): there is no pace; the page shows the last reading, dimmed, as it stood when it was read.
    const lastRead = frozen && reading.checkedAt !== null ? new Date(reading.checkedAt) : null;
    const stale = lastRead === null ? null : paceReading(id, lines, machine, pace.settings, lastRead, caches, root);
    return {
      instanceId: id,
      pace: p,
      ageMinutes,
      frozen,
      slots: s.slots,
      inUse: s.inUse,
      inUseAt: s.inUseAt,
      reserved: open,
      free: s.slots === null || s.inUse === null ? null : Math.max(0, s.slots - s.inUse - open),
      acting: live(readLease(join(actingDir(home), `${providerKey(id)}.json`)), now, ACTING_STALE_MS, opts.alive),
      paused: s.paused,
      unslottedShare: shares?.get(id) ?? null,
      resumedAt: s.resumedAt,
      windows: stale === null ? windowsOf(reading, pace.settings.aim, pace, now) : windowsOf(stale, pace.settings.aim, pace, lastRead as Date),
      decisions: [],
      waiting: [],
    };
  });
}

/** The log's kinds the board lists: slot moves and launches ("why did it start, wait or change"). */
const SHOWN = new Set(["move", "start", "resume", "granted", "would-queue", "queued", "reserved", "expired", "asker-idle", "reading-drop", "in-use-unknown", "no-board", "unreadable", "served-by-age"]);
export const DECISIONS_SHOWN = 8;

/** The pace for the board: null only when nothing of it can be read at all. Never writes pace state. */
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
  const settings = { aim: pace.settings.aim, staleMs: pace.settings.staleMs, reservationMs: pace.settings.reservationMs };
  if (pace.mode === "off") {
    return { ...base, mode: "off", error: null, settings, traced: false, providers: [] };
  }
  let rows: LoggedRow[] | null = null;
  try {
    rows = readPaceLog(now.getTime() - 24 * 3_600_000, home, true);
  } catch {
    rows = null;
  }
  const providers = paceViews(root, pace, machine, opts).map((v) => ({
    ...v,
    decisions: (rows ?? []).filter((r) => r.provider === v.instanceId && SHOWN.has(r.kind)).slice(-DECISIONS_SHOWN).reverse(),
  }));
  return { ...base, mode: pace.mode, error: null, settings, traced: rows !== null, providers };
}

export const paceHome = (home: string | undefined): string => home ?? braidHome();
