// 0191/C: follows the steps of "Renumbering one of two braids with the same number" (docs/braids-format.md) in scratch clones.
// Usage: node renumber.mjs <folder of an installed @exones/braid>. Its dist is copied without its dependencies, so the machine's T3 sign-in
// can't be read; the home folder is a scratch one, PATH has no t3 and no gh, and origin is a local bare repository. No GitHub, no T3.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";

const scratch = mkdtempSync(join(tmpdir(), "braid-renumber-"));
const pkg = join(scratch, "braid");
mkdirSync(pkg);
for (const name of readdirSync(resolve(process.argv[2]))) if (name !== "node_modules") cpSync(join(resolve(process.argv[2]), name), join(pkg, name), { recursive: true });
const cli = join(pkg, "dist", "cli.js");
const home = join(scratch, "home");
mkdirSync(home);
const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH");
const without = process.env[pathKey].split(delimiter).filter((p) => !["t3", "gh"].some((c) => ["", ".exe", ".cmd", ".ps1"].some((x) => existsSync(join(p, c + x)))));
const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, XDG_CONFIG_HOME: home, T3CODE_HOME: join(home, "t3"), BRAID_WORKTREES_DIR: join(scratch, "wt"), GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0",
  GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
for (const key of Object.keys(env)) if (/^T3CODE_(?!HOME)|^GH_|^GITHUB_|^BRAID_T3/.test(key)) delete env[key];
env[pathKey] = without.join(delimiter);

const clean = (s) => s.replaceAll(scratch, "<scratch>").replaceAll(scratch.replaceAll("\\", "/"), "<scratch>").trimEnd();
function run(cwd, cmd, args, ok = [0]) {
  const r = spawnSync(cmd, args, { cwd, env, encoding: "utf8" });
  if (!ok.includes(r.status)) throw new Error(clean(`${args.join(" ")}: exit ${r.status}\n${r.stdout}${r.stderr}`));
  return r;
}
const git = (cwd, ...args) => run(cwd, "git", args).stdout.trim();
function braid(cwd, ...args) {
  const r = run(cwd, process.execPath, [cli, ...args], [0, 1, 2]);
  console.log(clean(`$ braid ${args.map((a) => (/[^\w/-]/.test(a) || a === "" ? `"${a}"` : a)).join(" ")}\n${r.stdout}${r.stderr}[exit ${r.status}]`));
  return r;
}
const must = (cwd, ...args) => { const r = braid(cwd, ...args); if (r.status !== 0) throw new Error(`braid ${args[0]} failed`); return r; };
const nameIn = (r) => /[a-z]+-[a-z]+-[a-z0-9]{4}\b/.exec(r.stdout)[0];
const commit = (cwd, text) => { git(cwd, "add", "-A"); git(cwd, "commit", "-qm", text); };
const sub = (file, pairs) => writeFileSync(file, pairs.reduce((t, [a, b]) => t.replaceAll(a, b), readFileSync(file, "utf8")));

