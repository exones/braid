import { spawnSync } from "node:child_process";
const wts = process.argv.slice(2);
const r = { none: [], dirty: [] };
for (let i = 0; i < 4; i++) for (const w of wts) for (const m of i % 2 ? ["dirty", "none"] : ["none", "dirty"]) {
  const t = performance.now();
  const p = spawnSync("git", ["-c", "core.quotePath=false", "status", "--porcelain", "-z", `--ignore-submodules=${m}`], { cwd: w, env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" }, encoding: "utf8" });
  r[m].push([(performance.now() - t) / 1000, p.stdout.length]);
}
for (const [m, v] of Object.entries(r)) { const s = v.map((x) => x[0]).sort((a, b) => a - b); console.log(m, "median", s[s.length >> 1].toFixed(2), "range", s[0].toFixed(2), s.at(-1).toFixed(2), "output bytes", [...new Set(v.map((x) => x[1]))].join(",")); }
