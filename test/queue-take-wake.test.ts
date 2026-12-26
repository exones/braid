// 0162/H: `braid queue --take` skips held and blocked braids, and the board's queue wake tells the PM when the line changes while a slot is free.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { git, load, world } from "./support/done-fixtures.ts";
import { configureRepo } from "./support/git-setup.ts";
import { tagGo, tagHold } from "./support/tagged-holds.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Q: any = await load("../../dist/commands/queue.js");
const Holds: any = await load("../../dist/braids/holds.js");
const Qw: any = await load("../../dist/board/queuewake.js");
const Plan: any = await load("../../dist/braids/plan.js");
const Plans: any = await load("../../dist/board/plans.js");
const Branches: any = await load("../../dist/braids/branches.js");
const Pause: any = await load("../../dist/board/pause.js");
const Requests: any = await load("../../dist/braids/requests.js");

const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const T0 = new Date("2026-12-15T10:00:00.000Z");

const PLAN = [
  "---",
  "programme: demo",
  "title: Demo",
  "goal: A demo programme",
  `thread: ${PM}`,
  "limit: 2",
  "state: running",
  "hold:",
  "next: P2 after P1",
  "digest: 10:00 · 1 running",
  "rows:",
  "  - P1 | 0001 | Alpha | running",
  "  - P2 | 0003 | Gamma | planned",
  "  - P3 | 0004 | Delta | planned",
  "---",
  "",
  "# Demo",
  "",
].join("\n");

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

/** The fixture world plus Planned braids 0003, 0004 (rows of pm/demo) and 0005 (no programme), and pm/demo checked out in the PM's worktree. */
function programme() {
  const w = world();
  for (const [n, slug] of [["0003", "gamma"], ["0004", "delta"], ["0005", "eps"]] as const) {
    put(w.root, `braids/${n}-${slug}/brief.md`, brief(n, "Planned"));
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", PLAN);
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  const opts = { gh: w.opts.gh, now: () => T0, env: {} };
  const remoteFile = (): string => w.show("pm/demo", "pm/demo.md");
  const queueOf = (): string[] => Plan.parsePlan(remoteFile(), "pm/demo.md").queue.map((e: any) => e.braid);
  const tip = (): string => git(w.root, "--git-dir", w.remote, "rev-parse", "pm/demo").trim();
  /** The last commit on the remote: its subject, the files it changes, and its changed lines. */
  const last = () => ({
    subject: git(w.root, "--git-dir", w.remote, "log", "-1", "--format=%s", "pm/demo").trim(),
    files: git(w.root, "--git-dir", w.remote, "diff", "--name-only", "pm/demo~1", "pm/demo").trim().split("\n"),
    changed: git(w.root, "--git-dir", w.remote, "diff", "-U0", "pm/demo~1", "pm/demo", "--", "pm/demo.md")
      .split("\n")
      .filter((l) => /^[-+](?![-+]{2})/.test(l)),
  });
  return { w, pm, opts, remoteFile, queueOf, tip, last };
}

/** Every changed line is the queue key or one of its items. */
const onlyQueueLines = (changed: readonly string[]): boolean => changed.length > 0 && changed.every((l) => /^[-+](queue:|  - \d{4}( \S+)?)$/.test(l));

const HOLD = (words: string) => ({ words, who: "user", waitsFor: null, thread: "", at: T0 });
/** Queues 0003, 0004 (in that order) through the command, as the user would. */
const queued = () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  Q.queueCommand(p.w.root, ["4"], p.opts);
  return p;
};
const take = (p: ReturnType<typeof programme>, opts: object = {}) => Q.queueCommand(p.w.root, ["--take"], { ...p.opts, limited: () => false, ...opts });

