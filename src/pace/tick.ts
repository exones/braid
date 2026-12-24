// The pace on the acting board (0135, decisions 4, 5 and 7, S2 to S6): once per refresh, for each provider account whose lease
// this board holds, count the workers and reviewers working on it (from the projects' T3 snapshots), end the reservations that
// became a working thread, expired, or whose asking thread went idle with no child recorded, run one controller step, and
// write `pace.json` and the decision log. A board that holds a provider's lease also writes the machine thresholds' seed once
// (src/braids/machine-limits.ts), never from an empty project list and never while a project can't be read. With the mode `off` it does nothing but the seed. It never starts, stops or holds an agent.
import { join } from "node:path";
import { t3Home } from "../braids/limits.js";
import { ensureMachineLimits, readMachineLimits, unreadableNote } from "../braids/machine-limits.js";
import type { T3 } from "../board/t3.js";
import type { LimitsView } from "../board/limits.js";
import { braidHome } from "../notify/config.js";
import { readingDrops, step, type WindowMark } from "./controller.js";
import { logPace, type PaceRow } from "./log.js";
import { linesOf, paceOf, paceReading, slottedProviders } from "./read.js";
import { providerState, readPace, updatePace, type ProviderState, type Reservation } from "./state.js";

/** One served project as the tick reads it. */
export interface PaceProject {
  readonly root: string;
  readonly good: { readonly t3: T3; readonly board: { readonly limits?: LimitsView | null } };
}

export interface PaceTickOptions {
  readonly home?: string;
  readonly caches?: string;
  /** Where a failure is told (the board's standard error). */
  readonly warn?: (line: string, once?: string) => void;
}

/** A reservation's asking thread may still be in the turn that launched: it counts as idle only after this. */
export const ASKER_GRACE_MS = 2 * 60_000;

/** Thread ids compared without T3's `thread:` prefix and case. */
export const threadKey = (id: string): string => id.replace(/^thread:/i, "").toLowerCase();

/** The workers and reviewers working per provider, by thread id; null when a project's T3 snapshot failed (the count is unknown). */
export function inUseOf(projects: readonly PaceProject[]): Map<string, Set<string>> | null {
  const by = new Map<string, Set<string>>();
  for (const p of projects) {
    if (p.good.t3.status.state !== "ok") {
      return null;
    }
    for (const threads of p.good.t3.threads.values()) {
      for (const t of threads) {
        if ((t.role === "worker" || t.role === "reviewer") && t.provider !== null && t.provider !== undefined) {
          by.set(t.provider, (by.get(t.provider) ?? new Set()).add(threadKey(t.id)));
        }
      }
    }
  }
  return by;
}

/** Every thread the snapshots show working, and every thread they name with its state. */
function threadStates(projects: readonly PaceProject[]): { working: Set<string>; states: Map<string, string> } {
  const working = new Set<string>();
  const states = new Map<string, string>();
  for (const p of projects) {
    for (const threads of p.good.t3.threads.values()) {
      for (const t of threads) {
        working.add(threadKey(t.id));
      }
    }
    for (const [id, s] of p.good.t3.states ?? []) {
      states.set(threadKey(id), s);
      if (s === "running") {
        working.add(threadKey(id));
      }
    }
  }
  return { working, states };
}

/** What happens to a reservation at this tick: kept, or ended and why. */
export function reservationEnd(r: Reservation, working: ReadonlySet<string>, states: ReadonlyMap<string, string>, now: number, reservationMs: number): "seen-working" | "expired" | "asker-idle" | null {
  if (r.child !== null && working.has(threadKey(r.child))) {
    return "seen-working";
  }
  if (now - Date.parse(r.at) >= reservationMs) {
    return "expired";
  }
  if (r.child === null && r.thread !== null && now - Date.parse(r.at) >= ASKER_GRACE_MS) {
    const s = states.get(threadKey(r.thread));
    if (s !== undefined && s !== "running") {
      return "asker-idle";
    }
  }
  return null;
}

const splitItem = (item: string): { braid: string; strand: string | null } => {
  const [braid = item, strand = null] = item.split("/");
  return { braid, strand };
};

