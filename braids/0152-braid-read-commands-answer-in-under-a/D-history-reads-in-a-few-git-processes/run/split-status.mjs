// Where the time of `status` goes once the history reads are batched: the same build with T3, with gh, with both taken off the PATH.
//   node split-status.mjs <repo> <cli.js> <braid> [runs]
import { spawnSync } from "node:child_process";
import path from "node:path";
import { existsSync } from "node:fs";
import { withoutT3 } from "../../../../scripts/measure-braid.mjs";
const [repo, cli, braid, runsArg] = process.argv.slice(2);
const runs = Number(runsArg ?? 3);
const without = (env, names) => {
  const key = Object.keys(env).find((k) => k.toLowerCase() === "path");
  const has = (dir) => names.some((f) => ["", ".exe", ".cmd", ".bat"].some((e) => existsSync(path.join(dir, f + e))));
  return { ...env, [key]: env[key].split(path.delimiter).filter((d) => d === "" || !has(d)).join(path.delimiter) };
};
const base = { ...process.env, GH_PROMPT_DISABLED: "1" };
const variants = { "t3 and gh on PATH": base, "t3 off": withoutT3(base), "gh off": without(base, ["gh"]), "t3 and gh off": without(withoutT3(base), ["gh"]) };
for (const [name, env] of Object.entries(variants)) {
  const ms = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    const r = spawnSync(process.execPath, [cli, "status", braid], { cwd: repo, env, encoding: "utf8", windowsHide: true });
    ms.push(Math.round(performance.now() - t0));
    if (r.status !== 0 && i === 0) console.log(`  (exit ${r.status}: ${(r.stderr || r.stdout).split("\n")[0]})`);
  }
  console.log(`${name}: ${ms.join(" ")} ms`);
}