test("--take skips a braid with its own hold, names it and leaves the line in order (0162/H)", () => {
  const p = queued();
  Holds.holdBraid(p.w.root, "0003", HOLD("freeze"));
  const out = take(p);
  assert.equal(out.stdout, "0004\n");
  assert.match(out.stderr, /^skipped 0003: held \(freeze\); it stays in the line\ntook 0004 from the line of pm\/demo \(\w+\); 1 left; if it isn't started, put it back: braid queue 0004 --at 1\n/);
  assert.deepEqual(p.queueOf(), ["0003"], "the held braid stays, where it was");
  assert.ok(onlyQueueLines(p.last().changed), "the take changes only queue lines");
});

test("--take skips a braid held by a record of its programme from before 0180 and with it the whole line, and a coordinator limit hold; nothing when nothing can start", () => {
  const p = queued();
  tagHold(p.w.root, "demo", ["0003"], HOLD("wait for the account"));
  const out = take(p);
  assert.equal(out.stdout, "", "the one tagged record is the programme's hold: 0004 is held too (0180)");
  assert.match(out.stderr, /skipped 0003: held[^\n]*wait for the account/);
  assert.deepEqual(p.queueOf(), ["0003", "0004"]);
  tagGo(p.w.root, "demo");
  Holds.holdBraid(p.w.root, "0003", HOLD("freeze"));
  const before = p.tip();
  const limited = take(p, { limited: () => true });
  assert.deepEqual([limited.stdout, p.queueOf(), p.tip()], ["", ["0003", "0004"], before]);
  assert.match(limited.stderr, /skipped 0003: held[^\n]*\nskipped 0004: the coordinator's provider is paused for a limit; it stays in the line\nnothing startable in the line of pm\/demo \(2 skipped\); nothing taken\n$/);
});

test("--take skips a braid blocked by a dependency on a braid not Done, and takes the next", () => {
  const p = queued();
  put(p.w.root, "braids/0003-gamma/brief.md", brief("0003", "Planned").replace("dependencies: []", "dependencies: ['0001']"));
  git(p.w.root, "add", "-A");
  git(p.w.root, "commit", "-q", "-m", "0003 depends on 0001");
  const out = take(p);
  assert.equal(out.stdout, "0004\n");
  assert.match(out.stderr, /skipped 0003: blocked by 0001; it stays in the line\n/);
  assert.deepEqual(p.queueOf(), ["0003"]);
});

test("--take on the first startable braid works as before and an empty line still says so", () => {
  const p = queued();
  assert.equal(take(p).stdout, "0003\n");
  assert.equal(take(p).stdout, "0004\n");
  assert.deepEqual([take(p).stdout, take(p).stderr], ["", "the line of pm/demo is empty; nothing taken\n"]);
});

test("the PM's own change ends its commit subject with (by the PM); a user's does not", () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], { ...p.opts, env: { T3CODE_THREAD_ID: PM } });
  assert.equal(p.last().subject, "docs(pm): demo queue 0003 at 1 (by the PM)");
  Q.queueCommand(p.w.root, ["4"], { ...p.opts, env: { T3CODE_THREAD_ID: "c0001111-aaaa-4bbb-8ccc-333333333333" } });
  assert.equal(p.last().subject, "docs(pm): demo queue 0004 at 2");
});

/** A board refresh as the queue wake sees it: the plans as read, the programme card, T3's thread states. */
async function refresh(p: ReturnType<typeof programme>, wake: any, card: object = {}) {
  const good = { board: { programmes: [{ slug: "demo", limit: 2, running: 1, held: null, paused: false, ...card }] }, sig: { plans: await Plans.readPlans(p.w.root) }, t3: { states: new Map() }, braids: Branches.loadKnownBraids(p.w.root), github: { prs: new Map() } };
  await wake({ root: p.w.root, good }, T0, () => undefined);
}
function runner() {
  const sent: string[][] = [];
  let fail = false;
  const run = async (_root: string, args: string[]) => {
    if (fail) {
      return { status: 1, stdout: "", stderr: "t3 down" };
    }
    sent.push(args);
    return { status: 0, stdout: "", stderr: "" };
  };
  return { run, sent, failing: (v: boolean) => (fail = v) };
}

