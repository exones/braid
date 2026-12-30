// The board's limits pause (0064/C, 0074/C): the targets from T3's snapshot, the claim under the lock, the pause texts sent by code,
// the replies counted from the threads, the escalation, the resume clock, the pushes and the hold rule, with a fake T3 runner and
// cache files written here. No steering thread starts.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tagGo, tagHold } from "./support/tagged-holds.ts";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { steerer, COUNT_MS } = await load("../dist/board/steerer.js");
const { actingBoard } = await load("../dist/board/acting.js");
const steer = await load("../dist/board/steer.js");
const { readLimitsView } = await load("../dist/board/limits.js");
const { repliesLine } = await load("../dist/board/limits-view.js");
const { loadPauses, setPause } = await load("../dist/braids/pauses.js");
const { pauseCommand, resumeHoldCommand, resumeLimitCommand } = await load("../dist/commands/pauses.js");
const { limitsCommand } = await load("../dist/commands/limits.js");
const pause = await load("../dist/board/pause.js");
const { notifier, limitPusher } = await load("../dist/notify/notifier.js");
const { limitsLine, demoSources, resumeAction } = await load("../dist/commands/board.js");
const { toCard } = await load("../dist/board/model.js");
const { planOf } = await load("../dist/board/plans.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-board-steer-"));
// An empty braid home (no projects list): the machine thresholds are seeded from the project read, as its own were before 0135.
const HOME = mkdtempSync(join(scratch, "home-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const MIN = 60_000;
const NOW = new Date("2026-11-22T12:00:00.000Z");
const iso = (minutes: number, from: Date = NOW) => new Date(from.getTime() + minutes * MIN).toISOString();

function git(cwd: string, ...args: string[]): void {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
}
const brief = (id: string, status = "In Progress") => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
const STEERING = "  steering:\n    first: claude / claude-haiku-5-5 / effort=low\n    fallback: codex / gpt-6-luna / effort=low";

/** A repository with braids 0070 and 0071, a BRAID.md naming `claude` and `codex` (with the unused `steering` role unless told), and its own caches folder. */
function project(steering = true): { root: string; caches: string } {
  const root = mkdtempSync(join(scratch, "p-"));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  git(root, "init", "-q", "-b", "main");
  put("BRAID.md", `---\nmain: main\nmodels:\n  coordinator: claude / claude-opus-5-5 / effort=medium\n  worker: codex / gpt-6-luna / effort=medium\n${steering ? `${STEERING}\n` : ""}---\n`);
  put("braids/0070-a/brief.md", brief("0070"));
  put("braids/0071-b/brief.md", brief("0071"));
  git(root, "-c", "user.email=t@example.com", "-c", "user.name=t", "add", "-A");
  git(root, "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "-m", "x");
  const caches = join(root, "caches");
  mkdirSync(caches);
  return { root, caches };
}

/** Writes a provider's cache: a session window at `session`% and a weekly one at `weekly`%, checked a minute before `at`. */
function cache(caches: string, id: string, session: number, at: Date, weekly = 30, sessionReset = 50): void {
  const windows = [
    { id: "five_hour", kind: "session", label: "Session", usedPercent: session, resetsAt: iso(sessionReset, at) },
    { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: weekly, resetsAt: iso(3 * 24 * 60, at) },
  ];
  writeFileSync(join(caches, `${id}.json`), JSON.stringify({ instanceId: id, usageLimits: { checkedAt: iso(-1, at), windows } }));
}

/** T3's own ids, exactly as `thread list` gives them: a colon and a percent sign included, case kept. */
const COORD = "mcp:launch:Co70%3Aab";
const WORK = "mcp:Work-70";
const LINK = (id: string) => `http://127.0.0.1:3773/env/${id}`;

/** The T3 snapshot: 0070's running coordinator and worker on claude, 0071's worker on codex, a PM over 0070 on claude. */
function threads() {
  return {
    status: { state: "ok" },
    coordinators: new Map([["0070", { id: COORD, link: LINK(COORD), provider: "claude", model: "claude-opus-5-5" }]]),
    threads: new Map([
      ["0070", [{ id: WORK, role: "worker", pending: 0, link: LINK(WORK), provider: "claude" }]],
      ["0071", [{ id: "work-71", role: "worker", pending: 0, link: null, provider: "codex" }]],
    ]),
    idle: new Map(),
    states: new Map([["pm-1", "idle"]]),
    providers: new Map([["pm-1", "claude"]]),
  };
}

const braidsOf = () =>
  ["0070", "0071"].map((n) => ({ number: n, folder: `braids/${n}`, brief: { id: n, title: `T ${n}`, status: "In Progress", labels: [], dependencies: [], body: "" }, strands: [], source: null, logs: [], hasReport: false }));

function good(root: string, caches: string, at: Date, t3: ReturnType<typeof threads> = threads(), pm = true, plans: unknown[] = []) {
  const pauses = new Map(loadPauses(root).pauses.map((p: { braid: string }) => [p.braid, p]));
  const limits = readLimitsView(root, t3, pauses, at, caches, HOME);
  return { braids: braidsOf(), t3, sig: { plans }, board: { braids: [], limits, programmes: pm ? [{ thread: "pm-1", braids: ["0070"], section: "working" }] : [] } };
}

const clockOf = (root: string): Record<string, string> => JSON.parse(readFileSync(join(root, ".braid", "broke.json"), "utf8"));

test("a failed pause with no PM and no coordinator to send to is owed, not read as told", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const t3 = fakeT3({ failSend: new Set([WORK]) });
  const alone = () => ({ ...threads(), coordinators: new Map() });
  const b = board(root, caches, t3, { now: NOW }, alone, false);
  await b.tick();
  assert.equal(records(root)[0].replies.outcome, "failed");
  assert.equal(clockOf(root)["0070 pause owed"], new Date(0).toISOString());
});

/** What `t3 thread show --messages 10 --json` gives for a thread: still working, stopped with its `Paused:` line after the board's text, or stopped without it. */
const WORKING = { thread: { status: "running" }, messages: [{ role: "user", text: "Pause for claude Session until 12:55." }] };
const ANSWERED = (line = "Paused: 0070 at 1a2b3c4") => ({ thread: { status: "completed", pendingBackgroundTasks: [] }, messages: [{ role: "assistant", text: "Paused: 0070 at 0000000 (an older pause)" }, { role: "user", text: "Pause for claude Session until 12:55." }, { role: "assistant", text: `Committed.\n\n${line}` }] });
const NO_LINE = { thread: { status: "completed" }, messages: [{ role: "user", text: "Pause for claude Session until 12:55." }, { role: "assistant", text: "Done with the step." }] };

interface Call {
  root: string;
  args: string[];
  input?: string;
}
/** A fake `t3`: show answers `shown(thread)` (working by default), send fails for the ids in `failSend`. Any `start` is recorded. */
function fakeT3(o: { shown?: (thread: string) => unknown; failSend?: Set<string> } = {}) {
  const calls: Call[] = [];
  const run = async (root: string, args: string[], input?: string) => {
    calls.push({ root, args, ...(input === undefined ? {} : { input }) });
    if (args[1] === "show") {
      return { status: 0, stdout: JSON.stringify(o.shown?.(args[2] ?? "") ?? WORKING), stderr: "" };
    }
    if (args[1] === "send") {
      return o.failSend?.has(args[2] ?? "") === true ? { status: 1, stdout: "", stderr: "unknown thread" } : { status: 0, stdout: "{}", stderr: "" };
    }
    return { status: 1, stdout: "", stderr: "unexpected" };
  };
  const sends = () => calls.filter((c) => c.args[1] === "send");
  const isResume = (c: Call) => /^Resume: /.test(c.input ?? "");
  return {
    run,
    calls,
    starts: () => calls.filter((c) => c.args[1] === "start"),
    sends,
    /** The pause texts and other messages sent by code (on standard input). */
    texts: () => sends().filter((c) => !isResume(c)),
    /** The resume texts ("Resume: …"), through the seam on standard input (0086/E); `args[3]` holds the text, as it did before. */
    resumes: () => sends().filter(isResume).map((c) => ({ ...c, args: [...c.args.slice(0, 3), c.input ?? ""] })),
  };
}

/** A steerer at a settable clock, with its pushes collected. */
function board(root: string, caches: string, t3: ReturnType<typeof fakeT3>, clock: { now: Date }, snapshot: () => ReturnType<typeof threads> = threads, pm = true, plans: unknown[] = [], gate?: { run: unknown; flush: unknown }) {
  const pushes: { key: string; title: string; priority: string; body: string }[] = [];
  // Blind pushes (0074/E) are collected apart: a test's clock runs past its caches' freshness, which is not what those tests are about.
  const blinds: typeof pushes = [];
  const warnings: string[] = [];
  const s = steerer({ home: HOME, t3: t3.run, ...(gate === undefined ? {} : { notices: gate.run, flush: gate.flush }), now: () => clock.now, caches, push: (_r: string, p: (typeof pushes)[number]) => (p.key.includes(":blind:") ? blinds : pushes).push(p), warn: (l: string) => warnings.push(l) });
  const tick = async () => {
    s.observe({ name: "p", root, repo: "repo", folder: () => root }, good(root, caches, clock.now, snapshot(), pm, plans));
    await s.idle();
  };
  return { tick, pushes, blinds, warnings };
}

const records = (root: string) => loadPauses(root).pauses;
const later = (min: number) => new Date(NOW.getTime() + min * MIN);

test("over its threshold the board records 0070 and sends each working thread its text by code, with T3's own ids; no thread starts; codex's 0071 is untouched", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const t3 = fakeT3();
  const clock = { now: NOW };
  const b = board(root, caches, t3, clock);
  await b.tick();
  const [r, ...rest] = records(root);
  assert.equal(rest.length, 0, "only the braid with agents on claude");
  assert.equal(r.braid, "0070");
  assert.deepEqual([r.by, r.reason, r.provider, r.window, r.usedPercent, r.thread], ["board", "limit", "claude", "five_hour", 98, ""]);
  assert.equal(r.resumeAt, iso(55));
  assert.deepEqual(r.targets.map((t: { thread: string; kind: string; link: string | null }) => [t.thread, t.kind, t.link]), [[COORD, "coordinator", LINK(COORD)], [WORK, "worker", LINK(WORK)], ["pm-1", "pm", null]]);
  assert.deepEqual([r.replies.outcome, r.replies.total, r.replies.sent, r.replies.got, r.replies.failed], ["pausing", 2, NOW.toISOString(), [], []]);
  assert.equal(r.steering, undefined);
  assert.deepEqual(t3.starts(), [], "no steering thread");
  // The ids sent are exactly T3's, the text on standard input; the coordinator's has its braid number filled in by code.
  const sent = t3.texts();
  assert.deepEqual(sent.map((c) => c.args), [["thread", "send", COORD, "-"], ["thread", "send", WORK, "-"], ["thread", "send", "pm-1", "-"]]);
  assert.match(sent[0]?.input ?? "", /^Pause for claude Session until \d\d:\d\d: the board is pausing braid 0070's agents on claude .*End your turn with the line `Paused: 0070`/);
  assert.match(sent[1]?.input ?? "", /^Pause for claude Session until \d\d:\d\d\. Finish or undo your current step; never stop mid-commit\..*end your turn with the line `Paused: <id> at <sha>`/);
  assert.match(sent[2]?.input ?? "", /^Direct pause: the board paused braid 0070 on claude \(Session\) until \d\d:\d\d.*No reply is needed\.$/);
  for (const c of sent) {
    assert.doesNotMatch(c.input ?? "", /steering|<steering thread id>|send `Paused/, "no text names a reply thread");
  }
  assert.deepEqual(b.pushes, [], "no push for a pause that is still counting");
  assert.equal(pause.pauseView(r, NOW).state, "pausing");
  // A later refresh, and a second board on the same repository, send nothing again: the record is the claim.
  await b.tick();
  const other = board(root, caches, t3, clock);
  await other.tick();
  assert.equal(t3.texts().length, 3);
  assert.equal(records(root).length, 1);
});

for (const left of ["unasked", "remembered"]) test(`a limit pause waits for a braid with ${left === "unasked" ? "threads not asked about yet" : "a thread left out for a remembered 'no such thread'"}, and comes at the refresh after`, async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  const t3 = fakeT3();
  let braids = new Set(["0070"]);
  const b = board(root, caches, t3, { now: NOW }, () => ({ ...threads(), [left]: braids }));
  await b.tick();
  assert.deepEqual([records(root).length, t3.texts().length], [0, 0], "some of its threads could be missed");
  braids = new Set(["0071"]);
  await b.tick();
  assert.deepEqual(records(root).map((r: { braid: string }) => r.braid), ["0070"]);
  assert.equal(t3.texts().length, 3);
});

test("only braids with an agent working on the provider are paused, and only their working threads, the coordinator and the PM's summary are messaged", () => {
  const t3 = {
    status: { state: "ok" },
    coordinators: new Map(),
    idleCoordinators: new Map([
      ["0070", { id: "co-70", link: null, provider: "claude", model: null }],
      ["0071", { id: "co-71", link: "l-71", provider: "claude", model: null }],
      ["0073", { id: "co-73", link: null, provider: "codex", model: null }],
    ]),
    threads: new Map([
      // 0071: a running reviewer (a recorded thread, whatever its role) on claude, a worker on codex and an archived worker.
      ["0071/A", [{ id: "rev-71", role: "reviewer", pending: 0, link: null, provider: "claude" }, { id: "codex-71", role: "worker", pending: 0, link: null, provider: "codex" }, { id: "gone-71", role: "worker", pending: 0, link: null, provider: "claude" }]],
      ["0073", [{ id: "work-73", role: "worker", pending: 0, link: null, provider: "claude" }]],
    ]),
    // 0070: its worker finished (idle, waiting for CI): no agent works, so the braid gets no pause.
    idle: new Map([["0070/A", [{ id: "idle-70", role: "worker", pending: 0, link: null, provider: "claude" }]]]),
    states: new Map([["gone-71", "archived"], ["pm-1", "idle"], ["pm-old", "archived"]]),
    links: new Map([["rev-71", "l-rev"]]),
  };
  assert.deepEqual(steer.targetsOf("0070", "claude", t3, "/p"), [], "only a finished worker and an idle coordinator: nothing");
  assert.deepEqual(steer.targetsOf("0072", "claude", t3, "/p"), [], "an Outline or a braid with no started item: nothing");
  assert.deepEqual(
    steer.targetsOf("0071", "claude", t3, "/p").map((t: { thread: string; kind: string; item: string; link: string | null }) => [t.thread, t.kind, t.item, t.link]),
    [["co-71", "coordinator", "0071", "l-71"], ["rev-71", "reviewer", "0071/A", "l-rev"]],
    "its working reviewer, and its coordinator though idle; never a thread on codex or an archived one",
  );
  assert.deepEqual(steer.targetsOf("0073", "claude", t3, "/p").map((t: { thread: string }) => t.thread), ["work-73"], "a coordinator on another provider is no target");
  const pms = [{ thread: "pm-1", braids: ["0071", "0072"] }, { thread: "pm-old", braids: ["0071"] }];
  assert.deepEqual(steer.pmsOf("0071", t3, pms, "/p").map((t: { thread: string; kind: string; item: string }) => [t.thread, t.kind, t.item]), [["pm-1", "pm", "0071,0072"]], "an archived PM thread gets nothing");
});

test("a braid whose agents all finished gets no record and no message", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const t3 = fakeT3();
  const finished = () => ({ ...threads(), coordinators: new Map(), idleCoordinators: new Map([["0070", { id: COORD, link: null, provider: "claude", model: null }]]), threads: new Map(), idle: new Map([["0070", [{ id: WORK, role: "worker", pending: 0, link: null, provider: "claude" }]]]) });
  await board(root, caches, t3, { now: NOW }, finished).tick();
  assert.deepEqual(records(root), []);
  assert.deepEqual(t3.calls, []);
});

test("replies are counted from the threads: a Paused line after the board's text answers; when all answered the pause settles with a quiet push", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const shown = new Map<string, unknown>();
  const t3 = fakeT3({ shown: (id) => shown.get(id) });
  const clock = { now: NOW };
  const b = board(root, caches, t3, clock);
  await b.tick();
  // A minute on: the coordinator stopped with its line; the worker still works (an older Paused line before the text doesn't count).
  shown.set(COORD, ANSWERED("`Paused: 0070`"));
  clock.now = later(1);
  await b.tick();
  let r = records(root)[0];
  assert.deepEqual([r.replies.outcome, r.replies.got], ["pausing", [COORD]]);
  assert.match(pause.pauseView(r, clock.now).note, /^sent 1 min ago · 1 of 2 answered so far$/);
  const shows = t3.calls.filter((c) => c.args[1] === "show");
  assert.deepEqual(shows.map((c) => c.args), [["thread", "show", COORD, "--messages", "10", "--json"], ["thread", "show", WORK, "--messages", "10", "--json"]], "the PM is told, not counted");
  // The worker stops with its line: every target answered, so the pause settles before the 10 minutes.
  shown.set(WORK, ANSWERED());
  clock.now = later(3);
  await b.tick();
  r = records(root)[0];
  assert.deepEqual([r.replies.outcome, r.replies.answered, r.replies.total, r.replies.noAnswer], ["paused", 2, 2, []]);
  assert.equal(t3.calls.filter((c) => c.args[1] === "show" && c.args[2] === COORD).length, 1, "an answered thread is not read again");
  assert.deepEqual(b.pushes.map((p) => [p.title, p.priority]), [[`claude paused until ${pause.clock(iso(55), NOW)}`, "low"]]);
  const view = pause.pauseView(r, clock.now);
  assert.equal(view.state, "paused");
  assert.equal(view.note, "paused by the board 3 min ago · 2 of 2 agents answered · the PM resumes it");
  assert.equal(pause.limitNeed(r, clock.now), null);
  assert.equal(t3.texts().length, 3, "no escalation for a full pause");
  await b.tick();
  assert.equal(b.pushes.length, 1);
});

test("a silent target at 10 minutes makes the card Needs You, sends one failed push and one message to the PM", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const shown = new Map<string, unknown>([[COORD, ANSWERED("Paused: 0070")]]);
  const t3 = fakeT3({ shown: (id) => shown.get(id) });
  const clock = { now: NOW };
  const b = board(root, caches, t3, clock);
  await b.tick();
  clock.now = new Date(NOW.getTime() + COUNT_MS - 1000);
  await b.tick();
  assert.equal(records(root)[0].replies.outcome, "pausing", "still counting before the 10 minutes");
  assert.equal(b.pushes.length, 0);
  clock.now = new Date(NOW.getTime() + COUNT_MS);
  await b.tick();
  const r = records(root)[0];
  assert.deepEqual([r.replies.outcome, r.replies.answered, r.replies.total], ["partial", 1, 2]);
  assert.deepEqual(r.replies.noAnswer, [{ item: "0070", thread: WORK, link: LINK(WORK), why: "working" }]);
  const need = pause.limitNeed(r, clock.now);
  assert.equal(need?.text, `Pause for claude: paused 1/2; no answer: 0070 (${LINK(WORK)}). Those may still be running: open their threads, or pause by hand`);
  assert.equal(need?.since, NOW.toISOString());
  assert.equal(pause.pauseView(r, clock.now).state, "due");
  assert.equal(b.pushes.length, 1);
  assert.deepEqual([b.pushes[0]?.title, b.pushes[0]?.priority], ["claude: pause reached 1/2", "high"]);
  assert.match(b.pushes[0]?.key ?? "", /^pause:claude:five_hour:.*:failed$/);
  assert.match(b.pushes[0]?.body ?? "", new RegExp(`1 of 2 agents paused; no answer: 0070 \\(${LINK(WORK).replace(/[.]/g, "\\.")}\\)\\. 0070 may still be running on claude\\.`));
  const pm = t3.texts().filter((c) => c.args[2] === "pm-1");
  assert.equal(pm.length, 2, "the summary at the pause, then one escalation");
  assert.equal(pm[1]?.input, `The board's pause of 0070 for claude: paused 1/2; no answer: 0070 (${LINK(WORK)}). The agents listed may still be running on claude: check their threads and pause them by hand if needed. No reply is needed.`);
  assert.match(repliesLine({ replies: r.replies }, clock.now) ?? "", /^Pause sent .+ by the board: 1 of 2 agents answered Paused:; no answer: 0070 \(http:\/\/127\.0\.0\.1:3773\/env\/mcp:Work-70\)\.$/);
  // The alarm reads the escalation as its first message.
  assert.equal(clockOf(root)["0070 pause told pm"], clock.now.toISOString());
  // Later refreshes add nothing: one push, one message.
  clock.now = later(12);
  await b.tick();
  assert.equal(b.pushes.length, 1);
  assert.equal(t3.texts().filter((c) => c.args[2] === "pm-1").length, 2);
  // A target that stopped without its line reads so.
  const other = project();
  cache(other.caches, "claude", 98, NOW);
  cache(other.caches, "codex", 20, NOW);
  const t3b = fakeT3({ shown: (id) => (id === COORD ? ANSWERED("Paused: 0070") : NO_LINE) });
  const c = { now: NOW };
  const ob = board(other.root, other.caches, t3b, c, threads, false);
  await ob.tick();
  c.now = later(10);
  await ob.tick();
  assert.deepEqual(records(other.root)[0].replies.noAnswer.map((n: { why: string }) => n.why), ["no line"]);
  // Without a PM the braid's coordinator gets the escalation.
  const esc = t3b.texts().filter((x) => x.args[2] === COORD);
  assert.equal(esc.length, 2);
  assert.match(esc[1]?.input ?? "", /^The board's pause of 0070 for claude: paused 1\/2; no answer: 0070 \(.*\): no line\./);
});

test("a send that fails twice is tried once more, counts as no answer, and a pause no send reached fails at once", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const t3 = fakeT3({ failSend: new Set([COORD, WORK, "pm-1"]) });
  const b = board(root, caches, t3, { now: NOW });
  await b.tick();
  assert.deepEqual(t3.texts().map((c) => c.args[2]), [COORD, COORD, WORK, WORK, "pm-1", "pm-1", "pm-1", "pm-1"], "two tries each; the escalation to the PM too");
  const r = records(root)[0];
  assert.deepEqual([r.replies.outcome, r.replies.reason, r.replies.failed], ["failed", "every send failed", [COORD, WORK]]);
  assert.deepEqual([clockOf(root)["0070 pause owed"], clockOf(root)["0070 pause told pm"]], [new Date(0).toISOString(), undefined], "an escalation that didn't go out is owed");
  assert.deepEqual(r.replies.noAnswer.map((n: { why: string }) => n.why), ["send failed", "send failed"]);
  assert.match(pause.limitNeed(r, NOW)?.text ?? "", /^Pause failed for claude: every send failed; paused 0\/2; no answer: 0070 .*: send failed, 0070 .*: send failed\. Its agents may still be running/);
  assert.equal(pause.pauseView(r, NOW).text, "Pause failed: every send failed");
  assert.deepEqual(b.pushes.map((p) => p.title), ["claude: pause failed"]);
  assert.match(b.pushes[0]?.body ?? "", /^The pause failed: every send failed\. 0070 may still be running on claude\.$/);

  // One send fails; the other target answers: the pause settles early as partial, the failed send named.
  const other = project();
  cache(other.caches, "claude", 98, NOW);
  cache(other.caches, "codex", 20, NOW);
  const t3b = fakeT3({ failSend: new Set([WORK]), shown: () => ANSWERED("Paused: 0070") });
  const c = { now: NOW };
  const ob = board(other.root, other.caches, t3b, c);
  await ob.tick();
  c.now = later(1);
  await ob.tick();
  const o = records(other.root)[0];
  assert.deepEqual([o.replies.outcome, o.replies.answered, o.replies.total], ["partial", 1, 2]);
  assert.deepEqual(o.replies.noAnswer, [{ item: "0070", thread: WORK, link: LINK(WORK), why: "send failed" }]);
  assert.equal(ob.pushes.at(-1)?.title, "claude: pause reached 1/2");
});

test("BRAID.md with or without models.steering pauses the same; braid limits says the role is unused; the start line names no steering thread", async () => {
  const { root, caches } = project(false);
  cache(caches, "claude", 98, NOW);
  const t3 = fakeT3();
  await board(root, caches, t3, { now: NOW }).tick();
  assert.equal(records(root).length, 1);
  assert.equal(t3.texts().length, 3);
  const withRole = project();
  cache(withRole.caches, "codex", 20, NOW);
  const out = limitsCommand(withRole.root, [], { caches: withRole.caches, now: NOW, home: HOME });
  assert.match(out.stdout, /codex {2}roles: worker, steering\.fallback \(unused\)/);
  assert.match(limitsLine("on"), /^Limits: pauses the working agents when a window is down to its threshold by sending each its pause text, counts their replies/);
  assert.doesNotMatch(limitsLine("on"), /steering/);
  assert.match(limitsLine("off"), /--no-pause/);
  assert.match(limitsLine("demo"), /demo/);
  assert.equal(demoSources().act, undefined, "--demo never acts");
  for (const gone of ["steeringLines", "pickSteering", "steeringMessage", "parseSteeringLine"]) {
    assert.equal(steer[gone], undefined, `${gone} is removed`);
  }
});

test("an older record with a steering part still reads, as its replies", () => {
  const { root } = project();
  const steering = { thread: "steer-0", link: null, provider: "codex", model: "gpt-6-luna", started: iso(-10), outcome: "partial", answered: 3, total: 4, children: ["kid"], noAnswer: ["0070/B"], reason: null, self: false };
  setPause(root, { braid: "0070", reason: "limit", provider: "claude", window: "five_hour", label: "Session", usedPercent: 98, resetsAt: iso(50), resumeAt: iso(55), task: null, thread: "steer-0", by: "board", at: iso(-10), targets: [{ thread: "w", kind: "child", item: "0070/B" }], steering });
  const [r] = records(root);
  assert.equal(r.steering, undefined);
  assert.deepEqual(r.replies, { sent: iso(-10), outcome: "partial", answered: 3, total: 4, got: [], failed: [], noAnswer: [{ item: "0070/B", thread: "", link: null, why: "working" }], reason: null });
  assert.equal(pause.limitNeed(r, NOW)?.text, "Pause for claude: paused 3/4; no answer: 0070/B. Those may still be running: open their threads, or pause by hand");
});

test("at the reset plus the buffer the board re-checks: still over keeps the record with the new time; under, a PM-run braid's PM gets one message and its braid resume --limit resumes each thread", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const t3 = fakeT3({ shown: () => ANSWERED() });
  const clock = { now: NOW };
  const b = board(root, caches, t3, clock);
  await b.tick();
  await b.tick();
  // At 12:56 the session reset hasn't come: the reading is over again, resetting 50 min later.
  clock.now = new Date(NOW.getTime() + 56 * MIN);
  cache(caches, "claude", 99, clock.now);
  await b.tick();
  assert.equal(t3.resumes().length, 0);
  assert.equal(records(root)[0].resumeAt, iso(55, clock.now));
  assert.match(b.pushes.at(-1)?.title ?? "", /^claude still over: resumes /);
  assert.match(b.pushes.at(-1)?.key ?? "", /:extended:/);
  assert.match(b.pushes.at(-1)?.body ?? "", / [0-9]{4} stays paused[.]$/, "one braid: stays paused");
  // At the new time it is under: 0070 is the PM's, so the PM gets one message and nothing else is sent.
  clock.now = new Date(clock.now.getTime() + 56 * MIN);
  cache(caches, "claude", 3, clock.now);
  const texts = t3.texts().length;
  await b.tick();
  await b.tick();
  assert.equal(t3.resumes().length, 0, "no agent is resumed before the PM runs braid resume --limit");
  const ask = t3.texts().slice(texts);
  assert.deepEqual(ask.map((c) => c.args[2]), ["pm-1"], "one message, to the PM, once");
  assert.equal(ask[0]?.input, "The window is open again (its resume time came): claude reads Session 97% left. Paused braid: 0070. Resume each, in your order: braid resume <number> --limit (it clears the board's record and sends each agent its resume text by code). No reply is needed.");
  assert.equal(records(root).length, 1, "the record stays until the PM resumes it");
  assert.match(pause.pauseView(records(root)[0], clock.now).note, /^asked the PM to resume at \d\d:\d\d$/);
  // The PM's braid resume --limit: each thread its resume text by code, the PM none, the record cleared.
  const out = await resumeLimitCommand(root, ["0070", "--limit"], { t3: t3.run, now: clock.now });
  assert.deepEqual(
    t3.resumes().map((c) => [c.args[2], c.args[3]]),
    [
      [COORD, "Resume: 0070 was paused by the board for claude; go on where you left off"],
      [WORK, "Resume: continue 0070 from your checkpoint"],
    ],
  );
  assert.equal(out.split("; cleared ")[0], `0070 resumed: sent the resume text to 0070 coordinator (${COORD}), 0070 worker (${WORK})`);
  assert.deepEqual(records(root), []);
});

test("a resume missed while no board ran happens at the first refresh after a start; a failed send stays pending, is retried at each refresh without giving up, and the card says so", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const t3 = fakeT3({ shown: () => ANSWERED() });
  await board(root, caches, t3, { now: NOW }, threads, false).tick();
  await board(root, caches, t3, { now: NOW }, threads, false).tick();
  // The board was down at the resume time; a new one starts three hours later, and T3 doesn't take the worker's send.
  const later = new Date(NOW.getTime() + 3 * 60 * MIN);
  cache(caches, "claude", 2, later);
  const failSend = new Set([WORK]);
  const t3b = fakeT3({ failSend });
  const clock = { now: later };
  const b = board(root, caches, t3b, clock, threads, false);
  for (let i = 0; i < 8; i++) {
    await b.tick();
    clock.now = new Date(clock.now.getTime() + MIN);
    cache(caches, "claude", 2, clock.now);
  }
  const r = records(root)[0];
  assert.equal(records(root).length, 1, "kept while a send fails");
  assert.deepEqual(r.resumed, [COORD]);
  assert.equal(r.resuming.failedSince, later.toISOString(), "pending since the first failure");
  assert.equal(t3b.resumes().filter((c) => c.args[2] === WORK).length, 8, "retried at each refresh, past the old give-up of 5");
  const view = pause.pauseView(r, clock.now);
  assert.equal(view.state, "due");
  assert.equal(view.text, `Paused: claude Session 2% left; resume pending: T3 unreachable since ${pause.clock(later.toISOString(), clock.now)}`);
  assert.match(view.note, /^tried again at each refresh · last try \d\d:\d\d · 1 of 2 agents reached · a thread T3 says it can't find is given up after three tries, until the board restarts$/);
  failSend.clear();
  await b.tick();
  assert.deepEqual(t3b.resumes().filter((c) => c.args[2] === COORD).length, 1, "the coordinator is sent once");
  assert.deepEqual(records(root), []);
  assert.equal(b.pushes.at(-1)?.title, `claude resumed (was due ${pause.clock(iso(55), later)})`);
});

test("a weekly window is pushed once at high priority and reads Needs You until the reset", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 40, NOW, 96);
  cache(caches, "codex", 20, NOW);
  const b = board(root, caches, fakeT3(), { now: NOW });
  await b.tick();
  const r = records(root)[0];
  assert.equal(r.window, "seven_day");
  const weekly = b.pushes.find((p) => p.key.endsWith(":weekly"));
  assert.deepEqual([weekly?.title, weekly?.priority], ["claude weekly limit: needs you", "high"]);
  assert.match(weekly?.body ?? "", /move coordinator to another provider in BRAID\.md models/);
  const need = pause.limitNeed(r, NOW);
  assert.match(need?.text ?? "", /^Weekly limit: claude Weekly 4% left until .*Wait for the reset, or move its roles/);
  assert.equal(pause.limitNeed(r, new Date(Date.parse(r.resumeAt) + MIN)), null, "not after the reset");
});

test("a hold outlives a limit pause: the board skips a held braid and never clears a hold; braid pause refuses it, resume --limit keeps it", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const hold = { braid: "0070", reason: "hold", words: "freeze", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "user-thread-1", by: "pm", at: NOW.toISOString() };
  setPause(root, hold);
  const t3 = fakeT3();
  await board(root, caches, t3, { now: NOW }).tick();
  // 0086/E: the hold step tells the held braid's threads its hold text; the limit pause adds no text and no record of its own.
  assert.ok(t3.texts().length > 0 && t3.texts().every((c: { input?: string }) => /^Hold from the PM: /.test(c.input ?? "")), "only the hold's own texts");
  assert.deepEqual(records(root).map((p: { reason: string }) => p.reason), ["hold"]);
  assert.throws(() => pauseCommand(root, ["0070", "--provider", "claude", "--thread", "coordinator-1"], { caches, now: NOW }), /it is held .* a hold outlives a limit pause/);
  assert.match(await resumeLimitCommand(root, ["0070", "--limit"], { t3: t3.run, now: NOW }), /is held, not paused for a limit; --limit leaves the hold/);
  assert.equal(records(root)[0].reason, "hold");

  // A hold put on a braid the board paused replaces the board's record; the board's resume then leaves the hold alone.
  const other = project();
  cache(other.caches, "claude", 98, NOW);
  cache(other.caches, "codex", 20, NOW);
  const t3b = fakeT3({ shown: () => ANSWERED() });
  const clock = { now: NOW };
  const b = board(other.root, other.caches, t3b, clock);
  await b.tick();
  await b.tick();
  setPause(other.root, hold);
  clock.now = new Date(NOW.getTime() + 60 * MIN);
  cache(other.caches, "claude", 2, clock.now);
  await b.tick();
  assert.equal(t3b.resumes().length, 0);
  assert.deepEqual(records(other.root).map((p: { reason: string }) => p.reason), ["hold"]);
  assert.match(await resumeHoldCommand(other.root, ["0070"], { t3: t3b.run, gh: () => ({ status: 0, stdout: "[]", stderr: "" }), now: clock.now }), /0070 resumed: cleared Held/, "plain braid resume still lifts a hold");
});


