// 0188/D: median, range and count per group of a run TSV. Usage: node summarize.mjs <file.tsv> <group column,...> <value column>
import { readFileSync } from "node:fs";
const [file, groupCols, valueCol] = process.argv.slice(2);
const [head, ...lines] = readFileSync(file, "utf8").trim().split(/\r?\n/).map((l) => l.split("\t"));
const gi = groupCols.split(",").map((c) => head.indexOf(c)), vi = head.indexOf(valueCol), li = head.indexOf("cpu_load_before");
const groups = new Map();
for (const l of lines) { const k = gi.map((i) => l[i]).join(" "); (groups.get(k) ?? groups.set(k, []).get(k)).push(l); }
const med = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
console.log(["group", "runs", "median", "min", "max", li >= 0 ? "load min-max" : ""].join("\t"));
for (const [k, ls] of [...groups].sort()) {
  const v = ls.map((l) => Number(l[vi]));
  const load = li >= 0 ? ls.map((l) => Number(l[li])) : [];
  console.log([k, v.length, med(v), Math.min(...v), Math.max(...v), li >= 0 ? `${Math.min(...load)}-${Math.max(...load)}` : ""].join("\t"));
}
