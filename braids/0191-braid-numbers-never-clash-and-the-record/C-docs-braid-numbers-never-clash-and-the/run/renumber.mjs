// 0191/C: follows the steps of "Renumbering one of two braids with the same number" (docs/braids-format.md) in scratch clones.
// Usage: node renumber.mjs <folder of an installed @exones/braid>. Its dist is copied without its dependencies, so the machine's T3 sign-in
// can't be read; the home folder is a scratch one, PATH has no t3 and no gh, and origin is a local bare repository. No GitHub, no T3.
import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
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

const clean = (s) => s.replaceAll(scratch, "<scratch>").replaceAll(scratch.replaceAll("\\", "/"), "<scratch>").replaceAll("\r", "").replace(/[ \t]+$/gm, "").trimEnd();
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
const T = { index: "c0002222-0000-4000-8000-000000000000", report: "c0003333-0000-4000-8000-000000000000", pm: "c0004444-0000-4000-8000-000000000000", user: "c0001111-0000-4000-8000-000000000000" };
/** What `braid requests <name>` prints of a request, without its name, its age and its events. */
const facts = (cwd, name) => braid(cwd, "requests", name).stdout.replaceAll(name, "<name>").split("\n").filter((l) => !/^\d{4}-\d\d-\d\d|^\w{3} \d+ \d\d:\d\d|^\d\d:\d\d/.test(l)).join("\n");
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
  // The strand's own work: a report, a log and a run file on its branch, which the braid branch doesn't have.
  appendFileSync(join(p.two, "braids/0001-search/brief.md"), `\nPM-run (thread ${T.pm}).\n`);
  commit(p.two, "docs(braids): a PM runs 0001");
  git(p.two, "push", "-q");
  braid(p.two, "start", "0001/A", "--no-worktree", "--force");
  git(p.two, "fetch", "-q");
  git(p.two, "switch", "-q", "braid/0001/A-index");
  must(p.two, "log", "0001/A", "Found: the index has two forms.", "--thread", T.index);
  writeFileSync(join(p.two, "braids/0001-search/A-index/report.md"), "# Report: 0001/A\n\nHalf done.\n");
  mkdirSync(join(p.two, "braids/0001-search/A-index/run"));
  writeFileSync(join(p.two, "braids/0001-search/A-index/run/measure.txt"), "42\n");
  commit(p.two, "feat: half an index");
  git(p.two, "push", "-qu", "origin", "HEAD");
  git(p.two, "switch", "-q", "braid/0001-search");
  // Another braid that depends on Search and is related to it, on this branch, and one on a branch of its own.
  must(p.two, "new", "Report", "--dep", "0001", "--related", "0001");
  // Page as a finished strand: its Done is only in the brief.
  sub(join(p.two, "braids/0001-search/B-page/brief.md"), [["status: Planned", "status: Done"]]);
  commit(p.two, "docs(braids): plan 0002");
  git(p.two, "push", "-q");
  git(p.two, "switch", "-qc", "braid/0003-export");
  must(p.two, "new", "Export", "--dep", "0001");
  commit(p.two, "docs(braids): plan 0003");
  git(p.two, "switch", "-q", "braid/0001-search");
  // The requests: a strand's decision, a question to the PM, the PM's own, and another braid's wait for this one.
  const asks = (n) => [
    [`${n}/A`, "Which search index?", "--kind", "decision", "--key", "data", "--thread", T.index, "--option", "The small one", "--option", "The fast one", "--context", "Two indexes exist."],
    [n, "May Search start before Login?", "--to", "pm", "--thread", T.report, "--context", "Both change the header."],
    [n, "Please try the search page", "--kind", "action", "--by", "pm", "--thread", T.pm, "--context", "It needs your sign-in."],
    ["0002", "needs the index", "--to", n, "--done-when", `braid:${n}`, "--thread", T.report],
    [n, "Which name for the page?", "--before-start", "--thread", T.index, "--context", "It can't start without one."],
    // No GitHub here: 7 stands for the old PR and 9 for the one opened again.
    ["0002", "Is the index PR good enough for the report?", "--done-when", `pr:${n === "0001" ? 7 : 9}`, "--thread", T.report, "--context", "The report reads the index."],
    // On the strand that is started: a start after this one would close it.
    [`${n}/A`, "May the index use more memory?", "--to", "pm", "--thread", T.index, "--context", "About twice as much."],
  ];
  const recordOf = (file) => { const b = git(p.two, "branch", "-r", "--list", "origin/braid-records", "origin/braid-requests").split("\n")[0].trim(); return JSON.parse(git(p.two, "show", `${b}:${file}`)); };
  const snoozeOf = (name) => recordOf(`snoozes/q-${name.split("-").at(-1)}.json`).events.findLast((e) => e.by === "user").until;
  const holdOf = (b) => { const { words, who, waitsFor, thread } = recordOf(`holds/${b}.json`).events.findLast((e) => e.hold !== null).hold; return { words, who, waitsFor, thread }; };
  const old = asks("0001").map((a) => nameIn(must(p.two, "ask", ...a)));
  must(p.two, "snooze", old[2], "--until", "2d");
  must(p.two, "forward", old[1], "--note", "Yours to say.");
  must(p.two, "eta", old[3], "2h", "the index is half done");
  must(p.two, "hold", "0001", "wait for the index", "--by", "user", "--waits-for", "the index decision", "--thread", T.user);
  braid(p.two, "status", "0001");
  braid(p.two, "check");
  console.log("\n### The steps\n\n#### Notes\n");
  must(p.two, "requests");
  const notes = { requests: old.map((name) => facts(p.two, name)), hold: holdOf("0001"), snoozed: snoozeOf(old[2]) };
  console.log(`hold of 0001: ${JSON.stringify(notes.hold)}\nsnooze of ${old[2]}: ${notes.snoozed}\n\n#### The folder, the ids and the branches\n`);
  const n = folder(p.two);
  must(p.two, "edit", "0002", "--dep", n, "--related", n);
  must(p.two, "check");
  commit(p.two, `docs(braids): 0001 is now ${n}`);
  git(p.two, "branch", "-m", "braid/0001-search", `braid/${n}-search`);
  git(p.two, "push", "-q", "-u", "origin", `braid/${n}-search`);
  git(p.two, "push", "-q", "origin", "--delete", "braid/0001-search");

  git(p.two, "branch", "-m", "braid/0001/A-index", `braid/${n}/A-index`);
  git(p.two, "switch", "-q", `braid/${n}/A-index`);
  const merge = run(p.two, "git", ["merge", "--no-edit", `braid/${n}-search`], [0, 1]);
  console.log(clean(`$ git merge braid/${n}-search\n${merge.stdout}${merge.stderr}[exit ${merge.status}]\n$ git status --short\n${run(p.two, "git", ["status", "--short"]).stdout}`));
  if (merge.status !== 1 || !merge.stdout.includes("CONFLICT (file location)")) throw new Error("the merge didn't stop");
  if (existsSync(join(p.two, "braids/0001-search"))) throw new Error("the old folder is still there");
  git(p.two, "add", "braids");
  git(p.two, "commit", "-q", "--no-edit");
  for (const f of ["brief.md", "report.md", "run/measure.txt"]) if (!existsSync(join(p.two, `braids/${n}-search/A-index`, f))) throw new Error(`lost ${f}`);
  if (!readdirSync(join(p.two, `braids/${n}-search/A-index`)).some((f) => f.startsWith("log-"))) throw new Error("lost the log");
  if (!readFileSync(join(p.two, `braids/${n}-search/A-index/brief.md`), "utf8").includes(`'${n}/A'`)) throw new Error("the strand's id wasn't changed");
  must(p.two, "check");
  git(p.two, "push", "-q", "-u", "origin", `braid/${n}/A-index`);
  git(p.two, "push", "-q", "origin", "--delete", "braid/0001/A-index");

  console.log("\n#### A braid on another branch: --dep is refused until the new folder is there\n");
  git(p.two, "switch", "-q", "braid/0003-export");
  if (braid(p.two, "edit", "0003", "--dep", n).status === 0) throw new Error("--dep wasn't refused");
  git(p.two, "merge", "-q", "--no-edit", `braid/${n}-search`);
  must(p.two, "edit", "0003", "--dep", n);
  must(p.two, "check");
  commit(p.two, `docs(braids): 0003 depends on ${n}`);
  git(p.two, "switch", "-q", `braid/${n}-search`);

  console.log("\n#### The status, the requests and the hold\n");
  must(p.two, "start", `${n}/A`, "--no-worktree");
  braid(p.two, "edit", `${n}/B`, "--status", "Done");
  git(p.one, "fetch", "-q", "--prune");
  must(p.one, "edit", "0001/A", "--status", "Planned");
  const again = asks(n).map((a, i) => {
    const before = notes.requests[i];
    const name = nameIn(must(p.two, "ask", ...a));
    if (i === 1) must(p.two, "forward", name, "--note", "Yours to say.");
    if (i === 2) must(p.two, "snooze", name, "--until", notes.snoozed);
    if (i === 3) must(p.two, "eta", name, /; eta (\S+?)(;|$)/m.exec(before)[1], "the index is half done");
    must(p.two, "withdraw", old[i], "--why", `now ${name} on ${a[0]}`);
    const want = before.replaceAll("0001/A", `${n}/A`).replaceAll("braid 0001", `braid ${n}`).replaceAll("braid:0001", `braid:${n}`).replaceAll("pr:7", "pr:9").replace("<name>  0001 ", `<name>  ${n} `);
    // The first line also says what it blocks, which follows from the item; the rest is what was asked.
    const rest = (s) => [s.split("\n")[0].split(/ {2,}/).slice(0, 4).join("  "), ...s.split("\n").slice(1)].join("\n");
    const got = facts(p.two, name);
    if (rest(got) !== rest(want)) throw new Error(`not the same request:\n${rest(want)}\n--- now\n${rest(got)}`);
    return name;
  });
  if (snoozeOf(again[2]) !== notes.snoozed) throw new Error("the snooze isn't the same");
  must(p.two, "hold", n, notes.hold.words, "--by", notes.hold.who, "--waits-for", notes.hold.waitsFor, "--thread", notes.hold.thread);
  must(p.two, "release", "0001");
  console.log("\n### Afterwards\n");
  for (const root of [p.one, p.two]) { git(root, "fetch", "-q", "--prune"); must(root, "check"); must(root, "requests"); must(root, "list", "--open"); must(root, "status", "0001"); must(root, "status", n); }
  console.log(`hold of 0001: ${JSON.stringify(notes.hold)}\nhold of ${n}: ${JSON.stringify(holdOf(n))}`);
  if (JSON.stringify(notes.hold) !== JSON.stringify(holdOf(n)) || notes.hold.who !== "user" || notes.hold.waitsFor !== "the index decision") throw new Error("the hold isn't the same");
  must(p.two, "requests", "--closed");
  const open = braid(p.one, "requests").stdout.split("\n");
  const on = (name) => open.find((l) => l.startsWith(name))?.split(/ {2,}/)[1];
  if (on(login) !== "0001" || again.some((name, i) => on(name) !== asks(n)[i][0]) || old.some((name) => on(name) !== undefined)) throw new Error("a request shows under the wrong braid");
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
  const to = folder(m.one);
  must(m.one, "check");
  commit(m.one, `docs(braids): 0001 is now ${to}`);
  console.log("\n### Why the status comes before the requests: a start closes the item's questions to the PM\n");
  appendFileSync(join(m.one, `braids/${to}-search/brief.md`), `\nPM-run (thread ${T.pm}).\n`);
  commit(m.one, "docs(braids): a PM runs it");
  git(m.one, "branch", "-m", `braid/${to}-search`);
  git(m.one, "push", "-qu", "origin", `braid/${to}-search`);
  const lost = nameIn(must(m.one, "ask", `${to}/A`, "May the index use more memory?", "--to", "pm", "--thread", T.index, "--context", "About twice as much."));
  braid(m.one, "start", `${to}/A`, "--no-worktree", "--force");
  if (!/answered/.test(must(m.one, "requests", lost).stdout.split("\n")[0])) throw new Error("the start left the question open");
  console.log("\nall steps passed");
} finally {
  rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}