test("0086/C (yd2t): a hold set only in the plan file stops the board's limit pause and its resume; a programme's record does too, and its go lets the board pause", async () => {
  const heldPlan = [planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", "thread: pm-1", "state: held", "hold: 2026-11-22T11:00:00Z wait for the T3 restart", "rows:", "  - P1 | 0070 | A | running", "---", ""].join("\n"))];
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const t3 = fakeT3();
  await board(root, caches, t3, { now: NOW }, threads, true, heldPlan).tick();
  assert.equal(t3.calls.length, 0, "no pause text to a braid its plan holds");
  assert.deepEqual(records(root), [], "and no record");

  // A limit record from before the plan's hold waits with the hold: the timer doesn't resume it.
  const limit = { braid: "0070", reason: "limit", provider: "claude", window: "five_hour", label: "Session", usedPercent: 98, resetsAt: iso(50), resumeAt: iso(55), task: null, thread: "", by: "board", at: NOW.toISOString(), targets: [{ thread: WORK, kind: "worker", item: "0070/A" }], replies: { sent: NOW.toISOString(), outcome: "paused", answered: 1, total: 1, got: [WORK], failed: [], noAnswer: [], reason: null } };
  setPause(root, limit);
  const late = { now: later(60) };
  cache(caches, "claude", 2, late.now);
  await board(root, caches, t3, late, threads, true, heldPlan).tick();
  assert.equal(t3.resumes().length, 0, "held: no resume text");
  assert.equal(records(root)[0]?.reason, "limit", "the limit record stays until the hold goes");

  // The programme's record (no plan hold) stops the pause the same way; its go lets the next tick pause.
  const other = project();
  cache(other.caches, "claude", 98, NOW);
  cache(other.caches, "codex", 20, NOW);
  tagHold(other.root, "p", ["0070"], { words: "freeze", who: "user", waitsFor: "the user's go", thread: "pm-1", at: NOW });
  const t3b = fakeT3();
  await board(other.root, other.caches, t3b, { now: NOW }).tick();
  assert.ok(t3b.texts().every((c: { input?: string }) => /^Hold from the user: /.test(c.input ?? "")), "the hold's texts, no pause text");
  assert.equal(tagGo(other.root, "p").length, 1);
  await board(other.root, other.caches, t3b, { now: later(1) }).tick();
  assert.ok(t3b.texts().length > 0, "after the go the board pauses it");
});

test("the need notifier keeps limit keys while the limit pusher sends each once", async () => {
  const dir = mkdtempSync(join(scratch, "n-"));
  git(dir, "init", "-q");
  const file = join(dir, ".braid", "notified.json");
  const sent: string[] = [];
  const config = () => ({ enabled: true, server: "https://ntfy.example", topic: "t" });
  const send = async (_c: unknown, p: { title: string }) => void sent.push(p.title);
  const push = limitPusher({ file, config, send, token: () => null, warn: () => {} });
  const p = { key: "pause:claude:five_hour:x:paused", title: "claude paused until 12:55", body: "", tags: [], priority: "low", thread: null };
  push(p);
  await push.idle();
  push(p);
  await push.idle();
  assert.deepEqual(sent, ["claude paused until 12:55"]);
  // A refresh of the need notifier, with no need at all, keeps the limit key.
  const needs = notifier({ file, config, send, clear: async () => {}, token: () => null, warn: () => {} });
  needs({ repo: "r", github: { state: "ok" }, t3: { state: "ok" }, braids: [], programmes: [] });
  await needs.idle();
  assert.ok("pause:claude:five_hour:x:paused" in JSON.parse(readFileSync(file, "utf8")).keys);
});


test("a limit push whose send failed is sent again at the next refresh, and only then keyed", async () => {
  const dir = mkdtempSync(join(scratch, "r-"));
  git(dir, "init", "-q");
  const file = join(dir, ".braid", "notified.json");
  let down = true;
  const sent: string[] = [];
  const send = async (_c: unknown, p: { title: string }) => {
    if (down) {
      throw new Error("ntfy.example answered HTTP 502");
    }
    sent.push(p.title);
  };
  const warnings: string[] = [];
  const push = limitPusher({ file, config: () => ({ enabled: true, server: "https://ntfy.example", topic: "t" }), send, token: () => null, warn: (l: string) => warnings.push(l) });
  push({ key: "pause:claude:five_hour:x:resumed", title: "claude resumed", body: "", tags: [], priority: "default", thread: null });
  await push.idle();
  assert.deepEqual([sent, push.pending()], [[], 1]);
  assert.match(warnings[0] ?? "", /a limit push failed .*retrying at each refresh/);
  push.retry();
  await push.idle();
  assert.equal(push.pending(), 1, "still down: still pending, no key");
  down = false;
  push.retry();
  await push.idle();
  assert.deepEqual([sent, push.pending()], [["claude resumed"], 0]);
  assert.ok("pause:claude:five_hour:x:resumed" in JSON.parse(readFileSync(file, "utf8")).keys);
  push.retry();
  await push.idle();
  assert.equal(sent.length, 1, "sent once");
});

test("a board restart (braid board service restart, an update) keeps a running limits pause: the new board picks the record up from disk", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const t3 = fakeT3({ shown: () => ANSWERED() });
  const first = board(root, caches, t3, { now: NOW });
  await first.tick();
  await first.tick();
  const before = records(root);
  assert.equal(before.length, 1);
  assert.equal(before[0].replies.outcome, "paused");
  // The old board is gone; a new process starts ten minutes later, still before the resume time and still over.
  const later = new Date(NOW.getTime() + 10 * MIN);
  cache(caches, "claude", 99, later);
  const restarted = board(root, caches, t3, { now: later });
  await restarted.tick();
  assert.deepEqual(records(root), before, "the record is kept as it was");
  assert.equal(t3.texts().length, 3, "no second pause");
  assert.deepEqual(t3.resumes(), [], "nothing resumed early");
  assert.equal(pause.pauseView(records(root)[0], later).state, "paused");
});

