// Are the three passes exactly identical? Compares every probability of every case and level, unrounded.
// usage: node run/identical.mjs <run dir>
import path from "node:path";
import { readJsonl } from "../../A-decision-inventory-and-the-evaluation/harness/lib/ablation.mjs";
const dir = process.argv[2];
const [a, b, c] = ["P1", "P2", "P3"].map((p) => new Map(readJsonl(path.join(dir, p, "records.jsonl")).map((r) => [`${r.caseId}|${r.level}`, r.probs])));
let compared = 0, differ = 0, maxDiff = 0;
for (const [k, pa] of a) for (const other of [b, c]) {
  const pb = other.get(k); if (!pb) { differ++; continue; }
  compared++;
  const d = Math.max(...Object.keys(pa).map((l) => Math.abs(pa[l] - pb[l])));
  if (d !== 0) differ++;
  maxDiff = Math.max(maxDiff, d);
}
console.log(`compared ${compared} (case, level) pairs of P1 against P2 and P3; not exactly equal: ${differ}; largest probability difference: ${maxDiff}`);
