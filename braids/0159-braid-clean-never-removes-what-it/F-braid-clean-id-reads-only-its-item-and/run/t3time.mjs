import { readT3, runT3 } from "../../../../dist/board/t3.js";
const root = process.argv[2];
const calls = [];
const run = async (r, args, input) => {
  const t = performance.now();
  const res = await runT3(r, args, input);
  calls.push({ at: +((t - t0) / 1000).toFixed(1), took: +((performance.now() - t) / 1000).toFixed(1), args: args.slice(0, 3).join(" ") });
  return res;
};
const t0 = performance.now();
const t3 = await readT3(root, { run });
console.log("state", t3.status.state, "total", ((performance.now() - t0) / 1000).toFixed(1), "calls", calls.length);
const by = {};
for (const c of calls) { const k = c.args.split(" ").slice(0, 2).join(" "); (by[k] ??= []).push(c.took); }
for (const [k, v] of Object.entries(by)) console.log(k, "n", v.length, "sum", v.reduce((a, b) => a + b, 0).toFixed(1), "max", Math.max(...v));
console.log("threads running", [...t3.threads.values()].flat().length, "checkouts", t3.checkouts?.length, "occupied", t3.occupied?.length);