test("0069/A: a limit push whose send fails while a refresh retries stays waiting and goes out at the next refresh, on a two-project board", async () => {
  const dirs = [mkdtempSync(join(scratch, "a-")), mkdtempSync(join(scratch, "b-"))];
  const files: string[] = dirs.map((d) => join(d as string, ".braid", "notified.json"));
  const sent: string[] = [];
  let release: (() => void) | undefined;
  let fail = true;
  const send = async (_c: unknown, p: { title: string }) => {
    if (fail) {
      await new Promise<void>((done) => (release = done));
      throw new Error("ntfy.example answered HTTP 502");
    }
    sent.push(p.title);
  };
  const config = () => ({ enabled: true, server: "https://ntfy.example", topic: "t" });
  const pushers = files.map((file) => limitPusher({ file, config, send, token: () => null, warn: () => {} }));
  // The board retries every project's pusher at each refresh, whichever project refreshed.
  const refresh = () => pushers.forEach((p) => p.retry());
  pushers[0]({ key: "pause:claude:five_hour:x:paused", title: "claude paused", body: "", tags: [], priority: "low", thread: null });
  refresh(); // the other project's refresh arrives while the first send is still in flight
  await new Promise((done) => setImmediate(done)); // the send has started and waits
  release?.();
  await pushers[0].idle();
  assert.equal(pushers[0].pending(), 1, "the failed send is still waiting");
  fail = false;
  refresh(); // the second project's refresh sends it
  await Promise.all(pushers.map((p) => p.idle()));
  assert.deepEqual(sent, ["claude paused"]);
  assert.equal(pushers[0].pending(), 0);
  assert.ok("pause:claude:five_hour:x:paused" in JSON.parse(readFileSync(files[0] as string, "utf8")).keys);
});

