// Per run, from the progress timestamps: when the read ended, when the last pooled check came back, and the wall time.
import { readdirSync, readFileSync } from "node:fs";
const dir = process.argv[2];
const rows = readFileSync(`${dir}/runs.jsonl`, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const by = {};
for (const r of rows) {
  const lines = readFileSync(`${dir}/${r.variant}-r${r.round}.err`, "utf8").trim().split("\n").map((l) => [Number(l.split(" ")[0]), l.slice(l.indexOf(" ") + 1)]);
  const at = (re, last) => { const m = lines.filter(([, t]) => re.test(t)); return m.length ? (last ? m.at(-1) : m[0])[0] : null; };
  const read = at(/^reading done/), checked = at(/^checked /, true), ask = at(/^asking T3 about/), first = at(/^checked /);
  console.log(r.variant, "r" + r.round, "read done", read, "first check back", first, "last check back", checked, "wall", r.wallS);
  (by[r.variant] ??= []).push({ read, after: +(checked - read).toFixed(2), tail: +(r.wallS - checked).toFixed(2) });
}
const med = (x) => [...x].sort((a, b) => a - b)[x.length >> 1];
for (const [v, x] of Object.entries(by)) console.log(v, "median: read", med(x.map((y) => y.read)), "| checks after read", med(x.map((y) => y.after)), "| after checks", med(x.map((y) => y.tail)));
