// 0191/A: three `braid new` started together, two in clone a and one in clone b of one local bare origin, 8 rounds a trial (the reviewer's check).
// Usage: node race.mjs <built cli.js> <trials>. Scratch folders under the system's temp folder, a home of its own, no T3 and no GitHub sign-in; all removed at the end.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const cli = resolve(process.argv[2]);
const trials = Number(process.argv[3]);
const scratch = mkdtempSync(join(tmpdir(), "braid-race-"));
const home = join(scratch, "home");
mkdirSync(home);
const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, XDG_CONFIG_HOME: home, T3CODE_HOME: join(home, "t3"), GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" };
for (const key of ["T3CODE_THREAD_ID", "GH_TOKEN", "GITHUB_TOKEN"]) delete env[key];
const git = (cwd, ...args) => {
  const r = spawnSync("git", args, { cwd, env, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args[0]}: ${r.stderr}`);
};
const braidNew = (cwd, title) =>
  new Promise((done) => {
    const child = spawn(process.execPath, [cli, "new", title], { cwd, env });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", () => done({ number: /^Created (\d{4})/m.exec(out)?.[1] ?? null, unreserved: /isn't reserved/.test(out) }));
  });

const all = { trials, runs: 0, failed: 0, unreserved: 0, trialsWithUnreserved: 0, duplicates: 0, trialsWithDuplicates: 0 };
for (let t = 1; t <= trials; t++) {
  const base = join(scratch, `t${t}`);
  mkdirSync(base);
  git(base, "init", "-q", "--bare", "-b", "main", "o.git");
  git(base, "init", "-q", "-b", "main", "a");
  const [a, b] = [join(base, "a"), join(base, "b")];
  git(a, "remote", "add", "origin", join(base, "o.git"));
  git(a, "commit", "-q", "--allow-empty", "-m", "init");
  git(a, "push", "-q", "origin", "main");
  git(base, "clone", "-q", "o.git", "b");
  const got = [];
  for (let round = 1; round <= 8; round++) {
    got.push(...(await Promise.all([braidNew(a, `One ${round}`), braidNew(a, `Two ${round}`), braidNew(b, `Three ${round}`)])));
  }
  const numbers = got.flatMap((g) => g.number ?? []);
  const unreserved = got.filter((g) => g.unreserved).length;
  const duplicates = numbers.length - new Set(numbers).size;
  console.log(`trial ${t}: ${got.length} runs, ${got.length - numbers.length} failed, ${unreserved} unreserved, ${duplicates} numbers given twice`);
  all.runs += got.length;
  all.failed += got.length - numbers.length;
  all.unreserved += unreserved;
  all.trialsWithUnreserved += unreserved > 0 ? 1 : 0;
  all.duplicates += duplicates;
  all.trialsWithDuplicates += duplicates > 0 ? 1 : 0;
}
console.log(JSON.stringify(all));
rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