function project(name) {
  const origin = join(scratch, `${name}.git`);
  git(scratch, "init", "-q", "--bare", "-b", "main", origin);
  const one = join(scratch, `${name}-one`);
  git(scratch, "clone", "-q", origin, one);
  git(one, "switch", "-qc", "main");
  writeFileSync(join(one, "BRAID.md"), "---\ngate: none\nmain: main\nci: none\n---\n");
  writeFileSync(join(one, ".gitignore"), ".braid/\n");
  commit(one, "chore: start");
  git(one, "push", "-qu", "origin", "main");
  const two = join(scratch, `${name}-two`);
  git(scratch, "clone", "-q", origin, two);
  return { one, two };
}
/** Clone one reserves 0001 for Login; clone two plans Search with --no-fetch and gets 0001 too, with strands, a start and a request. */
function clash(p) {
  must(p.one, "new", "Login");
  must(p.one, "strand", "new", "0001", "Form");
  git(p.one, "switch", "-qc", "braid/0001-login");
  commit(p.one, "docs(braids): plan 0001");
  git(p.one, "push", "-qu", "origin", "HEAD");
  must(p.two, "new", "Search", "--no-fetch");
  must(p.two, "strand", "new", "0001", "Index", "--no-fetch");
  must(p.two, "strand", "new", "0001", "Page", "--dep", "0001/A", "--no-fetch");
  git(p.two, "switch", "-qc", "braid/0001-search");
  commit(p.two, "docs(braids): plan 0001");
  git(p.two, "push", "-qu", "origin", "HEAD");
}
/** Steps 1 to 3: the folder and the ids in it. */
function folder(root) {
  git(root, "mv", "braids/0001-search", "renumber");
  const made = must(root, "new", "Search", "--slug", "search");
  if (/isn't reserved/.test(made.stderr)) throw new Error("not reserved");
  const to = /Created (\d{4}) (\S+)/.exec(made.stdout);
  rmSync(join(root, to[2], "brief.md"));
  for (const f of readdirSync(join(root, "renumber"))) renameSync(join(root, "renumber", f), join(root, to[2], f));
  rmSync(join(root, "renumber"), { recursive: true });
  for (const f of readdirSync(join(root, to[2]), { recursive: true })) if (f.endsWith("brief.md")) sub(join(root, to[2], f), [["'0001'", `'${to[1]}'`], ["'0001/", `'${to[1]}/`]]);
  return to[1];
}

try {
  console.log("## Two plans on two branches, one started, each with an open request\n");
  const p = project("plans");
  clash(p);
  const login = nameIn(must(p.one, "ask", "0001", "Which login form?", "--context", "Two forms exist."));
  const search = nameIn(must(p.two, "ask", "0001", "Which search index?", "--context", "Two indexes exist."));
  braid(p.two, "start", "0001/A", "--no-worktree", "--force");
  must(p.two, "hold", "0001", "wait for the index", "--thread", "c0001111-0000-4000-8000-000000000000");
  // Another braid that depends on Search and is related to it.
  must(p.two, "new", "Report", "--dep", "0001", "--related", "0001");
  // Page as a finished strand: its Done is only in the brief.
  sub(join(p.two, "braids/0001-search/B-page/brief.md"), [["status: Planned", "status: Done"]]);
  commit(p.two, "docs(braids): plan 0002");
  braid(p.two, "check");
  console.log("\n### The steps\n");
  const n = folder(p.two);
  must(p.two, "edit", "0002", "--dep", n, "--related", n);
  must(p.two, "check");
  commit(p.two, `docs(braids): 0001 is now ${n}`);
  git(p.two, "branch", "-m", "braid/0001-search", `braid/${n}-search`);
  git(p.two, "push", "-q", "-u", "origin", `braid/${n}-search`);
  git(p.two, "push", "-q", "origin", "--delete", "braid/0001-search");
  const strand = git(p.two, "branch", "-r", "--list", "origin/braid/0001/*");
  console.log(`strand branch: ${strand}`);
  if (strand !== "") {
    git(p.two, "switch", "-qc", `braid/${n}/A-index`, strand);
    git(p.two, "merge", "-q", "--no-edit", `braid/${n}-search`);
    git(p.two, "push", "-q", "-u", "origin", `braid/${n}/A-index`);
    git(p.two, "push", "-q", "origin", "--delete", strand.replace("origin/", ""));
    git(p.two, "switch", "-q", `braid/${n}-search`);
  }
  must(p.two, "withdraw", search, "--why", `0001 is now ${n}: asked again there`);
  const again = nameIn(must(p.two, "ask", n, "Which search index?", "--context", "Two indexes exist."));
  must(p.two, "start", `${n}/A`, "--no-worktree");
  braid(p.two, "edit", `${n}/B`, "--status", "Done");
  must(p.two, "release", "0001");
  must(p.two, "hold", n, "wait for the index", "--thread", "c0001111-0000-4000-8000-000000000000");
  git(p.one, "fetch", "-q", "--prune");
  must(p.one, "edit", "0001/A", "--status", "Planned");
  console.log("\n### Afterwards\n");
  for (const root of [p.one, p.two]) { git(root, "fetch", "-q", "--prune"); must(root, "check"); must(root, "requests"); must(root, "list", "--open"); must(root, "status", "0001"); must(root, "status", n); }
  must(p.two, "requests", "--closed");
  const open = braid(p.one, "requests").stdout;
  const line = (name) => open.split("\n").find((l) => l.includes(name)) ?? "";
  if (!/\b0001\b/.test(line(login)) || !line(again).includes(n) || line(search) !== "") throw new Error("a request shows under the wrong braid");
  git(p.one, "merge", "-q", "--no-edit", `origin/braid/${n}-search`);
  must(p.one, "check");

  console.log("\n## Both already merged into main\n");
  const m = project("merged");
  clash(m);
  git(m.one, "switch", "-q", "main");
  git(m.one, "fetch", "-q");
  git(m.one, "merge", "-q", "--no-edit", "origin/braid/0001-login");
  git(m.one, "merge", "-q", "--no-edit", "origin/braid/0001-search");
  braid(m.one, "check");
  git(m.one, "switch", "-qc", "renumber-search");
  folder(m.one);
  must(m.one, "check");
  console.log("\nall steps passed");
} finally {
  rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}
