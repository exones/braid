// 0152/B: the startup floor, interleaved. Variants run in a seeded random order each round, every run a fresh process:
//   bare = `node -e ""`, A = the base build, A2 = the base build again (the A/A run), B = this strand's build.
//   node floor.mjs --cwd <repo> --base <cli.js> --new <cli.js> [--runs 15] [--seed 1] [--out result.json] [--cmds "--version,limits,decisions 0150"]
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import os from "node:os";

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const cwd = arg("--cwd", process.cwd());
const runs = Number(arg("--runs", "15"));
let seed = Number(arg("--seed", "1"));
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const cmds = arg("--cmds", "--version,help,limits,decisions 0150,autonomy 0150,check,view 0150").split(",");
const builds = { A: arg("--base"), A2: arg("--base"), B: arg("--new") };
const med = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const cpu = () => { const a = os.cpus().reduce((t, c) => ({ i: t.i + c.times.idle, a: t.a + c.times.user + c.times.sys + c.times.idle }), { i: 0, a: 0 }); return a; };

const result = { order: [], cpuPerRound: [], samples: {} };
for (let r = 0; r < runs + 1; r++) {   // round 0 is the warm-up: recorded in `order`, not counted
  const c0 = cpu();
  for (const cmd of cmds) {
    const variants = ["bare", "A", "A2", "B"].map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (const v of variants) {
      const args = v === "bare" ? ["-e", ""] : [builds[v], ...cmd.split(" ")];
      const t = process.hrtime.bigint();
      const p = spawnSync(process.execPath, args, { cwd, encoding: "utf8" });
      const ms = Number(process.hrtime.bigint() - t) / 1e6;
      result.order.push(`${r}:${cmd}:${v}`);
      if (r > 0) {
        ((result.samples[cmd] ??= {})[v] ??= []).push({ ms: Math.round(ms * 10) / 10, code: v === "bare" ? 0 : p.status });
      }
    }
  }
  const c1 = cpu();
  result.cpuPerRound.push(Math.round((1 - (c1.i - c0.i) / (c1.a - c0.a)) * 100));
}
const rows = [];
for (const [cmd, vs] of Object.entries(result.samples)) {
  const m = {}; for (const [v, xs] of Object.entries(vs)) m[v] = { n: xs.length, median: med(xs.map((x) => x.ms)), min: Math.min(...xs.map((x) => x.ms)), max: Math.max(...xs.map((x) => x.ms)) };
  rows.push({ cmd, ...m, aaSpreadPct: Math.round(Math.abs(m.A.median - m.A2.median) / Math.min(m.A.median, m.A2.median) * 1000) / 10, ratioBA: Math.round(m.B.median / ((m.A.median + m.A2.median) / 2) * 100) / 100 });
}
result.rows = rows;
const out = arg("--out");
if (out) writeFileSync(out, JSON.stringify(result, null, 1));
const f = (x) => `${Math.round(x.median)} (${Math.round(x.min)}-${Math.round(x.max)})`;
console.log(`cpu per round: ${result.cpuPerRound.join(",")}; node ${process.version}; runs ${runs}`);
console.log("command | bare | A | A2 | B | A/A spread | B/A");
for (const r of rows) console.log(`${r.cmd} | ${r.bare ? f(r.bare) : "-"} | ${f(r.A)} | ${f(r.A2)} | ${f(r.B)} | ${r.aaSpreadPct}% | ${r.ratioBA}`);
