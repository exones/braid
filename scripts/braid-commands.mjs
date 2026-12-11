// The braid read commands 0152 makes faster, with a fixed argument set each. Shared by scripts/measure-braid.mjs
// (timing), scripts/compare-braid-output.mjs (old against new output) and test/process-budget.test.ts (process counts).
// `{braid}` and `{pr}` are filled from the item the repository has (`--braid`, `--pr`).
//
// Not listed, on purpose: `log` (it appends to the item's log, so it isn't a read) and the other writing commands.
// Their read part is 0152/F's, which adds them here.
export const READ_COMMANDS = [
  { name: "--version", args: ["--version"], note: "the startup floor" },
  { name: "help", args: ["help"], note: "the startup floor" },
  { name: "limits", args: ["limits"] },
  { name: "decisions", args: ["decisions", "{braid}"] },
  { name: "check", args: ["check"] },
  { name: "view", args: ["view", "{braid}"] },
  { name: "autonomy", args: ["autonomy", "{braid}"] },
  { name: "requests", args: ["requests"] },
  { name: "facts", args: ["facts", "{pr}"] },
  { name: "status", args: ["status", "{braid}"] },
  { name: "inbox", args: ["inbox", "--no-fetch"] },
  { name: "list", args: ["list"] },
];

/** The commands with their placeholders filled; `only` (a list of names) narrows them. */
export function commandsFor({ braid = "0150", pr = "540", only } = {}) {
  return READ_COMMANDS.filter((c) => only === undefined || only.length === 0 || only.includes(c.name)).map((c) => ({
    name: c.name,
    args: c.args.map((a) => a.replace("{braid}", braid).replace("{pr}", pr)),
  }));
}

/**
 * Parts of an output that legitimately differ between two runs on the same state. Each rule is applied to the named
 * commands only (all when `commands` is absent) and replaces the match with its `as` text; a line is never dropped.
 * `scripts/compare-braid-output.mjs` prints the rules that changed something, so a reader sees what was folded.
 */
export const NORMALISE_RULES = [
  { id: "age", why: "an age that grows between two runs (64d, 4d, 3m)", pattern: /(?<=\s)\d+[smhdw](?=\s|$)/g, as: "<age>", commands: ["inbox", "requests", "list", "status"] },
  { id: "ago", why: "a relative time (3m ago, 2 days ago)", pattern: /\b\d+ ?(?:s|m|min|h|hours?|d|days?|w|weeks?) ago\b/g, as: "<ago>" },
];