// ---- 0074/D: one resume path for the timer, early resume, the Resume now buttons and braid resume --limit.

/** A board record of `braid` on claude paused at `at`, with these targets (a PM target makes it PM-run). */
function boardRecord(root: string, braid: string, at: Date, targets: { thread: string; kind: string; item: string }[], extra: Record<string, unknown> = {}): void {
  setPause(root, { braid, reason: "limit", provider: "claude", window: "five_hour", label: "Session", usedPercent: 98, resetsAt: iso(50, at), resumeAt: iso(55, at), task: null, thread: "", by: "board", at: at.toISOString(), targets: targets.map((t) => ({ ...t, project: root })), replies: { sent: at.toISOString(), outcome: "paused", answered: 2, total: 2, got: [], failed: [], noAnswer: [], reason: null }, ...extra });
}
const AGENTS = [
  { thread: COORD, kind: "coordinator", item: "0070" },
  { thread: WORK, kind: "worker", item: "0070" },
];

test("Resume now on a braid without a PM sends each thread its resume text once and clears the record", async () => {
  const { root, caches } = project();
  // The reading is under the threshold but from before the pause began, so only the button resumes it.
  cache(caches, "claude", 40, later(-10));
  cache(caches, "codex", 20, NOW);
  boardRecord(root, "0070", later(-5), AGENTS);
  const t3 = fakeT3();
  const b = board(root, caches, t3, { now: NOW }, threads, false);
  const marked = await resumeAction(root, () => NOW)({ braid: "0070" });
  assert.deepEqual(marked, { ok: true, braids: ["0070"], mode: "direct" });
  assert.match(pause.pauseView(records(root)[0], NOW).note, /^resume asked for at \d\d:\d\d · the acting board sends it$/);
  await b.tick();
  assert.deepEqual(t3.resumes().map((c) => c.args[2]), [COORD, WORK], "each thread once");
  assert.equal(t3.texts().length, 0);
  assert.deepEqual(records(root), []);
  assert.equal(b.pushes.at(-1)?.title, "claude resumed");
});

