// A request row starts at the request's time, not at the time of the message that carried it, and the reacting share counts
// the receiver's calls from the row's time. This says how far apart the two are, and what the share is with each request row
// moved to its message's time (on a copy of the database measure.mjs left). Run after measure.mjs, same --data.
import { spawnSync } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const data = resolve(process.argv[3]);
const out = {};
for (const b of ["before", "after"]) {
  const file = join(data, b, "dist", "trace", "messages.js");
  const text = readFileSync(file, "utf8");
  if (!text.includes("CARRIEDOUT")) {
    const patched = text.replace("used.add(m.id);", "used.add(m.id); (globalThis.carried ??= []).push([at, m.at]);").replace("writeUsed(process.env.USEDOUT, JSON.stringify([...used]));", "{ writeUsed(process.env.USEDOUT, JSON.stringify([...used])); writeUsed(process.env.CARRIEDOUT, JSON.stringify(globalThis.carried ?? [])); }");
    if (patched === text || !patched.includes("CARRIEDOUT") || !patched.includes("globalThis.carried ??=")) throw new Error("patch did not apply");
    writeFileSync(file, patched);
  }
  const home = join(data, `home-${b}`);
  const db = join(data, `work-${b}.sqlite`);
  copyFileSync(join(data, "copy", "trace.sqlite"), db);
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, "appdata"), LOCALAPPDATA: join(home, "local"), BRAID_T3_DB: join(data, "copy", "t3.sqlite"), CODEX_HOME: join(home, ".codex"), CLAUDE_CONFIG_DIR: join(home, ".claude"), T3CODE_HOME: join(home, ".t3"), USEDOUT: join(data, "used.json"), CARRIEDOUT: join(data, "carried.json") };
  delete env.T3CODE_THREAD_ID;
  const cli = (argv) => {
    const r = spawnSync(process.execPath, [join(data, b, "dist", "cli.js"), ...argv], { cwd: join(data, "repo"), env, encoding: "utf8", maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(`${b} ${argv.join(" ")}: ${r.stderr}`);
    return r.stdout;
  };
  cli(["trace", "collect"]);
  const carried = JSON.parse(readFileSync(join(data, "carried.json"), "utf8"));
  const gaps = carried.map(([at, m]) => (m - at) / 60_000).sort((x, y) => x - y);
  const q = (p) => Math.round(gaps[Math.floor(p * (gaps.length - 1))] * 10) / 10;
  const shares = () => {
    const rows = {};
    for (const programme of [null, "autonomous-dev-machine"]) {
      for (const [name, since, until] of [["7d", "2026-12-20", "2026-12-26"], ["2026-12-26", "2026-12-26", "2026-12-26"]]) {
        const m = JSON.parse(cli(["stats", "--metric", "reacting", "--json", "--since", since, "--until", until, ...(programme === null ? [] : ["--programme", programme])]));
        rows[`${programme ?? "all"} ${name}`] = Object.fromEntries(m.rows.map((r) => [r.key, Math.round(r.values.share * 1000) / 10]));
      }
    }
    return rows;
  };
  const asStored = shares();
  const d = new DatabaseSync(db);
  const move = d.prepare("UPDATE messages SET at = ? WHERE channel = 'request' AND at = ? AND run_end IS NOT NULL");
  let moved = 0;
  for (const [at, m] of carried) moved += Number(move.run(m, at).changes);
  d.close();
  out[b] = { carriers: carried.length, minutesFromRequestToMessage: { p50: q(0.5), p75: q(0.75), p90: q(0.9), max: q(1) }, over10min: gaps.filter((g) => g > 10).length, over1h: gaps.filter((g) => g > 60).length, rowsMoved: moved, shareAsStored: asStored, shareFromMessageTime: shares() };
}
writeFileSync(join(data, "early.json"), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
