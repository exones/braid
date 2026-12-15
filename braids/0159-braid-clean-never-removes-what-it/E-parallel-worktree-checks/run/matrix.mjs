// Interleaved A / A' / B rounds of `braid clean` (dry run) in one project. Usage: node matrix.mjs <A cli.js> <B cli.js> <cwd> <outDir> <firstRound> <lastRound>
// The order inside each round is a seeded shuffle (round number as seed), recorded in the outputs. Before each run: CPU load and free disk of the drive.
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
const [a, b, cwd, out, first, last] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const timed = new URL("./timed.mjs", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
for (let round = Number(first); round <= Number(last); round++) {
  const r = rng(round * 7919);
  const order = ["A", "A2", "B"].map((v) => [r(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  for (const v of order) {
    const load = spawnSync("powershell", ["-NoProfile", "-c", "$c=(Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average; $d=[math]::Round((Get-PSDrive C).Free/1GB); \"$c $d\""], { encoding: "utf8" }).stdout.trim();
    const res = spawnSync(process.execPath, [timed, v === "B" ? b : a, cwd, `${out}/${v}-r${round}`], { encoding: "utf8" });
    const line = JSON.stringify({ round, variant: v, order: order.join(","), cpuLoadAndFreeGbBefore: load, ...JSON.parse(res.stdout.trim()) });
    appendFileSync(`${out}/runs.jsonl`, line + "\n");
    console.log(line);
  }
}