test("Resume now on a PM-run braid sends the PM one message and nothing else until braid resume --limit; a programme's Resume now asks its PM once for all its braids", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  boardRecord(root, "0070", later(-5), [...AGENTS, { thread: "pm-1", kind: "pm", item: "0070" }]);
  const t3 = fakeT3();
  const b = board(root, caches, t3, { now: NOW });
  assert.equal((await resumeAction(root, () => NOW)({ braid: "0070" })).mode, "pm");
  await b.tick();
  await b.tick();
  assert.equal(t3.resumes().length, 0, "no agent hears from the board");
  assert.deepEqual(t3.texts().map((c) => c.args[2]), ["pm-1"]);
  assert.match(t3.texts()[0]?.input ?? "", /^Resume now, from the board \(the user asked\): claude reads Session 2% left\. Paused braid: 0070\. Resume each, in your order: braid resume <number> --limit/);
  assert.match(pause.pauseView(records(root)[0], NOW).note, /^asked the PM to resume at \d\d:\d\d$/);
  // Asked again from the programme's card: one more message, still none to the agents.
  const plan = async () => ({ programmes: [{ slug: "reliability", braids: ["0070", "0071"] }] });
  assert.deepEqual(await resumeAction(root, () => NOW)({ programme: "reliability" }, plan), { ok: true, braids: ["0070"], mode: "pm" });
  await b.tick();
  assert.deepEqual(t3.texts().map((c) => c.args[2]), ["pm-1", "pm-1"]);
  assert.equal(t3.resumes().length, 0);
  // The PM resumes it.
  await resumeLimitCommand(root, ["0070", "--limit"], { t3: t3.run, now: NOW });
  assert.deepEqual(t3.resumes().map((c) => c.args[2]), [COORD, WORK]);
  assert.deepEqual(records(root), []);
});

test("a fresh reading under the threshold resumes early, before the resume time; a reading from before the pause doesn't", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const t3 = fakeT3({ shown: () => ANSWERED() });
  const clock = { now: NOW };
  const b = board(root, caches, t3, clock, threads, false);
  await b.tick();
  await b.tick();
  assert.equal(records(root)[0].replies.outcome, "paused");
  // Two minutes on, a reading under the threshold but checked before the pause began: no resume.
  clock.now = later(2);
  cache(caches, "claude", 40, later(-5));
  await b.tick();
  assert.equal(t3.resumes().length, 0);
  // Five minutes on, a fresh reading at 40%: it resumes now, 50 minutes before its resume time.
  clock.now = later(5);
  cache(caches, "claude", 40, clock.now);
  await b.tick();
  assert.deepEqual(t3.resumes().map((c) => c.args[2]), [COORD, WORK]);
  assert.deepEqual(records(root), []);
  assert.deepEqual([b.pushes.at(-1)?.title, b.pushes.at(-1)?.body], ["claude resumed", "Session at 60% left after the reset. 0070 goes on."]);
});

test("a pause whose window no longer applies resumes at the next refresh, and its old steering banner goes with the record", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 30, NOW);
  cache(caches, "codex", 20, NOW);
  // The cursor "Other Models" pause from before #300: its window is not in the reading, its resume days away, an old 0-of-2 banner.
  boardRecord(root, "0070", later(-24 * 60), AGENTS, { window: "other_models", label: "Other Models", resumeAt: iso(8 * 24 * 60), replies: undefined, steering: { thread: "steer-0", link: null, provider: "claude", model: "m", started: later(-24 * 60).toISOString(), outcome: "partial", answered: 0, total: 2, children: [], noAnswer: ["0070"], reason: null, self: false } });
  assert.equal(records(root)[0].replies.answered, 0);
  const t3 = fakeT3();
  const b = board(root, caches, t3, { now: NOW }, threads, false);
  await b.tick();
  assert.deepEqual(t3.resumes().map((c) => c.args[2]), [COORD, WORK]);
  assert.deepEqual(records(root), [], "the record, and the banner read from it, are gone");
  const view = readLimitsView(root, threads(), new Map(), NOW, caches, HOME);
  assert.ok(!JSON.stringify(view).includes("0 of 2"), "no old banner");
});

