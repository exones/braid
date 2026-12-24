// 0191/A: how long `braid new` takes when origin can't be reached: a folder that isn't there, a refused port, and an address that never answers.
// Usage: node offline.mjs <runs> <built cli.js>...: the builds take turns. Scratch folders under the system's temp folder, a home of its own, no T3 and no GitHub sign-in.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const runs = Number(process.argv[2]);
const builds = process.argv.slice(3).map((p) => resolve(p));
const scratch = mkdtempSync(join(tmpdir(), "braid-offline-"));
const home = join(scratch, "home");
mkdirSync(home);
const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, XDG_CONFIG_HOME: home, T3CODE_HOME: join(home, "t3"), GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1" };
for (const key of ["T3CODE_THREAD_ID", "GH_TOKEN", "GITHUB_TOKEN"]) delete env[key];
let n = 0;
// 192.0.2.1 is reserved for documentation: nothing answers there.
for (const [name, url, times] of [["missing folder", join(scratch, "gone.git"), runs], ["refused port", "http://127.0.0.1:9/o.git", runs], ["no answer", "http://192.0.2.1/o.git", 1]]) {
  const took = builds.map(() => []);
  for (let i = 0; i < times; i++) {
    for (const [b, cli] of builds.entries()) {
      const root = join(scratch, `r${n++}`);
      spawnSync("git", ["init", "-q", "-b", "main", root], { env });
      spawnSync("git", ["remote", "add", "origin", url], { cwd: root, env });
      const start = performance.now();
      const r = spawnSync(process.execPath, [cli, "new", "Fresh"], { cwd: root, env, encoding: "utf8" });
      took[b].push((performance.now() - start) / 1000);
      if (r.status !== 0 || !/isn't reserved on origin \(can't reach origin/.test(r.stderr)) throw new Error(`${name}: ${r.status} ${r.stderr}`);
    }
  }
  for (const [b, t] of took.entries()) {
    t.sort((x, y) => x - y);
    console.log(`${name}, build ${b + 1}: median ${t[Math.floor(t.length / 2)].toFixed(1)} s (${t[0].toFixed(1)} to ${t.at(-1).toFixed(1)}, ${t.length} runs)`);
  }
}
rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
