// What a programme card shows of its autonomy (0173/B): the stored value, the preset now, the presets to choose from and the
// plan's latest autonomy lines. The presets and the project default are read from the checkout, as `braid programme autonomy` sets them.
import { availablePresets, DEFAULT_PRESET, parsePreset, projectDefault } from "../braids/autonomy.js";
import { effectiveAutonomy, type EffectiveAutonomy, type PlanAutonomy } from "../braids/plan.js";
import type { PlanRead } from "./plans.js";

export interface PresetChoice {
  readonly name: string;
  readonly summary: string;
  /** `merge: all`: the PM merges into main by itself. */
  readonly mergesMain: boolean;
}

export interface AutonomyContext {
  /** The project default (`BRAID.md`'s `autonomy`, else the built-in one). */
  readonly fallback: string;
  readonly presets: readonly PresetChoice[];
}

export interface AutonomyView extends AutonomyContext {
  readonly stored: PlanAutonomy | null;
  readonly effective: EffectiveAutonomy;
  /** The plan's autonomy change-log lines, newest first, as written without the leading `- `. */
  readonly log: readonly string[];
}

const SHIPPED_SUMMARY: Readonly<Record<string, string>> = {
  careful: "Asks you before each merge and each next item",
  steady: "Merges strands itself; merges into main are yours",
  free: "Merges into main too and logs its decisions; security comes to you",
};

/** The presets a project offers, shipped ones first; a project file that doesn't parse is left out. */
export function autonomyContext(root: string): AutonomyContext {
  const presets: PresetChoice[] = [];
  for (const source of availablePresets(root).values()) {
    try {
      const p = parsePreset(source.text, source.from, source.name);
      const heading = /^#\s+(?:[^:\n]+:\s*)?(.+?)\s*$/m.exec(source.text)?.[1] ?? "";
      presets.push({ name: source.name, summary: (source.from === "shipped" ? SHIPPED_SUMMARY[source.name] : undefined) ?? heading, mergesMain: p.merge === "all" });
    } catch {
      // `braid check` names the broken file.
    }
  }
  return { fallback: projectDefault(root) ?? DEFAULT_PRESET, presets };
}

/** The plans with the project's presets on them, for the board's cards and its waker. */
export function withAutonomy(root: string, plans: readonly PlanRead[]): PlanRead[] {
  const context = autonomyContext(root);
  return plans.map((p) => ({ ...p, context }));
}

/** The card's view of one plan; null when the plan can't be read or the board has no presets for it. */
export function autonomyView(read: PlanRead, now: Date): AutonomyView | null {
  const { plan, context } = read;
  if (plan === null || context === undefined) {
    return null;
  }
  return { ...context, stored: plan.autonomy, effective: effectiveAutonomy(plan.autonomy, now, context.fallback), log: [...(read.autonomyLog ?? [])].reverse().slice(0, 3) };
}
