// The nine checks of one item alone, through CheckPool, base and new alternated. node pool.mjs <baseDist> <newDist> <root> <rounds> <worktrees...>
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
const [a, b, root, rounds, ...wts] = process.argv.slice(2);
const load = () => spawnSync("powershell", ["-NoProfile", "-c", "(Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average"], { encoding: "utf8" }).stdout.trim();
const mods = {};
for (const [v, d] of [["A", a], ["B", b]]) mods[v] = (await import(pathToFileURL(resolve(d, "braids/worktree-checks.js")).href)).CheckPool;
for (let i = 0; i < Number(rounds); i++) for (const v of i % 2 ? ["B", "A"] : ["A", "B"]) {
  const l = load(); const t = performance.now();
  const p = new mods[v](root, Number(process.env.SIZE ?? 12));
  for (const w of wts) p.add(w);
  const ans = await p.finish();
  console.log(v, ((performance.now() - t) / 1000).toFixed(1), "s", ans.size, "answered,", [...ans.values()].filter((x) => x !== null).length, "kept, load", l);
}