/** Runs one tick for the providers `acts` says this board holds. Never throws: a failure is warned and the next tick tries again. */
export function paceTick(projects: readonly PaceProject[], at: Date, acts: (provider: string | null) => boolean, opts: PaceTickOptions = {}): void {
  const home = opts.home ?? braidHome();
  const caches = opts.caches ?? join(t3Home(), "caches");
  const warn = opts.warn ?? (() => {});
  const roots = projects.map((p) => p.root);
  let lines;
  let machine;
  try {
    lines = linesOf(roots);
    // The seed is written once and for good, so only by a board that holds a provider's acting lease and serves a project.
    const accounts = [...lines.map((l) => l.instanceId), ...projects.flatMap((p) => (p.good.board.limits?.providers ?? []).map((v) => v.instanceId))];
    const writes = projects.length > 0 && accounts.some((id) => acts(id));
    machine = writes ? ensureMachineLimits(home, roots[0] ?? null, at) : readMachineLimits(home, roots[0] ?? null);
  } catch (error) {
    warn(`the machine thresholds couldn't be read or written (${error instanceof Error ? error.message : String(error)})`, "machine-limits");
    return;
  }
  if (machine.error !== null) {
    warn(`note: ${machine.error}; the defaults are used and the file is left as it is`, `machine-limits ${machine.error}`);
  }
  for (const u of machine.unreadable) {
    warn(unreadableNote(u), `machine-limits unreadable ${u.name} ${u.why}`);
  }
  let mode;
  try {
    mode = readPace(home).mode;
  } catch (error) {
    warn(`the pace is off this refresh: ${error instanceof Error ? error.message : String(error)}`, `pace-file ${error instanceof Error ? error.message : ""}`);
    return;
  }
  if (mode === "off") {
    return;
  }
  const counted = inUseOf(projects);
  const { working, states } = threadStates(projects);
  const paused = new Set(projects.flatMap((p) => (p.good.board.limits?.providers ?? []).filter((v) => v.state === "paused").map((v) => v.instanceId)));
  const now = at.getTime();
  const rows: PaceRow[] = [];
  try {
    updatePace((pace) => {
      const ids = [...new Set([...slottedProviders(lines), ...Object.keys(pace.providers)])].filter((id) => acts(id));
      if (ids.length === 0) {
        return { pace: null, result: undefined };
      }
      const providers: Record<string, ProviderState> = { ...pace.providers };
      for (const id of ids) {
        const was = providerState(pace, id);
        const reading = paceReading(id, lines, machine, pace.settings, at, caches, roots[0] ?? null);
        const p = paceOf(reading, pace.settings, at);
        const inUse = counted === null ? null : (counted.get(id)?.size ?? 0);
        const result = step(was, { gap: p.gap, inUse, readingAt: p.checkedAt === null ? null : Date.parse(p.checkedAt), paused: paused.has(id), now }, pace.settings);
        const marks: Record<string, WindowMark> = { ...was.marks };
        for (const w of reading.windows) {
          marks[w.id] = { used: w.usedPercent, resetsAt: w.resetsAt };
        }
        for (const window of reading.verdict === "unknown" ? [] : readingDrops(was.marks, marks)) {
          rows.push({ at: now, provider: id, kind: "reading-drop", window, gap: p.gap, band: p.band, slotsBefore: result.before, slotsAfter: result.after, inUse, usedBefore: was.marks[window]?.used ?? null, usedAfter: marks[window]?.used ?? null });
        }
        if (result.why === "move" || result.why === "start" || result.why === "resume") {
          const decided = p.windows.find((w) => w.id === p.window);
          rows.push({ at: now, provider: id, kind: result.why, window: p.window, gap: p.gap, band: p.band, slotsBefore: result.before, slotsAfter: result.after, inUse, budgetUsed: decided?.budgetUsed ?? null, elapsed: decided?.elapsed ?? null });
        }
        const kept: Reservation[] = [];
        for (const r of was.reservations) {
          const end = reservationEnd(r, working, states, now, pace.settings.reservationMs);
          if (end === null) {
            kept.push(r);
          } else {
            const { braid, strand } = splitItem(r.item);
            rows.push({ at: now, provider: id, kind: end, braid, strand, role: r.role, thread: r.thread, slotsAfter: result.after, inUse, waitMs: now - Date.parse(r.at) });
          }
        }
        providers[id] = { ...result.state, resumedAt: result.why === "resume" ? at.toISOString() : result.state.paused ? null : was.resumedAt, inUse, inUseAt: inUse === null ? was.inUseAt : at.toISOString(), gap: p.gap, band: p.band, window: p.window, marks, reservations: kept };
      }
      return { pace: { ...pace, providers }, result: undefined };
    }, home);
  } catch (error) {
    warn(`the pace couldn't be updated this refresh (${error instanceof Error ? error.message : String(error)})`, "pace-update");
    return;
  }
  logPace(rows, home);
}
