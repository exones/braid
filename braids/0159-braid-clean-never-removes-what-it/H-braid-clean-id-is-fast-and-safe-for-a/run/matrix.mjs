// Interleaved A / A' / B rounds of `braid clean` (a dry run: never --yes) in one project.
// Usage: node matrix.mjs <A cli.js> <B cli.js> <cwd> <outDir> <rounds> [clean args...]
// Variants: A = base build, A2 = the same base build again (A/A), B = the build under test. Order inside a round: seeded shuffle (round number as seed), recorded.
// Before each run: CPU load, free GB of the project's drive. Outputs of every run are kept; equality with the first A run's stdout is checked by hash.
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const [a, b, cwd, out, rounds, ...args] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const rng = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const timed = new URL("./timed.mjs", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
let first = null;
for (let round = Number(process.env.START_ROUND ?? 1); round <= Number(rounds); round++) {
  const r = rng(round * 7919);
  const order = ["A", "A2", "B"].map((v) => [r(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  for (const v of order) {
    // Reset: a dry run may reuse GitHub and T3 answers up to 30 s old, so every run starts after those caches have expired.
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 31_000);
    const load = spawnSync("powershell", ["-NoProfile", "-c", "$c=(Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average; $d=[math]::Round((Get-PSDrive C).Free/1GB); \"$c $d\""], { encoding: "utf8" }).stdout.trim();
    const prefix = `${out}/${v}-r${round}`;
    const res = spawnSync(process.execPath, [timed, v === "B" ? b : a, cwd, prefix, ...args], { encoding: "utf8" });
    const hash = createHash("sha1").update(readFileSync(`${prefix}.out`)).digest("hex").slice(0, 10);
    if (first === null && v !== "B") first = hash;
    const line = JSON.stringify({ round, variant: v, order: order.join(","), cpuLoadAndFreeGbBefore: load, sameOutputAsFirstA: hash === first, outHash: hash, ...JSON.parse(res.stdout.trim()) });
    appendFileSync(`${out}/runs.jsonl`, line + "\n");
    console.log(line);
  }
}
