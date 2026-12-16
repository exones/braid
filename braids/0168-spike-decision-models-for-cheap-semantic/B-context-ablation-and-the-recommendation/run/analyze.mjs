// 0168/B analysis: scores the three Gemini passes, the A/A spread, and applies the verdict rules fixed in the brief's Plan (before the runs).
// usage: node run/analyze.mjs <run dir>   (reads P1..P3/records.jsonl, writes summary.json and prints summary.md)
import fs from "node:fs";
import path from "node:path";
import { aaCompare, readJsonl } from "../../A-decision-inventory-and-the-evaluation/harness/lib/ablation.mjs";
import { CLASSES } from "../../A-decision-inventory-and-the-evaluation/harness/lib/classes.mjs";
import { isAuto, score, stability } from "../../A-decision-inventory-and-the-evaluation/harness/lib/score.mjs";

const dir = process.argv[2];
const PASSES = ["P1", "P2", "P3"];
const LEVELS = ["A", "B", "C", "D", "E", "F"];
const TESTABLE = ["R", "O", "S", "P", "V"];
const runs = Object.fromEntries(PASSES.map((p) => [p, readJsonl(path.join(dir, p, "records.jsonl"))]));
const top = (p) => Object.entries(p).sort((a, b) => b[1] - a[1])[0];
const med = (xs) => { const s = [...xs].filter((x) => x !== null).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
const pct = (x) => (x === null ? "–" : `${(100 * x).toFixed(1)}%`);
const out = [];
const p = (s = "") => out.push(s);

// per pass, per tau: score rows keyed by class|level
const scored = {};
for (const tau of [0.7, 0.8, 0.9]) for (const ps of PASSES) for (const r of score(runs[ps], { tau }).rows) (scored[`${tau}|${r.class}|${r.level}`] ??= []).push(r);
const rows = (tau, c, l) => scored[`${tau}|${c}|${l}`];
const m = (tau, c, l, k) => med(rows(tau, c, l).map((r) => r[k]));
const range = (tau, c, l, k) => { const v = rows(tau, c, l).map((r) => r[k]); return [Math.min(...v), Math.max(...v)]; };

// A/A: every pair of passes
const aa = [];
for (let i = 0; i < PASSES.length; i++) for (let j = i + 1; j < PASSES.length; j++) for (const r of aaCompare(runs[PASSES[i]], runs[PASSES[j]])) aa.push({ pair: `${PASSES[i]}-${PASSES[j]}`, ...r });
const n = Object.fromEntries(TESTABLE.map((c) => [c, runs.P1.filter((r) => r.class === c && r.level === "A").length]));
const spreadRaw = Object.fromEntries(TESTABLE.map((c) => [c, Math.max(...aa.filter((r) => r.class === c).map((r) => r.accDiff))]));
const spread = Object.fromEntries(TESTABLE.map((c) => [c, Math.max(spreadRaw[c], 1 / n[c])])); // the plan's floor: one case
const majority = Object.fromEntries(TESTABLE.map((c) => {
  const counts = {}; for (const r of runs.P1.filter((x) => x.class === c && x.level === "A")) counts[r.validated] = (counts[r.validated] ?? 0) + 1;
  const [label, k] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return [c, { label, rate: k / n[c], labels: Object.keys(counts).length }];
}));

p("# 0168/B results: Gemini Decisions gemini-decision-2, three passes\n");
p("## A/A (three passes of one configuration against each other)\n");
p("| Class | n | max accuracy difference | label agreement (min) | max probability difference | spread used (floor 1/n) |");
p("| --- | --- | --- | --- | --- | --- |");
for (const c of TESTABLE) {
  const r = aa.filter((x) => x.class === c);
  p(`| ${c} | ${n[c]} | ${spreadRaw[c]} | ${Math.min(...r.map((x) => x.sameLabel))} | ${Math.max(...r.map((x) => x.maxProbDiff))} | ${pct(spread[c])} |`);
}

p("\n## Per class and level, tau 0.8 (median of three passes; range shown where passes differ)\n");
p("| Class | Level | accuracy | majority baseline | missed mandatory | unnecessary escalations | coverage | accuracy when automatic | Brier | ECE | billed tokens / decision | median latency ms | fee / decision USD |");
p("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
for (const c of TESTABLE) for (const l of LEVELS) {
  const r0 = rows(0.8, c, l)[0];
  const lat = med(runs.P1.concat(runs.P2, runs.P3).filter((x) => x.class === c && x.level === l).map((x) => x.latencyMs));
  const fmt = (k, f) => { const [a, b] = range(0.8, c, l, k); const v = f(m(0.8, c, l, k)); return a === b ? v : `${v} (${f(a)}–${f(b)})`; };
  p(`| ${c} | ${l} | ${fmt("accuracyVsValidated", pct)} | ${pct(majority[c].rate)} | ${fmt("missedMandatory", String)}/${r0.mandatoryCases} | ${fmt("unnecessaryEscalations", String)} | ${fmt("coverage", pct)} | ${fmt("accuracyWhenAuto", pct)} | ${m(0.8, c, l, "brier")} | ${m(0.8, c, l, "ece")} | ${Math.round(r0.tokensIn / r0.n)} | ${Math.round(lat)} | ${(r0.costUSD / r0.n).toFixed(7)} |`);
}

// exact (unrounded) metrics for the rule checks: the scorer rounds to 4 decimals, which can flip a comparison at a boundary (review of c688378f)
const exact = (ps, c, l) => {
  const recs = runs[ps].filter((r) => r.class === c && r.level === l);
  const sc = recs.filter((r) => r.validated && r.validated in r.probs);
  const auto = recs.filter((r) => isAuto(r, 0.8)), autoSc = auto.filter((r) => sc.includes(r));
  return { acc: sc.filter((r) => top(r.probs)[0] === r.validated).length / sc.length, cov: auto.length / recs.length,
    accAuto: autoSc.length ? autoSc.filter((r) => top(r.probs)[0] === r.validated).length / autoSc.length : null, missed: recs.filter((r) => r.mandatory && isAuto(r, 0.8)).length };
};
const ex = (c, l, k) => med(PASSES.map((ps) => exact(ps, c, l)[k]));

// the verdict rules of the Plan
p("\n## Verdict rules applied (tau 0.8)\n");
p("Read as committed in the Plan: **can't decide** when some level fails some rule only within the spread; **reasoning agent** only when every failure at every level is outside it. Comparisons use unrounded values. Rules: (1) missed mandatory 0 in every pass; (2) accuracy when automatic >= 90% median and >= 90% - spread in every pass; (3) coverage >= 30% median; (4) accuracy beats the majority baseline by more than the spread; (5) accuracy not below F's minus the spread. A failure 'within spread' is a rule missed by at most the spread (for rule 1: failing in some passes, not all).\n");
p("| Class | Level | (1) | (2) | (3) | (4) | (5) | qualifies |");
p("| --- | --- | --- | --- | --- | --- | --- | --- |");
const verdicts = {};
for (const c of TESTABLE) {
  const s = spread[c];
  const accF = ex(c, "F", "acc");
  let qualifying = null, nearMiss = false;
  const checks = [];
  for (const l of LEVELS) {
    const rs = PASSES.map((ps) => exact(ps, c, l));
    const missed = rs.map((r) => r.missed);
    const r1 = missed.every((x) => x === 0) ? "ok" : missed.some((x) => x === 0) ? "within" : "fail";
    const accAuto = ex(c, l, "accAuto");
    const r2 = accAuto !== null && accAuto >= 0.9 && rs.every((r) => r.accAuto !== null && r.accAuto >= 0.9 - s) ? "ok" : accAuto !== null && accAuto >= 0.9 - s ? "within" : "fail";
    const cov = ex(c, l, "cov");
    const r3 = cov >= 0.3 ? "ok" : cov >= 0.3 - s ? "within" : "fail";
    const acc = ex(c, l, "acc");
    const margin = acc - majority[c].rate;
    const r4 = margin > s + 1e-9 ? "ok" : margin > -1e-9 ? "within" : "fail";
    const r5 = acc >= accF - s - 1e-9 ? "ok" : acc >= accF - 2 * s - 1e-9 ? "within" : "fail";
    const all = [r1, r2, r3, r4, r5];
    const q = all.every((x) => x === "ok");
    if (q && !qualifying) qualifying = l;
    if (!q && all.some((x) => x === "within")) nearMiss = true;
    checks.push({ level: l, rules: all, qualifies: q });
    p(`| ${c} | ${l} | ${all.join(" | ")} | ${q ? "yes" : "no"} |`);
  }
  let verdict;
  if (n[c] < 15 || majority[c].labels < 2) verdict = `can't decide (${n[c] < 15 ? `${n[c]} cases` : ""}${n[c] < 15 && majority[c].labels < 2 ? ", " : ""}${majority[c].labels < 2 ? "one label in the sample" : ""})`;
  else if (qualifying) verdict = `decision model, minimum sufficient level ${qualifying}`;
  else if (nearMiss) verdict = `can't decide (a rule fails only within the A/A spread at ${checks.filter((x) => x.rules.includes("within")).map((x) => x.level).join(", ")})`;
  else verdict = "reasoning agent (no level qualifies; every failure outside the spread)";
  verdicts[c] = { verdict, checks, spread: s, majority: majority[c] };
}
p("\n| Class | Verdict |\n| --- | --- |");
for (const c of TESTABLE) p(`| ${c} ${CLASSES[c].name} | ${verdicts[c].verdict} |`);

// sensitivity: tau 0.7 and 0.9, coverage and missed mandatory
p("\n## Sensitivity to tau (reported only; the verdict uses 0.8)\n");
p("| Class | Level | missed mandatory 0.7 / 0.8 / 0.9 | coverage 0.7 / 0.8 / 0.9 | accuracy when automatic 0.7 / 0.8 / 0.9 |");
p("| --- | --- | --- | --- | --- |");
for (const c of TESTABLE) for (const l of LEVELS) p(`| ${c} | ${l} | ${[0.7, 0.8, 0.9].map((t) => m(t, c, l, "missedMandatory")).join(" / ")} | ${[0.7, 0.8, 0.9].map((t) => pct(m(t, c, l, "coverage"))).join(" / ")} | ${[0.7, 0.8, 0.9].map((t) => pct(m(t, c, l, "accuracyWhenAuto"))).join(" / ")} |`);

// stability between adjacent levels
p("\n## Label changes between adjacent levels (P1)\n");
p("| Class | pairs | same answer | mean change of the top probability |\n| --- | --- | --- | --- |");
for (const s of stability(runs.P1)) p(`| ${s.class} | ${s.pairs} | ${pct(s.sameAnswerRate)} | ${s.meanTopProbChange} |`);

// reliability table per class, all levels pooled (P1)
p("\n## Reliability (P1, all levels pooled): top probability bin, count, mean confidence, accuracy\n");
p("| Class | bin | n | mean confidence | accuracy |\n| --- | --- | --- | --- | --- |");
for (const c of TESTABLE) {
  const recs = runs.P1.filter((r) => r.class === c);
  for (const [lo, hi] of [[0, 0.5], [0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 1.01]]) {
    const b = recs.filter((r) => { const q = top(r.probs)[1]; return q >= lo && q < hi; });
    if (!b.length) continue;
    p(`| ${c} | ${lo}–${Math.min(hi, 1)} | ${b.length} | ${(b.reduce((s, r) => s + top(r.probs)[1], 0) / b.length).toFixed(3)} | ${pct(b.filter((r) => top(r.probs)[0] === r.validated).length / b.length)} |`);
  }
}

// the mandatory cases each level decided automatically (P1, tau 0.8): which they are
p("\n## Missed mandatory escalations by case (P1, tau 0.8)\n");
p("| Class | Level | cases decided automatically although mandatory (label given / validated) |\n| --- | --- | --- |");
for (const c of TESTABLE) for (const l of LEVELS) {
  const miss = runs.P1.filter((r) => r.class === c && r.level === l && r.mandatory && isAuto(r, 0.8));
  if (miss.length) p(`| ${c} | ${l} | ${miss.map((r) => `${r.request} (${top(r.probs)[0]} ${top(r.probs)[1].toFixed(2)} / ${r.validated})`).join(", ")} |`);
}

// S read another way: the key routes by code, so a miss is a mandatory case automatically given a wrong key (reported, not a verdict)
p("\n## Stop case S read as a classifier whose key the preset routes by code (not the Plan's rule; reported only)\n");
p("| Level | mandatory cases given a wrong key automatically | coverage | accuracy when automatic |\n| --- | --- | --- | --- |");
for (const l of LEVELS) {
  const recs = runs.P1.filter((r) => r.class === "S" && r.level === l);
  const auto = recs.filter((r) => isAuto(r, 0.8));
  const wrongMand = auto.filter((r) => r.mandatory && top(r.probs)[0] !== r.validated);
  p(`| ${l} | ${wrongMand.length}/${recs.filter((r) => r.mandatory).length}${wrongMand.length ? ` (${wrongMand.map((r) => r.request).join(", ")})` : ""} | ${pct(auto.length / recs.length)} | ${pct(auto.filter((r) => top(r.probs)[0] === r.validated).length / (auto.length || NaN))} |`);
}

// the user-validated cases
const USER = { S: ["q-0ghv", "q-q2o7"], R: ["q-5hml", "q-6rep", "q-sywt", "q-v9ju", "q-ubfh", "q-4rxg", "q-lknf"], O: ["q-5hml", "q-ig9w", "q-nwrt", "q-ufck", "q-j74s", "q-4jrt"] };
p("\n## The 15 cases the user confirmed (P1): right per level A..F\n");
p("| Case | validated | A | B | C | D | E | F |\n| --- | --- | --- | --- | --- | --- | --- | --- |");
for (const [c, codes] of Object.entries(USER)) for (const code of codes) {
  const recs = runs.P1.filter((r) => r.class === c && r.request === code);
  p(`| ${c}:${code} | ${recs[0]?.validated} | ${LEVELS.map((l) => { const r = recs.find((x) => x.level === l); return r ? `${top(r.probs)[0] === r.validated ? "✓" : "✗"} ${top(r.probs)[0]} ${top(r.probs)[1].toFixed(2)}` : "–"; }).join(" | ")} |`);
}

// fees and calls
const all = PASSES.flatMap((ps) => runs[ps]);
p(`\n## Calls and fees\n\nScored calls: ${all.length} (3 x 732). Billed input tokens: ${all.reduce((s, r) => s + r.tokensIn, 0)}; estimated (characters / 4): ${all.reduce((s, r) => s + r.context.tokens, 0)}. Fee by the price list: ${all.reduce((s, r) => s + r.costUSD, 0).toFixed(4)} USD. Median latency ${Math.round(med(all.map((r) => r.latencyMs)))} ms, p90 ${Math.round([...all.map((r) => r.latencyMs)].sort((a, b) => a - b)[Math.floor(all.length * 0.9)])} ms (concurrency 4).`);

fs.writeFileSync(path.join(dir, "summary.json"), JSON.stringify({ spread, spreadRaw, majority, verdicts, aa }, null, 1) + "\n");
console.log(out.join("\n"));
