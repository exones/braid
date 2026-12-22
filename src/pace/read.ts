// The readings the pace is computed from (0135): per provider, T3's cache read with the machine thresholds and the pace's own
// staleness (`pace-stale`, 60 minutes by default: the pause keeps its 10), for the models of the slotted roles (workers and
// reviewers) that use it in any of the given projects, so a window scoped to another role's model doesn't set their pace.
import { join } from "node:path";
import { DEFAULT_LIMITS, LimitsError, readLimits, readModelLines, readProvider, t3Home, type ModelLine, type ProviderReading } from "../braids/limits.js";
import { withMachine, type MachineLimits } from "../braids/machine-limits.js";
import { providerPace, type ProviderPace } from "./window.js";
import type { PaceSettings } from "./state.js";

/** The roles whose agents take a slot (the settled model, 2026-12-22). */
export const SLOTTED = ["worker", "reviewer"] as const;

const slotted = (l: ModelLine): boolean => SLOTTED.some((r) => l.role === r || l.role.startsWith(`${r}.`));

/** The model lines of every project, a project whose `BRAID.md` can't be read left out. */
export function linesOf(roots: readonly string[]): ModelLine[] {
  return roots.flatMap((root) => {
    try {
      return readModelLines(root);
    } catch (error) {
      if (error instanceof LimitsError) {
        return [];
      }
      throw error;
    }
  });
}

/** The providers the slotted roles use, in the order met. */
export function slottedProviders(lines: readonly ModelLine[]): string[] {
  return [...new Set(lines.filter(slotted).map((l) => l.instanceId))];
}

/** One provider's reading for the pace: its slotted lines (all its lines when no slotted role uses it). */
export function paceReading(instanceId: string, lines: readonly ModelLine[], machine: Pick<MachineLimits, "sessionLeft" | "weeklyLeft">, settings: PaceSettings, now: Date, caches: string = join(t3Home(), "caches"), root: string | null = null): ProviderReading {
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
  const mine = own.filter(slotted);
  return readProvider(caches, instanceId, mine.length > 0 ? mine : own, limits, now);
}

export function paceOf(reading: ProviderReading, settings: PaceSettings, now: Date): ProviderPace {
  return providerPace(reading, now, settings.aim, settings.bands);
}
