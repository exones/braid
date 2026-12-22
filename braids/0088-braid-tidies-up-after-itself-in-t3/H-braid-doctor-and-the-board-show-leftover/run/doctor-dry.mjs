// A read-only run of `braid doctor` with a dry run of the whole-project `braid clean` (0088/H) on a real project, from this checkout's dist/.
// Usage: node doctor-dry.mjs <project main checkout> <out file> [size budget minutes]
// Guards, as 0088/G's dry-run.mjs: every file write or removal under the project, and under ~/.braid except the size cache (sizes.json), is
// skipped and listed, so no artifact is pruned and no record is written; git runs with optional locks off, no auto gc or maintenance, and
// origin's URLs pointed at a folder that doesn't exist. Every git command is counted; the ones that aren't plain reads are listed.
import { createRequire, syncBuiltinESMExports } from "node:module";
import { homedir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

const [project, outFile, budgetMin = "15"] = process.argv.slice(2);
const root = resolve(project);
const home = join(homedir(), ".braid");
const dist = resolve(import.meta.dirname, "../../../../dist");
const low = (p) => (typeof p === "string" ? resolve(p).toLowerCase() : "");
const guarded = (p) => {
  const l = low(p);
  if (l === "") {
    return false;
  }
  if (l.startsWith(root.toLowerCase())) {
    return true;
  }
  return l.startsWith(home.toLowerCase()) && !l.startsWith(join(home, "sizes.json").toLowerCase());
};

const require = createRequire(import.meta.url);
const fs = require("node:fs");
const skipped = [];
for (const name of ["writeFileSync", "appendFileSync", "renameSync", "rmSync", "unlinkSync", "mkdirSync", "copyFileSync", "cpSync", "rmdirSync"]) {
  const real = fs[name];
  fs[name] = (p, ...rest) => {
    if (guarded(p) || (name === "renameSync" && guarded(rest[0]))) {
      skipped.push(`${name} ${p}`);
      return undefined;
    }
    return real(p, ...rest);
  };
}
syncBuiltinESMExports();

const dead = pathToFileURL(join(root, "..", "no-such-remote-0088h")).href;
const config = [["remote.origin.url", dead], ["remote.origin.pushurl", dead], ["gc.auto", "0"], ["maintenance.auto", "false"]];
process.env.GIT_OPTIONAL_LOCKS = "0";
process.env.GIT_CONFIG_COUNT = String(config.length);
config.forEach(([k, v], i) => {
  process.env[`GIT_CONFIG_KEY_${i}`] = k;
  process.env[`GIT_CONFIG_VALUE_${i}`] = v;
});

const { spyOnGit } = await import(pathToFileURL(join(dist, "braids/gitio.js")).href);
const READ = new Set(["rev-parse", "for-each-ref", "ls-tree", "cat-file", "diff-tree", "log", "show", "merge-base", "rev-list", "diff", "status", "ls-files", "ls-remote", "hash-object", "config", "worktree", "branch", "symbolic-ref", "show-ref", "version", "var", "check-ignore"]);
const counts = new Map();
const other = [];
spyOnGit((args) => {
  counts.set(args[0], (counts.get(args[0]) ?? 0) + 1);
  if (!READ.has(args[0]) || (args[0] === "worktree" && args[1] !== "list")) {
    other.push(args.join(" "));
  }
});
const clean = await import(pathToFileURL(join(dist, "commands/clean.js")).href);
// The size walks of this run may take longer than a dry run's 30 s, so the report has the size the prune would free.
clean.SIZE_BUDGET_MS.dry = Number(budgetMin) * 60_000;
const { doctorCommand } = await import(pathToFileURL(join(dist, "commands/doctor.js")).href);
const started = Date.now();
let report = null;
const out = await clean.cleanCommand(root, [], { home, report: (r) => (report = r), progress: (l) => process.stderr.write(`${l}\n`) });
const cleanSecs = Math.round((Date.now() - started) / 1000);
const doc = await doctorCommand(root, ["--clean"], { home, clean: async () => report, progress: (l) => process.stderr.write(`${l}\n`) });
const docJson = await doctorCommand(root, ["--json", "--clean"], { home, clean: async () => report });
const secs = Math.round((Date.now() - started) / 1000);
const text = [
  "=== braid clean (dry run) ===",
  out,
  `--- ${cleanSecs} s`,
  "=== braid doctor (with that dry run's report) ===",
  doc,
  `--- ${secs} s in all`,
  `--- git commands: ${[...counts].map(([k, n]) => `${k} ${n}`).join(", ")}`,
  `--- git commands that aren't plain reads (${other.length}):`,
  ...[...new Set(other)].slice(0, 40),
  `--- file writes skipped under the project and ~/.braid (${skipped.length}):`,
  ...[...new Set(skipped)].slice(0, 40),
  "=== doctor --json ===",
  docJson,
].join("\n");
fs.writeFileSync(outFile, `${text}\n`);
process.exit(0);
