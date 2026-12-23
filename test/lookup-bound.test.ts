import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { acceptCommand, git, load, resetGithubMemory, scratch, statusCommand, world } from "./support/done-fixtures.ts";
import { cleanCommand as cleanWith, repo, src as cleanSrc, startCommand } from "./support/start-fixtures.ts";

// 0097/L: what queue, release, hold, clean, launch and accept ask GitHub doesn't grow with the accepted items whose PRs
// have left the list; lookups past a few are batched and report progress; accept repeats a timed-out read once.

/* eslint-disable @typescript-eslint/no-explicit-any */
const Q: any = await load("../../dist/commands/queue.js");
const Switch: any = await load("../../dist/board/switch.js");
const Pauses: any = await load("../../dist/commands/pauses.js");
const Clean: any = await load("../../dist/commands/clean.js");
const Launch: any = await load("../../dist/commands/launch.js");
const Accepted: any = await load("../../dist/board/accepted-prs.js");
const Start: any = await load("../../dist/commands/start.js");
const Edit: any = await load("../../dist/commands/edit.js");
const Life: any = await load("../../dist/braids/lifecycle.js");
const Reviews: any = await load("../../dist/braids/reviews.js");
const Refs: any = await load("../../dist/commands/pr-ref.js");
const Braids: any = await load("../../dist/commands/braids.js");

const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const LINK = "https://github.com/o/r/pull/5";
const caches = fileURLToPath(new URL("./fixtures/limits", import.meta.url));

type Result = { status: number | null; stdout: string; stderr: string; error?: Error };
type Gh = (root: string, args: readonly string[]) => Result;

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string, dep = ""): string => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: [${dep}]\n---\n\n## Goal\n\nx\n`;

