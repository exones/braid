// Summarises a .cpuprofile: self time per function (ms) and inclusive time per function, top N. Usage: node profsum.mjs <file> [N]
import { readFileSync } from "node:fs";
const [file, n = "25"] = process.argv.slice(2);
const p = JSON.parse(readFileSync(file, "utf8"));
const byId = new Map(p.nodes.map((x) => [x.id, x]));
const self = new Map();
const dt = p.timeDeltas;
p.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (dt[i] ?? 0)));
const parent = new Map();
for (const x of p.nodes) { for (const c of x.children ?? []) { parent.set(c, x.id); } }
const key = (x) => `${x.callFrame.functionName || "(anon)"} ${x.callFrame.url.split("/").slice(-2).join("/")}:${x.callFrame.lineNumber + 1}`;
const selfBy = new Map(); const inclBy = new Map();
for (const [id, t] of self) {
  const x = byId.get(id); selfBy.set(key(x), (selfBy.get(key(x)) ?? 0) + t);
  const seen = new Set();
  for (let c = id; c !== undefined; c = parent.get(c)) { const k = key(byId.get(c)); if (!seen.has(k)) { seen.add(k); inclBy.set(k, (inclBy.get(k) ?? 0) + t); } }
}
const top = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, Number(n)).map(([k, v]) => `${(v / 1000).toFixed(0).padStart(7)} ms  ${k}`).join("\n");
console.log("SELF\n" + top(selfBy) + "\n\nINCLUSIVE\n" + top(inclBy));
