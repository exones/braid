// What a braid's owner and a programme's PM may decide and merge, in the few lines `braid take` and `braid programme take` print.
// Most of it is the same under every setting. The setting, `steady` or `free`, answers two questions: who decides what is expensive to
// change later, and who merges into main. It is set once: a programme's braids follow the programme, and a braid's own setting only makes
// it stricter. `careful` counts as `steady`, which already brings the user everything expensive. A project's own preset file is printed as
// it stands. The presets' tables (`braid autonomy`) stay for the older skills, and for what `braid accept --preset` enforces.
import { baseTree, availablePresets, DEFAULT_PRESET, judgedPreset, parsePreset, projectDefault, type PresetSource } from "../braids/autonomy.js";
import type { Brief } from "../braids/brief.js";
import { effectiveAutonomy, type PlanAutonomy } from "../braids/plan.js";
import { programmeRunning } from "./owner-common.js";
import { mainBranch } from "./start.js";

/** What is always the user's: printed to the owner and the PM, and to the reviewer, who looks whether one was overlooked. */
export const ALWAYS_THE_USERS =
  "security (at the latest before the merge into main), changing or deleting real data, a format that a released version uses, anything outside the project (publishing, releasing, deploying, sending, changing settings or programs on the user's computer), spending money, changing the goal, loosening tests or checks, the look of new screens (they choose from mockups, unless they said to go without)";
const ALWAYS_LINE = `- Always the user's, whatever the setting: ${ALWAYS_THE_USERS}.`;
const EXPENSIVE = "Expensive to change later (what others build on, a technology, a job that grows to at most twice its size)";

const isShipped = (source: PresetSource | undefined): boolean => source === undefined || source.from === "shipped";
const setting = (name: string): string => (name === "careful" ? "steady" : name);

/** A project's own preset, by its text. */
function own(source: PresetSource): string {
  parsePreset(source.text, source.from, source.name);
  return source.text.replace(/\r\n?/g, "\n").trim();
}

/** The setting a braid runs on: its programme's, unless its own is stricter; without a programme its brief's, else the project's. */
function settingOf(root: string, number: string, brief: Brief, now: Date): { readonly name: string; readonly source: PresetSource | undefined; readonly programme: string | null } {
  const main = mainBranch(root);
  const judged = judgedPreset(root, main, number, brief);
  const presets = availablePresets(root, judged.tree);
  const running = programmeRunning(root, number);
  const named = judged.resolved.name;
  const pick = (name: string) => ({ name: setting(name), source: presets.get(name), programme: running?.slug ?? null });
  if (running === null) {
    return pick(named);
  }
  const above = effectiveAutonomy(running.plan.autonomy, now, projectDefault(root, judged.tree) ?? DEFAULT_PRESET).name;
  // Only what the brief itself names can be stricter; the project's default is what the programme was set against.
  return pick(judged.brief.autonomy !== null && above === "free" ? named : above);
}

/** For the owner of a braid (`braid take`). */
export function ownerMayDecide(root: string, number: string, brief: Brief, now: Date): string {
  const { name, source, programme } = settingOf(root, number, brief, now);
  const from = programme === null ? "" : `, with the programme ${programme}`;
  if (source !== undefined && !isShipped(source)) {
    return `\nWhat you may decide (autonomy ${name}${from}):\n${ALWAYS_LINE}\n\n${own(source)}${programme === null ? "" : "\n\nThe merge into main: the PM's or the user's."}`;
  }
  const free = name === "free";
  return [
    `\nWhat you may decide (autonomy ${name}${from}):`,
    ALWAYS_LINE,
    "- Yours: what is cheap to change later. Decide it and log it.",
    `- ${EXPENSIVE}: ${!free ? "ask the user" : programme === null ? "yours too; log it" : "yours too; log it, and tell the PM when it affects other braids"}.`,
    `- The merge into main: ${programme !== null ? (free ? "the PM's" : "the user's; it goes through the PM") : free ? "yours, after the review" : "the user's"}.`,
  ].join("\n");
}

/** For the PM of a programme (`braid programme take`). */
export function pmMayDecide(root: string, autonomy: PlanAutonomy | null, now: Date): string {
  const { tree } = baseTree(root, mainBranch(root));
  const inForce = effectiveAutonomy(autonomy, now, projectDefault(root, tree) ?? DEFAULT_PRESET);
  const name = inForce.name;
  const source = availablePresets(root, tree).get(name);
  const head = `What you and the owners may decide (autonomy ${setting(name)}${inForce.changesAt === null ? "" : ` until ${inForce.changesAt}, then ${setting(inForce.next ?? "")}`}):`;
  if (source !== undefined && !isShipped(source)) {
    return `${head}\n${ALWAYS_LINE}\n\n${own(source)}`;
  }
  const free = name === "free";
  return [
    head,
    ALWAYS_LINE,
    `- ${EXPENSIVE}: ${free ? "the owner's; yours where it affects other braids. Log it" : "the user's"}.`,
    `- The merge into main: ${free ? "yours, except the programme's first braid and what is always the user's" : "the user's (braid forward)"}.`,
  ].join("\n");
}