test("braid resume --limit --all resumes every board pause: directly without a PM, by one PM message for a PM-run braid; a hold is never cleared by any resume", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 30, NOW);
  boardRecord(root, "0070", later(-5), [...AGENTS, { thread: "pm-1", kind: "pm", item: "0070" }]);
  boardRecord(root, "0071", later(-5), [{ thread: "work-71", kind: "worker", item: "0071" }]);
  const t3 = fakeT3();
  const out = await resumeLimitCommand(root, ["--limit", "--all"], { t3: t3.run, now: NOW });
  assert.deepEqual(t3.resumes().map((c) => c.args[2]), ["work-71"]);
  assert.deepEqual(t3.texts().map((c) => c.args[2]), ["pm-1"]);
  assert.match(out, /^0071 resumed: sent the resume text to 0071 worker \(work-71\); cleared /m);
  assert.match(out, /^0070: asked the PM to resume it$/m);
  assert.deepEqual(records(root).map((p: { braid: string }) => p.braid), ["0070"]);

  // A hold: Resume now refuses it, --all and the board leave it, braid resume --limit keeps it.
  const hold = { braid: "0071", reason: "hold", words: "freeze", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "pm-1", by: "pm", at: NOW.toISOString() };
  setPause(root, hold);
  await assert.rejects(resumeAction(root, () => NOW)({ braid: "0071" }), /0071 is held, not paused for a limit/);
  assert.match(await resumeLimitCommand(root, ["--limit", "--all"], { t3: t3.run, now: NOW }), /^0071: held, left alone$/m);
  assert.match(await resumeLimitCommand(root, ["0071", "--limit"], { t3: t3.run, now: NOW }), /is held, not paused for a limit/);
  const b = board(root, caches, t3, { now: later(120) }, threads, false);
  await b.tick();
  assert.equal(records(root).find((p: { braid: string }) => p.braid === "0071")?.reason, "hold");
  await assert.rejects(resumeLimitCommand(root, ["0071"], { t3: t3.run, now: NOW }), /usage: braid resume/);
});

test("Resume now on a stale over-threshold cache resumes without a new pause until a reading checked after the click; a fresh one still over pauses once", async () => {
  const { root, caches } = project();
  // T3's cache still holds the old reading, over the threshold, checked after the pause but before the click (the usage-reset case).
  cache(caches, "claude", 98, later(-2)); // checked 3 min before the click: fresh by the stale rule (10 min), over the threshold
  cache(caches, "codex", 20, NOW);
  boardRecord(root, "0070", later(-5), AGENTS);
  const t3 = fakeT3();
  const clock = { now: NOW };
  const b = board(root, caches, t3, clock, threads, false);
  await resumeAction(root, () => NOW)({ braid: "0070" });
  await b.tick();
  clock.now = later(1);
  await b.tick();
  assert.deepEqual(t3.resumes().map((c) => c.args[2]), [COORD, WORK]);
  assert.equal(t3.texts().length, 0, "no pause text on the stale reading");
  assert.deepEqual(records(root), []);
  // A reading checked after the click, still over: the board pauses once.
  clock.now = later(3);
  cache(caches, "claude", 98, clock.now);
  await b.tick();
  await b.tick();
  assert.deepEqual(t3.texts().map((c) => c.args[2]).sort(), [COORD, WORK].sort(), "each working thread its pause text once");
  assert.equal(records(root).length, 1);
});

test("braid resume --limit also holds off a new pause until a reading checked after it", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, later(-2)); // checked 3 min before the click: fresh by the stale rule (10 min), over the threshold
  cache(caches, "codex", 20, NOW);
  boardRecord(root, "0070", later(-5), AGENTS);
  const t3 = fakeT3();
  await resumeLimitCommand(root, ["0070", "--limit"], { t3: t3.run, now: NOW });
  const b = board(root, caches, t3, { now: later(1) }, threads, false);
  await b.tick();
  assert.equal(t3.texts().length, 0);
  assert.deepEqual(records(root), []);
});

test("everix4's cursor pause on Other Models (scoped out of its Cursor Models pool since #300) resumes at the next refresh and the chip is no longer paused", async () => {
  const { root, caches } = project();
  // BRAID.md runs cursor on a Cursor Models (auto pool) model, so the apiPercentUsed (Other Models) window no longer applies.
  writeFileSync(join(root, "BRAID.md"), "---\nmain: main\nmodels:\n  coordinator: claude / claude-opus-5-5 / effort=medium\n  worker: cursor / composer-2 / effort=medium\n---\n");
  cache(caches, "claude", 20, NOW);
  const cursorAt = iso(-1);
  writeFileSync(
    join(caches, "cursor.json"),
    JSON.stringify({ instanceId: "cursor", usageLimits: { checkedAt: cursorAt, windows: [
      { id: "apiPercentUsed", kind: "weekly", label: "Other Models", usedPercent: 100, resetsAt: "2026-12-03T08:48:27.000Z" },
      { id: "autoPercentUsed", kind: "weekly", label: "Cursor Models", usedPercent: 73.2, resetsAt: "2026-12-03T08:48:27.000Z" },
    ] } }),
  );
  // The record as the user's board holds it (everix4 0011, braid number aside): by the board, window apiPercentUsed at 100%,
  // resuming on Dec 3, with an old steering banner that no agent answered.
  setPause(root, {
    braid: "0070", reason: "limit", provider: "cursor", window: "apiPercentUsed", label: "Other Models", usedPercent: 100,
    resetsAt: "2026-12-03T08:48:27.000Z", resumeAt: "2026-12-03T08:53:27.000Z", task: null, thread: "", by: "board", at: iso(-3 * 24 * 60),
    targets: [{ thread: "cur-coord", kind: "coordinator", item: "0070", project: root }, { thread: "cur-work", kind: "worker", item: "0070", project: root }],
    steering: { thread: "steer-0", link: null, provider: "claude", model: "m", started: iso(-3 * 24 * 60), outcome: "partial", answered: 0, total: 2, children: [], noAnswer: ["0070"], reason: null, self: false },
  });
  const chip = () => readLimitsView(root, threads(), new Map(records(root).map((p: { braid: string }) => [p.braid, p])), NOW, caches, HOME).providers.find((p: { instanceId: string }) => p.instanceId === "cursor")?.state;
  assert.equal(chip(), "paused", "before: the chip reads paused from the record");
  const t3 = fakeT3();
  const b = board(root, caches, t3, { now: NOW }, threads, false);
  await b.tick();
  assert.deepEqual(t3.resumes().map((c) => c.args[2]), ["cur-coord", "cur-work"]);
  assert.deepEqual(records(root), [], "the record and its old banner are gone");
  assert.equal(chip(), "ok", "the chip's paused state ends");
  assert.equal(b.pushes.at(-1)?.title, "cursor resumed");
});

// 0074/E: blind limits warn loudly.
const { percent } = await load("../dist/braids/percent.js");
const { chipNote: noteOf, chipTitle, blindReason } = await load("../dist/board/limits-view.js");
const stateOfProvider = (root: string, caches: string, at: Date, id: string) => readLimitsView(root, threads(), new Map(), at, caches, HOME).providers.find((p: { instanceId: string }) => p.instanceId === id);

test("a cache 31 minutes stale on a provider in use reads blind and pushes once per spell; 9 minutes stale doesn't", async () => {
  const { root, caches } = project();
  cache(caches, "codex", 20, NOW);
  cache(caches, "claude", 40, later(-30)); // checked 31 minutes before NOW
  const p = stateOfProvider(root, caches, NOW, "claude");
  assert.equal(p.state, "blind");
  assert.equal(p.blindSince, later(-31).toISOString());
  assert.match(noteOf(p, NOW), /^blind since /);
  assert.match(blindReason(p, NOW), /^cache not updated since .*; restart T3$/);
  assert.match(chipTitle(p, NOW), /Nothing pauses on claude until it reads again/);
  const b = board(root, caches, fakeT3(), { now: NOW });
  await b.tick();
  await b.tick();
  const blind = b.blinds;
  assert.deepEqual([...new Set(blind.map((x) => x.key))], [`pause:blind:claude:${later(-31).toISOString()}`], "one key for the spell, so the pusher sends it once");
  assert.match(blind[0]?.title ?? "", /^claude: limits blind since /);
  assert.equal(blind[0]?.priority, "high");
  assert.deepEqual(records(root), [], "unknown never pauses");

  const fresh = project();
  cache(fresh.caches, "codex", 20, NOW);
  cache(fresh.caches, "claude", 40, later(-8)); // checked 9 minutes before NOW: still fresh
  assert.equal(stateOfProvider(fresh.root, fresh.caches, NOW, "claude").state, "ok");
  cache(fresh.caches, "claude", 40, later(-19)); // 20 minutes: stale, so unknown, but not yet blind
  assert.equal(stateOfProvider(fresh.root, fresh.caches, NOW, "claude").state, "unknown");
  const quiet = board(fresh.root, fresh.caches, fakeT3(), { now: NOW });
  await quiet.tick();
  assert.deepEqual(quiet.blinds, []);
});

test("a provider no thread uses, and an unsupported one, never read blind", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 40, NOW);
  cache(caches, "codex", 20, later(-120)); // stale for two hours, but no thread runs on codex here
  const idle = { ...threads(), threads: new Map([["0070", [{ id: WORK, role: "worker", pending: 0, link: null, provider: "claude" }]]]) };
  const view = readLimitsView(root, idle, new Map(), NOW, caches, HOME);
  assert.equal(view.providers.find((p: { instanceId: string }) => p.instanceId === "codex")?.state, "unknown");
  writeFileSync(join(caches, "codex.json"), JSON.stringify({ instanceId: "codex", usageLimits: { checkedAt: iso(-300), unavailable: { reason: "unsupported" } } }));
  const cursor = readLimitsView(root, threads(), new Map(), NOW, caches, HOME).providers.find((p: { instanceId: string }) => p.instanceId === "codex");
  assert.equal(cursor.state, "unmeasured");
  assert.equal(cursor.blindSince, null);
});

test("a reading that recovers ends the spell quietly, and a later spell pushes again", async () => {
  const { root, caches } = project();
  cache(caches, "codex", 20, NOW);
  cache(caches, "claude", 40, later(-30));
  const clock = { now: NOW };
  const b = board(root, caches, fakeT3(), clock);
  await b.tick();
  assert.equal(b.blinds.length, 1);
  cache(caches, "claude", 40, later(5)); // T3 is back
  clock.now = later(6);
  await b.tick();
  assert.equal(b.blinds.length, 1, "recovery sends nothing");
  clock.now = later(60); // the cache last updated at 12:09 and went stale again
  cache(caches, "codex", 20, later(60));
  await b.tick();
  const keys = new Set(b.blinds.map((x) => x.key));
  assert.equal(keys.size, 2, "the second spell has its own key");
});

