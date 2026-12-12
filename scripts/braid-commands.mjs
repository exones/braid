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
  // A dry run (0152/F): `clean` without `--yes` writes nothing.
  { name: "clean", args: ["clean"], note: "a dry run" },
];

// Commands that fail or refuse, for the output check only (never timed or budgeted): a build that loads each command's module
// lazily (0152/B) must still print the same words and exit with the same code for them.
export const EDGE_COMMANDS = [
  { name: "unknown-command", args: ["nope"] },
  { name: "--help", args: ["--help"] },
  { name: "no-arguments", args: [] },
  { name: "view-missing", args: ["view", "9999"] },
  { name: "view-bad-id", args: ["view", "x"] },
  { name: "check-bad-argument", args: ["check", "--nope"] },
  { name: "list-bad-argument", args: ["list", "--nope"] },
  { name: "limits-bad-argument", args: ["limits", "--nope"] },
  { name: "decisions-missing", args: ["decisions", "9999"] },
  { name: "board-help", args: ["board", "--help"] },
  { name: "pr-usage", args: ["pr"] },
];

/** The commands with their placeholders filled; `only` (a list of names) narrows them. */
export function commandsFor({ braid = "0150", pr = "456", only } = {}) {
  return READ_COMMANDS.filter((c) => only === undefined || only.length === 0 || only.includes(c.name)).map((c) => ({
    name: c.name,
    args: c.args.map((a) => a.replace("{braid}", braid).replace("{pr}", pr)),
  }));
}

/**
 * Parts of an output that legitimately differ between two runs on the same state: an age grows by a minute, an hour or a
 * day between two runs. Each rule finds ages (group 1 the number, group 2 the unit) in the commands it names (all when
 * `commands` is absent). The two outputs are folded together: when both hold the same count of ages in the same places,
 * every pair with the same unit and numbers at most `tolerance` apart becomes `<as:unit>`; a pair that is further apart,
 * has another unit, or an output with another count of ages keeps its numbers, so the difference shows. A line is never
 * dropped. `scripts/compare-braid-output.mjs` prints the rules that changed something.
 */
export const NORMALISE_RULES = [
  { id: "age", why: "an age that grows between two runs (64d, 4d, 3m), by at most 1 of its unit", pattern: /(?<=\s)(\d+)([smhdw])(?=\s|$)/g, as: "age", tolerance: 1, commands: ["inbox", "requests", "list", "status"] },
  { id: "ago", why: "a relative time (3m ago, 2 days ago), by at most 1 of its unit", pattern: /\b(\d+) ?(s|m|min|h|hours?|d|days?|w|weeks?) ago\b/g, as: "ago", tolerance: 1 },
];