/** One commit on `braid-requests` with an `accepted` event for each item, made by one `git fast-import`, and pushed. */
function record(root: string, items: readonly (readonly [string, number])[]): void {
  const files = items.map(([id, pr]) => {
    const text = `${JSON.stringify({ id, events: [{ kind: "accepted", at: "2026-11-28T10:00:00Z", head: "a".repeat(40), review: `https://github.com/o/r/pull/${pr}`, thread: "t" }] })}\n`;
    return `M 100644 inline lifecycle/${id.replace("/", "-")}.json\ndata ${Buffer.byteLength(text)}\n${text}`;
  });
  const input = `commit refs/heads/braid-requests\ncommitter t <t@example.com> 1700000000 +0000\ndata 3\nold\n${files.join("")}\n`;
  const r = spawnSync("git", ["fast-import", "--quiet"], { cwd: root, input, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  git(root, "push", "-q", "origin", "braid-requests");
}

/** The batch's answer: every PR asked about is open, so none counts as merged and none stays unknown. */
function batch(args: readonly string[]): Result {
  const query = args.at(-1) ?? "";
  const answers = [...query.matchAll(/(a\d+):(pullRequests?)\(/g)].map(([, alias, field]) => [alias, field === "pullRequests" ? { nodes: [] } : { number: 1, url: "u/1", state: "OPEN", headRefName: "feature/x" }]);
  return { status: 0, stdout: JSON.stringify({ data: { repository: Object.fromEntries(answers) } }), stderr: "" };
}

/**
 * The fixture world with a programme (0010 runs, 0012 is in its line, 0015 is Planned), `outside` accepted items of braids
 * that no command here is about, and twelve of braid 0010, more than one `gh` call each.
 */
function project(outside: number, table: { extra?: readonly (readonly [string, number])[] } | null = null, ofTen = 12) {
  const w = world();
  const items: (readonly [string, number])[] = [];
  for (let i = 0; i < outside; i++) {
    items.push([`${1000 + Math.floor(i / 26)}/${String.fromCharCode(65 + (i % 26))}`, 10_000 + i]);
  }
  for (let i = 0; i < ofTen; i++) {
    items.push([`0010/${String.fromCharCode(65 + i)}`, 900 + i]);
  }
  record(w.root, [...items, ...(table?.extra ?? [])]);
  for (const [n, s] of [["0010", "In Progress"], ["0012", "Planned"], ["0015", "Planned"]] as const) {
    put(w.root, `braids/${n}-b/brief.md`, brief(n, s, table !== null && n === "0012" ? "'0003'" : ""));
  }
  // The table's two subjects: 0003, a dependency of 0012 with no row in the plan, and 0016, a started braid with one.
  if (table !== null) {
    put(w.root, "braids/0003-b/brief.md", brief("0003", "In Progress"));
    put(w.root, "braids/0016-b/brief.md", brief("0016", "In Progress"));
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", ["---", "programme: demo", "title: Demo", "goal: G", `thread: ${PM}`, "limit: 2", "state: running", "rows:", "  - P1 | 0010 | T 0010 | running", "  - P2 | 0012 | T 0012 | planned", "  - P3 | 0015 | T 0015 | planned", ...(table === null ? [] : ["  - P4 | 0016 | T 0016 | running"]), "queue:", "  - 0012", "---", "", "# Demo", ""].join("\n"));
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  const calls: string[] = [];
  const gh: Gh = (root, args) => {
    calls.push(`${args[0]} ${args[1]}`);
    return args[1] === "graphql" ? batch(args) : w.opts.gh(root, args);
  };
  const t3 = async (root: string, args: readonly string[]): Promise<Result> => (args[1] === "send" ? { status: 0, stdout: "{}", stderr: "" } : w.opts.t3(root, args));
  return { w, gh, t3, calls };
}

/** The `gh` calls of each command, each as a command of its own starts: nothing remembered. */
async function callsOf(outside: number): Promise<Record<string, string[]>> {
  const { w, gh, t3, calls } = project(outside);
  const root = w.root;
  const out: Record<string, string[]> = {};
  const run = async (name: string, command: () => unknown): Promise<void> => {
    resetGithubMemory();
    Accepted.resetAcceptedPrs();
    calls.length = 0;
    await command();
    out[name] = [...calls];
  };
  const queue = { gh, now: () => NOW, env: {}, limited: () => false };
  const pauses = { gh, t3, now: NOW };
  await run("queue <n>", () => Q.queueCommand(root, ["0015"], queue));
  await run("queue --take", () => Q.queueCommand(root, ["--take", "--programme", "demo"], queue));
  await run("hold --programme", () => Switch.holdProgramme(root, "demo", { words: "usage pause", who: "user", waitsFor: null, thread: "", at: NOW }, { gh }));
  await run("release --programme", () => Switch.releaseProgramme(root, "demo", { gh, now: new Date(NOW.getTime() + 60_000) }));
  await run("hold <n>", () => Pauses.holdCommand(root, ["0010", "not now", "--thread", PM], pauses));
  await run("release <n>", () => Pauses.releaseCommand(root, ["0010"], pauses));
  await run("clean <id>", () => Clean.cleanCommand(root, ["0001"], { gh, t3 }));
  writeFileSync(join(root, "BRAID.md"), ["---", "main: main", "ci: [verify]", "models:", "  reviewer: claude_ok / grok-4.6 / effort=high; skill braid-reviewer", "---", ""].join("\n"));
  await run("launch", () => Launch.launchCommand(root, ["0001/A", "--role", "review", "--pr", "5"], { caches, now: () => new Date("2026-11-21T18:05:00.000Z"), gh, src: { gh, t3 } }));
  await run("accept", () => acceptCommand(root, ["0001/A", "--head", w.headOf("braid/0001/A-first"), "--merge", "--review", LINK, "--thread", "mcp:launch:abcdef0123"], { ...w.opts, gh, t3 }));
  return out;
}

test("the gh calls of a command don't grow with the accepted items outside the PR list", async () => {
  const few = await callsOf(20);
  const many = await callsOf(2000);
  assert.deepEqual(many, few);
  for (const [name, calls] of Object.entries(many)) {
    assert.ok(calls.length <= 20, `${name}: ${calls.length} gh calls`);
  }
  // Braid 0010's twelve go in one query where a command is about it.
  assert.equal(few["queue --take"]?.filter((c) => c === "api graphql").length, 1);
});

const accepted = (n: number): Map<string, { events: object[] }> =>
  new Map(Array.from({ length: n }, (_, i) => [`${String(i + 1).padStart(4, "0")}`, { events: [{ kind: "accepted", at: "2026-11-28T10:00:00Z", head: "a".repeat(40), review: `https://x/pull/${i + 1}`, thread: "t" }] }]));

/** `withAcceptedPrs` in a folder that is no project, with what it wrote to standard error and standard output. */
function lookUp(items: number, run: Gh, options: { bounded?: boolean } = {}): { err: string; out: string } {
  const said = { err: "", out: "" };
  const real = { err: process.stderr.write, out: process.stdout.write };
  process.stderr.write = ((text: string) => ((said.err += text), true)) as typeof process.stderr.write;
  process.stdout.write = ((text: string) => ((said.out += text), true)) as typeof process.stdout.write;
  try {
    Accepted.resetAcceptedPrs();
    Accepted.withAcceptedPrs(join(scratch, "no-project"), { status: { state: "ok" }, prs: new Map() }, accepted(items), run, options);
  } finally {
    process.stderr.write = real.err;
    process.stdout.write = real.out;
  }
  return said;
}

test("a read that only prints stops at the bound and names what it left; a read that decides leaves nothing out", () => {
  let calls = 0;
  const run: Gh = (_root, args) => (calls++, batch(args));
  const said = lookUp(500, run, { bounded: true });
  assert.equal(calls, 4);
  assert.match(said.err, /note: the PRs of 300 items could not be looked up \(/);
  calls = 0;
  assert.doesNotMatch(lookUp(500, run).err, /could not be looked up/);
  assert.equal(calls, 10);
});

test("a command that only prints stays under its limit and names the rest", () => {
  // Braid 0010's twelve and 250 more: 62 past the 4 queries.
  const p = project(0, { extra: strands("0010", 250) });
  let err = "";
  const real = process.stderr.write;
  process.stderr.write = ((text: string) => ((err += text), true)) as typeof process.stderr.write;
  try {
    Accepted.resetAcceptedPrs();
    Braids.listBraids(p.w.root, p.gh);
  } finally {
    process.stderr.write = real;
  }
  assert.equal(p.calls.filter((c) => c === "api graphql").length, 4);
  assert.ok(!p.calls.includes("pr view"));
  assert.match(err, /note: the PRs of 62 items could not be looked up \((?:0010\/[A-Z]+, ){5}…\)/);
});

test("one slow call is named while it runs", () => {
  const script = join(scratch, "slow-lookup.mjs");
  const module = pathToFileURL(fileURLToPath(new URL("../dist/board/accepted-prs.js", import.meta.url))).href;
  // The call never returns: the process ends inside it, so only a line written while it ran can be there.
  writeFileSync(
    script,
    [
      `import { withAcceptedPrs } from ${JSON.stringify(module)};`,
      `const life = new Map([["0001", { events: [{ kind: "accepted", at: "2026-11-28T10:00:00Z", head: "${"a".repeat(40)}", review: "https://x/pull/5", thread: "t" }] }]]);`,
      `const slow = () => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 4000); process.exit(0); };`,
      `withAcceptedPrs(${JSON.stringify(join(scratch, "no-project"))}, { status: { state: "ok" }, prs: new Map() }, life, slow);`,
    ].join("\n"),
  );
  const r = spawnSync(process.execPath, [script], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /reading merged PRs from GitHub: 1 of 1 left\n/);
});

test("a command that runs longer than a few seconds says what it is doing, on standard error only", () => {
  const slow: Gh = () => {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1_100);
    return { status: 1, stdout: "", stderr: "no" };
  };
  const said = lookUp(3, slow);
  assert.match(said.err, /reading merged PRs from GitHub: 1 of 3 left\n/);
  assert.equal(said.out, "");
});

/** `braid accept --merge` of 0001/A where the calls `times` out, `left` times. */
async function acceptWith(timesOut: (args: readonly string[]) => boolean, left: number) {
  const w = world();
  const head = w.headOf("braid/0001/A-first");
  let asked = 0;
  const gh: Gh = (root, args) => {
    if (timesOut(args)) {
      asked++;
      if (left-- > 0) {
        return { status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawnSync gh ETIMEDOUT"), { code: "ETIMEDOUT" }) };
      }
    }
    return w.opts.gh(root, args);
  };
  resetGithubMemory();
  const done = acceptCommand(w.root, ["0001/A", "--head", head, "--merge", "--review", LINK, "--thread", "mcp:launch:abcdef0123"], { ...w.opts, gh });
  done.catch(() => {}); // asserted by the caller
  return { done, asked: () => asked };
}
const view = (args: readonly string[]): boolean => args[1] === "view" && args[2] === "5" && (args.at(-1) ?? "").includes("statusCheckRollup");
const merge = (args: readonly string[]): boolean => args[1] === "merge";

test("accept tries a timed-out PR read once more and goes on", async () => {
  const a = await acceptWith(view, 1);
  await a.done;
  assert.ok(a.asked() >= 2);
});

test("accept refuses when the read times out twice", async () => {
  const a = await acceptWith(view, 2);
  await assert.rejects(a.done, /can't read PR #5/);
  assert.equal(a.asked(), 2);
});

test("a timed-out merge is never repeated", async () => {
  const a = await acceptWith(merge, 1);
  await assert.rejects(a.done, /not merged/);
  assert.equal(a.asked(), 1);
});

// The table: each command's decision over the states of the one PR it turns on, which has left the PR list.
// The subjects' branches don't exist, so every merged state is also one whose branch was deleted.
const STATES = ["merged, kept", "merged, not kept", "open", "closed", "lookup unanswered", "GitHub down"] as const;
type State = (typeof STATES)[number];
/** Only a merged PR that braid can tell of counts; "unknown" never does. */
const done = (state: State): boolean => state.startsWith("merged");
/** GitHub didn't answer: a command that decides from the PR refuses, a hold goes on. */
const silent = (state: State): boolean => state === "lookup unanswered" || state === "GitHub down";
const REFUSED = /GitHub could not be read/;

const pull = (number: number, branch: string, state: State) => ({ number, url: `https://github.com/o/r/pull/${number}`, state: state === "open" ? "OPEN" : state === "closed" ? "CLOSED" : "MERGED", headRefName: branch, mergedAt: done(state) ? "2026-12-01T00:00:00Z" : null });

/** `count` accepted items of `braid` outside the PR list, under two-letter strands. */
const strands = (braid: string, count: number): (readonly [string, number])[] =>
  Array.from({ length: count }, (_, i) => [`${braid}/${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`, 2000 + i] as const);

/** The project with 0003 (PR #700) or 0016 (PR #701) accepted and in `state`; `more` further accepted items of braid 0003. */
function inState(state: State, more = 0, ofTen = 12) {
  const extra: (readonly [string, number])[] = [["0003", 700], ["0016", 701], ...strands("0003", more)];
  const p = project(0, { extra }, ofTen);
  const asked: number[] = [];
  let current = state;
  // As GitHub has them now: `answer` changes what it says.
  const prs = (): Map<number, ReturnType<typeof pull>> => new Map([[700, pull(700, "braid/0003-b", current)], [701, pull(701, "braid/0016-b", current)]]);
  const gh: Gh = (root, args) => {
    const unanswered = current === "lookup unanswered";
    if (current === "GitHub down") {
      return { status: 1, stdout: "", stderr: "connect ECONNREFUSED" };
    }
    if (args[1] === "view" && prs().has(Number(args[2]))) {
      asked.push(Number(args[2]));
      return unanswered ? { status: 1, stdout: "", stderr: "HTTP 502" } : { status: 0, stdout: JSON.stringify(prs().get(Number(args[2]))), stderr: "" };
    }
    if (args[1] === "graphql") {
      const answers = [...(args.at(-1) ?? "").matchAll(/(a\d+):(?:pullRequest\(number:(\d+)\)|pullRequests\()/g)].map(([, alias, number]) => {
        const n = number === undefined ? null : Number(number);
        if (n !== null && prs().has(n)) {
          asked.push(n);
          return [alias, unanswered ? null : prs().get(n)];
        }
        return [alias, n === null ? { nodes: [] } : { number: n, url: "u/1", state: "OPEN", headRefName: "feature/x" }];
      });
      return { status: 0, stdout: JSON.stringify({ data: { repository: Object.fromEntries(answers) } }), stderr: "" };
    }
    return p.gh(root, args);
  };
  if (state === "merged, kept") {
    mkdirSync(join(p.w.root, ".braid"), { recursive: true });
    const kept = (n: number, branch: string) => ({ number: n, url: `https://github.com/o/r/pull/${n}`, state: "merged", checks: "passing", branch, mergedAt: "2026-12-01T00:00:00Z" });
    writeFileSync(join(p.w.root, ".braid", "accepted-prs.json"), JSON.stringify({ 700: kept(700, "braid/0003-b"), 701: kept(701, "braid/0016-b") }));
  }
  resetGithubMemory();
  Accepted.resetAcceptedPrs();
  const answer = (next: State): void => void (current = next);
  return { ...p, gh, asked, answer };
}

/** What a command throws or rejects with; "" when it goes through. */
async function refusal(command: () => unknown): Promise<string> {
  try {
    await command();
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

const queueOpts = (gh: Gh) => ({ gh, now: () => NOW, env: {}, limited: () => false });
const holdInput = { words: "usage pause", who: "user", waitsFor: null, thread: "", at: NOW };

/** What a command did with 0012: "started", "blocked by 0003", or the words of any other refusal. */
const outcome = (said: string): string => (said === "" ? "started" : /blocked by 0003/.test(said) ? "blocked by 0003" : `refused: ${said}`);

/** `queue --take`, `start` and `launch` of 0012, which depends on 0003: what each did with it. */
async function dependencyStarts(state: State, more = 0): Promise<{ take: string; start: string; launch: string }> {
  const taken = inState(state, more);
  let said = { stdout: "", stderr: "" };
  const takeRefused = await refusal(() => (said = Q.queueCommand(taken.w.root, ["--take", "--programme", "demo"], queueOpts(taken.gh))));
  if (state === "merged, kept") {
    assert.ok(!taken.asked.includes(700), "a kept merged PR isn't asked for");
  }
  const started = inState(state, more);
  const startSaid = await refusal(() => Start.startCommand(started.w.root, ["0012", "--no-worktree"], { gh: started.gh, t3: started.t3 }, {}));
  const launched = inState(state, more);
  writeFileSync(join(launched.w.root, "BRAID.md"), ["---", "main: main", "ci: [verify]", "models:", "  worker: claude_ok / grok-4.6 / effort=high; skill braid-worker", "---", ""].join("\n"));
  const launchSaid = await refusal(async () => {
    const r = await Launch.launchCommand(launched.w.root, ["0012", "--role", "worker"], { caches, now: () => new Date("2026-11-21T18:05:00.000Z"), gh: launched.gh, src: { gh: launched.gh, t3: launched.t3 } });
    // A paused provider starts nothing and throws nothing.
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /braid worker for 0012/);
  });
  return { take: outcome(takeRefused !== "" ? takeRefused : said.stdout === "0012\n" ? "" : `${said.stdout}${said.stderr}` || "nothing said"), start: outcome(startSaid), launch: outcome(launchSaid) };
}

for (const state of STATES) {
  test(`table, ${state}: a dependency outside the asked braids lets 0012 start only when it is Done`, async () => {
    if (silent(state)) {
      for (const said of Object.values(await dependencyStarts(state))) {
        assert.match(said, REFUSED);
      }
      return;
    }
    const did = done(state) ? "started" : "blocked by 0003";
    assert.deepEqual(await dependencyStarts(state), { take: did, start: did, launch: did });
  });

  test(`table, ${state}: queue, a programme's hold and release, and edit decide about 0016`, async () => {
    const q = inState(state);
    // A hold, a release and the queue write on `origin`; the local branch is the PM's and stays where it is.
    const tip = (root: string): string => git(root, "rev-parse", "origin/pm/demo").toString();
    let before = tip(q.w.root);
    const queued = await refusal(() => Q.queueCommand(q.w.root, ["0016"], queueOpts(q.gh)));
    assert.match(queued, silent(state) ? REFUSED : done(state) ? /0016 is Done/ : /^$/);
    if (silent(state)) {
      assert.equal(tip(q.w.root), before, "queue changed nothing");
    }
    const h = inState(state);
    before = tip(h.w.root);
    const held: { placed: string[]; unanswered: string[] } = Switch.holdProgramme(h.w.root, "demo", holdInput, { gh: h.gh });
    assert.notEqual(tip(h.w.root), before, "a hold always goes on");
    assert.equal(held.placed.includes("0016"), !done(state), "a started braid not known to be Done goes to the line");
    assert.equal(held.unanswered.includes("0016"), silent(state), "one GitHub didn't answer for is named");
    const r = inState(state);
    if (silent(state)) {
      r.answer("open");
    }
    Switch.holdProgramme(r.w.root, "demo", holdInput, { gh: r.gh });
    r.answer(state);
    before = tip(r.w.root);
    const released = await refusal(() => Switch.releaseProgramme(r.w.root, "demo", { gh: r.gh, first: "0016", now: new Date(NOW.getTime() + 60_000) }));
    assert.match(released, silent(state) ? REFUSED : done(state) ? /0016 can't go first: it is Done/ : /^$/);
    if (silent(state)) {
      assert.equal(tip(r.w.root), before, "release changed nothing");
    }
    const e = inState(state);
    const edited = await refusal(() => Edit.editItem(e.w.root, ["0016", "--status", "Done"], e.gh));
    assert.match(edited, done(state) ? /^$/ : silent(state) ? REFUSED : /no merged PR/);
  });
}

test("table, more lookups than a printing read makes: the oldest dependency a command decides from is still looked up", async () => {
  assert.deepEqual(await dependencyStarts("merged, not kept", 250), { take: "started", start: "started", launch: "started" });
});

/** Strand 0001/A accepted with PR #5, gone from the list, and a recorded reviewer checkout of it. */
for (const state of STATES) {
  test(`table, ${state}: clean <id> removes only what it knows is merged`, async () => {
    const r = repo();
    await startCommand(r.root, ["0001/A", "--force"], cleanSrc(), r.env);
    git(r.root, "merge", "-q", "--no-ff", "-m", "merge braid", "braid/0001-alpha");
    git(r.root, "worktree", "remove", join(r.wt, "proj", "0001-A"));
    const checkout = join(dirname(r.wt), "t3-one");
    git(r.root, "worktree", "add", "-q", "--detach", checkout, "origin/main");
    Reviews.recordReview(r.root, "0001/A", "rev1", undefined, { folder: checkout, branch: null }, "review");
    Life.recordEvent(r.root, "0001/A", { kind: "accepted", at: "2026-11-28T10:00:00Z", head: "a".repeat(40), review: "https://github.com/o/r/pull/5", thread: "t" });
    const pr = pull(5, "braid/0001/A-first", state);
    const gh: Gh = (_root, args) => {
      if (state === "GitHub down" || (state === "lookup unanswered" && args[1] === "view")) {
        return { status: 1, stdout: "", stderr: "HTTP 502" };
      }
      return { status: 0, stdout: JSON.stringify(args[1] === "view" ? pr : []), stderr: "" };
    };
    if (state === "merged, kept") {
      mkdirSync(join(r.root, ".braid"), { recursive: true });
      writeFileSync(join(r.root, ".braid", "accepted-prs.json"), JSON.stringify({ 5: { number: 5, url: pr.url, state: "merged", checks: "passing", branch: pr.headRefName, mergedAt: pr.mergedAt } }));
    }
    resetGithubMemory();
    Accepted.resetAcceptedPrs();
    const t3 = async (_r: string, args: readonly string[]): Promise<Result> => ({ status: 0, stdout: JSON.stringify(args[1] === "list" ? [] : { thread: { status: "completed", worktreePath: checkout, branch: null, pendingRequestCount: 0 } }), stderr: "" });
    let out = "";
    const refused = await refusal(async () => (out = await cleanWith(r.root, ["0001"], { gh, t3, live: () => Promise.resolve({ threads: [] }) }, r.env)));
    if (silent(state)) {
      assert.match(refused, REFUSED);
    } else {
      assert.equal(refused, "");
      assert.equal(/would remove 0001\/A/.test(out), done(state), out);
    }
    rmSync(checkout, { recursive: true, force: true });
  });
}

/** `braid accept --merge` of 0001/A with its PR in each state: it goes through only for one that can be read and isn't closed. */
for (const [state, why] of [["open", null], ["closed", /closed/i], ["GitHub down", /can't read|could not be read/]] as const) {
  test(`table, ${state}: accept`, async () => {
    const p = project(0);
    const pr = p.w.prs.find((x: { number: number }) => x.number === 5) as { state: string };
    pr.state = state === "closed" ? "CLOSED" : "OPEN";
    const gh: Gh = (root, args) => (state === "GitHub down" ? { status: 1, stdout: "", stderr: "HTTP 502" } : p.gh(root, args));
    resetGithubMemory();
    Accepted.resetAcceptedPrs();
    const said = await refusal(() => acceptCommand(p.w.root, ["0001/A", "--head", p.w.headOf("braid/0001/A-first"), "--merge", "--review", LINK, "--thread", "mcp:launch:abcdef0123"], { ...p.w.opts, gh }));
    if (why === null) {
      assert.equal(said, "");
    } else {
      assert.match(said, why);
    }
  });
}

/** `braid accept` of 0001/A whose PR #5 was merged on GitHub and has left the list; only the record's `accepted` event names it. */
for (const state of ["merged, kept", "merged, not kept", "lookup unanswered"] as const) {
  test(`table, ${state}: accept of a PR that has left the list`, async () => {
    const p = project(0);
    const head = p.w.headOf("braid/0001/A-first");
    assert.equal(p.w.opts.gh(p.w.root, ["pr", "merge", "5", "--merge", "--match-head-commit", head]).status, 0);
    p.w.hidden.add(5);
    Life.recordEvent(p.w.root, "0001/A", { kind: "accepted", at: "2026-11-28T10:00:00Z", head: "a".repeat(40), review: LINK, thread: "t" });
    const gh: Gh = (root, args) => (state === "lookup unanswered" && args[1] === "view" ? { status: 1, stdout: "", stderr: "HTTP 502" } : p.gh(root, args));
    if (state === "merged, kept") {
      mkdirSync(join(p.w.root, ".braid"), { recursive: true });
      writeFileSync(join(p.w.root, ".braid", "accepted-prs.json"), JSON.stringify({ 5: { number: 5, url: "u/5", state: "merged", checks: "passing", branch: "braid/0001/A-first" } }));
    }
    resetGithubMemory();
    Accepted.resetAcceptedPrs();
    let out = "";
    const said = await refusal(async () => (out = await acceptCommand(p.w.root, ["0001/A", "--thread", "mcp:launch:abcdef0123"], { ...p.w.opts, gh })));
    if (state === "lookup unanswered") {
      assert.match(said, /GitHub could not be read for 0001\/A \(gh failed: HTTP 502\); nothing changed/);
    } else {
      assert.equal(said, "");
      assert.match(out, /0001\/A accepted at [0-9a-f]{40}; Done from the merge of PR #5\n/);
    }
  });
}

test("a read narrowed to one braid saves no alarms from what it didn't look up", async () => {
  const p = project(0);
  // A strand nobody works on: a read of the whole project starts its stall clock.
  put(p.w.root, "braids/0017-b/brief.md", brief("0017", "In Progress"));
  put(p.w.root, "braids/0017-b/A-s/brief.md", brief("0017/A", "In Progress"));
  const broke = join(p.w.root, ".braid", "broke.json");
  const src = { gh: p.gh, t3: p.t3 };
  for (const command of ["facts", "pr wait"]) {
    rmSync(broke, { force: true });
    await Refs.itemBranch(p.w.root, "0012", command, src);
    assert.ok(!existsSync(broke), `${command} saved alarms`);
  }
  // The control: the clock is there to be saved.
  await statusCommand(p.w.root, ["17"], src);
  assert.match(readFileSync(broke, "utf8"), /0017\/A stalled/);
});

// 0097/M: GitHub's refusal for its rate limit, on each kind of call, names when it resets.
const LIMIT_WORDS = "GraphQL: API rate limit already exceeded for user ID 1.";
const RESETS = /rate limit is used up, it resets at 2026-12-20 11:00Z/;
const refusedCall: Result = { status: 1, stdout: "", stderr: LIMIT_WORDS };
const rate: Result = { status: 0, stdout: JSON.stringify({ resources: { core: { remaining: 5, reset: 1 }, graphql: { remaining: 0, reset: Date.parse("2026-12-20T11:00:00Z") / 1000 } } }), stderr: "" };

/** `gh` over `inner` that refuses the calls `refused` picks. */
const limitedGh = (inner: Gh, refused: (args: readonly string[]) => boolean): Gh => (root, args) => (args[1] === "rate_limit" ? rate : refused(args) ? refusedCall : inner(root, args));

/** A list of 500 rows, so a second one is asked for the open PRs older than them. */
const fullList = Array.from({ length: 500 }, (_, i) => ({ number: 20_000 + i, url: `u/${i}`, state: "MERGED", headRefName: `feature/${i}`, mergedAt: "2026-12-01T00:00:00Z" }));

const REFUSALS = {
  "the list": (inner: Gh) => limitedGh(inner, (args) => args[1] === "list"),
  // Whichever list a command reads second (`open` then `all`, or `all` then `open`): the first answers, and is full.
  "the second list": (inner: Gh) => {
    let lists = 0;
    const whole = (args: readonly string[]): boolean => args[1] === "list" && !args.includes("--head");
    return limitedGh((root, args) => (whole(args) ? { status: 0, stdout: JSON.stringify(fullList), stderr: "" } : inner(root, args)), (args) => whole(args) && ++lists > 1);
  },
  "a single lookup": (inner: Gh) => limitedGh(inner, (args) => args[1] === "view" && (args[2] === "700" || args[2] === "701")),
  "a batch": (inner: Gh) => limitedGh(inner, (args) => args[1] === "graphql"),
} as const;

for (const [call, refuse] of Object.entries(REFUSALS)) {
  test(`${call} refused for the rate limit: accept, queue, release, clean and edit --status Done refuse, change nothing and name the reset`, async () => {
    // More than eight items are asked in a batch: for single lookups the project has no accepted items of braid 0010.
    const more = call === "a batch" ? 12 : 0;
    const ofTen = call === "a single lookup" ? 0 : 12;
    // A hold, a release and the queue write on `origin`; the local branch is the PM's and stays where it is.
    const tip = (root: string): string => git(root, "rev-parse", "origin/pm/demo").toString();
    const q = inState("open", more, ofTen);
    const gh = refuse(q.gh);
    let before = tip(q.w.root);
    // 0012 depends on 0003, which has the further items.
    const subject = call === "a batch" ? "0012" : "0016";
    assert.match(await refusal(() => Q.queueCommand(q.w.root, [subject], queueOpts(gh))), RESETS);
    assert.equal(tip(q.w.root), before);
    const a = inState("open", more, ofTen);
    resetGithubMemory();
    Accepted.resetAcceptedPrs();
    assert.match(await refusal(() => acceptCommand(a.w.root, [subject, "--review", LINK, "--thread", "mcp:launch:abcdef0123"], { ...a.w.opts, gh: refuse(a.gh), t3: a.t3 })), RESETS);
    const c = inState("open", more, ofTen);
    resetGithubMemory();
    Accepted.resetAcceptedPrs();
    assert.match(await refusal(() => Clean.cleanCommand(c.w.root, [subject], { gh: refuse(c.gh), t3: c.t3 })), RESETS);
    const e = inState("open", more, ofTen);
    assert.match(await refusal(() => Edit.editItem(e.w.root, [subject, "--status", "Done"], refuse(e.gh))), RESETS);
    const r = inState("open", more, ofTen);
    Switch.holdProgramme(r.w.root, "demo", holdInput, { gh: r.gh });
    before = tip(r.w.root);
    resetGithubMemory();
    assert.match(await refusal(() => Switch.releaseProgramme(r.w.root, "demo", { gh: refuse(r.gh), first: "0016", now: new Date(NOW.getTime() + 60_000) })), RESETS);
    assert.equal(tip(r.w.root), before);
  });
}

test("a command that only prints says what it couldn't read", () => {
  const p = project(0);
  resetGithubMemory();
  Accepted.resetAcceptedPrs();
  const real = process.stderr.write.bind(process.stderr);
  let err = "";
  process.stderr.write = ((text: string) => ((err += text), true)) as typeof process.stderr.write;
  try {
    Braids.listBraids(p.w.root, REFUSALS["the list"](p.gh));
  } finally {
    process.stderr.write = real;
  }
  assert.match(err, /note: GitHub could not be read \(GitHub's rate limit is used up, it resets at 2026-12-20 11:00Z: .*statuses are as stored/);
});

// 0097/M: a hold is the user's stop. It always goes on, counts a braid GitHub didn't answer for as open and names it.
const Holding: any = await load("../../dist/board/holding.js");
const Holds: any = await load("../../dist/braids/holds.js");
const Plans: any = await load("../../dist/board/plans.js");
const Pr: any = await load("../../dist/board/github.js");

/** `gh` answers no call within the hold's limit. */
const never = (timeouts: number[]) => (_root: string, _args: readonly string[], timeoutMs?: number): Result => {
  timeouts.push(timeoutMs ?? Number.POSITIVE_INFINITY);
  return { status: null, stdout: "", stderr: "", error: Object.assign(new Error("spawnSync gh ETIMEDOUT"), { code: "ETIMEDOUT" }) };
};

type Rig = ReturnType<typeof inState>;
const FAILURES = [...Object.keys(REFUSALS), "no answer in time"] as const;

/** 0016 stored Done while GitHub is to say nothing of it: only an answer may leave it out of a hold. */
function holdRig(failure: (typeof FAILURES)[number]): Rig & { failing: Gh } {
  const q = inState("open", failure === "a batch" ? 12 : 0, failure === "a single lookup" ? 0 : 12);
  put(q.w.root, "braids/0016-b/brief.md", brief("0016", "Done"));
  git(q.w.root, "commit", "-q", "-am", "0016 stamped Done");
  const failing = failure === "no answer in time" ? never([]) : REFUSALS[failure as keyof typeof REFUSALS](q.gh);
  return { ...q, failing };
}

const heldAll = (root: string): boolean => Holds.holdsAt(root, Plans.readPlansSync(root), ["0016"], NOW).has("0016");
const NAMED = /GitHub didn't answer for [^\n]*0016[^\n]*: held as if open/;
const doneCard = { id: "0016", lane: "Done", status: "Done" };
const boardOf = (holdAll: object = { open: [], braids: [], under: [] }, done: readonly object[] = [doneCard]) => async () => ({ braids: done, programmes: [], holdAll });
// Hold all asks only about the braids the board shows Done. 0003 has the further accepted items, so with it they go in a batch.
const allDone = [doneCard, { id: "0003", lane: "Done", status: "Done" }];

/** Each path that reads GitHub for a hold: what it replied, as words. */
const HOLDS = {
  "hold --programme": async (p: Rig, gh: Gh) => (await Pauses.holdCommand(p.w.root, ["--programme", "demo", "stop"], { gh, t3: p.t3, now: NOW })) as string,
  "hold --all": async (p: Rig, gh: Gh) => (await Pauses.holdCommand(p.w.root, ["--all", "stop"], { gh, t3: p.t3, now: NOW })) as string,
  "the board's Hold": async (p: Rig, gh: Gh) => ((await Holding.holdAction(p.w.root, () => NOW, gh)({ braid: "0016", words: "stop" }, boardOf())) as { text?: string }).text ?? "",
  "the board's programme Hold": async (p: Rig, gh: Gh) => ((await Holding.holdAction(p.w.root, () => NOW, gh)({ programme: "demo", words: "stop" }, boardOf())) as { text?: string }).text ?? "",
  "the board's Hold all": async (p: Rig, gh: Gh) => ((await Holding.holdAction(p.w.root, () => NOW, gh)({ all: true, words: "stop" }, boardOf(undefined, allDone))) as { text?: string }).text ?? "",
} as const;

for (const [path, hold] of Object.entries(HOLDS)) {
  for (const failure of FAILURES) {
    // One braid's read asks about one item, never in a batch.
    if (path === "the board's Hold" && failure === "a batch") {
      continue;
    }
    test(`${path} with ${failure} refused goes on, holds the braid and names it`, async () => {
      const p = holdRig(failure);
      const said = await hold(p, p.failing);
      assert.match(said, NAMED);
      assert.ok(heldAll(p.w.root), "0016 is held");
    });
  }
}

test("hold <n> asks GitHub nothing", async () => {
  const p = holdRig("the list");
  const gh: Gh = () => assert.fail("asked GitHub");
  await Pauses.holdCommand(p.w.root, ["0016", "stop", "--thread", PM], { gh, t3: p.t3, now: NOW });
  assert.ok(heldAll(p.w.root));
});

test("a hold waits a few seconds for a gh that never answers, all its calls together", async () => {
  const p = holdRig("no answer in time");
  const timeouts: number[] = [];
  const slow = (_root: string, args: readonly string[], timeoutMs?: number): Result => {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, timeoutMs ?? 60_000);
    return never(timeouts)(_root, args, timeoutMs);
  };
  const from = Date.now();
  const said = (await Pauses.holdCommand(p.w.root, ["--programme", "demo", "stop"], { gh: slow, t3: p.t3, now: NOW })) as string;
  assert.match(said, NAMED);
  assert.deepEqual(timeouts.length, 1, "nothing more is asked once the limit is used");
  assert.ok((timeouts[0] as number) <= Braids.HOLD_LIMIT_MS);
  assert.ok(Date.now() - from < 20_000);
});

const DONE = /0016 is done: its hold is cleared, nothing to start/;
const opts = (p: Rig) => ({ gh: p.gh, t3: p.t3, now: NOW });
const go = async (p: Rig, body: object): Promise<string> => ((await Holding.goAction(p.w.root, p.t3, () => undefined, () => new Date(NOW.getTime() + 60_000), p.gh)(body, async () => ({ braids: [], programmes: [] }))) as { text?: string }).text ?? "";

const RELEASES = {
  "release <n>": { hold: ["0016", "stop", "--thread", PM], release: (p: Rig) => Pauses.releaseCommand(p.w.root, ["0016"], opts(p)) },
  "release <n> --only": { hold: ["--programme", "demo", "stop"], release: (p: Rig) => Pauses.releaseCommand(p.w.root, ["0016", "--only"], opts(p)) },
  "release --programme": { hold: ["--programme", "demo", "stop"], release: (p: Rig) => Pauses.releaseCommand(p.w.root, ["--programme", "demo"], opts(p)) },
  "release --all": { hold: ["--all", "stop"], release: (p: Rig) => Pauses.releaseCommand(p.w.root, ["--all"], opts(p)) },
  "the board's Go": { hold: ["0016", "stop", "--thread", PM], release: (p: Rig) => go(p, { braid: "0016" }) },
  "the board's Go of one braid under its programme": { hold: ["--programme", "demo", "stop"], release: (p: Rig) => go(p, { braid: "0016", only: true }) },
  "the board's programme Go": { hold: ["--programme", "demo", "stop"], release: (p: Rig) => go(p, { programme: "demo" }) },
  "the board's Go all": { hold: ["--all", "stop"], release: (p: Rig) => go(p, { all: true }) },
} as const;

for (const [path, { hold, release }] of Object.entries(RELEASES)) {
  test(`${path} of a held braid whose PR has merged says it is done, sends it no go and gives it no place`, async () => {
    const p = inState("open");
    await Pauses.holdCommand(p.w.root, [...hold], opts(p));
    p.answer("merged, not kept");
    resetGithubMemory();
    Accepted.resetAcceptedPrs();
    const said = (await release(p)) as string;
    assert.match(said, DONE);
    assert.doesNotMatch(said, /0016 is back in the queue/);
    const queue = Plans.readPlansSync(p.w.root).find((x: { slug: string }) => x.slug === "demo").plan.queue;
    assert.ok(!queue.some((e: { braid: string | null }) => e.braid === "0016"), "not in the line");
    assert.ok(!heldAll(p.w.root), "its hold is cleared");
  });
}

test("gh without a login on a GitHub project goes on with stored statuses and says so; without a GitHub remote it says nothing", () => {
  const gh: Gh = () => ({ status: 4, stdout: "", stderr: "To get started with GitHub CLI, please run:  gh auth login\n" });
  const said = (url: string | null): string => {
    const p = project(0);
    if (url !== null) {
      git(p.w.root, "remote", "add", "hub", url);
    }
    let err = "";
    const real = process.stderr.write;
    process.stderr.write = ((text: string) => ((err += text), true)) as typeof process.stderr.write;
    try {
      Pr.readPrStates(p.w.root, gh);
      Pr.readPrStates(p.w.root, gh);
    } finally {
      process.stderr.write = real;
    }
    return err;
  };
  assert.equal(said("https://github.com/o/r.git"), "note: GitHub was not read (gh is not logged in; run gh auth login): no PR was looked at, the statuses are as stored\n");
  assert.equal(said(null), "");
});

// PROBE ONLY (never merged): the test above stops at its first failing command, so each command is asked on its own here,
// with the same setup and the same assertions, to show which of them fails on the old source.
for (const [call, refuse] of Object.entries(REFUSALS)) {
  const more = call === "a batch" ? 12 : 0;
  const ofTen = call === "a single lookup" ? 0 : 12;
  const subject = call === "a batch" ? "0012" : "0016";
  const tip = (root: string): string => git(root, "rev-parse", "origin/pm/demo").toString();
  const fresh = (): ReturnType<typeof inState> => {
    const p = inState("open", more, ofTen);
    resetGithubMemory();
    Accepted.resetAcceptedPrs();
    return p;
  };
  test(`probe: queue, ${call} refused`, async () => {
    const q = inState("open", more, ofTen);
    const gh = refuse(q.gh);
    const before = tip(q.w.root);
    assert.match(await refusal(() => Q.queueCommand(q.w.root, [subject], queueOpts(gh))), RESETS);
    assert.equal(tip(q.w.root), before);
  });
  test(`probe: accept, ${call} refused`, async () => {
    const a = fresh();
    assert.match(await refusal(() => acceptCommand(a.w.root, [subject, "--review", LINK, "--thread", "mcp:launch:abcdef0123"], { ...a.w.opts, gh: refuse(a.gh), t3: a.t3 })), RESETS);
  });
  test(`probe: clean, ${call} refused`, async () => {
    const c = fresh();
    assert.match(await refusal(() => Clean.cleanCommand(c.w.root, [subject], { gh: refuse(c.gh), t3: c.t3 })), RESETS);
  });
  test(`probe: edit --status Done, ${call} refused`, async () => {
    const e = inState("open", more, ofTen);
    assert.match(await refusal(() => Edit.editItem(e.w.root, [subject, "--status", "Done"], refuse(e.gh))), RESETS);
  });
  test(`probe: release --first, ${call} refused`, async () => {
    const r = inState("open", more, ofTen);
    Switch.holdProgramme(r.w.root, "demo", holdInput, { gh: r.gh });
    const before = tip(r.w.root);
    resetGithubMemory();
    assert.match(await refusal(() => Switch.releaseProgramme(r.w.root, "demo", { gh: refuse(r.gh), first: "0016", now: new Date(NOW.getTime() + 60_000) })), RESETS);
    assert.equal(tip(r.w.root), before);
  });
}