test("the queue wake sends the PM one message per change while a slot is free, none at the first sight, for removals, the PM's own change or without a free slot", async () => {
  const p = programme();
  const t = runner();
  const wake = Qw.queueWaker(t.run);
  await refresh(p, wake);
  assert.equal(t.sent.length, 0, "first sight is the baseline");
  Q.queueCommand(p.w.root, ["3"], p.opts);
  await refresh(p, wake);
  assert.deepEqual(t.sent, [["thread", "send", PM, "Queue: 0003 queued at place 1 of pm/demo; a slot is free."]]);
  await refresh(p, wake);
  assert.equal(t.sent.length, 1, "one change wakes once");
  Q.queueCommand(p.w.root, ["4"], p.opts);
  await refresh(p, wake, { running: 2 });
  assert.equal(t.sent.length, 1, "no free slot: none");
  Q.queueCommand(p.w.root, ["--take"], p.opts);
  await refresh(p, wake);
  assert.equal(t.sent.length, 1, "a take only removes");
  Q.queueCommand(p.w.root, ["3", "--at", "1"], { ...p.opts, env: { T3CODE_THREAD_ID: PM } });
  await refresh(p, wake);
  assert.equal(t.sent.length, 1, "the PM's own change wakes nobody");
  Q.queueCommand(p.w.root, ["--order", "4,3"], p.opts);
  await refresh(p, wake);
  assert.equal(t.sent.at(-1)?.[3], "Queue: the line of pm/demo was reordered; first in line: 0004; a slot is free.");
});

test("a failed queue wake is tried again at the next refresh, and sent once", async () => {
  const p = programme();
  const t = runner();
  const wake = Qw.queueWaker(t.run);
  await refresh(p, wake);
  Q.queueCommand(p.w.root, ["3"], p.opts);
  t.failing(true);
  await refresh(p, wake);
  t.failing(false);
  await refresh(p, wake);
  await refresh(p, wake);
  assert.equal(t.sent.length, 1);
});

test("the queue wake doesn't name a held braid as first: it names the first that can start, or says none can (0170/D)", async () => {
  const p = programme();
  const t = runner();
  const wake = Qw.queueWaker(t.run, () => false);
  await refresh(p, wake);
  Q.queueCommand(p.w.root, ["3"], p.opts);
  await refresh(p, wake);
  Holds.holdBraid(p.w.root, "0003", HOLD("freeze"));
  Q.queueCommand(p.w.root, ["4"], p.opts);
  await refresh(p, wake);
  assert.equal(t.sent.at(-1)?.[3], "Queue: 0004 queued at place 2 of pm/demo; a slot is free. First startable: 0004 (0003: held).");
  Holds.holdBraid(p.w.root, "0004", HOLD("freeze"));
  Q.queueCommand(p.w.root, ["--order", "4,3"], p.opts);
  await refresh(p, wake);
  assert.equal(t.sent.at(-1)?.[3], "Queue: the line of pm/demo was reordered; a slot is free. Nothing in the line can start now (0004: held).");
});

test("braid status says the board set a hold that records no thread, without an empty thread (0170/D)", () => {
  const record = Holds.holdRecord("0003", HOLD("freeze"));
  const view = { record, text: "Held by you since 10:00", state: "paused", phase: "paused" };
  assert.match(Pause.statusLine(view, T0), /^Held by you since 10:00 \(set on the board at \d\d:\d\d\)$/);
  const box = Pause.pauseBox(view, T0);
  assert.doesNotMatch(box.foot, /thread/);
});

