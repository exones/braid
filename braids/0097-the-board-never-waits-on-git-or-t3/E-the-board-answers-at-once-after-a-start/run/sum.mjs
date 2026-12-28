// The tables and verdicts of 0097/E's run by before-2.md: `node sum.mjs <work folder> <label>...` (labels A1.. B1..; `bad` is the known bad case).
import { readFileSync } from "node:fs";
import { join } from "node:path";
const [work, ...labels] = process.argv.slice(2);
const read = (l, ext) => readFileSync(join(work, "runs", `${l}.${ext}`), "utf8").split("\n").filter(Boolean);
const rows = (l, ext) => read(l, ext).map((x) => JSON.parse(x));
const pct = (v, p) => [...v].sort((a, b) => a - b)[Math.max(0, Math.ceil((p / 100) * v.length) - 1)];
const PATHS = ["/", "/api/projects", "/api/all"];
const PHASES = [["first minute", 0, 60], ["steady", 120, 360]];
const sides = {};
// before-2.md's "can't judge": what makes every box unjudgeable, and what makes the first minute so.
const unjudged = [];
const cold = [];
// The words a refusal must have to count.
const REFUSAL = { "refused answer": /^Answer: .* is already (answered|withdrawn|met)\b/, "refused merge": /^Merge: the PR isn't open/ };
let badShown = false;
for (const l of labels) {
  const load = rows(l, "load.jsonl");
  const board = rows(l, "board.jsonl");
  const probe = rows(l, "probe.jsonl");
  const began = Date.parse(board.find((r) => r.ready).at);
  // A request with no answer counts as one that took for ever.
  const answers = probe.filter((r) => r.path).map((r) => (r.status === 0 ? { ...r, ms: Infinity } : r));
  const actions = probe.filter((r) => r.action);
  const samples = load.filter((r) => r.cpu !== undefined);
  if (l === "bad") {
    badShown = PATHS.some((path) => answers.some((a) => a.path === path && a.ms > 1500));
  } else {
    for (const path of PATHS) {
      const n = answers.filter((a) => a.path === path && a.status !== 0).length;
      if (n < 500) {
        unjudged.push(`${l}: ${n} answers on ${path}, fewer than 500`);
      }
    }
    if (!(pct(samples.map((s) => s.gates), 50) >= 3)) {
      unjudged.push(`${l}: fewer than three gates beside it`);
    }
    if (load[0].side === "B") {
      const unread = answers.filter((a) => a.unread > 0).length;
      console.log(`  answers while a project was on its first read: ${unread}`);
      if (unread === 0) {
        cold.push(`${l}: no answer while a project was on its first read`);
      }
    }
  }
  console.log(`\n${l} (side ${load[0].side}, ${String(load[0].commit).slice(0, 9)}): CPU ${pct(samples.map((s) => s.cpu), 50)} %, gates ${pct(samples.map((s) => s.gates), 50)}, free ${load[0].freeGb} GB, ready ${Math.round((began - Date.parse(load[0].at)) / 1000)} s after start`);
  const side = (sides[load[0].side] ??= { answers: [], actions: [], record: [], wake: [], medians: [], p99: {}, sends: 0, counted: [] });
  for (const path of PATHS) {
    for (const [phase, from, till] of PHASES) {
      const v = answers.filter((a) => a.path === path && a.after >= from * 1000 && a.after < till * 1000);
      if (l !== "bad") {
        side.answers.push(...v.map((a) => ({ ...a, phase })));
        (side.p99[`${path} ${phase}`] ??= []).push(pct(v.map((a) => a.ms), 99));
      }
      console.log(`  ${path} ${phase}: n ${v.length}, not 200 ${v.filter((a) => a.status !== 200).length}, p50 ${pct(v.map((a) => a.ms), 50)}, p99 ${pct(v.map((a) => a.ms), 99)}, max ${Math.max(...v.map((a) => a.ms))} ms, oldest data ${Math.max(0, ...v.map((a) => a.age ?? 0))} ms, unread at most ${Math.max(0, ...v.map((a) => a.unread ?? 0))}`);
    }
  }
  // The start, by name (information beside box 1): the first answer on each path, and every answer over 1 s with its time.
  for (const path of PATHS) {
    const v = answers.filter((a) => a.path === path).sort((x, y) => x.after - y.after);
    const slow = v.filter((a) => a.ms > 1000);
    console.log(`  start ${path}: first answer ${v[0]?.ms} ms; over 1 s ${slow.length}: ${slow.slice(0, 40).map((a) => `${a.ms === Infinity ? "none" : Math.round(a.ms)}@${a.after / 1000}s`).join(" ")}${slow.length > 40 ? " ..." : ""}`.trimEnd());
  }
  const overStandIn = rows(l, "standin.jsonl").filter((r) => r.tool === "t3_thread_send");
  const overCli = read(l, "stub.log").flatMap((x) => {
    const m = /^(\S+) t3 thread send \S+ (.*)$/.exec(x);
    return m === null ? [] : [{ at: m[1], message: m[2] }];
  });
  const sends = overStandIn.length;
  console.log(`  sends: over the stand-in ${sends}, over the t3 command line ${overCli.length}`);
  // An accepted answer counts by what arrived, not by its reply: exactly one send of it, the side's way, and exactly one "sent"
  // mark on the record. `told`: from the click until T3 had the send.
  const marks = rows(l, "marks.jsonl");
  const counted = [];
  for (const a of actions.filter((x) => x.action === "answer" && x.status === 200)) {
    const of = (list) => list.filter((r) => String(r.message).includes(`Wake: ${a.handle} answered `));
    const [standIn, cli] = [of(overStandIn), of(overCli)];
    const mark = marks.find((m) => String(a.handle).endsWith(m.code.slice(2)))?.sent ?? 0;
    const way = load[0].side === "A" ? cli : standIn;
    const ok = standIn.length + cli.length === 1 && way.length === 1 && mark === 1;
    const told = way.length > 0 ? Date.parse(way[0].at) - Date.parse(a.at) : null;
    console.log(`  accepted ${a.handle}: reply ${a.ms} ms (woken ${a.woken}, telling ${a.telling ?? false}), sends ${standIn.length} over the stand-in and ${cli.length} over the command line, marks ${mark}, told after ${told} ms: ${ok ? "counted" : "NOT counted"}`);
    if (ok) {
      counted.push({ ...a, told, way: load[0].side === "A" ? "cli" : "standin" });
    }
  }
  for (const a of actions) {
    const loop = board.filter((r) => r.second !== undefined && Date.parse(r.at) >= Date.parse(a.at) && Date.parse(r.at) <= Date.parse(a.at) + (a.ms ?? 0) + 1000).map((r) => r.second);
    console.log(`  ${a.action} at ${a.after} s: ${a.status}, ${a.ms} ms, loop max ${Math.max(0, ...loop)} ms: ${a.said}`.trimEnd());
  }
  const steps = (name) => read(l, "board.log").flatMap((x) => new RegExp(`action step answer ${name}: (\\d+) ms`).exec(x)?.[1] ?? []).map(Number);
  if (l !== "bad") {
    side.actions.push(...actions);
    const own = counted.map((a) => a.ms);
    if (own.length > 0) {
      side.medians.push(pct(own, 50));
    }
    side.counted.push(...counted);
    side.record.push(...steps("record"));
    side.wake.push(...steps("wake"));
    side.sends += sends;
    // Every answer over 1 s asked or still open while a send runs after its reply: from the reply until the wake step's end.
    for (const a of counted.filter((x) => x.telling === true)) {
      const i = counted.indexOf(a);
      const click = Date.parse(a.at) - began;
      const [record, wake] = [steps("record"), steps("wake")];
      const till = click + Math.max(a.ms, (a.told ?? 0) + 500, record.length === 0 || wake.length === 0 ? 0 : Math.max(...record) + Math.max(...wake));
      const slow = answers.filter((x) => x.after <= till && x.after + x.ms >= click + a.ms && x.ms > 1000);
      console.log(`  over 1 s while the send of accepted answer ${i + 1} ran after its reply (${Math.round((click + a.ms) / 1000)} to ${Math.round(till / 1000)} s): ${slow.length}${slow.length > 0 ? ` [${slow.map((x) => `${x.path} ${x.ms === Infinity ? "none" : Math.round(x.ms)}@${x.after / 1000}s`).join(" ")}]` : ""}`);
    }
  }
  for (const line of read(l, "board.log").filter((x) => x.includes("action step"))) {
    console.log(`  ${line.replace("braid board: ", "")}`);
  }
}
const { A, B } = sides;
if (A !== undefined && B !== undefined) {
  console.log("\nverdicts (before-2.md)");
  if (!badShown) {
    unjudged.push("the known bad case didn't show (no answer over 1500 ms in `bad`)");
  }
  for (const why of [...unjudged, ...cold]) {
    console.log(`  can't judge: ${why}`);
  }
  const judge = (verdict) => (unjudged.length > 0 ? "can't judge" : verdict);
  for (const path of PATHS) {
    for (const [phase] of PHASES) {
      const v = B.answers.filter((a) => a.path === path && a.phase === phase);
      const p99 = pct(v.map((a) => a.ms), 99);
      const ok = p99 <= 1000 && v.every((a) => a.status === 200) && v.every((a) => (a.age ?? 0) <= 60_000);
      // The first minute says something only when the cold phase was measured.
      console.log(`  box 1, ${path} ${phase}: B p99 ${p99} ms, n ${v.length}: ${judge(phase === "first minute" && cold.length > 0 ? "can't judge" : ok ? "holds" : "fails")}`);
    }
  }
  for (const kind of ["refused answer", "refused merge"]) {
    // An answer without the expected words was refused for something else, or not refused; no answer is a miss.
    const other = [A, B].flatMap((s) => s.actions.filter((a) => a.action === kind && a.status !== 0 && !(a.status === 400 && REFUSAL[kind].test(a.said))));
    const v = B.actions.filter((a) => a.action === kind);
    const ok = v.length >= 5 && v.every((a) => a.status === 400 && a.ms <= 1000);
    console.log(`  box 2, ${kind}: B max ${Math.max(...v.map((a) => a.ms))} ms of ${v.length}: ${judge(other.length > 0 ? `can't judge (${other.length} answered otherwise, first: ${other[0].status} ${other[0].said})` : ok ? "holds" : "fails")}`);
  }
  // Only a counted accepted answer (one send, one mark) is judged.
  const answered = (s) => s.counted.map((a) => a.ms);
  const [a, b] = [answered(A), answered(B)];
  const ratio = pct(b, 50) / pct(a, 50);
  // A/A: how far apart A's own starts are, as a share of its median.
  const perRun = A.medians;
  const spread = (Math.max(...perRun) - Math.min(...perRun)) / pct(a, 50);
  // A woke over the command line and B over the stand-in: checked, not assumed (each counted answer's way above, and A's none over the stand-in).
  const ways = A.sends === 0 && B.sends >= b.length;
  const verdict = !ways || a.length < 5 || b.length < 5 || !(Math.abs(ratio - 0.5) > spread) ? "can't decide" : ratio <= 0.5 ? "holds" : "fails";
  console.log(`  box 3, accepted answer: A median ${pct(a, 50)} ms of ${a.length} (${Math.min(...a)} to ${Math.max(...a)}), B ${pct(b, 50)} ms of ${b.length} (${Math.min(...b)} to ${Math.max(...b)}), ratio ${ratio.toFixed(2)}, A/A spread ${spread.toFixed(2)} (A's medians per start: ${perRun.join(", ")} ms): ${judge(verdict)}`);
  for (const path of PATHS) {
    for (const [phase] of PHASES) {
      console.log(`    A/A, ${path} ${phase}: p99 per start of A ${A.p99[`${path} ${phase}`].join(", ")} ms`);
    }
  }
  for (const [name, s] of [["A", A], ["B", B]]) {
    console.log(`    ${name}: from the click until T3 had the send: ${s.counted.map((a) => a.told).join(", ")} ms, median ${pct(s.counted.map((a) => a.told), 50)} ms (information)`);
    console.log(`    ${name}: record step median ${pct(s.record, 50)} ms of ${s.record.length}, wake step median ${pct(s.wake, 50)} ms of ${s.wake.length}`);
  }
  console.log(`    B would be at half of A if the command line's send took ${2 * pct(b, 50) - pct(a, 50) + pct(A.wake, 50)} ms (here ${pct(A.wake, 50)} ms)`);
}