test("the blind push is sent once through the limit pusher and its key kept across a restart", async () => {
  const dir = mkdtempSync(join(scratch, "b-"));
  git(dir, "init", "-q");
  const file = join(dir, ".braid", "notified.json");
  const sent: string[] = [];
  const config = () => ({ enabled: true, server: "https://ntfy.example", topic: "t" });
  const send = async (_c: unknown, p: { title: string }) => void sent.push(p.title);
  const out = steer.blindPush("claude", later(-31).toISOString(), "cache not updated since 11:29; restart T3", ["0070 worker"], NOW);
  for (let i = 0; i < 2; i++) {
    const push = limitPusher({ file, config, send, token: () => null, warn: () => {} });
    push(out);
    await push.idle();
  }
  assert.equal(sent.length, 1);
  assert.match(out.body, /Nothing pauses on claude while it is blind\. Running on it: 0070 worker\./);
});

test("braid limits prints the blind line for a cache stale over 30 minutes and still exits 0", () => {
  const { root, caches } = project();
  cache(caches, "codex", 20, NOW);
  cache(caches, "claude", 40, later(-30));
  const r = limitsCommand(root, [], { caches, now: NOW, home: HOME });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /verdict: unknown \(launch as usual\)[^\n]*\n  blind since \d{4}-\d\d-\d\d \d\d:\d\d: cache not updated since .*; restart T3/);
  cache(caches, "claude", 40, later(-19));
  assert.doesNotMatch(limitsCommand(root, [], { caches, now: NOW, home: HOME }).stdout, /blind since/);
});

test("every percent shown is a whole number, also for cursor's unrounded values", () => {
  assert.equal(percent(73.21908396946564), "73");
  assert.equal(percent(67.560833), "68");
  assert.equal(percent(70.4969465), "70");
  assert.equal(percent(0), "0");
  const { root, caches } = project();
  cache(caches, "codex", 20, NOW);
  cache(caches, "claude", 70.4969465, NOW, 67.560833);
  const p = stateOfProvider(root, caches, NOW, "claude");
  assert.match(chipTitle(p, NOW), /30% left of the session, holds at 10% left[^]*32% left of the week, holds at 10% left/);
  const cli = limitsCommand(root, ["claude"], { caches, now: NOW, home: HOME }).stdout;
  assert.match(cli, /\b30% left/);
  assert.doesNotMatch(cli, /70\.4969/);
  const record = { braid: "0070", provider: "claude", window: "five_hour", label: "Session", usedPercent: 73.21908396946564, resetsAt: null, resumeAt: iso(30), task: null, thread: "", by: "board", at: iso(0) };
  assert.equal(pause.usage(record), "claude Session 27% left");
  assert.match(steer.limitPush("extended", [record], NOW)?.body ?? "", /Session 27% left at the resume time/);
});

// ---- 0074/H: a failed pause's Needs You card has Resume now; a Done braid's board record goes with no send.

test("a failed pause puts the card in Needs You, and it still has Resume now", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const t3 = fakeT3({ failSend: new Set([COORD, WORK, "pm-1"]) });
  await board(root, caches, t3, { now: NOW }).tick();
  const [r] = records(root);
  assert.equal(r.replies.outcome, "failed");
  const card = toCard(braidsOf()[0], { status: { state: "ok" }, prs: new Map() }, undefined, { now: NOW, requests: new Map(), alarm: () => null, pauses: new Map([["0070", r]]) });
  assert.equal(card.lane, "Waiting");
  assert.equal(pause.resumeOnCard(card.pause, card.lane), true);
  assert.equal(pause.resumeOnCard(card.pause, "Done"), false);
  assert.equal(pause.resumeOnCard(null, "Waiting"), false);
});

test("a braid that turns Done during a pause loses its board record with no send and is left out of the PM's resume ask", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const pm = { thread: "pm-1", kind: "pm", item: "0070,0071" };
  boardRecord(root, "0070", later(-5), [...AGENTS, pm]);
  boardRecord(root, "0071", later(-5), [{ thread: "work-71", kind: "worker", item: "0071" }, pm]);
  const t3 = fakeT3();
  const clock = { now: NOW };
  const s = steerer({ home: HOME, t3: t3.run, now: () => clock.now, caches, warn: () => {} });
  // 0070 reads Done on the board (its PR merged); its brief doesn't say so yet.
  const tick = async () => {
    const seen = good(root, caches, clock.now);
    s.observe({ name: "p", root, repo: "repo", folder: () => root }, { ...seen, board: { ...seen.board, braids: [{ id: "0070", status: "Done" }] } });
    await s.idle();
  };
  await tick();
  assert.deepEqual(records(root).map((p: { braid: string }) => p.braid), ["0071"]);
  assert.deepEqual(t3.sends(), [], "cleared with no send");
  // A fresh reading under the threshold: the PM is asked for 0071 only.
  clock.now = later(5);
  cache(caches, "claude", 40, clock.now);
  await tick();
  assert.deepEqual(t3.texts().map((c) => c.args[2]), ["pm-1"]);
  assert.match(t3.texts()[0]?.input ?? "", /Paused braid: 0071\./);
  assert.deepEqual(t3.resumes(), []);
});

// ---- 0108: the window reopens: the board's timer resumes one record per gap, not all at once.

/** Three braids paused for claude, resume time passed at `late`, one worker each; the reading shows the window open again. */
function queued(root: string, caches: string, gapLine = ""): string[] {
  if (gapLine !== "") {
    const file = join(root, "BRAID.md");
    writeFileSync(file, readFileSync(file, "utf8").replace("---\nmain: main\n", `---\nmain: main\nlimits:\n${gapLine}\n`));
  }
  cache(caches, "codex", 20, NOW);
  const threadsOf = ["w-0070", "w-0071", "w-0072"];
  ["0070", "0071", "0072"].forEach((braid, i) => boardRecord(root, braid, later(-60), [{ thread: threadsOf[i] as string, kind: "worker", item: braid }]));
  return threadsOf;
}
const resumed = (t3: ReturnType<typeof fakeT3>) => t3.resumes().map((c) => c.args[2]);

test("three agents due at once are resumed at 0, 3 and 6 minutes, one per gap, in the records' order; the rest stay paused", async () => {
  const { root, caches } = project();
  const [a, b, c] = queued(root, caches);
  const t3 = fakeT3();
  const clock = { now: later(0) };
  const bd = board(root, caches, t3, clock, threads, false);
  const step = async (min: number) => {
    clock.now = later(min);
    cache(caches, "claude", 40, clock.now);
    cache(caches, "codex", 20, clock.now);
    await bd.tick();
    return resumed(t3);
  };
  assert.deepEqual(await step(0), [a], "the first at once");
  assert.deepEqual(await step(1), [a]);
  assert.deepEqual(await step(2.9), [a], "not before the gap");
  assert.deepEqual(records(root).map((r: { braid: string }) => r.braid), ["0071", "0072"]);
  assert.deepEqual(await step(3), [a, b]);
  assert.deepEqual(await step(5), [a, b]);
  assert.deepEqual(await step(6), [a, b, c]);
  assert.deepEqual(records(root), []);
});

test("limits.resumeGap in BRAID.md sets the gap; 0 resumes one per refresh", async () => {
  const { root, caches } = project();
  const [a, b, c] = queued(root, caches, "  resumeGap: 1");
  const t3 = fakeT3();
  const clock = { now: later(0) };
  const bd = board(root, caches, t3, clock, threads, false);
  const step = async (min: number) => {
    clock.now = later(min);
    cache(caches, "claude", 40, clock.now);
    await bd.tick();
    return resumed(t3);
  };
  assert.deepEqual(await step(0), [a]);
  assert.deepEqual(await step(0.5), [a]);
  assert.deepEqual(await step(1), [a, b]);
  assert.deepEqual(await step(2), [a, b, c]);
});

test("a restart mid-queue resends nothing and skips no one; the next record is taken at its first refresh", async () => {
  const { root, caches } = project();
  const [a, b, c] = queued(root, caches);
  const t3 = fakeT3();
  const clock = { now: later(0) };
  cache(caches, "claude", 40, clock.now);
  await board(root, caches, t3, clock, threads, false).tick();
  assert.deepEqual(resumed(t3), [a]);
  clock.now = later(1);
  cache(caches, "claude", 40, clock.now);
  const after = board(root, caches, t3, clock, threads, false);
  await after.tick();
  assert.deepEqual(resumed(t3), [a, b], "a new board has no gap to wait for: the record's own order stays");
  clock.now = later(4);
  cache(caches, "claude", 40, clock.now);
  await after.tick();
  assert.deepEqual(resumed(t3), [a, b, c]);
});

test("a send that fails has had its turn: the next record is resumed after the gap, and the failed one is retried at each refresh", async () => {
  const { root, caches } = project();
  const [a, b] = queued(root, caches);
  const t3 = fakeT3({ failSend: new Set([a as string]) });
  const clock = { now: later(0) };
  const bd = board(root, caches, t3, clock, threads, false);
  cache(caches, "claude", 40, clock.now);
  await bd.tick();
  assert.equal(records(root).find((r: { braid: string }) => r.braid === "0070")?.resuming?.failedSince != null, true, "pending on the record");
  clock.now = later(3);
  cache(caches, "claude", 40, clock.now);
  await bd.tick();
  assert.deepEqual(resumed(t3), [a, a, b], "the failed one retried, the next record after the gap");
  clock.now = later(3.5);
  cache(caches, "claude", 40, clock.now);
  await bd.tick();
  assert.deepEqual(resumed(t3), [a, a, b, a], "the retry doesn't wait for the gap");
});