test("lineChange and queueMessage name what was queued and what is first", () => {
  assert.deepEqual(Qw.lineChange(["0003"], ["0004", "0003"]), { added: ["0004"], reordered: false });
  assert.deepEqual(Qw.lineChange(["0003", "0004"], ["0004", "0003"]), { added: [], reordered: true });
  assert.equal(Qw.queueMessage("demo", ["0003", "0004"], { added: ["0004"], reordered: false }), "Queue: 0004 queued at place 2 of pm/demo; a slot is free. First in line: 0003.");
});

// 0135/J: with the pace `on` a take needs a free place, and the PM hears of a free place instead of a free slot.
const Gate: any = await load("../../dist/pace/gate.js");
const State: any = await load("../../dist/pace/state.js");
const Reviews: any = await load("../../dist/braids/reviews.js");
const PROVIDER = "claude_w";
/** A home whose acting board counted `taken` places in use of `places`, and a worker model for the repository. */
function paced(p: ReturnType<typeof programme>, places: number, taken: readonly object[], mode = "on", when = T0): string {
  put(p.w.root, "BRAID.md", `---\nmain: main\nmodels:\n  worker: ${PROVIDER} / claude-sonnet-5-5 / effort=medium\n---\n`);
  const home = join(dirname(p.w.root), "home");
  put(home, "pace.json", JSON.stringify({ version: 1, mode, settings: {}, providers: { [PROVIDER]: { places, taken, takenAt: when.toISOString() } } }));
  put(home, `acting/provider-${PROVIDER}.json`, JSON.stringify({ key: `provider-${PROVIDER}`, label: PROVIDER, board: "b", pid: process.pid, port: 1, started: when.toISOString(), heartbeat: when.toISOString() }));
  return home;
}
const FULL = [{ project: "api", id: "0009" }];
const turnsIn = (home: string) => State.readPace(home).providers[PROVIDER].turns.map((t: any) => [t.braid, t.state]);

test("--take without a free place takes nothing, says why with the places, and leaves the line and pace.json as they were", () => {
  const p = queued();
  const home = paced(p, 1, FULL);
  const [tip, file] = [p.tip(), State.readPace(home)];
  const out = take(p, { home });
  assert.equal(out.stdout, "");
  assert.equal(out.stderr, `skipped 0003: no free place on ${PROVIDER}; it stays in the line\nskipped 0004: no free place on ${PROVIDER}; it stays in the line\nno free place on ${PROVIDER}: 1 allowed, 1 taken (api 0009); nothing taken\n`);
  assert.deepEqual([p.queueOf(), p.tip(), State.readPace(home)], [["0003", "0004"], tip, file]);
  for (const mode of ["shadow", "off"]) {
    const q = queued();
    const h = paced(q, 1, FULL, mode);
    const said = take(q, { home: h });
    assert.equal(said.stdout, "0003\n", mode);
    assert.doesNotMatch(said.stderr, /place on/);
    assert.deepEqual(turnsIn(h), []);
  }
});

test("a take keeps the free place for the launch of its braid, so a second take gets none", () => {
  const p = queued();
  const home = paced(p, 2, FULL);
  assert.equal(take(p, { home }).stdout, "0003\n");
  assert.deepEqual(turnsIn(home), [["0003", "taken"]]);
  const second = take(p, { home });
  assert.equal(second.stdout, "");
  assert.match(second.stderr, /2 allowed, 1 taken \(api 0009\), and what is free is kept for 0003 of pm\/demo until 10:30Z; nothing taken/);
  const project = Gate.projectName(p.w.root, home);
  assert.equal(Gate.claimPlace({ provider: PROVIDER, project, item: "0003", programme: "demo", started: false }, null, { home, now: T0 }).kind, "free");
  assert.deepEqual([turnsIn(home), State.readPace(home).providers[PROVIDER].claims.map((c: any) => c.id)], [[], ["0003"]]);
});

