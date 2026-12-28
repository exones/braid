// What report.md shows of the run beyond sum.mjs's output, from the artifact's files: `node tables.mjs <artifact folder> <out folder>`.
// Writes `tables.txt` (per start: first answers, every answer over 1 s as spans of the 500 ms schedule, when the first read ended,
// the steps of the accepted answers alone, the queue move, the samples) and `rows.json.gz` (every probe, load and stand-in row).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
const [from, to] = process.argv.slice(2);
const RUNS = ["bad", "A1", "B1", "B2", "A2", "B3", "A3", "A4", "B4"];
const PATHS = ["/", "/api/projects", "/api/all"];
const read = (name) => readFileSync(join(from, name), "utf8").split("\n").filter(Boolean);
const rows = (name) => read(name).map((l) => JSON.parse(l));
const median = (v) => [...v].sort((a, b) => a - b)[Math.max(0, Math.ceil(v.length / 2) - 1)];
const out = [];
const all = {};
const accepted = { A: { record: [], wake: [] }, B: { record: [], wake: [] } };
for (const l of RUNS) {
  const load = rows(`${l}.load.jsonl`);
  const probe = rows(`${l}.probe.jsonl`);
  all[l] = { load, probe, standin: rows(`${l}.standin.jsonl`), marks: rows(`${l}.marks.jsonl`) };
  const side = load[0].side;
  const answers = probe.filter((r) => r.path);
  const samples = load.filter((r) => r.cpu !== undefined);
  const of = (k) => samples.map((s) => s[k]);
  out.push(`\n${l} (side ${side}), started ${load[0].at.slice(11, 19)}Z`);
  out.push(`  samples ${samples.length}: CPU ${Math.min(...of("cpu"))} to ${Math.max(...of("cpu"))} % (before the run ${load[0].cpuBefore} %), ready queue median ${median(of("queue"))}, available memory at least ${Math.min(...of("memory"))} MB, free disk ${Math.min(...of("freeGb"))} GB, gates ${Math.min(...of("gates"))}, gates that ended ${load.filter((r) => r.code !== undefined).length}`);
  out.push(`  answers ${PATHS.map((p) => `${p} ${answers.filter((a) => a.path === p).length}`).join(", ")}; not 200: ${answers.filter((a) => a.status !== 200).length}`);
  const cold = answers.filter((a) => a.unread > 0);
  out.push(`  answers that say a project is on its first read: ${cold.length}${cold.length > 0 ? `, the last asked at ${Math.max(...cold.map((a) => a.after)) / 1000} s` : ""}`);
  for (const path of PATHS) {
    const v = answers.filter((a) => a.path === path).sort((x, y) => x.after - y.after);
    const spans = [];
    for (const a of v) {
      if (a.ms <= 1000 && a.status !== 0) {
        continue;
      }
      const last = spans.at(-1);
      if (last !== undefined && a.after - last.at(-1).after === 500) {
        last.push(a);
      } else {
        spans.push([a]);
      }
    }
    const span = (s) => `${s[0].after / 1000}${s.length > 1 ? ` to ${s.at(-1).after / 1000}` : ""} s: ${s.length} answers, ${Math.round(Math.min(...s.map((a) => a.ms)))} to ${Math.round(Math.max(...s.map((a) => a.ms)))} ms`;
    out.push(`  ${path}: first answer ${v[0].ms} ms; over 1 s ${spans.flat().length}${spans.length > 0 ? ` [asked at ${spans.map(span).join("; ")}]` : ""}`);
  }
  const steps = read(`${l}.board.log`).map((x) => /action step (.+): (\d+) ms/.exec(x)).filter(Boolean).map((m) => [m[1], Number(m[2])]);
  // An accepted answer has a record step followed by a wake step; a refused one on side A has the record step alone.
  steps.forEach(([name, ms], i) => {
    if (name === "answer wake" && l !== "bad") {
      accepted[side].wake.push(ms);
      accepted[side].record.push(steps.slice(0, i).findLast(([n]) => n === "answer record")[1]);
    }
  });
  out.push(`  queue move ${probe.find((r) => r.action === "queue").ms} ms; accepted answers ${probe.filter((r) => r.action === "answer").map((r) => `${r.ms} ms (woken ${r.woken}, telling ${r.telling ?? false})`).join(", ")}`);
}
out.push("\nSteps of the accepted answers alone (ms)");
for (const [side, s] of Object.entries(accepted)) {
  for (const [step, v] of Object.entries(s)) {
    out.push(`  ${side} ${step}: median ${median(v)} of ${v.length} (${Math.min(...v)} to ${Math.max(...v)}): ${v.join(", ")}`);
  }
}
writeFileSync(join(to, "tables.txt"), `${out.join("\n").trimStart()}\n`);
writeFileSync(join(to, "rows.json.gz"), gzipSync(JSON.stringify(all), { level: 9 }));
