// The 0132/F check, rerun: the page's tiles equal what `braid stats --metric` and `braid stats --by day` print for the same programme and
// days, on the data copy, for a build. Usage: node tiles-vs-stats.mjs <dist> <braid-home> <programme>   (HOME etc. already isolated)
import { spawnSync } from "node:child_process"; import { pathToFileURL } from "node:url"; import { join } from "node:path"; import { readFileSync } from "node:fs";
const [dist, home, programme] = process.argv.slice(2);
const m = await import(pathToFileURL(join(dist, "board/metrics.js")).href);
const now = new Date(2026, 11, 6, 12, 0, 0);
const facts = { items: JSON.parse(readFileSync(join(import.meta.dirname, "facts.json"), "utf8")), itemsNote: "" };
const view = m.metricsView(programme, 7, home, now, { facts });
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const since = day(new Date(view.since)); const until = day(new Date(view.until));
const cli = (...a) => spawnSync(process.execPath, [join(dist, "cli.js"), "stats", ...a, "--programme", programme, "--since", since, "--until", until], { encoding: "utf8" }).stdout;
let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${detail}`); if (!ok) { failed += 1; } };
console.log(`programme ${programme}, ${since} to ${until} (view ${view.since} to ${view.until})`);
const tile = (id) => view.tiles.find((t) => t.id === id);
for (const [id, metric] of [["coordination", "coordination"], ["cache", "cache"], ["cold", "cold"]]) {
  const out = cli("--metric", metric);
  check(`tile ${id}`, out.includes(tile(id).value), `tile ${tile(id).value}; braid stats --metric ${metric} prints ${out.split("\n").filter((l) => l.startsWith("all")).join(" | ").replace(/\s+/g, " ")}`);
}
const byDay = cli("--by", "day");
const total = /^total\s+\d+\s+(\S+)/m.exec(byDay)?.[1];
check("tile usage (effective total of the range)", total !== undefined && tile("usage").detail.startsWith(total), `tile detail "${tile("usage").detail.slice(0, 40)}"; braid stats --by day total ${total}`);
const perDay = [...byDay.matchAll(/^(\d{4}-\d\d-\d\d)\s+\d+\s+(\S+)/gm)].length;
check("chart days", view.days.length === 7 && perDay === 7, `${view.days.length} days on the page, ${perDay} rows in braid stats --by day`);
process.exitCode = failed === 0 ? 0 : 1;