test("two programmes' takes at the same moment: one gets the last place, the other takes nothing and leaves its line as it is", async () => {
  const p = programme();
  Q.queueCommand(p.w.root, ["3"], p.opts);
  const base = dirname(p.w.root);
  const two = join(base, "pm-two");
  git(p.w.root, "worktree", "add", "-q", "-b", "pm/two", two, "origin/main");
  put(two, "pm/two.md", PLAN.replace("programme: demo", "programme: two").replace(/rows:\n[^]*?---/, "rows:\n  - P1 | 0005 | Eps | planned\nqueue:\n  - 0005\n---"));
  git(two, "add", "-A");
  git(two, "commit", "-q", "-m", "docs(pm): two plan");
  git(two, "push", "-q", "-u", "origin", "pm/two");
  git(p.w.root, "push", "-q", "origin", "HEAD:braid/0001-alpha");
  // Each PM works in a checkout of its own.
  const other = join(base, "other");
  git(base, "clone", "-q", "-b", "braid/0001-alpha", p.w.remote, "other");
  configureRepo(other, { user: ["t", "t@example.com"] });
  const home = paced(p, 1, []);
  put(other, "BRAID.md", `---\nmain: main\nmodels:\n  worker: ${PROVIDER} / claude-sonnet-5-5 / effort=medium\n---\n`);
  assert.equal(Gate.projectName(other, home), Gate.projectName(p.w.root, home));
  const file = join(base, "take.mjs");
  writeFileSync(file, `import { existsSync, writeFileSync } from "node:fs";
const [, , queue, root, slug, home, now] = process.argv;
const { queueCommand } = await import(queue);
writeFileSync(home + "/ready-" + slug, "");
const until = Date.now() + 30000;
while (!existsSync(home + "/go") && Date.now() < until);
const gh = () => ({ status: 0, stdout: "[]", stderr: "" });
process.stdout.write(JSON.stringify(queueCommand(root, ["--take", "--programme", slug], { gh, now: () => new Date(now), env: {}, limited: () => false, home })));`);
  const queue = new URL("../dist/commands/queue.js", import.meta.url).href;
  const one = (root: string, slug: string): Promise<{ stdout: string; stderr: string }> =>
    new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [file, queue, root, slug, home, T0.toISOString()], { stdio: ["ignore", "pipe", "inherit"] });
      let out = "";
      child.stdout.on("data", (d) => (out += String(d)));
      child.on("error", reject);
      child.on("close", (code) => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`take of ${slug} exited ${code}`))));
    });
  const both = Promise.all([one(p.w.root, "demo"), one(other, "two")]);
  const until = Date.now() + 25_000;
  while (!["demo", "two"].every((s) => existsSync(join(home, `ready-${s}`))) && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 20));
  }
  writeFileSync(join(home, "go"), "");
  const said = await both;
  const lines = [p.queueOf(), Plan.parsePlan(p.w.show("pm/two", "pm/two.md"), "pm/two.md").queue.map((e: any) => e.braid)];
  const won = said[0].stdout === "" ? 1 : 0;
  assert.deepEqual([said[won]?.stdout, said[1 - won]?.stdout], [won === 0 ? "0003\n" : "0005\n", ""], JSON.stringify(said));
  assert.match(said[1 - won]?.stderr ?? "", /1 allowed, 0 taken, and what is free is kept for .*; nothing taken\n$/);
  assert.deepEqual([lines[won], lines[1 - won]], [[], [won === 0 ? "0005" : "0003"]]);
  assert.deepEqual(turnsIn(home), [[won === 0 ? "0003" : "0005", "taken"]]);
});

test("a take whose worker's provider isn't named goes ahead and says so in one line, only with the mode on", () => {
  for (const [mode, note] of [["on", "note: the places on the worker's provider aren't known (BRAID.md names no provider for it), so nothing waited for one\n"], ["shadow", ""]] as const) {
    const p = queued();
    const home = paced(p, 1, FULL, mode);
    put(p.w.root, "BRAID.md", "---\nmain: main\n---\n");
    const out = take(p, { home });
    assert.equal(out.stdout, "0003\n");
    assert.ok(out.stderr.startsWith(`${note}took 0003 `), out.stderr);
  }
});

