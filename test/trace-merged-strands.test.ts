import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { git, load } from "./support/start-fixtures.ts";

// Merged strands and flow of every project (0201/C): two repositories with the same braid and strand numbers never mix, the item
// records of every listed project are read from any checkout, and a project that can't be read or a cut list is said.
type Out = { stdout: string; stderr: string; code: number };
type Gh = (root: string, args: readonly string[]) => { status: number; stdout: string; stderr: string };
const { statsCommand } = (await load("../../dist/commands/stats.js")) as { statsCommand: (args: string[], deps: object) => Out };
const { loadItemFacts } = (await load("../../dist/commands/stats-metrics.js")) as { loadItemFacts: (cwd: string, gh: Gh, home: string) => any };
const { metricsView, metricsDrill, metricsControl } = (await load("../../dist/board/metrics.js")) as {
  metricsControl: (baseline: string | null, home: string, now: Date, facts: object) => any;
  metricsView: (programme: string | null, days: number, home: string, now: Date, options: object) => any;
  metricsDrill: (programme: string | null, days: number, group: string | null, provider: string | null, home: string, now: Date) => any;
};
const { openTrace } = (await load("../../dist/trace/db.js")) as { openTrace: (path: string) => DatabaseSync };

const scratch = mkdtempSync(join(tmpdir(), "braid-merged-strands-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
const NOW = new Date("2026-12-10T12:00:00.000Z");
const AT = Date.parse("2026-12-09T09:00:00.000Z");
let n = 0;

/** A repository called `name` (no origin, so that is its name in the trace) with braid 0001 (strand A) and a plan naming it. */
function project(name: string, programme: string): string {
  const root = join(scratch, `r${++n}`, name);
  const put = (path: string, text: string) => {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const brief = (id: string, label: string) => `---\nid: '${id}'\ntitle: "T"\nstatus: In Progress\nlabels: [${label}]\ndependencies: []\n---\n\n## Goal\n\nx\n`;
  mkdirSync(root, { recursive: true });
  git(root, "init", "-q", "-b", "main");
  git(root, "config", "user.name", "braid test");
  git(root, "config", "user.email", "test@example.invalid");
  git(root, "config", "commit.gpgsign", "false");
  put("BRAID.md", "---\nmain: main\nci: none\n---\n");
  put("braids/0001-alpha/brief.md", brief("0001", '"kind:goal"'));
  put("braids/0001-alpha/A-first/brief.md", brief("0001/A", '"tier:S"'));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "switch", "-q", "-c", `pm/${programme}`);
  put(`pm/${programme}.md`, ["---", `programme: ${programme}`, `title: ${programme}`, "goal: G", `thread: pm-${programme}`, "state: running", "rows:", "  - P1 | 0001 | Row | running", "---", ""].join("\n"));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "plan");
  git(root, "switch", "-q", "main");
  return root;
}

const pr = (branch: string, merged: string | null = "2026-12-09T10:00:00Z") => ({ number: 1, headRefName: branch, createdAt: "2026-12-09T08:00:00Z", mergedAt: merged });
const answer = (rows: object[]) => ({ status: 0, stdout: JSON.stringify(rows), stderr: "" });
const gh: Gh = () => answer([pr("braid/0001/A-first")]);

/** A home listing the projects, with a worker on 0001/A of each (1000 and 5000 units), a coordinator of the braid and a reviewer of `web`'s. */
function place(projects: Record<string, string>, more: readonly [id: string, project: string, braid: string, strand: string | null, role: string, programme: string, tokens: number][] = []) {
  const home = join(scratch, `h${++n}`, ".braid");
  mkdirSync(home, { recursive: true });
  const path = join(home, "trace.sqlite");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path, keepDays: 180, since: "2026-12-01T00:00:00.000Z" }));
  writeFileSync(join(home, "projects.json"), JSON.stringify({ version: 1, projects: Object.entries(projects).map(([name, p]) => ({ name, path: p })) }));
  const db = openTrace(path);
  const thread = db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, provider, title, tied, first_seen, last_seen) VALUES (?, ?, ?, '0001', ?, ?, 'claude', ?, 'launch', 1, 1)");
  const call = db.prepare("INSERT INTO calls (id, source, granularity, session, thread, project, model, at, input, cache_read, output, context) VALUES (?, 'claude', 'call', ?, ?, ?, 'claude-sonnet-5-5', ?, ?, 0, 0, 0)");
  const add = (id: string, project: string, strand: string | null, role: string, tokens: number) => {
    thread.run(id, project, project === "web" ? "prog-w" : "prog-a", strand, role, id);
    call.run(`c-${id}`, `s-${id}`, id, project, AT, tokens);
  };
  add("w-web", "web", "A", "worker", 1000);
  add("w-api", "api", "A", "worker", 5000);
  add("c-web", "web", null, "coordinator", 100);
  add("r-web", "web", "A", "reviewer", 10);
  add("r2-web", "web", "A", "reviewer", 10);
  const other = db.prepare("INSERT INTO threads (thread, project, programme, braid, strand, role, provider, title, tied, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, 'claude', ?, 'launch', 1, 1)");
  for (const [id, project, braid, strand, role, programme, tokens] of more) {
    other.run(id, project, programme, braid, strand, role, id);
    call.run(`c-${id}`, `s-${id}`, id, project, AT, tokens);
  }
  db.close();
  const deps = { home, now: NOW, cwd: scratch, gh };
  const metric = (args: string[], more: object = {}) => JSON.parse(statsCommand([...args, "--since", "7d", "--json"], { ...deps, ...more }).stdout);
  return { home, deps, metric };
}

