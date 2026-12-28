// Box 3 is decided by the lines marked "decides": the loop's p99 over the whole measured window, from the one histogram of the run, and each
// path's p99 over all its answers in it. The per-minute p99s, and how many reached 200 ms, are reported beside them and decide nothing.
// The table of the runs: `node sum.mjs <work folder> <label>...`, 0097/D's sum.mjs for made-up data. Measured: the rows after the settle
// time. Loop delays are Node's histogram minus its 20 ms sampling step. Percentiles are nearest-rank over every single answer of the path.
// With the labels A1 B1 A2 B2 among them it also prints the verdict by the rule in report.md.
import { readFileSync } from "node:fs";
import { join } from "node:path";
const [work, ...labels] = process.argv.slice(2);
const rows = (l, ext) => readFileSync(join(work, "runs", `${l}.${ext}`), "utf8").split("\n").filter(Boolean).map((x) => JSON.parse(x));
const pct = (v, p) => [...v].sort((a, b) => a - b)[Math.max(0, Math.ceil((p / 100) * v.length) - 1)];
const results = {};
const range = (v) => (v.length === 0 ? "none" : `${pct(v, 50)} (${Math.min(...v)} to ${Math.max(...v)})`);
for (const l of labels) {
  const load = rows(l, "load.jsonl");
  const board = rows(l, "board.jsonl");
  const start = load[0];
  const ready = board.find((r) => r.ready);
  const began = Date.parse(ready.at);
  const from = began + Number(start.settle) * 60_000;
  const till = from + Number(start.measured) * 60_000;
  const inside = (r) => Date.parse(r.at) >= from && Date.parse(r.at) < till;
  const samples = load.filter((r) => r.cpu !== undefined && inside(r));
  const reads = readFileSync(join(work, "runs", `${l}.board.log`), "utf8").split("\n").filter((x) => x.startsWith("board read (")).length;
  const minutes = board.filter((r) => r.loop && inside(r));
  const whole = board.filter((r) => r.whole && inside(r)).at(-1)?.whole;
  const answers = rows(l, "probe.jsonl").filter(inside);
  console.log(`\n${l} (side ${start.side}${start.commit === undefined ? "" : `, ${start.commit.slice(0, 8)}`}): settle ${start.settle} min, measured ${start.measured} min, T3 ${ready.t3}, ready after ${Math.round((began - Date.parse(start.at)) / 1000)} s`);
  console.log(`  load: before ${start.cpuBefore} %, CPU ${range(samples.map((s) => s.cpu))} %, queue ${range(samples.map((s) => s.queue ?? 0))}, memory free ${range(samples.map((s) => s.memory ?? 0))} MB, gates ${range(samples.map((s) => s.gates))}, disk free ${Math.min(...samples.map((s) => s.freeGb))} GB, gates finished ${load.filter((r) => r.code !== undefined).map((r) => r.code).join(" ") || "none"}`);
  const stub = readFileSync(join(work, "runs", `${l}.stub.log`), "utf8").split("\n").filter(Boolean);
  const unknown = stub.filter((x) => x.includes(" UNKNOWN "));
  const calls = stub.filter((x) => !x.includes(" UNKNOWN "));
  console.log(`  machine: ${start.cores} cores, ${start.memoryGb} GB, node ${start.node}`);
  console.log(`  refreshes (project reads, whole run): ${reads}; stub calls ${calls.length} (gh ${calls.filter((x) => / gh /.test(x)).length}, t3 ${calls.filter((x) => / t3 /.test(x)).length}), unknown ${unknown.length}${unknown.length > 0 ? `: ${unknown.slice(0, 3).map((x) => x.split(" UNKNOWN ")[1].slice(0, 80)).join("; ")}` : ""}`);
  const values = { loop: whole?.p99 };
  results[l] = values;
  console.log(`  loop over the window: p99 ${whole?.p99} ms max ${whole?.max} ms; per minute p99 ${range(minutes.map((m) => Math.round(m.loop.p99 - 20)))}, minutes at 200 or more: ${minutes.filter((m) => m.loop.p99 - 20 >= 200).length} of ${minutes.length}`);
  const perStart = minutes.reduce((n, m) => n + m.spawns.ms, 0) / Math.max(1, minutes.reduce((n, m) => n + m.spawns.n, 0));
  console.log(`  one start on the loop: ${perStart.toFixed(1)} ms (mean of the window)`);
  console.log(`  spawns from the loop: ${range(minutes.map((m) => m.spawns.n))} a minute, ${range(minutes.map((m) => m.spawns.ms))} ms a minute; synchronous: ${minutes.reduce((n, m) => n + m.spawns.sync, 0)}`);
  for (const path of [...new Set(answers.map((a) => a.path))]) {
    const v = answers.filter((a) => a.path === path);
    const ms = v.map((a) => Math.round(a.ms));
    values[path] = pct(ms, 99);
    values.answers = Math.min(values.answers ?? Infinity, v.length);
    values.bad = Math.max(values.bad ?? 0, v.filter((a) => a.status !== 200).length / v.length);
    console.log(`  ${path}: n ${v.length}, not 200: ${v.filter((a) => a.status !== 200).length}, bytes ${pct(v.map((a) => a.bytes ?? 0), 50)}${path === "/api/metrics" && pct(v.map((a) => a.bytes ?? 0), 50) < 1000 ? " (AN EMPTY PAGE: the trace database wasn't read)" : ""}, p50 ${pct(ms, 50)}, p95 ${pct(ms, 95)}, p99 ${pct(ms, 99)}, max ${Math.max(...ms)} ms`);
  }
}
if (["A1", "B1", "A2", "B2"].every((l) => results[l] !== undefined)) {
  const [a1, b1, a2, b2] = ["A1", "B1", "A2", "B2"].map((l) => results[l]);
  console.log("\nverdict (p99, ms): A1 A2 | B1 B2 | A's own difference | verdict of B");
  for (const key of ["loop", "/", "/api/projects", "/api/all", "/api/metrics"]) {
    const d = Math.abs(a1[key] - a2[key]);
    const better = Math.max(b1[key], b2[key]) < Math.min(a1[key], a2[key]) - d;
    const worse = Math.min(b1[key], b2[key]) > Math.max(a1[key], a2[key]) + d;
    console.log(`  ${key}: ${a1[key]} ${a2[key]} | ${b1[key]} ${b2[key]} | ${d} | ${better ? "better" : worse ? "worse" : "can't decide"}`);
  }
  for (const l of ["A1", "B1", "A2", "B2"]) {
    if (results[l].answers < 400 || results[l].bad > 0.05) {
      console.log(`  ${l} can't be judged: ${results[l].answers} answers on a path, ${Math.round(results[l].bad * 100)} % not 200`);
    }
  }
}