test("--take <number> without a free place is refused; with --over-places it goes and tells the coordinator to launch with the flag", () => {
  const p = queued();
  const home = paced(p, 1, FULL);
  const named = (...more: string[]) => Q.queueCommand(p.w.root, ["--take", "4", ...more], { ...p.opts, limited: () => false, home });
  assert.throws(() => named(), /1 allowed, 1 taken \(api 0009\), so 0004 stays in the line: --over-places takes it all the same/);
  assert.deepEqual(p.queueOf(), ["0003", "0004"]);
  const out = named("--over-places");
  assert.equal(out.stdout, "0004\n");
  assert.match(out.stderr, /taken all the same \(--over-places\)[^]*no place is free and the user asked for it by name, so launch 0004 with --over-places/);
  assert.throws(() => Q.queueCommand(p.w.root, ["--take", "--over-places"], p.opts), /--over-places goes with --take <number>/);
});

test("--take gives a started braid first, and one whose next step needs no place without a free one", () => {
  const p = queued();
  Q.queueCommand(p.w.root, ["1"], p.opts);
  assert.equal(take(p, { home: paced(p, 2, FULL) }).stdout, "0001\n", "started, though last in the line");
  const q = queued();
  Q.queueCommand(q.w.root, ["1"], q.opts);
  Reviews.recordReview(q.w.root, "0001/A", "mcp:child:worker0042", T0.toISOString(), null, "worker");
  const home = paced(q, 1, FULL);
  assert.equal(take(q, { home }).stdout, "0001\n", "its worker is there already, so its PR is what waits");
  assert.deepEqual(turnsIn(home), []);
});

test("--take: a quiet item needs a free place to go on, and one worked on in the last 24 hours needs none", () => {
  // Two days after the fixture's commits, which carry the real time.
  const later = new Date(Date.now() + 48 * 3_600_000);
  const went = (hours: number, places: number, mode = "on") => {
    const p = queued();
    Q.queueCommand(p.w.root, ["1"], p.opts);
    Reviews.recordReview(p.w.root, "0001/A", "mcp:child:worker0042", new Date(later.getTime() - hours * 3_600_000).toISOString(), null, "worker");
    const home = paced(p, places, FULL, mode, later);
    const out = take(p, { home, now: () => later });
    return [out.stdout, turnsIn(home), p.queueOf()];
  };
  assert.deepEqual(went(25, 1), ["", [], ["0003", "0004", "0001"]], "quiet, no free place: it stays in the line");
  assert.deepEqual(went(25, 2), ["0001\n", [["0001", "taken"]], ["0003", "0004"]], "quiet, a free place: kept for its launch");
  assert.deepEqual(went(23, 1), ["0001\n", [], ["0003", "0004"]], "worked on yesterday: as before");
  assert.deepEqual(went(25, 1, "shadow"), ["0003\n", [], ["0004", "0001"]], "shadow: the line's own order, not started braids first, and no place is checked or kept though all are taken");
});

test("--take: after an answer, a braid whose item was quiet for two days needs no free place", async () => {
  // Two days after the fixture's commits and the worker's launch, which carry the real time.
  const later = new Date(Date.now() + 48 * 3_600_000);
  const went = (answer: boolean) => {
    const p = queued();
    Q.queueCommand(p.w.root, ["1"], p.opts);
    Reviews.recordReview(p.w.root, "0001/A", "mcp:child:worker0042", new Date().toISOString(), null, "worker");
    if (answer) {
      Requests.recordEnded(p.w.root, { id: "0001", kind: "question", text: "which one?", at: new Date().toISOString(), thread: null }, { state: "answered", who: "user", text: "the first", at: new Date(later.getTime() - 3_600_000).toISOString() });
    }
    return take(p, { home: paced(p, 1, FULL, "on", later), now: () => later }).stdout;
  };
  assert.equal(went(false), "", "quiet for two days, no free place");
  assert.equal(went(true), "0001\n");
});

