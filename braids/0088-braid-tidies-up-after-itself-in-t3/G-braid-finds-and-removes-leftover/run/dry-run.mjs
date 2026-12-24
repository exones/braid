// A read-only dry run of the whole-project `braid clean` (0088/G) on a real project, from this checkout's dist/.
// Usage: node dry-run.mjs <project main checkout> <out file>
// Guards, so the project gets no write: every file write under the project is skipped and listed; git runs with optional locks off
// (`git status` doesn't refresh an index), no auto gc or maintenance, and origin's URLs pointed at a folder that doesn't exist (a fetch
// or push fails instead of writing refs). Every git command is counted; the ones that aren't plain reads are listed.
import { createRequire, syncBuiltinESMExports } from "node:module";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

const [project, outFile] = process.argv.slice(2);
const root = resolve(project);
const dist = resolve(import.meta.dirname, "../../../../dist");
const under = (p) => typeof p === "string" && resolve(p).toLowerCase().startsWith(root.toLowerCase());

const require = createRequire(import.meta.url);
const fs = require("node:fs");
const skipped = [];
for (const name of ["writeFileSync", "appendFileSync", "renameSync", "rmSync", "unlinkSync", "mkdirSync", "copyFileSync", "cpSync", "rmdirSync"]) {
  const real = fs[name];
  fs[name] = (p, ...rest) => {
    if (under(p) || under(rest[0])) {
      skipped.push(`${name} ${p}`);
      return undefined;
    }
    return real(p, ...rest);
  };
}
syncBuiltinESMExports();

const dead = pathToFileURL(join(root, "..", "no-such-remote-0088g")).href;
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
  const list = args[0] === "worktree" && args[1] !== "list";
  if (!READ.has(args[0]) || list) {
    other.push(args.join(" "));
  }
});
const { cleanCommand } = await import(pathToFileURL(join(dist, "commands/clean.js")).href);
const started = Date.now();
const out = await cleanCommand(root, [], { progress: (l) => process.stderr.write(`${l}\n`) });
const secs = Math.round((Date.now() - started) / 1000);
const report = [
  out,
  `--- ${secs} s`,
  `--- git commands: ${[...counts].map(([k, n]) => `${k} ${n}`).join(", ")}`,
  `--- git commands that aren't plain reads (${other.length}):`,
  ...[...new Set(other)].slice(0, 40),
  `--- file writes under the project skipped (${skipped.length}):`,
  ...[...new Set(skipped)].slice(0, 40),
].join("\n");
fs.writeFileSync(outFile, `${report}\n`);
process.exit(0);
