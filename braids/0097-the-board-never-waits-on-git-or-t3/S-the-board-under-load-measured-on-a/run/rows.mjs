// What the raw rows of a finished run say besides sum.mjs's table: `node rows.mjs <folder of one job's artifact>`. Per run: the loop's
// per-minute p50 and p99 (the histogram less its 20 ms step), each path's p50, p90 and p99 and how many answers took over 100 ms, the
// gates' finished runs with their seconds, and the median time of each step of a refresh of the largest project (`board read (alpha)`).
import { readFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.argv[2];
const rows = (l, ext) => readFileSync(join(dir, `${l}.${ext}`), "utf8").split("\n").filter(Boolean).map((x) => JSON.parse(x));
const pct = (v, p) => [...v].sort((a, b) => a - b)[Math.max(0, Math.ceil((p / 100) * v.length) - 1)];
for (const l of ["A1", "B1", "A2", "B2"]) {
  const load = rows(l, "load.jsonl");
  const board = rows(l, "board.jsonl");
  const from = Date.parse(board.find((r) => r.ready).at) + Number(load[0].settle) * 60_000;
  const till = from + Number(load[0].measured) * 60_000;
  const inside = (r) => Date.parse(r.at) >= from && Date.parse(r.at) < till;
  const minutes = board.filter((r) => r.loop && inside(r));
  const mid = (v) => Math.round(pct(v, 50));
  console.log(`\n${l}: loop p50 per minute, median ${mid(minutes.map((m) => m.loop.p50 - 20))} ms; p99 per minute ${minutes.map((m) => Math.round(m.loop.p99 - 20)).join(" ")}`);
  const answers = rows(l, "probe.jsonl").filter(inside);
  for (const path of ["/", "/api/projects", "/api/all", "/api/metrics"]) {
    const ms = answers.filter((a) => a.path === path).map((a) => a.ms);
    console.log(`  ${path}: p50 ${Math.round(pct(ms, 50))}, p90 ${Math.round(pct(ms, 90))}, p99 ${Math.round(pct(ms, 99))} ms; over 100 ms ${ms.filter((x) => x > 100).length} of ${ms.length}`);
  }
  console.log(`  gates finished: ${load.filter((r) => r.code !== undefined).map((r) => `${r.seconds} s`).join(", ") || "none"}`);
  const reads = readFileSync(join(dir, `${l}.board.log`), "utf8").split("\n").filter((x) => x.startsWith("board read (alpha)"));
  const step = (name) => mid(reads.map((x) => Number(new RegExp(`${name} (\\d+) ms`).exec(x)?.[1])).filter((n) => !Number.isNaN(n)));
  console.log(`  refreshes of alpha ${reads.length}, median ms: ${["github", "t3", "braids", "plans", "signals", "done dates", "inbox", "board"].map((n) => `${n} ${step(n)}`).join(", ")}`);
}
