// 0180/A, the upgrade table: does a build of main from before this change (--old) and this one (--new) read the same held repository as held?
//   node upgrade.mjs --old <checkout built at e3934c34> --new <this checkout, built> [--out <file.md>]
// Every repository is made here in a temporary folder with a bare `origin`; each command runs on its own copy of the case's repository,
// through the build's own dist/cli.js, with temporary home folders and without gh or t3 on PATH (nothing outside the folder is read).
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: { old: { type: "string" }, new: { type: "string" }, out: { type: "string" } } });
const BUILDS = { old: values.old, new: values.new };
const base = mkdtempSync(join(tmpdir(), "braid-upgrade-"));
const home = join(base, "home");
mkdirSync(home);
const has = (dir, name) => ["", ".exe", ".cmd", ".ps1"].some((e) => existsSync(join(dir, name + e)));
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(T3|BRAID_|GH_|GITHUB_|GIT_)/i.test(k)));
const pathKey = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
env[pathKey] = [dirname(process.execPath), ...env[pathKey].split(delimiter)].filter((d) => d !== "" && !has(d, "gh") && !has(d, "t3")).join(delimiter);
for (const k of ["HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "XDG_CONFIG_HOME", "XDG_STATE_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME"]) env[k] = home;
env.BRAID_WORKTREES_DIR = join(base, "worktrees");
Object.assign(env, { GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" });

const git = (cwd, ...args) => {
  const r = spawnSync("git", args, { cwd, env, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
const cli = (build, cwd, ...args) => {
  const r = spawnSync(process.execPath, [join(BUILDS[build], "dist/cli.js"), ...args], { cwd, env, encoding: "utf8", timeout: 180_000 });
  return { code: r.status, out: r.stdout.trim(), err: r.stderr.trim() };
};
const must = (r, what) => {
  if (r.code !== 0) throw new Error(`${what}: exit ${r.code}\n${r.out}\n${r.err}`);
  return r;
};
const put = (dir, path, text) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const planText = (ids, more = "") =>
  `---\nprogramme: demo\ntitle: Demo\ngoal: G\nthread: ${PM}\nlimit: 2\nstate: running\n${more}rows:\n${ids.map((n, i) => `  - P${i + 1} | ${n} | T ${n} | planned`).join("\n")}\nqueue:\n${ids.map((n) => `  - ${n}`).join("\n")}\n---\n\n# Demo\n`;

/** A repository with `count` planned braids (0010 on), all in the line of pm/demo. */
function make(name, count) {
  const dir = join(base, name);
  const root = join(dir, "proj");
  const ids = Array.from({ length: count }, (_, i) => String(i + 10).padStart(4, "0"));
  mkdirSync(dir);
  git(dir, "init", "-q", "--bare", "-b", "main", "remote.git");
  git(dir, "init", "-q", "-b", "main", "proj");
  git(root, "remote", "add", "origin", join(dir, "remote.git"));
  put(root, "BRAID.md", "---\nmain: main\nci: [verify]\n---\n");
  for (const n of ids) put(root, `braids/${n}-b/brief.md`, `---\nid: '${n}'\ntitle: "T ${n}"\nstatus: Planned\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "push", "-q", "-u", "origin", "main");
  editPlan(root, () => planText(ids), true);
  return { root, ids };
}
/** Commits pm/demo.md on pm/demo from a checkout of its own; `push` false leaves it in the local branch only. */
function editPlan(root, text, push) {
  const wt = join(dirname(root), "pm");
  const first = git(root, "branch", "--list", "pm/demo") === "" && git(root, "branch", "-r", "--list", "origin/pm/demo") === "";
  git(root, "worktree", "add", "-q", ...(first ? ["-b", "pm/demo", wt, "main"] : [wt, "pm/demo"]));
  if (push && !first) git(wt, "pull", "-q", "--ff-only");
  put(wt, "pm/demo.md", text(first ? "" : readFileSync(join(wt, "pm/demo.md"), "utf8")));
  git(wt, "add", "-A");
  git(wt, "commit", "-q", "-m", "docs(pm): demo plan");
  if (push) git(wt, "push", "-q", "-u", "origin", "pm/demo");
  git(root, "worktree", "remove", "--force", wt);
}

const hold = (r, build = "new") => must(cli(build, r.root, "hold", "--programme", "demo", "usage pause", "--thread", PM, "--by", "user"), "hold");
/** The programme's release by the new build. Without t3 on PATH no go text can be sent, so it exits 1 after the release. */
const releaseAll = (r) => {
  const out = cli("new", r.root, "release", "--programme", "demo");
  if (!/^demo released: /m.test(`${out.out}\n${out.err}`)) throw new Error(`release: exit ${out.code}\n${out.err}`);
};
/** A braid added to the repository and to the plan's rows and line, after the hold. */
const addLater = (r, n) => {
  put(r.root, `braids/${n}-b/brief.md`, `---\nid: '${n}'\ntitle: "T ${n}"\nstatus: Planned\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  git(r.root, "add", "-A");
  git(r.root, "commit", "-q", "-m", `add ${n}`);
  git(r.root, "push", "-q");
  editPlan(r.root, (t) => t.replace("\nqueue:\n", `\n  - P9 | ${n} | T ${n} | planned\nqueue:\n  - ${n}\n`), true);
};
/** name, braids, how it is made, the braid `start` is tried on, what each build must do with take and start ("held" or "free"). */
const CASES = [
  ["no hold (readiness)", 3, () => {}, "0010", { old: "free", new: "free" }],
  ["hold written by the new build", 3, (r) => hold(r), "0010", { old: "held", new: "held" }],
  ["the same, 0010 let run with --only, then queued again", 3, (r) => { hold(r); must(cli("new", r.root, "release", "0010", "--only"), "only"); must(cli("new", r.root, "queue", "0010", "--at", "1"), "queue"); }, "0010", { old: "held", new: "free" }],
  ["the same repository, 0011 (not let run)", 3, (r) => { hold(r); must(cli("new", r.root, "release", "0010", "--only"), "only"); }, "0011", { old: "held", new: "held" }],
  ["Hold all written by the new build", 3, (r) => must(cli("new", r.root, "hold", "--all", "restart", "--thread", PM), "hold all"), "0010", { old: "held", new: "held" }],
  ["38 records tagged by the old build", 38, (r) => hold(r, "old"), "0010", { old: "held", new: "held" }],
  ["5 records tagged by the old build, 0010's released on its own by it", 5, (r) => { hold(r, "old"); must(cli("old", r.root, "release", "0010"), "release of one"); }, "0010", { old: "free", new: "free" }],
  ["the same, 0011 (its record still there), first in the line", 5, (r) => { hold(r, "old"); must(cli("old", r.root, "release", "0010"), "release of one"); editPlan(r.root, (t) => t.replace("\n  - 0011\n", "\n").replace("\nqueue:\n", "\nqueue:\n  - 0011\n"), true); }, "0011", { old: "held", new: "held" }],
  ["the same, 0014 added later, with no record of its own", 4, (r) => { hold(r, "old"); must(cli("old", r.root, "release", "0010"), "release of one"); addLater(r, "0014"); }, "0014", { old: "any", new: "held" }],
  ["the same, 0010 under the programme's next hold by the new build", 5, (r) => { hold(r, "old"); must(cli("old", r.root, "release", "0010"), "release of one"); releaseAll(r); hold(r); }, "0010", { old: "held", new: "held" }],
  ["diverged: held on origin, a local commit beside it", 3, (r) => { hold(r); const at = git(r.root, "rev-parse", "origin/pm/demo~1"); git(r.root, "update-ref", "refs/heads/pm/demo", at); editPlan(r.root, (t) => t.replace("# Demo", "# Demo, a local edit"), false); }, "0010", { old: "any", new: "held" }],
  ["unreadable plan", 3, (r) => editPlan(r.root, (t) => t.replace("state: running", "state: nonsense"), true), "0010", { old: "any", new: "held" }],
  ["control: a hold of 0010 alone by the old build", 3, (r) => must(cli("old", r.root, "hold", "0010", "its own", "--thread", PM), "own hold"), "0010", { old: "any", new: "held" }],
];

const lines = [];
const say = (s) => { lines.push(s); console.log(s); };
const version = (b) => JSON.parse(readFileSync(join(BUILDS[b], "package.json"), "utf8")).version;
const commit = (b) => `${git(BUILDS[b], "rev-parse", "--short=8", "HEAD")}${git(BUILDS[b], "status", "--porcelain", "--untracked-files=no", "--", "src") === "" ? "" : " with uncommitted source"}`;
say("| Build | Version | Commit |\n| --- | --- | --- |");
for (const b of ["old", "new"]) say(`| ${b} | ${version(b)} | ${commit(b)} |`);
say("\n| Case | Braid | Build | `queue --take` prints | what it says of the braid | `start <n>` | starts recorded | status says | verdict |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |");
const cell = (s) => (s === "" ? "nothing" : s.split("\n")[0].replaceAll("|", "\\|").replaceAll(base, "…").slice(0, 150));
let bad = 0;
let k = 0;
for (const [name, count, prepare, braid, want] of CASES) {
  const r = make(`case${k++}`, count);
  prepare(r);
  for (const build of ["old", "new"]) {
    // Each command gets its own copy of the same repository, the remote with it.
    const copy = (what) => {
      const to = join(base, `${k}-${build}-${what}`);
      cpSync(dirname(r.root), to, { recursive: true });
      git(join(to, "proj"), "remote", "set-url", "origin", join(to, "remote.git"));
      return join(to, "proj");
    };
    const take = cli(build, copy("take"), "queue", "--take");
    const at = copy("start");
    const start = cli(build, at, "start", braid, "--no-worktree");
    const status = cli(build, copy("status"), "status", braid);
    const pushed = git(at, "ls-remote", "origin", `refs/heads/braid/${braid}-*`) !== "";
    const took = take.out === braid;
    const of = take.err.split("\n").find((l) => l.includes(braid)) ?? take.err;
    const heldLine = status.out.split("\n").find((l) => /held/i.test(l))?.trim() ?? "not held";
    const reads = took ? "free" : "held";
    const okTake = want[build] === "any" || reads === want[build];
    const okStart = want[build] === "any" || (want[build] === "free") === pushed;
    if (!okTake || !okStart) bad += 1;
    const verdict = `take: ${reads}${okTake ? "" : " WRONG"}; start: ${pushed ? "started" : "refused"}${okStart ? "" : " WRONG"}${want[build] === "any" ? " (for information)" : ""}`;
    say(`| ${name} | ${braid} | ${build} | ${cell(take.out)} | ${cell(of)} | exit ${start.code}: ${cell(start.code === 0 ? start.out : start.err)} | ${pushed ? "yes" : "no"} | ${cell(heldLine)} | ${verdict} |`);
  }
}
say(`\n${bad === 0 ? "Every row as expected" : `${bad} rows not as expected`}`);
if (values.out !== undefined) writeFileSync(values.out, `${lines.join("\n")}\n`);
rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