const both = () => {
  const web = project("web", "prog-w");
  const api = project("api", "prog-a");
  return { web, api, ...place({ web, api }) };
};

const rowOf = (rows: any[], key: string, project?: string) => rows.find((r) => r.key === key && r.project === project);

test("two projects with the same braid and strand numbers keep separate figures: per strand, By braid, the opened row and braid stats", () => {
  const p = both();
  const cost = p.metric(["--metric", "cost-per-strand"]);
  assert.deepEqual(cost.rows[0].values, { strands: 2, effective: 6020, mean: 3010, median: 3010 }, "web 1020, api 5000");
  assert.equal(p.metric(["--metric", "cost-per-strand", "--programme", "prog-w"]).rows[0].values.effective, 1020);
  assert.equal(p.metric(["--metric", "cost-per-strand", "--project", "api"]).rows[0].values.effective, 5000);

  const stats = p.metric(["--by", "strand"]);
  assert.equal(rowOf(stats.rows, "0001/A", "web").effective, 1020);
  assert.equal(rowOf(stats.rows, "0001/A", "api").effective, 5000);
  assert.equal(rowOf(stats.rows, "0001/A", "web").label, "web 0001/A");
  assert.match(statsCommand(["--by", "braid", "--since", "7d"], p.deps).stdout, /web 0001 /);
  const rounds = p.metric(["--metric", "fix-rounds", "--by", "braid"]);
  assert.deepEqual(rounds.rows.map((r: any) => [r.label, r.project, r.values.rounds]), [["web 0001", "web", 1]]);

  const facts = loadItemFacts(p.web, gh, p.home);
  const view = metricsView("all", 7, p.home, NOW, { facts: { items: facts.facts, itemsNote: "", notes: facts.notes } });
  assert.deepEqual(view.braids.map((b: any) => [b.key, b.effective, b.merged, b.perStrand, b.fixRounds]), [["api 0001", 5000, 1, 5000, null], ["web 0001", 1120, 1, 1120, 1]]);
  const open = metricsDrill("all", 7, "web 0001", null, p.home, NOW);
  assert.deepEqual(open.strands.map((s: any) => [s.key, s.effective]), [["0001/A", 1020], ["0001 (braid level)", 100]]);
  assert.equal(view.tiles.find((t: any) => t.id === "strand").value, "3.0k");
  assert.match(view.tiles.find((t: any) => t.id === "strand").detail, /without coordinator and PM/);
});

test("with one project in the range, rows are named as before and --json carries the project", () => {
  const p = both();
  const rows = p.metric(["--by", "braid", "--project", "web"]).rows;
  assert.deepEqual(rows.map((r: any) => [r.key, r.label, r.project]), [["0001", undefined, "web"]]);
});

test("the same command gives the same strands from two checkouts, one of them a worktree, one not listed", () => {
  const p = both();
  const worktree = join(scratch, `wt${++n}`);
  git(p.web, "worktree", "add", "-q", "-b", "side", worktree);
  const strands = (cwd: string) => loadItemFacts(cwd, gh, p.home).facts.map((f: any) => `${f.project} ${f.id} ${f.programme} ${f.tier}`).sort();
  const wanted = ["api 0001/A prog-a S", "web 0001/A prog-w S"];
  assert.deepEqual(strands(p.web), wanted);
  assert.deepEqual(strands(p.api), wanted);
  assert.deepEqual(strands(worktree), wanted);
  assert.deepEqual(strands(scratch), wanted);
  const listed = place({ web: p.web });
  assert.deepEqual(loadItemFacts(p.api, gh, listed.home).facts.map((f: any) => f.project).sort(), ["api", "web"], "the checkout the command runs in counts when it isn't listed");
});

test("flow times under a programme count only its items", () => {
  const p = both();
  const merged = (args: string[]) => p.metric(["--metric", "flow", ...args]).rows.find((r: any) => r.key === "PR to merge").values.n;
  assert.equal(merged([]), 2);
  assert.equal(merged(["--programme", "prog-w"]), 1);
  assert.equal(merged(["--project", "api"]), 1);
});