test("Resume now is not held back by the gap", async () => {
  const { root, caches } = project();
  const [a, b] = queued(root, caches);
  const t3 = fakeT3();
  const clock = { now: later(0) };
  cache(caches, "claude", 40, clock.now);
  const bd = board(root, caches, t3, clock, threads, false);
  await bd.tick();
  await resumeAction(root, () => clock.now)({ braid: "0072" });
  clock.now = later(1);
  cache(caches, "claude", 40, clock.now);
  await bd.tick();
  assert.deepEqual(resumed(t3), [a, "w-0072"]);
  assert.ok(b);
});

// ---- 0108: the same, through the real notice gate: a failure reaches the sender, so the failed record keeps its failure state and the queue goes on.
const { noticeGate } = await load("../dist/board/notices.js");

/** Every send to `thread`, however it went (the gate sends its combined message on standard input). */
const toThread = (t3: ReturnType<typeof fakeT3>, thread: string) => t3.sends().filter((c) => c.args[2] === thread);

test("through the gate: a thread whose send fails has its failure recorded, and the other records are resumed on schedule", async () => {
  const { root, caches } = project();
  const [a, b, c] = queued(root, caches);
  const t3 = fakeT3({ failSend: new Set([a as string]) });
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  const clock = { now: later(0) };
  const bd = board(root, caches, t3, clock, threads, false, [], gate);
  for (const min of [0, 1, 2, 3, 4, 5, 6, 10, 20]) {
    clock.now = later(min);
    cache(caches, "claude", 40, clock.now);
    await bd.tick();
    if (min === 1) {
      const first = records(root).find((r: { braid: string }) => r.braid === "0070");
      assert.ok(first?.resuming?.failedSince != null, "the failure reached the record");
      assert.match(first?.resuming?.error ?? "", /unknown thread/);
      assert.match(pause.pauseView(first, clock.now).text, /resume pending: T3 unreachable since/);
    }
  }
  assert.equal(toThread(t3, b as string).length, 1, "0071 was resumed once");
  assert.equal(toThread(t3, c as string).length, 1, "0072 was resumed once");
  assert.deepEqual(records(root).map((r: { braid: string }) => r.braid), ["0070"], "only the failing one is still pending");
  // It is still retried at each refresh: more sends to it, none dropped.
  assert.ok(toThread(t3, a as string).length >= 4);
});

test("through the gate: a failed resume send is delivered once when T3 is back, and the record clears", async () => {
  const { root, caches } = project();
  const [a] = queued(root, caches);
  const failing = new Set([a as string]);
  const t3 = fakeT3({ failSend: failing });
  const gate = noticeGate(t3.run, { flushAfterMs: 0 });
  const clock = { now: later(0) };
  const bd = board(root, caches, t3, clock, threads, false, [], gate);
  for (const min of [0, 1, 2]) {
    clock.now = later(min);
    cache(caches, "claude", 40, clock.now);
    await bd.tick();
  }
  assert.ok(records(root).some((r: { braid: string }) => r.braid === "0070"));
  failing.clear();
  for (const min of [3, 4, 5, 6]) {
    clock.now = later(min);
    cache(caches, "claude", 40, clock.now);
    await bd.tick();
  }
  const sent = toThread(t3, a as string);
  assert.equal(sent.at(-1)?.input?.startsWith("Resume"), true, "the resume text");
  assert.equal(records(root).some((r: { braid: string }) => r.braid === "0070"), false, "cleared");
  const okAfter = sent.filter((c) => c.input !== undefined).length;
  clock.now = later(15);
  await bd.tick();
  assert.equal(toThread(t3, a as string).length, sent.length, "not sent again once delivered");
  assert.ok(okAfter > 0);
});

// 0135/H: a listed project that can't be read doesn't stop the pause of the others.
for (const [how, broken] of [
  ["whose BRAID.md can't be opened", () => {
    const root = mkdtempSync(join(scratch, "broken-"));
    mkdirSync(join(root, "BRAID.md"));
    return root;
  }],
  ["whose folder is missing", () => join(scratch, "gone")],
] as const) {
  for (const saved of [false, true]) {
    test(`at 99% the healthy project pauses with a second listed project ${how}, ${saved ? "with" : "without"} limits.json`, async () => {
      const { root, caches } = project();
      cache(caches, "claude", 99, NOW);
      cache(caches, "codex", 20, NOW);
      writeFileSync(join(HOME, "projects.json"), JSON.stringify({ version: 1, projects: [{ name: "healthy", path: root }, { name: "broken", path: broken() }] }));
      if (saved) {
        writeFileSync(join(HOME, "limits.json"), JSON.stringify({ version: 1, sessionLeft: 10, weeklyLeft: 10 }));
      }
      try {
        await board(root, caches, fakeT3(), { now: NOW }).tick();
        assert.deepEqual(records(root).map((r: { braid: string }) => r.braid), ["0070"]);
      } finally {
        rmSync(join(HOME, "projects.json"), { force: true });
        rmSync(join(HOME, "limits.json"), { force: true });
      }
    });
  }
}

test("a project the pause step can't read is skipped with one warning over several refreshes", async () => {
  const { root, caches } = project();
  cache(caches, "claude", 98, NOW);
  cache(caches, "codex", 20, NOW);
  const stale = good(root, caches, NOW);
  rmSync(join(root, "BRAID.md"));
  mkdirSync(join(root, "BRAID.md"));
  const warnings: string[] = [];
  const s = steerer({ home: HOME, t3: fakeT3().run, now: () => NOW, caches, warn: (l: string) => warnings.push(l) });
  for (let i = 0; i < 3; i++) {
    s.observe({ name: "p", root, repo: "repo", folder: () => root }, stale);
    await s.idle();
  }
  assert.equal(warnings.filter((w) => w.includes("the limits pause skips")).length, 1, warnings.join("\n"));
});

// 0135/I: a listed project whose folder is missing from the start is left out of the step, and every other project's step goes on.
for (const order of ["first", "last"] as const) {
  test(`a missing project handed to the pause step ${order} stops nobody: the healthy one is paused, counted, held and resumed, with one warning`, async () => {
    const { root, caches } = project();
    cache(caches, "claude", 99, NOW);
    cache(caches, "codex", 20, NOW);
    setPause(root, { braid: "0071", reason: "hold", words: "freeze", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "user-thread-1", by: "pm", at: NOW.toISOString() });
    const shown = new Map<string, unknown>();
    const t3 = fakeT3({ shown: (id) => shown.get(id) });
    const clock = { now: NOW };
    const warnings: string[] = [];
    const s = steerer({ home: HOME, t3: t3.run, now: () => clock.now, caches, warn: (l: string) => warnings.push(l) });
    const gone = join(scratch, "gone-project");
    const missing = () => s.observe({ name: "gone-project", root: gone, repo: "gone", folder: () => gone }, { braids: [], t3: threads(), sig: { plans: [] }, board: { braids: [], limits: null, programmes: [] } });
    const healthy = () => s.observe({ name: "p", root, repo: "repo", folder: () => root }, good(root, caches, clock.now, threads(), false));
    const tick = async () => {
      for (const observe of order === "first" ? [missing, healthy] : [healthy, missing]) {
        observe();
      }
      await s.idle();
    };
    const limitPause = () => records(root).find((r: { braid: string }) => r.braid === "0070");
    await tick();
    assert.equal(limitPause()?.reason, "limit", warnings.join("\n"));
    assert.ok(t3.texts().some((c) => c.args[2] === "work-71" && /^Hold from the PM: /.test(c.input ?? "")), "the held braid's worker got the hold text");
    shown.set(COORD, ANSWERED());
    shown.set(WORK, ANSWERED());
    clock.now = later(3);
    await tick();
    assert.equal(limitPause()?.replies.outcome, "paused", "the replies are counted");
    clock.now = later(60);
    cache(caches, "claude", 2, clock.now);
    await tick();
    assert.deepEqual(t3.resumes().map((c) => c.args[2]), [COORD, WORK], "resumed");
    assert.equal(warnings.filter((w) => w.includes("gone-project")).length, 1, warnings.join("\n"));
    assert.match(warnings.find((w) => w.includes("gone-project")) ?? "", /the project gone-project can't be read; it is left alone until it reads \(its folder is missing\)/);
    assert.equal(warnings.filter((w) => w.includes("the limits pause failed")).length, 0, warnings.join("\n"));
  });
}

// 0135/I: the leases read the records project by project, so a missing project doesn't hide a provider only a record names.
for (const order of ["first", "last"] as const) {
  test(`an acting board with a missing project listed ${order} still takes a provider known only from a board record and resumes it`, async () => {
    const { root, caches } = project();
    cache(caches, "claude", 2, NOW);
    boardRecord(root, "0070", later(-60), AGENTS);
    const t3 = fakeT3();
    const acting = actingBoard({ home: mkdtempSync(join(scratch, "home-")), staleMs: 90_000, now: () => NOW });
    const s = steerer({ home: HOME, t3: t3.run, now: () => NOW, caches, acting, warn: () => {} });
    const gone = join(scratch, "gone-project");
    const missing = () => s.observe({ name: "gone-project", root: gone, repo: "gone", folder: () => gone }, { braids: [], t3: threads(), sig: { plans: [] }, board: { braids: [], limits: null, programmes: [] } });
    const healthy = () => {
      const g = good(root, caches, NOW, threads(), false);
      s.observe({ name: "p", root, repo: "repo", folder: () => root }, { ...g, board: { ...g.board, limits: null } });
    };
    for (const observe of order === "first" ? [missing, healthy] : [healthy, missing]) {
      observe();
    }
    await s.idle();
    assert.deepEqual(t3.resumes().map((c) => c.args[2]), [COORD, WORK], "resumed");
  });
}
