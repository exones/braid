// The tables and verdicts of 0097/E's run by before.md: `node sum.mjs <work folder> <label>...` (labels A1.. B1..; `bad` is the known bad case).
import { readFileSync } from "node:fs";
import { join } from "node:path";
const [work, ...labels] = process.argv.slice(2);
const read = (l, ext) => readFileSync(join(work, "runs", `${l}.${ext}`), "utf8").split("\n").filter(Boolean);
const rows = (l, ext) => read(l, ext).map((x) => JSON.parse(x));
const pct = (v, p) => [...v].sort((a, b) => a - b)[Math.max(0, Math.ceil((p / 100) * v.length) - 1)];
const PATHS = ["/", "/api/projects", "/api/all"];
const PHASES = [["first minute", 0, 60], ["steady", 120, 360]];
const sides = {};
for (const l of labels) {
  const load = rows(l, "load.jsonl");
  const board = rows(l, "board.jsonl");
  const probe = rows(l, "probe.jsonl");
  const began = Date.parse(board.find((r) => r.ready).at);
  const answers = probe.filter((r) => r.path);
  const actions = probe.filter((r) => r.action);
  const samples = load.filter((r) => r.cpu !== undefined);
  console.log(`\n${l} (side ${load[0].side}, ${String(load[0].commit).slice(0, 9)}): CPU ${pct(samples.map((s) => s.cpu), 50)} %, gates ${pct(samples.map((s) => s.gates), 50)}, free ${load[0].freeGb} GB, ready ${Math.round((began - Date.parse(load[0].at)) / 1000)} s after start`);
  const side = (sides[load[0].side] ??= { answers: [], actions: [] });
  for (const path of PATHS) {
    for (const [phase, from, till] of PHASES) {
      const v = answers.filter((a) => a.path === path && Date.parse(a.at) - began >= from * 1000 && Date.parse(a.at) - began < till * 1000);
      if (l !== "bad") {
        side.answers.push(...v.map((a) => ({ ...a, phase })));
      }
      console.log(`  ${path} ${phase}: n ${v.length}, not 200 ${v.filter((a) => a.status !== 200).length}, p50 ${pct(v.map((a) => a.ms), 50)}, p99 ${pct(v.map((a) => a.ms), 99)}, max ${Math.max(...v.map((a) => a.ms))} ms, oldest data ${Math.max(0, ...v.map((a) => a.age ?? 0))} ms, unread at most ${Math.max(0, ...v.map((a) => a.unread ?? 0))}`);
    }
  }
  for (const a of actions) {
    const loop = board.filter((r) => r.second !== undefined && Date.parse(r.at) >= Date.parse(a.at) && Date.parse(r.at) <= Date.parse(a.at) + (a.ms ?? 0) + 1000).map((r) => r.second);
    console.log(`  ${a.action} at ${a.after} s: ${a.status}, ${a.ms} ms, loop max ${Math.max(0, ...loop)} ms: ${a.said}`);
  }
  if (l !== "bad") {
    side.actions.push(...actions);
  }
  for (const line of read(l, "board.log").filter((x) => x.includes("action step"))) {
    console.log(`  ${line.replace("braid board: ", "")}`);
  }
}
const { A, B } = sides;
if (A !== undefined && B !== undefined) {
  console.log("\nverdicts (before.md)");
  for (const path of PATHS) {
    for (const [phase] of PHASES) {
      const v = B.answers.filter((a) => a.path === path && a.phase === phase);
      const p99 = pct(v.map((a) => a.ms), 99);
      const ok = p99 <= 1000 && v.every((a) => a.status === 200) && v.every((a) => (a.age ?? 0) <= 60_000);
      console.log(`  box 1, ${path} ${phase}: B p99 ${p99} ms, n ${v.length}: ${ok ? "holds" : "fails"}`);
    }
  }
  for (const kind of ["refused answer", "refused merge"]) {
    const v = B.actions.filter((a) => a.action === kind);
    console.log(`  box 2, ${kind}: B max ${Math.max(...v.map((a) => a.ms))} ms of ${v.length}: ${v.length >= 5 && v.every((a) => a.status === 400 && a.ms <= 1000) ? "holds" : "fails"}`);
  }
  const answered = (s) => s.actions.filter((a) => a.action === "answer" && a.status === 200).map((a) => a.ms);
  const [a, b] = [answered(A), answered(B)];
  const ratio = pct(b, 50) / pct(a, 50);
  console.log(`  box 3, accepted answer: A median ${pct(a, 50)} ms of ${a.length} (${Math.min(...a)} to ${Math.max(...a)}), B ${pct(b, 50)} ms of ${b.length} (${Math.min(...b)} to ${Math.max(...b)}), ratio ${ratio.toFixed(2)}: ${a.length < 5 || b.length < 5 ? "can't decide" : ratio <= 0.5 ? "holds" : "fails"}`);
}