test("while the places are known no message says a slot is free; the PM whose turn it is gets one, also over a restart and a failed send", async () => {
  const p = programme();
  const home = paced(p, 1, FULL);
  const t = runner();
  let wake = Qw.queueWaker(t.run, () => false, { home });
  await refresh(p, wake);
  Q.queueCommand(p.w.root, ["3"], p.opts);
  await refresh(p, wake);
  assert.deepEqual(t.sent, [], "every place is taken");
  const turn = { project: Gate.projectName(p.w.root, home), programme: "demo", braid: "0003", started: false, state: "new", at: T0.toISOString() };
  State.updatePace((pace: any) => ({ pace: { ...pace, providers: { [PROVIDER]: { ...pace.providers[PROVIDER], places: 2, turns: [turn, { ...turn, project: "api" }] } } }, result: undefined }), home);
  t.failing(true);
  await refresh(p, wake);
  t.failing(false);
  await refresh(p, wake);
  wake = Qw.queueWaker(t.run, () => false, { home });
  await refresh(p, wake);
  await refresh(p, wake);
  assert.deepEqual(t.sent, [["thread", "send", PM, `Queue: a place is free on ${PROVIDER}; the next is 0003 of pm/demo (new): braid queue --take --programme demo. It is kept for 30 minutes, then another programme may get it.`]]);
  assert.deepEqual(turnsIn(home), [["0003", "told"], ["0003", "new"]], "the other project's turn is its own waker's");
  State.updatePace((pace: any) => ({ pace: { ...pace, mode: "shadow" }, result: undefined }), home);
  Q.queueCommand(p.w.root, ["4"], p.opts);
  await refresh(p, wake);
  assert.match(t.sent.at(-1)?.[3] ?? "", /0004 queued at place 2 of pm\/demo; a slot is free/, "the mode changed: as before");
});

test("who waits for a place: the first startable of a line that needs one, a started braid first; no held braid, no programme at its limit", async () => {
  const p = queued();
  paced(p, 1, FULL);
  Q.queueCommand(p.w.root, ["1"], p.opts);
  const waiting = async (card: object = {}, now = T0) => {
    const good = { board: { programmes: [{ slug: "demo", limit: 2, running: 1, held: null, paused: false, ...card }], braids: [{ id: "0001", status: "Working", done: 0 }] }, sig: { now, plans: await Plans.readPlans(p.w.root) }, t3: { states: new Map() }, braids: Branches.loadKnownBraids(p.w.root), github: { prs: new Map() } };
    return Qw.waitersOf([{ name: "shop", root: p.w.root, good }, { name: "again", root: p.w.root, good }], () => false).map((w: any) => [w.project, w.braid, w.started, w.provider]);
  };
  assert.deepEqual(await waiting(), [["shop", "0001", true, PROVIDER]]);
  assert.deepEqual(await waiting({ running: 2 }), []);
  assert.deepEqual(await waiting({ paused: true }), []);
  Reviews.recordReview(p.w.root, "0001/A", "mcp:child:worker0042", T0.toISOString(), null, "worker");
  assert.deepEqual(await waiting(), [["shop", "0003", false, PROVIDER]], "0001 goes on with its worker");
  assert.deepEqual(await waiting({}, new Date(Date.now() + 48 * 3_600_000)), [["shop", "0001", true, PROVIDER]], "0001 is quiet: it waits for a place");
  Holds.holdBraid(p.w.root, "0001", HOLD("freeze"));
  Holds.holdBraid(p.w.root, "0003", HOLD("freeze"));
  assert.deepEqual(await waiting(), [["shop", "0004", false, PROVIDER]], "a held braid is never started by a free place");
});