test("a project that can't be read is named and the others still count", () => {
  const p = both();
  const failing: Gh = (root, args) => (root === p.api ? { status: 1, stdout: "", stderr: "no such remote" } : gh(root, args));
  const facts = loadItemFacts(p.web, failing, p.home);
  assert.deepEqual(facts.facts.map((f: any) => f.project), ["web"]);
  assert.deepEqual(facts.notes, ["no strands from api: its pull requests can't be read from GitHub (`gh pr list` there says why)"]);
  assert.match(statsCommand(["--metric", "cost-per-strand", "--since", "7d"], { ...p.deps, gh: failing }).stdout, /no strands from api: /);
  assert.match(statsCommand(["--metric", "flow", "--since", "7d"], { ...p.deps, gh: failing }).stdout, /no strands from api: /);
  const view = metricsView("all", 7, p.home, NOW, { facts: { items: facts.facts, itemsNote: "", notes: facts.notes } });
  assert.deepEqual(view.itemNotes, facts.notes);
  const gone = place({ web: p.web, api: join(scratch, "nowhere") });
  assert.match(loadItemFacts(p.web, gh, gone.home).notes[0], /^no strands from api: its folder doesn't exist$/);
  assert.match(loadItemFacts(p.web, () => ({ status: 1, stdout: "", stderr: "down" }), p.home).unavailable, /^no data: .*pull requests can't be read/);
});

test("no local path reaches the notes, and a plan that can't be parsed is named", () => {
  const p = both();
  const local: Gh = (root) => ({ status: 1, stdout: "", stderr: `fatal: ${root}: not a repository` });
  const clean = (value: unknown) => assert.ok(!JSON.stringify(value).includes("braid-merged-strands-"), `a local path in ${JSON.stringify(value)}`);
  clean(loadItemFacts(p.web, local, p.home));
  writeFileSync(join(p.web, "braids", "0001-alpha", "brief.md"), "no front matter\n");
  clean(loadItemFacts(p.web, gh, p.home));
  git(p.web, "checkout", "-q", "--", ".");
  git(p.web, "switch", "-q", "-c", "pm/broken");
  mkdirSync(join(p.web, "pm"), { recursive: true });
  writeFileSync(join(p.web, "pm", "broken.md"), "not a plan\n");
  git(p.web, "add", "-A");
  git(p.web, "commit", "-q", "-m", "broken plan");
  git(p.web, "switch", "-q", "main");
  assert.deepEqual(loadItemFacts(p.web, gh, p.home).notes, ["a plan of web can't be parsed: a braid only it names takes its programme from its calls"]);
  writeFileSync(join(p.home, "projects.json"), "{");
  const notes = loadItemFacts(p.web, gh, p.home).notes;
  assert.equal(notes[0], "braid's project list can't be read, so only this checkout is counted (`braid projects` says why)");
  clean(notes);
});

test("a goal's own pull request is no strand, and a merged strand without a brief counts, untiered", () => {
  const web = project("web", "prog-w");
  for (const number of ["0005", "0006"]) {
    mkdirSync(join(web, "braids", `${number}-x`), { recursive: true });
    writeFileSync(join(web, "braids", `${number}-x`, "brief.md"), `---\nid: '${number}'\ntitle: "T"\nstatus: In Progress\nlabels: ["tier:L"]\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  }
  const prs: Gh = () => answer([pr("braid/0005-goal"), pr("braid/0005/A-unbriefed"), pr("braid/0006-story")]);
  const facts = loadItemFacts(web, prs, place({ web }).home).facts;
  assert.deepEqual(facts.map((f: any) => [f.id, f.tier]).sort(), [["0005/A", null], ["0006", "L"]]);
});

test("a braid no plan names takes the one programme its own calls carry in its own project; a plan always wins", () => {
  const web = project("web", "prog-w");
  const api = project("api", "prog-a");
  const p = place({ web, api }, [
    ["w3", "web", "0003", "A", "worker", "prog-x", 100],
    ["r3", "web", "0003", "A", "reviewer", "prog-x", 1],
    ["s3", "web", "0003", "A", "reviewer", "prog-x", 1],
    ["w4", "web", "0004", "A", "worker", "prog-x", 200],
    ["r4", "web", "0004", "A", "reviewer", "prog-y", 1],
    ["s4", "web", "0004", "A", "reviewer", "prog-y", 1],
    // The same number as web's 0003, in another programme.
    ["api3", "api", "0003", "A", "worker", "prog-y", 300],
    // web's 0001 is in prog-w by its plan, whatever a call of it carries.
    ["r1x", "web", "0001", "A", "reviewer", "prog-x", 1],
  ]);
  const prs: Gh = (root) => answer([pr("braid/0001/A-first"), pr("braid/0003/A-x"), ...(root === web ? [pr("braid/0004/A-x")] : [])]);
  const under = (programme: string) => {
    const metric = (name: string, extra: string[] = []) => p.metric(["--metric", name, "--programme", programme, ...extra], { gh: prs });
    const cost = metric("cost-per-strand").rows[0]?.values ?? { strands: 0, effective: 0 };
    const rounds = metric("fix-rounds", ["--by", "braid"]).rows.map((r: any) => [r.key, r.values.rounds]);
    const flow = metric("flow").rows.find((r: any) => r.key === "PR to merge").values.n;
    return { strands: cost.strands, effective: cost.effective, rounds, flow };
  };
  assert.deepEqual(under("prog-x"), { strands: 1, effective: 102, rounds: [["0003", 1]], flow: 1 }, "0003 of web only: 0004 carries two programmes, 0001 is prog-w's");
  assert.deepEqual(under("prog-y"), { strands: 1, effective: 300, rounds: [], flow: 1 }, "api's 0003 only");
  assert.deepEqual(under("prog-w"), { strands: 1, effective: 1021, rounds: [["0001", 2]], flow: 1 }, "every call of the planned strand, its other programme's too");
  const facts = loadItemFacts(web, prs, p.home);
  const view = metricsView("prog-x", 7, p.home, NOW, { facts: { items: facts.facts, itemsNote: "", notes: facts.notes } });
  assert.deepEqual(view.braids.map((b: any) => [b.key, b.merged, b.fixRounds]).sort(), [["0001", 0, null], ["0003", 1, 1], ["0004", 0, null]]);
});

test("the Control view says while the item records are still being read", () => {
  const p = both();
  const view = (pending: boolean) => metricsControl(null, p.home, NOW, { items: null, itemsNote: "no data: reading", pending }).itemsPending;
  assert.equal(view(true), true);
  assert.equal(view(false), false);
});

test("a list of pull requests cut at its limit is said", () => {
  const p = both();
  const long: Gh = (root) => answer(root === p.web ? Array.from({ length: 1000 }, (_, i) => pr(`braid/0001/A-first`, i === 0 ? "2026-12-09T10:00:00Z" : null)) : [pr("braid/0001/A-first")]);
  const facts = loadItemFacts(p.web, long, p.home);
  assert.equal(facts.facts.length, 2);
  assert.deepEqual(facts.notes, ["GitHub listed only 1000 pull requests of web: older ones may be missing"]);
});

test("the page asks the calls which programme a braid no plan names is in once per view, never scanning them, and not at all when every braid is planned", () => {
  const web = project("web", "prog-w");
  const p = place({ web }, [
    ["w3", "web", "0003", "A", "worker", "prog-w", 100],
    ["r3", "web", "0003", "A", "reviewer", "prog-w", 1],
  ]);
  const facts = (prs: object[]) => {
    const loaded = loadItemFacts(web, () => answer(prs as object[]), p.home);
    return { items: loaded.facts, itemsNote: "", notes: loaded.notes };
  };
  const planned = facts([pr("braid/0001/A-first")]);
  const unplanned = facts([pr("braid/0001/A-first"), pr("braid/0003/A-x")]);
  const prepare = DatabaseSync.prototype.prepare;
  const asked: string[] = [];
  const plans: string[] = [];
  DatabaseSync.prototype.prepare = function (sql: string) {
    if (sql.includes("DISTINCT t.braid, t.strand, t.programme")) {
      asked.push(sql);
      const params = Array((sql.match(/\?/g) ?? []).length).fill("0003");
      plans.push(...(prepare.call(this, `EXPLAIN QUERY PLAN ${sql}`).all(...params) as unknown as { detail: string }[]).map((r) => r.detail));
    }
    return prepare.call(this, sql);
  };
  try {
    const lookups = (items: object, compare: boolean) => {
      asked.length = 0;
      const view = metricsView("prog-w", 7, p.home, NOW, { facts: items, compare });
      return { lookups: asked.length, merged: view.braids.map((b: any) => [b.key, b.merged, b.fixRounds]).sort() };
    };
    const both = [["0001", 1, 1], ["0003", 1, 0]];
    assert.deepEqual(lookups(unplanned, false), { lookups: 1, merged: both });
    assert.deepEqual(lookups(unplanned, true), { lookups: 1, merged: both });
    assert.equal(lookups(planned, true).lookups, 0, "every braid of the range is in a plan");
  } finally {
    DatabaseSync.prototype.prepare = prepare;
  }
  assert.ok(plans.some((d) => /calls_thread/.test(d)) && !plans.some((d) => /SCAN c\b/.test(d)), plans.join("; "));
});
