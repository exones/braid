import { readFileSync } from "node:fs";
const L = readFileSync(process.argv[2], "utf8").trim().split("\n").map((l) => JSON.parse(l));
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
for (const v of ["A", "A2", "B"]) {
  const r = L.filter((x) => x.variant === v);
  const w = r.map((x) => x.wallS), g = r.map((x) => x.longestGapS);
  console.log(v, "n", w.length, "wall median", med(w), "range", Math.min(...w), "-", Math.max(...w), "| longest silent gap median", med(g), "range", Math.min(...g), "-", Math.max(...g), "| raw", w.join(","));
}
