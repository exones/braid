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
const { metricsView, metricsDrill } = (await load("../../dist/board/metrics.js")) as {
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
function place(projects: Record<string, string>) {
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
  assert.deepEqual(facts.notes, ["no strands from api: can't read the PRs from GitHub: no such remote"]);
  assert.match(statsCommand(["--metric", "cost-per-strand", "--since", "7d"], { ...p.deps, gh: failing }).stdout, /no strands from api: /);
  assert.match(statsCommand(["--metric", "flow", "--since", "7d"], { ...p.deps, gh: failing }).stdout, /no strands from api: /);
  const view = metricsView("all", 7, p.home, NOW, { facts: { items: facts.facts, itemsNote: "", notes: facts.notes } });
  assert.deepEqual(view.itemNotes, facts.notes);
  const gone = place({ web: p.web, api: join(scratch, "nowhere") });
  assert.match(loadItemFacts(p.web, gh, gone.home).notes[0], /^no strands from api: its folder doesn't exist$/);
  assert.match(loadItemFacts(p.web, () => ({ status: 1, stdout: "", stderr: "down" }), p.home).unavailable, /^no data: .*down/);
});

test("a list of pull requests cut at its limit is said", () => {
  const p = both();
  const long: Gh = (root) => answer(root === p.web ? Array.from({ length: 1000 }, (_, i) => pr(`braid/0001/A-first`, i === 0 ? "2026-12-09T10:00:00Z" : null)) : [pr("braid/0001/A-first")]);
  const facts = loadItemFacts(p.web, long, p.home);
  assert.equal(facts.facts.length, 2);
  assert.deepEqual(facts.notes, ["GitHub listed only 1000 pull requests of web: older ones may be missing"]);
});
