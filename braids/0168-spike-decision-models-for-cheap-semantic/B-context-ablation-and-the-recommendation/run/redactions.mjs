// Redaction counts of the frozen contexts, and every distinct redacted spot in context, to judge over-redaction.
// usage: node run/redactions.mjs <contexts.jsonl>
import fs from "node:fs";
const L = fs.readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const tot = {}, cases = {}, perLevel = {};
for (const c of L) for (const [k, v] of Object.entries(c.redactions)) {
  tot[k] = (tot[k] ?? 0) + v; (cases[k] ??= new Set()).add(c.caseId); perLevel[`${c.level}:${k}`] = (perLevel[`${c.level}:${k}`] ?? 0) + v;
}
console.log("contexts", L.length, "incomplete", L.filter((c) => !c.complete).length, "tokens", L.reduce((s, c) => s + c.tokens, 0));
console.log("redactions by kind", tot);
console.log("cases touched by kind", Object.fromEntries(Object.entries(cases).map(([k, s]) => [k, s.size])));
console.log("by level", perLevel);
const spots = new Map();
for (const c of L) for (const m of c.text.matchAll(/.{0,60}<(secret|token|api-key|jwt|private-key|credentials)>.{0,20}/g)) {
  const s = m[0].replace(/\s+/g, " ");
  const e = spots.get(s) ?? spots.set(s, { first: `${c.caseId}@${c.level}`, cases: new Set() }).get(s);
  e.cases.add(c.caseId);
}
console.log("distinct secret-like spots", spots.size);
for (const [s, e] of spots) console.log(`${e.first} (${e.cases.size} cases) | ${s}`);
