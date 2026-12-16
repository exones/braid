// Per level: contexts built, mean and maximum tokens, contexts with a missing mandatory part, and which parts are missing. Usage: node tools-levels.mjs <records.jsonl>
import fs from "node:fs";
const recs = fs.readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const out = {};
for (const r of recs) {
  const o = (out[r.level] ??= { n: 0, tokens: [], incomplete: 0, missing: {} });
  o.n++; o.tokens.push(r.context.tokens); if (!r.contextComplete) o.incomplete++;
  for (const m of r.context.missing) { const k = `${m.part}:${m.status}${m.mandatory ? "*" : ""}`; o.missing[k] = (o.missing[k] ?? 0) + 1; }
}
console.log("| level | contexts | mean tokens | max tokens | with a missing mandatory part | missing parts (* = mandatory) |\n| --- | --- | --- | --- | --- | --- |");
for (const [l, o] of Object.entries(out).sort()) {
  const mean = Math.round(o.tokens.reduce((a, b) => a + b, 0) / o.n);
  console.log(`| ${l} | ${o.n} | ${mean} | ${Math.max(...o.tokens)} | ${o.incomplete} | ${Object.entries(o.missing).map(([k, v]) => `${k} ${v}`).join(", ") || "none"} |`);
}
