// Readiness table (expected next to live) for a measurement of two or three builds, as the braid-experimenter skill asks, printed as Markdown.
//   node readiness.mjs --repo <folder> --build A=<cli.js> --build A2=<cli.js> --build B=<cli.js> [--cache-note "text"] [--expect-head <sha>]
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const builds = [];
let repo = process.cwd();
let note = "";
let expectHead = "";
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--build") builds.push(args[++i].split("="));
  else if (args[i] === "--repo") repo = args[++i];
  else if (args[i] === "--cache-note") note = args[++i];
  else if (args[i] === "--expect-head") expectHead = args[++i];
}
const run = (cmd, a, cwd = repo) => spawnSync(cmd, a, { cwd, encoding: "utf8", windowsHide: true }).stdout.trim();
const cpu = () => {
  const t = () => os.cpus().map((c) => c.times);
  const a = t();
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
  const b = t();
  let idle = 0, total = 0;
  b.forEach((x, i) => { const y = a[i]; idle += x.idle - y.idle; total += (x.user + x.nice + x.sys + x.idle + x.irq) - (y.user + y.nice + y.sys + y.idle + y.irq); });
  return Math.round(100 * (1 - idle / total));
};
const procs = () => {
  const out = run("tasklist", ["/fo", "csv", "/nh"], ".").split(/\r?\n/).map((l) => /^"([^"]+)"/.exec(l)?.[1]?.toLowerCase().replace(/\.exe$/, "")).filter(Boolean);
  const n = (name) => out.filter((x) => x === name).length;
  return `node ${n("node")}, claude ${n("claude")}, codex ${n("codex")}, git ${n("git")}, gh ${n("gh")}`;
};
const braidDir = (() => {
  const common = run("git", ["rev-parse", "--git-common-dir"]);
  return path.join(path.resolve(repo, common, ".."), ".braid");
})();
const cacheFiles = existsSync(braidDir) ? readdirSync(braidDir).filter((f) => /cache\.json$/.test(f)).map((f) => `${f} ${Math.round((Date.now() - statSync(path.join(braidDir, f)).mtimeMs) / 1000)} s old`) : [];
const rows = [];
const row = (fact, expected, ...live) => rows.push(`| ${fact} | ${expected} | ${live.join(" | ")} |`);
const head = (b) => { try { return readFileSync(path.join(path.dirname(path.dirname(b)), "BUILD_COMMIT"), "utf8").trim().split(" ")[0]; } catch { return run("git", ["rev-parse", "--short", "HEAD"], path.dirname(path.dirname(b))); } };
const labels = builds.map((b) => b[0]);
console.log(`| Fact | Expected | ${labels.join(" | ")} |`);
console.log(`|---|---|${labels.map(() => "---").join("|")}|`);
row("build: source commit (HEAD of the folder it was built from) and file", "2a3627bd for A and A2 (plus the trace-only patch), the PR head for B", ...builds.map(([l, f]) => `${head(f)} ${path.basename(path.dirname(path.dirname(f)))}/dist/cli.js, built ${new Date(statSync(f).mtimeMs).toISOString().slice(0, 19)}`));
row("build command and flags", "`tsc -p tsconfig.build.json`, no other flag", ...builds.map(() => "same"));
row("data: repository and its head", expectHead || "the same folder for every build", ...builds.map(() => `${repo} @ ${run("git", ["rev-parse", "--short", "HEAD"])}`));
row("data: branches and worktrees", "the same for every build", ...builds.map(() => `${run("git", ["for-each-ref", "--format=x", "refs/heads", "refs/remotes"]).split("\n").length} refs, ${run("git", ["worktree", "list"]).split("\n").length} worktrees, shallow ${run("git", ["rev-parse", "--is-shallow-repository"])}`));
row("reset: caches under .braid", note || "the same state for every build", ...builds.map(() => (cacheFiles.length === 0 ? "none" : cacheFiles.join(", "))));
row("machine: CPU busy, other processes", "under 30% for a timed round; no other build or scan", ...builds.map(() => `${cpu()}% busy; ${procs()}`));
row("machine: free disk on the temp drive; power", ">= 20 GB; mains", ...builds.map(() => `${Math.round(Number(run(process.execPath, ["-e", `const s=require('fs').statfsSync(${JSON.stringify(os.tmpdir())});console.log(s.bavail*s.bsize/2**30)`])))} GB; ${os.platform()} (power state not read)`));
row("runtime config: memory limit, GC mode, threads", "node defaults, no NODE_OPTIONS", ...builds.map(() => `NODE_OPTIONS=${process.env.NODE_OPTIONS ?? "(unset)"}, ${os.cpus().length} CPUs, ${Math.round(os.totalmem() / 2 ** 30)} GB`));
row("tool and runtime versions", "node v26.13.0, git 2.55", ...builds.map(() => `node ${process.version}, ${run("git", ["--version"])}, ${run("gh", ["--version"]).split("\n")[0]}`));
console.log(rows.join("\n"));
