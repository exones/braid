// 0180/A: a programme's hold is one switch, the `hold:` line of its plan on pm/<slug>: one commit, nothing on its braids, later braids and
// sprinters held too; the lanes and the line before, during and after it; "only" and "first"; what the command refuses; Hold all as the
// same switch one level up; the records from before 0180, and plans that can't be read. Each test has its own repository with a remote.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { git, load, world } from "./support/done-fixtures.ts";
import { tagHold } from "./support/tagged-holds.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Switch: any = await load("../../dist/board/switch.js");
const Holding: any = await load("../../dist/board/holding.js");
const Holds: any = await load("../../dist/braids/holds.js");
const Store: any = await load("../../dist/braids/pauses.js");
const Pauses: any = await load("../../dist/commands/pauses.js");
const Q: any = await load("../../dist/commands/queue.js");
const Start: any = await load("../../dist/commands/start.js");
const Launch: any = await load("../../dist/commands/launch.js");
const Life: any = await load("../../dist/braids/lifecycle.js");
const Plan: any = await load("../../dist/braids/plan.js");
const Plans: any = await load("../../dist/board/plans.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Reviews: any = await load("../../dist/braids/reviews.js");
const { readInputs, readStartContext }: any = await load("../../dist/board/inputs.js");
const { readSignals }: any = await load("../../dist/board/signals.js");
const { deriveBoard }: any = await load("../../dist/board/model.js");
const { combine }: any = await load("../../dist/board/combined.js");
const { loadLiveBraids }: any = await load("../../dist/braids/branches.js");
const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const at = (min: number): Date => new Date(NOW.getTime() + min * 60_000);

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const brief = (id: string, status: string) => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;

/** A braid for each lane one can start in; 0012 and 0013 are in the line. */
const BRAIDS: Record<string, string> = {
  "0010": "In Progress", // Working, its coordinator and worker run
  "0011": "In Progress", // Working, nothing runs
  "0012": "Planned",
  "0013": "Planned",
  "0014": "In Progress", // Needs You: an open question
  "0015": "Planned", // Not started
  "0016": "In Progress", // held on its own, where a test holds it
  "0017": "Done",
};
const OPEN = Object.keys(BRAIDS).filter((n) => n !== "0017");
const planText = (rows: Record<string, string> = BRAIDS, queue: readonly string[] = ["0012", "0013"], extra: readonly string[] = []): string =>
  ["---", "programme: demo", "title: Demo", "goal: G", `thread: ${PM}`, "limit: 2", "state: running", ...extra, "rows:", ...Object.entries(rows).map(([n, s], i) => `  - P${i + 1} | ${n} | T ${n} | ${s === "Done" ? "done" : s === "Planned" ? "planned" : "running"}`), "queue:", ...queue.map((n) => `  - ${n}`), "---", "", "# Demo", ""].join("\n");

/** The fixture world (its 0001 and 0002 are in no programme) with these braids and their plan on pm/demo, pushed. */
function demo(braids: Record<string, string> = BRAIDS, plan = planText(braids)) {
  const w = world();
  for (const [n, s] of Object.entries(braids)) {
    put(w.root, `braids/${n}-b/brief.md`, brief(n, s));
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", plan);
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  const remote = (...args: string[]): string => git(w.root, "--git-dir", w.remote, ...args);
  const count = (branch: string): number => (remote("for-each-ref", `refs/heads/${branch}`) === "" ? 0 : Number(remote("rev-list", "--count", branch)));
  const file = (): any => Plan.parsePlan(w.show("pm/demo", "pm/demo.md"), "pm/demo.md");
  const sends: { thread: string; input: string }[] = [];
  const run = async (_root: string, args: string[], input?: string) => {
    if (args[1] === "send") {
      sends.push({ thread: args[2] ?? "", input: input ?? args[3] ?? "" });
      return { status: 0, stdout: "{}", stderr: "" };
    }
    return args[1] === "list" ? { status: 0, stdout: "[]", stderr: "" } : { status: 1, stdout: "", stderr: "unexpected" };
  };
  const gh = () => ({ status: 0, stdout: "[]", stderr: "" });
  return {
    root: w.root, w, pm, gh, run, sends,
    opts: { gh, t3: run, now: at(5) },
    queue: (): string[] => file().queue.map((e: any) => e.braid),
    plan: file,
    commits: () => ({ plan: count("pm/demo"), record: count("braid-records") }),
    /** Every ref of the remote and of the repository: what a refusal must leave alone. */
    refs: (): string => `${remote("for-each-ref")}\n${git(w.root, "for-each-ref")}`,
    subject: (branch: string): string => remote("log", "-1", "--format=%s", branch),
    /** The PM's own edit of the plan, from its worktree, pushed. */
    edit: (text: (old: string) => string): void => {
      git(pm, "pull", "-q", "--ff-only");
      put(pm, "pm/demo.md", text(readFileSync(join(pm, "pm/demo.md"), "utf8")));
      git(pm, "commit", "-q", "-am", "docs(pm): edit");
      git(pm, "push", "-q");
    },
    /** The braids held with their programme, as this repository reads it now. */
    held: (now = at(1)): string[] => [...Holds.holdsAt(w.root, Plans.readPlansSync(w.root), [], now)].filter(([, p]: any) => p.via === "programme").map(([n]: any) => n).sort(),
  };
}
type Demo = ReturnType<typeof demo>;
const H = (words = "usage pause", min = 0) => ({ words, who: "user", waitsFor: null, thread: "", at: at(min) });
const holdDemo = (d: Demo, h: object = H()) => Switch.holdProgramme(d.root, "demo", h, { gh: d.gh });
const take = (d: Demo, ...args: string[]) => Q.queueCommand(d.root, ["--take", ...args], { gh: d.gh, now: () => at(2), env: {}, limited: () => false });
const startSrc = (d: Demo) => ({ gh: d.gh, t3: d.run, live: async () => ({ threads: [] }) });

/** T3 as the board reads it: 0010's coordinator and worker run while `busy`, their turns since `turn`; every other coordinator is idle. */
function t3(busy = true, turn: Date | null = null): any {
  const co = (n: string) => ({ id: `co-${n}`, link: null, provider: "claude", model: null });
  return {
    status: { state: "ok" },
    coordinators: new Map(busy ? [["0010", co("0010")]] : []),
    idleCoordinators: new Map(["0010", "0011", "0012", "0013", "0014", "0016"].filter((n) => n !== "0010" || !busy).map((n) => [n, co(n)])),
    threads: new Map(busy ? [["0010", [{ id: "work-0010", role: "worker", pending: 0, link: null, provider: "codex" }]]] : []),
    idle: new Map(),
    states: new Map([[PM, "idle"]]),
    links: new Map(),
    ...(turn === null ? {} : { turns: new Map(["co-0010", "work-0010"].map((id) => [id, { startedAt: turn.toISOString() }])) }),
  };
}
async function boardOf(d: Demo, read: any, now = at(1)): Promise<any> {
  const good = await readInputs({
    braids: () => loadLiveBraids(d.root),
    github: () => ({ status: { state: "ok" }, prs: new Map() }),
    t3: async () => read,
    signals: (g: any) => readSignals(d.root, g, now),
    plans: () => Plans.readPlans(d.root),
    start: () => readStartContext(d.root),
  });
  return deriveBoard("repo", good.braids, good.github, good.t3, { ...good.sig, now }, good.start).board;
}
/** Each braid's lane, and its place in the line when it has one. */
const lanes = (b: any): Record<string, string> => Object.fromEntries(b.braids.filter((c: any) => c.id in BRAIDS).map((c: any) => [c.id, `${c.lane}${c.queue === null ? "" : ` ${c.queue.place}`}`]));
const cardOf = (b: any, n: string): any => b.braids.find((c: any) => c.id === n);

test("a programme's hold is one commit on pm/<slug> and none on braid-records; it holds every open braid, one added later and a sprinter's too; a braid's own hold outlives the release", () => {
  const d = demo();
  put(d.root, "braids/0018-later/brief.md", brief("0018", "Planned"));
  put(d.root, "braids/0019-sprint/brief.md", brief("0019", "In Progress"));
  Reviews.recordReview(d.root, "0019", "sprinter-19", NOW.toISOString(), null, "sprinter", PM);
  Holds.holdBraid(d.root, "0016", H("its own reason", -10));
  const before = d.commits();
  const out = holdDemo(d);
  assert.deepEqual(d.commits(), { plan: before.plan + 1, record: before.record });
  assert.deepEqual([out.done, out.braids, out.own.map((p: any) => p.braid)], ["held", ["0010", "0011", "0012", "0013", "0014", "0015", "0019"], ["0016"]]);
  assert.match(d.subject("pm/demo"), /^docs\(pm\): demo held, queue 0010,0011,0014 at the front/);
  assert.deepEqual([d.plan().hold.words, d.plan().hold.since, d.plan().state], ["usage pause (held by the user)", NOW.toISOString(), "running"], "today's line format, with who in the words");
  assert.deepEqual(Store.loadPauses(d.root).pauses.map((p: any) => p.braid), ["0016"], "nothing is written on a braid");
  assert.deepEqual(d.held(), ["0010", "0011", "0012", "0013", "0014", "0015", "0019"]);
  // One added to the plan later is held with it, with nothing written for it.
  d.edit((t) => t.replace("\nqueue:", "\n  - P9 | 0018 | Later | planned\nqueue:"));
  assert.ok(d.held().includes("0018"));
  const held = d.commits();
  Switch.releaseProgramme(d.root, "demo", { now: at(2), gh: d.gh });
  assert.deepEqual(d.commits(), { plan: held.plan + 1, record: held.record }, "the release is one commit too");
  assert.match(d.subject("pm/demo"), /^docs\(pm\): demo released/);
  const left = Holds.holdsAt(d.root, Plans.readPlansSync(d.root), [], at(3));
  assert.deepEqual([...left].map(([n, p]: any) => [n, p.words]), [["0016", "its own reason"]]);
});

test("the lanes and the line before, under and after a programme's hold, one braid per lane it can start in", async () => {
  const d = demo();
  Rec.openRequest(d.root, { id: "0014", kind: "question", text: "Which one?", at: at(-5).toISOString(), thread: "co-0014" });
  Holds.holdBraid(d.root, "0016", H("its own reason", -10));
  const before = await boardOf(d, t3(), at(-1));
  assert.deepEqual(lanes(before), { "0010": "In Progress", "0011": "In Progress", "0012": "Queued 1", "0013": "Queued 2", "0014": "In Progress", "0015": "To Do", "0016": "Held", "0017": "Done" });
  holdDemo(d);
  const busy = await boardOf(d, t3(), at(1));
  assert.deepEqual(lanes(busy), { "0010": "In Progress 1", "0011": "Queued 2", "0012": "Queued 4", "0013": "Queued 5", "0014": "Queued 3", "0015": "To Do", "0016": "Held", "0017": "Done" });
  assert.deepEqual([cardOf(busy, "0010").heldWith.stopping, cardOf(busy, "0010").waitsOn.words, cardOf(busy, "0011").heldWith.stopping], [true, "stopping for the hold", false]);
  for (const n of ["0010", "0011", "0012", "0013", "0014", "0015"]) {
    const { by, programme, words, who, waitsFor } = cardOf(busy, n).heldWith;
    assert.deepEqual([by, programme, words, who, waitsFor, cardOf(busy, n).pause], ["programme", "demo", "usage pause", "you", null, null], n);
  }
  assert.equal(cardOf(busy, "0017").heldWith, undefined, "Done is over");
  assert.equal(cardOf(busy, "0014").need.text, "Which one?", "still to be answered");
  for (const n of ["0012", "0015"]) {
    assert.match(cardOf(busy, n).start.reason, /programme demo is held/, `${n}: Start is off`);
  }
  // The step ended: Working is empty of it, and it waits first in the line.
  const stopped = await boardOf(d, t3(false), at(2));
  assert.deepEqual(lanes(stopped), { ...lanes(busy), "0010": "Queued 1" });
  // Released: the same columns and order; the started ones wait first for the PM's continue.
  Switch.releaseProgramme(d.root, "demo", { t3: t3(false), now: at(3), gh: d.gh });
  const after = await boardOf(d, t3(false), at(4));
  assert.deepEqual(lanes(after), lanes(stopped));
  assert.deepEqual(after.braids.filter((c: any) => c.heldWith !== undefined), []);
  assert.equal(cardOf(after, "0012").start.reason, cardOf(before, "0012").start.reason);
  assert.deepEqual([busy.programmes[0].section, busy.programmes[0].held.words, after.programmes[0].held], ["held", "usage pause", null], "0014's question is Not active under the hold, so the programme isn't in Needs you (0202); its braid's card still is");
  assert.equal(after.programmes[0].section, "working", "released, 0014 waits in the line, so its question is still Not active");
});

test("a release while a braid's agents still run leaves it Working and takes it out of the line; the others keep their order", async () => {
  const d = demo();
  holdDemo(d);
  assert.deepEqual(d.queue(), ["0010", "0011", "0014", "0016", "0012", "0013"]);
  const before = d.commits();
  const out = Switch.releaseProgramme(d.root, "demo", { t3: t3(), now: at(3), gh: d.gh });
  assert.deepEqual([d.queue(), d.commits().plan - before.plan], [["0011", "0014", "0016", "0012", "0013"], 1]);
  assert.deepEqual(out.line.map((l: any) => `${l.braid}:${l.place}`).sort(), ["0011:1", "0012:4", "0013:5", "0014:2", "0016:3"]);
  const b = await boardOf(d, t3(), at(4));
  assert.deepEqual([cardOf(b, "0010").lane, cardOf(b, "0010").queue, cardOf(b, "0010").waitsOn], ["In Progress", null, null]);
});

test("every card and queue row says its project and its programme, or that it has none, in every lane and under a hold", async () => {
  const d = demo(BRAIDS, planText().replace("\nqueue:", "\n  - P9 | - | Later | planned\nqueue:\n  - P9"));
  Holds.holdBraid(d.root, "0016", H("its own reason", -10));
  for (const hold of ["none", "the programme", "Hold all", "an unreadable plan"]) {
    if (hold === "the programme") {
      holdDemo(d);
    } else if (hold === "Hold all") {
      Holds.holdAll(d.root, ["0010"], H("all", 1));
    } else if (hold === "an unreadable plan") {
      d.edit((t) => t.replace("state: running", "state: nonsense"));
    }
    const board = await boardOf(d, t3(), at(2));
    const all = combine([{ name: "shop", repo: "repo", board, readAt: NOW.getTime(), failure: null, problems: [] }], false, [], NOW.getTime());
    assert.ok(all.braids.length >= 10, "every braid has its card");
    for (const c of all.braids) {
      // A plan that can't be read names its braids through the hold it gives them: a Done one, and one held on its own, aren't among those.
      const known = c.id in BRAIDS && !(hold === "an unreadable plan" && c.id === "0017");
      assert.deepEqual([c.project, c.programme], ["shop", known ? "demo" : null], `${hold}: ${c.id} in ${c.lane}`);
    }
    if (hold !== "an unreadable plan") {
      assert.deepEqual(all.queueRows.map((r: any) => [r.project, r.programme, r.row]), [["shop", "demo", "P9"]], hold);
    }
  }
});

test("only <n> runs that braid alone: one event in its own file, out of the line, the programme stays held; the programme's next hold covers it again", async () => {
  const d = demo();
  holdDemo(d);
  const before = d.commits();
  const out = await Pauses.releaseCommand(d.root, ["11", "--only"], d.opts);
  assert.match(out, /^0011 runs despite the hold: pm\/demo stays held, until its next hold\n/);
  assert.deepEqual(d.commits(), { plan: before.plan + 1, record: before.record + 1 });
  assert.equal(d.queue().includes("0011"), false, "out of the line");
  assert.deepEqual(d.held(at(6)), OPEN.filter((n) => n !== "0011"));
  const card = cardOf(await boardOf(d, t3(), at(6)), "0011");
  assert.deepEqual([card.lane, card.heldWith, card.despite.programme], ["In Progress", undefined, "demo"]);
  // Again changes nothing more, and the rest of the line stays.
  const refs = d.refs();
  await assert.rejects(Pauses.releaseCommand(d.root, ["11", "--only"], d.opts), /0011 .*nothing changed/);
  assert.equal(take(d).stdout, "");
  assert.equal(d.refs(), refs);
  // The next hold, even from a machine whose clock is behind, holds it again with nothing to clean up.
  Switch.releaseProgramme(d.root, "demo", { now: at(7), gh: d.gh });
  holdDemo(d, H("again", 2));
  assert.deepEqual(d.held(at(8)), OPEN);
});

test("release --programme --first <n> ends the hold with <n> at the front and the rest in order; what can't go first changes nothing", async () => {
  const d = demo();
  Holds.holdBraid(d.root, "0016", H("its own reason", -10));
  holdDemo(d);
  const refs = d.refs();
  for (const [n, why] of [
    ["17", /0017 can't go first: it is Done; nothing was released/],
    ["16", /0016 can't go first: it has a hold of its own \(braid release 0016\)/],
    ["2", /0002 can't go first: it has no row in the plan of pm\/demo/],
  ] as const) {
    await assert.rejects(Pauses.releaseCommand(d.root, ["--programme", "demo", "--first", n], d.opts), why);
  }
  assert.equal(d.refs(), refs);
  const out = await Pauses.releaseCommand(d.root, ["--programme", "demo", "--first", "13"], d.opts);
  assert.match(out, /^demo released: 0010, 0011, 0012, 0013, 0014, 0015; a braid's own hold stays\n/);
  assert.deepEqual([d.queue(), d.held(), d.plan().hold], [["0013", "0010", "0011", "0014", "0012"], [], null]);
  assert.match(d.subject("pm/demo"), /^docs\(pm\): demo released, queue order 0013,0010,0011,0014,0012/);
});

test("braid release <n> under a switch, and cases it doesn't know, exit with an error, change nothing and say what to type", () => {
  const d = demo();
  holdDemo(d);
  const refs = d.refs();
  const cli = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd: d.root, encoding: "utf8" });
  const plain = cli("release", "11");
  assert.notEqual(plain.status, 0);
  assert.equal(plain.stdout, "");
  assert.match(plain.stderr, /0011 is held with its programme pm\/demo \(usage pause\); nothing changed/);
  assert.match(plain.stderr, /braid release 0011 --only /);
  assert.match(plain.stderr, /braid release --programme demo --first 0011 /);
  for (const args of [["release", "11", "--first", "12"], ["release", "--programme", "demo", "--only"], ["release", "11", "--only", "--programme", "demo"], ["release", "--first", "11"]]) {
    const r = cli(...args);
    assert.notEqual(r.status, 0, args.join(" "));
    assert.match(r.stderr, /braid release/, args.join(" "));
  }
  assert.equal(d.refs(), refs);
});

test("the board's Go says the same: a plain Go of a held braid is refused with both ways, only and first do them", async () => {
  const d = demo();
  holdDemo(d);
  const go = Holding.goAction(d.root, d.run, () => t3(false), () => at(3), d.gh);
  const refs = d.refs();
  await assert.rejects(go({ braid: "0013" }), /--only[^]*--first 0013/);
  await assert.rejects(go({ programme: "demo", first: "13" }), /first is a braid number/);
  assert.equal(d.refs(), refs);
  await go({ braid: "0013", only: true });
  assert.ok(!d.queue().includes("0013") && !d.held(at(4)).includes("0013"));
  await go({ programme: "demo", first: "0012" });
  assert.deepEqual([d.queue()[0], d.held(at(4))], ["0012", []]);
});

test("a programme's Release and Go are refused, and write nothing, while T3 has to be asked about a thread of one of its braids; the refresh after, they go (0097/D)", async () => {
  for (const left of ["unasked", "remembered"]) {
    const d = demo();
    holdDemo(d);
    // 0010's worker runs, and this read doesn't show it: taken for idle, 0010 would go back into the line.
    const partial = { ...t3(false), [left]: new Set(["0010", "0012", "0099"]) };
    const refs = d.refs();
    const again = /nothing was released: T3 has to be asked about every thread of 0010, 0012 first; try again after the next refresh/;
    assert.throws(() => Switch.releaseProgramme(d.root, "demo", { t3: partial, now: at(3), gh: d.gh }), again, left);
    const go = (read: object) => Holding.goAction(d.root, d.run, () => read, () => at(3), d.gh)({ programme: "demo" });
    await assert.rejects(go(partial), again, left);
    assert.deepEqual([d.refs(), d.sends], [refs, []], `${left}: nothing written, nobody told`);
    await go(t3());
    assert.deepEqual([d.queue().includes("0010"), d.held(at(4))], [false, []], left);
  }
});

test("queue --take <n> takes the named braid out of the line and prints the go to send; a held one is refused with both commands", async () => {
  const d = demo();
  const out = take(d, "13");
  assert.equal(out.stdout, "0013\n");
  assert.match(out.stderr, /took 0013 from the line of pm\/demo/);
  assert.deepEqual(d.queue(), ["0012"]);
  assert.equal(cardOf(await boardOf(d, t3()), "0013").queue, null);
  holdDemo(d);
  const refs = d.refs();
  assert.throws(() => take(d, "12"), /0012 can't start: held[^]*braid release 0012 --only[^]*braid release --programme demo --first 0012/);
  const none = take(d);
  assert.deepEqual([none.stdout, (none.stderr.match(/^skipped \d{4}: held/gm) ?? []).length], ["", d.queue().length]);
  assert.equal(d.refs(), refs);
});

test("2026-12-18: a braid a Go put in the line and that then runs without a take doesn't say it goes back to the line", async () => {
  const d = demo(BRAIDS, planText(BRAIDS, ["0012"]));
  holdDemo(d);
  // Released with T3 unread: 0010 stays in the line. Told to continue, its agents run again, a later turn than the place.
  Switch.releaseProgramme(d.root, "demo", { now: at(3), gh: d.gh });
  assert.equal(d.queue()[0], "0010");
  const running = cardOf(await boardOf(d, t3(true, at(10)), at(11)), "0010");
  assert.deepEqual([running.lane, running.waitsOn], ["In Progress", null]);
  // Queued while that turn already ran (Back to the queue): then the words are true.
  const back = cardOf(await boardOf(d, t3(true, at(-10)), at(11)), "0010");
  assert.deepEqual([back.lane, back.waitsOn.words], ["In Progress", "back to the line after this step"]);
});

const MANY = Object.fromEntries(Array.from({ length: 38 }, (_, i) => [`01${String(i).padStart(2, "0")}`, i % 3 === 0 ? "In Progress" : "Planned"]));

test("upgrade: 38 records tagged with a programme read as its one hold, start nothing, and go with one release", async () => {
  const d = demo(MANY, planText(MANY, Object.keys(MANY).filter((_, i) => i % 3 !== 0)));
  const all = Object.keys(MANY);
  const [only = ""] = all.slice(1);
  tagHold(d.root, "demo", all, H());
  assert.equal(Store.loadPauses(d.root).pauses.length, 38);
  const b = await boardOf(d, { ...t3(false), idleCoordinators: new Map() }, at(1));
  assert.deepEqual(b.braids.filter((c: any) => c.id in MANY && c.heldWith?.programme !== "demo").map((c: any) => c.id), [], "each is held with its programme");
  assert.deepEqual(b.braids.filter((c: any) => c.lane === "Held").map((c: any) => c.id), [], "none in Held on its own");
  assert.deepEqual([b.programmes[0].held.words, b.programmes[0].held.since, b.programmes[0].held.braids.length], ["usage pause", NOW.toISOString(), 38]);
  const refs = d.refs();
  assert.deepEqual([take(d).stdout, d.held()], ["", all]);
  await assert.rejects(Start.startCommand(d.root, [only], startSrc(d), {}), /is held with its programme pm\/demo/);
  await assert.rejects(Pauses.releaseCommand(d.root, [only], d.opts), /--only/);
  assert.equal(d.refs(), refs);
  // "Only" one of them: the rest stay held.
  await Pauses.releaseCommand(d.root, [only, "--only"], d.opts);
  assert.deepEqual(d.held(at(6)), all.filter((n) => n !== only));
  const before = d.commits();
  const out = await Pauses.releaseCommand(d.root, ["--programme", "demo"], { ...d.opts, now: at(7) });
  assert.match(out, /^demo released: 0100, /);
  assert.deepEqual([d.held(at(8)), Store.loadPauses(d.root).pauses, d.commits().record - before.record], [[], [], 1], "all records cleared in one commit");
});

test("a plan that can't be read, or whose copies diverged with either held, reads held: nothing is taken, started or let run", async () => {
  // Unreadable, with no hold in it at all.
  const bad = demo();
  bad.edit((t) => t.replace("state: running", "state: nonsense"));
  for (const n of OPEN) {
    assert.ok(bad.held().includes(n), `${n}: its text names it`);
  }
  const refs = bad.refs();
  await assert.rejects(Start.startCommand(bad.root, ["0012"], startSrc(bad), {}), /0012 is held with its programme pm\/demo[^]*nothing was started/);
  assert.throws(() => Switch.letOnly(bad.root, "0012", at(2), bad.gh), /nothing changed/);
  assert.throws(() => holdDemo(bad), /repair the plan first/);
  assert.equal(bad.refs(), refs);
  // The hold is on origin; the local branch has a commit of its own that says nothing of it.
  const apart = demo();
  holdDemo(apart);
  git(apart.pm, "commit", "-q", "--allow-empty", "-m", "docs(pm): a local edit");
  assert.deepEqual(apart.held(), OPEN);
  assert.equal(take(apart).stdout, "");
  assert.equal((await boardOf(apart, t3(false))).braids.filter((c: any) => c.heldWith?.programme === "demo").length, OPEN.length, "the board reads it held too");
  // And the other way round: held by hand in the local copy only.
  const local = demo();
  Q.queueCommand(local.root, ["15"], { gh: local.gh, now: () => NOW, env: {} });
  put(local.pm, "pm/demo.md", readFileSync(join(local.pm, "pm/demo.md"), "utf8").replace("state: running", "state: running\nhold: 2026-12-20T09:00:00Z by hand"));
  git(local.pm, "commit", "-q", "-am", "docs(pm): held by hand");
  assert.deepEqual(local.held(), OPEN);
});

test("Hold all is one switch: one commit, braids added later held too; Go all ends only that and leaves a programme's and a braid's own hold", async () => {
  const d = demo();
  Holds.holdBraid(d.root, "0016", H("its own reason", -10));
  const open = (...more: string[]) => ["0001", "0002", ...OPEN, ...more];
  const before = d.commits();
  Holds.holdAll(d.root, open(), H("restart"));
  assert.deepEqual(d.commits(), { plan: before.plan, record: before.record + 1 });
  put(d.root, "braids/0020-later/brief.md", brief("0020", "Planned"));
  const holds = (...more: string[]): Map<string, any> => Holds.holdsAt(d.root, Plans.readPlansSync(d.root), open(...more), at(1));
  assert.deepEqual([...holds("0020").keys()].sort(), open("0020"), "the one added after it too");
  assert.equal(holds("0020").get("0020").via, "all");
  const b = await boardOf(d, t3(), at(1));
  assert.deepEqual([b.holdAll.on.words, cardOf(b, "0020").heldWith.by, cardOf(b, "0016").lane, cardOf(b, "0010").heldWith.stopping], ["restart", "all", "Held", true]);
  assert.deepEqual([cardOf(b, "0001").lane, cardOf(b, "0001").queue], ["Queued", null], "started, in no programme: it waits in Queued without a place");
  await assert.rejects(Start.startCommand(d.root, ["0020"], startSrc(d), {}), /0020 is held by Hold all/);
  holdDemo(d, H("usage pause", 2));
  await Pauses.releaseCommand(d.root, ["--all"], d.opts);
  const left = holds("0020");
  assert.equal(left.has("0020") || left.has("0001"), false);
  assert.deepEqual([left.get("0016").words, left.get("0012").via, left.get("0012").heldAll], ["its own reason", "programme", undefined]);
});

test("only <n> under Hold all runs it alone until the next Hold all", async () => {
  const d = demo();
  const held = (): string[] => [...Holds.holdsAt(d.root, Plans.readPlansSync(d.root), ["0001", "0015"], at(20)).keys()].sort();
  Holds.holdAll(d.root, ["0001", "0015"], H("restart"));
  await Pauses.releaseCommand(d.root, ["1", "--only"], d.opts);
  assert.deepEqual(held(), ["0015"]);
  Holds.goAll(d.root);
  Holds.holdAll(d.root, ["0001", "0015"], H("restart", 10));
  assert.deepEqual(held(), ["0001", "0015"]);
});

test("a hold that can't reach origin holds nothing; a release half done still holds and a second try finishes it", () => {
  const d = demo();
  const url = git(d.root, "remote", "get-url", "origin");
  const refs = d.refs();
  git(d.root, "remote", "set-url", "origin", join(dirname(d.root), "no-such.git"));
  assert.throws(() => holdDemo(d), /nothing was held/);
  git(d.root, "remote", "set-url", "origin", url);
  assert.deepEqual([d.refs(), d.held()], [refs, []]);
  // The plan's line is cleared, the records from before 0180 are still there: held, whoever reads it.
  holdDemo(d);
  tagHold(d.root, "demo", ["0010", "0011"], H());
  d.edit((t) => t.replace(/\nhold: [^\n]*/, ""));
  assert.deepEqual(d.held(), OPEN);
  Switch.releaseProgramme(d.root, "demo", { now: at(3), gh: d.gh });
  assert.deepEqual(d.held(at(4)), []);
});

test("a hold and a reorder of the line at once are both kept; a machine that hasn't fetched the release reads held until it does", () => {
  const d = demo();
  const stale = join(dirname(d.root), "other");
  // The line is reordered from another clone after this one read it: the hold's commit is made on the moved tip.
  git(dirname(d.root), "clone", "-q", d.w.remote, "other");
  git(stale, "config", "user.email", "o@example.com");
  git(stale, "config", "user.name", "o");
  Q.queueCommand(stale, ["--order", "13,12"], { gh: d.gh, now: () => NOW, env: {} });
  holdDemo(d);
  assert.deepEqual(d.queue().slice(-2), ["0013", "0012"]);
  const there = (): number => Holds.holdsAt(stale, Plans.readPlansSync(stale), [], at(9)).size;
  git(stale, "fetch", "-q");
  assert.equal(there(), OPEN.length);
  Switch.releaseProgramme(d.root, "demo", { now: at(3), gh: d.gh });
  assert.deepEqual([d.held(at(9)), there()], [[], OPEN.length], "released here, held there");
  git(stale, "fetch", "-q");
  assert.equal(there(), 0);
});

test("a hold's line keeps who held it and what it waits for in its words, and reads back; one written by hand is the PM's", () => {
  for (const [who, waitsFor] of [["user", null], ["pm", "the account (Monday)"], ["coordinator", "x; y"]] as const) {
    const line = Holds.holdLine({ words: "a (b) pause", who, waitsFor, at: NOW });
    assert.deepEqual(Holds.readHoldLine(line.words), { words: "a (b) pause", who, waitsFor });
    assert.deepEqual(Plan.parsePlan(planText(BRAIDS, [], [`hold: ${line.since} ${line.words}`]), "x").hold, line, "a line of today's format");
  }
  assert.deepEqual(Holds.readHoldLine("by hand (really)"), { words: "by hand (really)", who: null, waitsFor: null });
});

test("upgrade: a braid whose tagged record was released on its own runs despite the hold; the others and one added later stay held, until the next hold", async () => {
  const d = demo();
  tagHold(d.root, "demo", OPEN, H());
  // `braid resume 0012` of 0.2.0: the event says no more than that it is released, with no mark.
  const held12 = JSON.parse(d.w.show("braid-records", "holds/0012.json"));
  held12.events.push({ at: at(1).toISOString(), hold: null });
  Branch.writeBranch(d.root, Rec.REQUESTS, () => ({ files: new Map([["holds/0012.json", `${JSON.stringify(held12)}\n`]]), message: "old release" }));
  const event = JSON.parse(d.w.show("braid-records", "holds/0012.json")).events.at(-1);
  assert.deepEqual(Object.keys(event).sort(), ["at", "hold"], "the old format");
  put(d.root, "braids/0018-later/brief.md", brief("0018", "Planned"));
  d.edit((t) => t.replace("\nqueue:", "\n  - P9 | 0018 | Later | planned\nqueue:"));
  const others = [...OPEN.filter((n) => n !== "0012"), "0018"];
  assert.deepEqual(d.held(), others);
  const b = await boardOf(d, t3(false), at(1));
  assert.deepEqual([cardOf(b, "0012").despite?.programme, cardOf(b, "0012").heldWith, cardOf(b, "0013").heldWith.programme], ["demo", undefined, "demo"]);
  assert.equal(take(d).stdout.trim(), "0012", "it is the only one of the line that can start");
  holdDemo(d, H("the next pause", 10));
  assert.deepEqual(d.held(at(11)), others, "new words for the same hold let nobody go and hold nobody again");
  Switch.releaseProgramme(d.root, "demo", { now: at(20), gh: d.gh });
  assert.deepEqual(d.held(at(21)), []);
  holdDemo(d, H("the next hold", 30));
  assert.deepEqual(d.held(at(31)), [...OPEN, "0018"].sort(), "the next hold covers it again");
});

test("a hold made later by a machine whose clock is behind is never read as one already released", () => {
  const early = `hold: ${at(-30).toISOString()} second pause (held by the user)`;
  const line = demo();
  holdDemo(line);
  Switch.releaseProgramme(line.root, "demo", { now: at(5), gh: line.gh });
  line.edit((t) => t.replace(/\nhold:[^\n]*/, "").replace("state: running", `state: running\n${early}`));
  assert.deepEqual(line.held(at(6)), OPEN, "after the release of a hold with a time");
  const bare = demo();
  bare.edit((t) => t.replace("state: running", "state: held"));
  assert.deepEqual(bare.held(), OPEN);
  Switch.releaseProgramme(bare.root, "demo", { now: at(5), gh: bare.gh });
  assert.deepEqual(bare.held(at(6)), []);
  bare.edit((t) => t.replace(/\nhold:[^\n]*/, "").replace("state: running", `state: running\n${early}`));
  assert.deepEqual(bare.held(at(6)), OPEN, "after the release of a bare state: held");
});

test("a local copy that still carries the released hold doesn't hide the remote's new one, nor hold again by itself", () => {
  const d = demo();
  holdDemo(d);
  git(d.pm, "pull", "-q", "--ff-only");
  git(d.pm, "commit", "-q", "--allow-empty", "-m", "docs(pm): a local edit");
  Switch.releaseProgramme(d.root, "demo", { now: at(5), gh: d.gh });
  assert.deepEqual(d.held(at(6)), [], "the copy says the released hold only");
  // Another machine, its clock behind, holds again: its line is on the remote only.
  const other = join(dirname(d.root), "other");
  git(dirname(d.root), "clone", "-q", "-b", "pm/demo", d.w.remote, "other");
  git(other, "config", "user.name", "o");
  git(other, "config", "user.email", "o@example.com");
  put(other, "pm/demo.md", readFileSync(join(other, "pm/demo.md"), "utf8").replace(/\nhold:[^\n]*/, "").replace("state: running", `state: running\nhold: ${at(-30).toISOString()} second pause (held by the user)`));
  git(other, "commit", "-q", "-am", "docs(pm): held");
  git(other, "push", "-q");
  git(d.root, "fetch", "-q", "origin");
  assert.deepEqual(d.held(at(6)), OPEN);
});

test("a Hold all made after a Go all by a machine whose clock is behind holds every open braid", () => {
  const d = demo();
  Holds.holdAll(d.root, OPEN, H("restart"));
  Holds.goAll(d.root);
  Holds.holdAll(d.root, OPEN, H("again", -30));
  assert.deepEqual([...Holds.holdsAt(d.root, Plans.readPlansSync(d.root), OPEN, at(1)).keys()].sort(), OPEN);
  // A braid the second one wrote no mark for (its card read Done then) is held by the switch alone.
  Holds.goAll(d.root);
  Holds.holdAll(d.root, ["0010"], H("third", -30));
  assert.deepEqual([...Holds.holdsAt(d.root, Plans.readPlansSync(d.root), OPEN, at(1)).keys()].sort(), OPEN);
});

test("braid start refuses a held braid with --force too, and names the way past each hold", async () => {
  const d = demo();
  Holds.holdBraid(d.root, "0016", H("its own reason", -10));
  holdDemo(d);
  const refs = d.refs();
  for (const more of [[], ["--no-worktree"]]) {
    await assert.rejects(Start.startCommand(d.root, ["0012", "--force", ...more], startSrc(d), {}), /0012 is held with its programme pm\/demo \(usage pause\); nothing was started, with --force or without: braid release 0012 --only, or braid release --programme demo --first 0012$/);
    await assert.rejects(Start.startCommand(d.root, ["0016", "--force", ...more], startSrc(d), {}), /0016 is held \(its own reason\); nothing was started, with --force or without: braid release 0016$/);
  }
  assert.equal(d.refs(), refs);
  Holds.holdAll(d.root, ["0002"], H("restart"));
  await assert.rejects(Start.startCommand(d.root, ["0002", "--force"], startSrc(d), {}), /0002 is held by Hold all \(restart\); nothing was started, with --force or without: braid release 0002 --only, or braid release --all$/);
});

test("a worker launch of a held, started braid in the line names the hold, not only the line (0187/C, ro45)", async () => {
  const d = demo(BRAIDS, planText(BRAIDS, ["0010", "0012"]));
  const launch = () => Launch.launchCommand(d.root, ["0010", "--role", "worker", "--thread", PM], { gh: d.gh });
  // A story with no start on the record: unqueueing alone leaves the launch refused as not ready, so the start is named.
  await assert.rejects(launch(), /0010 is marked Working .* as this checkout has it holds no start .* braid unqueue 0010 takes it out of the line, then braid start 0010 --no-worktree --force starts it, then launch it; nothing was started/);
  Life.recordEvent(d.root, "0010", { kind: "started", at: DAY("09"), thread: null, branch: "braid/0010-b" });
  await assert.rejects(launch(), /0010 has started and stands in the line of pm\/demo/, "without a hold the line's refusal applies");
  holdDemo(d);
  assert.ok(d.queue().includes("0010"), "still in the line under the hold");
  await assert.rejects(launch(), /0010 is held with its programme pm\/demo \(usage pause\); nothing was started/);
});

test("diverged copies, one with a hold: line and the other only state: held, after a Go of a braid older than 0180: held", () => {
  const d = demo();
  // That Go stamped the programme as let go, on this machine only.
  Store.markResumed(d.root, ["programme:demo"], at(-60));
  d.edit((t) => t.replace("state: running", "state: held"));
  // The remote moves on with a commit of its own; the local copy gets a hold: line that isn't pushed.
  const other = join(dirname(d.root), "other");
  git(dirname(d.root), "clone", "-q", "-b", "pm/demo", d.w.remote, "other");
  git(other, "config", "user.name", "o");
  git(other, "config", "user.email", "o@example.com");
  git(other, "commit", "-q", "--allow-empty", "-m", "docs(pm): elsewhere");
  git(other, "push", "-q");
  put(d.pm, "pm/demo.md", readFileSync(join(d.pm, "pm/demo.md"), "utf8").replace(/\nhold:[^\n]*/, "").replace("state: held", `state: held\nhold: ${at(1).toISOString()} usage pause (held by the user)`));
  git(d.pm, "commit", "-q", "-am", "docs(pm): held here");
  git(d.root, "fetch", "-q", "origin");
  assert.deepEqual(d.held(at(2)), OPEN);
});

/** What a copy of the plan says of the hold, for the table of diverged copies. */
const COPIES: Record<string, { readonly lines: (t: string) => string; /** Held by itself, without and with a Go from before 0180 recorded here. */ readonly held: readonly [boolean, boolean]; readonly unreadable?: true; readonly over?: true }> = {
  "no hold": { lines: (t) => t, held: [false, false] },
  "state: held": { lines: (t) => t.replace("state: running", "state: held"), held: [true, false] },
  "a line not released here": { lines: (t) => t.replace("state: running", `state: running\nhold: ${at(1).toISOString()} usage pause (held by the user)`), held: [true, true] },
  "another line not released here": { lines: (t) => t.replace("state: running", `state: running\nhold: ${at(-3).toISOString()} its own pause (held by the PM)`), held: [true, true] },
  "a line released here": { lines: (t) => t.replace("state: running", `state: running\nhold: ${at(-20).toISOString()} usage pause (held by the user)`), held: [false, false] },
  "a hand line before that Go": { lines: (t) => t.replace("state: running", `state: running\nhold: ${at(-90).toISOString()} by hand`), held: [true, false] },
  "a hand line after that Go": { lines: (t) => t.replace("state: running", `state: running\nhold: ${at(-30).toISOString()} by hand`), held: [true, true] },
  done: { lines: (t) => t.replace("state: running", "state: done"), held: [false, false], over: true },
  stopped: { lines: (t) => t.replace("state: running", `state: stopped\nhold: ${at(1).toISOString()} usage pause (held by the user)`), held: [false, false], over: true },
  "can't be read": { lines: (t) => t.replace("state: running", "state: nonsense"), held: [true, true], unreadable: true },
};

test("diverged copies of a plan: held when either copy holds by a line or a state no release here has ended; free only when both are free; a release here frees every pair it can read", () => {
  const ALL = { hold: { words: "restart", by: "coordinator", who: "user", thread: "", at: at(-5).toISOString() }, run: at(-5).toISOString() };
  const SPRINT = [{ braid: "0019", thread: "sprinter-19", pm: PM, at: NOW.toISOString() }];
  const before = { lines: new Set([at(-20).getTime()]), texts: new Set<string>() };
  const union = (a: any, b: any) => ({ lines: new Set([...a.lines, ...b.lines]), texts: new Set([...a.texts, ...b.texts]) });
  const wrong: string[] = [];
  let rows = 0;
  for (const [a, one] of Object.entries(COPIES)) {
    for (const [b, other] of Object.entries(COPIES)) {
      const read = { ...Plans.heldByEither(Plans.planOf("demo", "pm/demo", one.lines(planText())), Plans.planOf("demo", "origin/pm/demo", other.lines(planText()))), sprinters: SPRINT };
      // A release reads both copies; one that can't be read refuses it (nothing ends).
      const released = one.unreadable === undefined && other.unreadable === undefined;
      for (const release of released ? [false, true] : [false]) {
        for (const oldGo of [false, true]) {
          for (const all of [false, true]) {
            const ended = release ? union(before, Holds.endsOf(Holds.copiesOf(read))) : before;
            const facts = { ...Holds.NO_FACTS, open: [...OPEN, "0019"], released: () => (oldGo ? at(-60).getTime() : 0), ended: () => ended, all: all ? ALL : null };
            const held = [...Holds.holdsOf([], [read], at(2), facts).keys()].sort();
            const programme = !release && (one.held[oldGo ? 1 : 0] || other.held[oldGo ? 1 : 0]);
            // A copy that holds and runs ties the sprinter too; an unreadable one holds only the braids its text names.
            const want = all ? [...OPEN, "0019"] : programme ? (one.unreadable || (one.over && other.unreadable) ? OPEN : [...OPEN, "0019"]) : [];
            rows += 1;
            if (JSON.stringify(held) !== JSON.stringify(want)) {
              wrong.push(`chosen: ${a}; other: ${b}; ${release ? "released here; " : ""}${oldGo ? "a Go before 0180" : "no Go before 0180"}; Hold all ${all ? "on" : "off"}: ${held.join(",") || "free"}`);
            }
          }
        }
        if (release) {
          // After the release, a new hold on either copy holds again.
          const later = Plans.planOf("demo", "pm/demo", planText().replace("state: running", `state: running\nhold: ${at(40).toISOString()} again (held by the user)`));
          const ended = union(before, Holds.endsOf(Holds.copiesOf(read)));
          const facts = { ...Holds.NO_FACTS, open: OPEN, ended: () => ended };
          rows += 1;
          if (Holds.holdsOf([], [{ ...read, plan: later.plan, key: later.key }], at(41), facts).size === 0) {
            wrong.push(`chosen: ${a}; other: ${b}; released here, then held again: free`);
          }
        }
      }
    }
  }
  assert.equal(rows, 805, "10 × 10 pairs read four ways, and the 81 a release can read four ways more and held again once");
  assert.deepEqual(wrong, []);
});

test("a release ends the hold lines of both copies it read: holdsOf, queue --take and the board all read the programme free", async () => {
  const d = demo();
  holdDemo(d);
  // The PM's checkout held it too, with a line of its own, and didn't pull: the two copies diverged with different lines.
  put(d.pm, "pm/demo.md", readFileSync(join(d.pm, "pm/demo.md"), "utf8").replace(/\nhold:[^\n]*/, "").replace("state: running", `state: running\nhold: ${at(-10).toISOString()} its own pause (held by the PM)`));
  git(d.pm, "commit", "-q", "-am", "docs(pm): held here");
  assert.deepEqual(d.held(), OPEN);
  Switch.releaseProgramme(d.root, "demo", { now: at(5), gh: d.gh });
  assert.deepEqual(d.held(at(6)), [], "holdsOf");
  assert.equal(take(d).stdout.trim(), "0010", "queue --take: the started braids the hold put first");
  assert.deepEqual((await boardOf(d, t3(false), at(6))).braids.filter((c: any) => c.heldWith !== undefined).map((c: any) => c.id), [], "the board");
  // A later hold has a time of its own, and holds.
  holdDemo(d, H("again", 20));
  assert.deepEqual(d.held(at(21)), OPEN);
});

// 0182: hold records written before 0180 are read as they were meant.
const Branch: any = await load("../../dist/braids/gitbranch.js");
const DAY = (d: string): string => `2026-12-${d}T10:00:00.000Z`;
/** A braid's hold file as an older braid wrote it: no mark on its releases. */
const oldHoldFile = (root: string, braid: string, events: readonly [string, string | null][]): void => {
  const file = { braid, events: events.map(([at, words]) => ({ at, hold: words === null ? null : { words, by: "coordinator", who: "user", thread: "", at } })) };
  Branch.writeBranch(root, Rec.REQUESTS, () => ({ files: new Map([[`holds/${braid}.json`, `${JSON.stringify(file)}\n`]]), message: "old hold" }));
};
/** A `.braid/pauses.json` as a braid from before holds were on braid-records left it. */
const oldLocal = (root: string, braids: readonly string[]): void => {
  const records = braids.map((braid) => ({ braid, reason: "hold", words: "stop", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: PM, by: "pm", who: "pm", programme: "demo", at: DAY("07") }));
  mkdirSync(join(root, ".braid"), { recursive: true });
  writeFileSync(join(root, ".braid", "pauses.json"), JSON.stringify(records));
};
const heldAll = (d: Demo): string[] => [...Holds.holdsAt(d.root, Plans.readPlansSync(d.root), OPEN, at(1)).keys()].sort();

test("0182: a braid released before 0180, later than its programme's hold, runs despite it; a release of an own hold since leaves the programme's hold on", () => {
  const d = demo();
  // Its own hold on 12-17, the programme's (tagged records, which skip a held braid) on 12-18, its release on 12-20.
  oldHoldFile(d.root, "0012", [[DAY("17"), "not yet"]]);
  tagHold(d.root, "demo", OPEN, { words: "usage pause", who: "pm", waitsFor: null, thread: PM, at: new Date(DAY("18")) });
  oldHoldFile(d.root, "0012", [[DAY("17"), "not yet"], [DAY("20"), null]]);
  assert.deepEqual(d.held(), OPEN.filter((n) => n !== "0012"));
  assert.equal(Holds.holdsAt(d.root, Plans.readPlansSync(d.root), OPEN, at(1)).has("0012"), false);

  // A release before the programme's hold lets nothing run.
  const early = demo();
  oldHoldFile(early.root, "0012", [[DAY("17"), "not yet"], [DAY("17"), null]]);
  tagHold(early.root, "demo", OPEN, { words: "usage pause", who: "pm", waitsFor: null, thread: PM, at: new Date(DAY("18")) });
  assert.deepEqual(early.held(), OPEN);

  // Since 0180, over a programme's hold of either age: the programme's hold stays on the braid.
  for (const hold of [(x: Demo) => holdDemo(x), (x: Demo) => tagHold(x.root, "demo", OPEN.filter((n) => n !== "0016"), H())]) {
    const now = demo();
    Holds.holdBraid(now.root, "0016", H("mine"));
    hold(now);
    assert.ok(Holds.goBraid(now.root, "0016"));
    assert.deepEqual(now.held(), OPEN);
  }
});

test("0182: a local record from before 0162/C holds at most the braid it names, nothing once outdated, and one release clears it", async () => {
  const d = demo();
  oldLocal(d.root, ["0010", "0011"]);
  put(d.root, "braids/0018-later/brief.md", brief("0018", "Planned"));
  d.edit((t) => t.replace("\nqueue:", "\n  - P9 | 0018 | Later | planned\nqueue:"));
  assert.deepEqual(heldAll(d), ["0010", "0011"], "not told to be free, so each holds its own braid and no other");
  assert.deepEqual(d.held(), [], "no hold over the programme's braids");
  assert.equal(Holds.programmeHold("demo", Store.loadPauses(d.root).pauses, Plans.readPlansSync(d.root), Holds.factsIn(d.root, OPEN), at(1)), null);
  await Pauses.releaseCommand(d.root, ["--programme", "demo"], d.opts);
  assert.deepEqual([heldAll(d), Store.loadPauses(d.root).pauses], [[], []]);

  // One braid released alone clears its own.
  oldLocal(d.root, ["0010", "0011"]);
  await Pauses.releaseCommand(d.root, ["10"], d.opts);
  assert.deepEqual(heldAll(d), ["0011"]);

  // Outdated: the programme was let go after it, or the braid started since: it holds nothing.
  oldLocal(d.root, ["0010", "0011"]);
  Store.markResumed(d.root, ["programme:demo"], new Date(DAY("08")));
  assert.deepEqual(heldAll(d), []);
  const worked = demo();
  oldLocal(worked.root, ["0010", "0011"]);
  Life.recordEvent(worked.root, "0010", { kind: "started", at: DAY("09"), thread: null, branch: "braid/0010-b" });
  assert.deepEqual(heldAll(worked), ["0011"]);
});

test("0182: a programme's release tells a Done braid's threads nothing and a never started braid to start nothing", async () => {
  const d = demo(BRAIDS, planText().replace("| T 0017 | done", "| T 0017 | running"));
  holdDemo(d);
  const base = t3(true);
  const snapshot = { ...base, idleCoordinators: new Map(["0011", "0012", "0017"].map((n) => [n, { id: `co-${n}`, link: null }])) };
  // The board had told a researcher of the never started braid to hold, too.
  const hold = Holds.holdsAt(d.root, Plans.readPlansSync(d.root), OPEN, at(1)).get("0012");
  Store.patchTold(d.root, [hold], (p: any) => ({ ...p, targets: [{ thread: "res-0012", kind: "researcher", item: "0012" }] }));
  await Holding.goAction(d.root, d.run, () => snapshot, () => at(5), d.gh)({ programme: "demo" }, async () => ({ braids: [], programmes: [{ slug: "demo", thread: PM, section: "working", braids: OPEN }] }));
  const to = (thread: string): string => d.sends.filter((s) => s.thread === thread).map((s) => s.input).join("\n");
  assert.equal(to("co-0017"), "", "Done: nothing");
  assert.doesNotMatch(to(PM), /0017/);
  assert.match(to("co-0012"), /never started: start none of its items until your PM's or the user's Start\. Go on with any planning you were doing; otherwise end your turn\./);
  assert.doesNotMatch(to("co-0012"), /Go on where you left off|Finish the current step/);
  assert.match(to("res-0012"), /Continue 0012 from your checkpoint/);
  assert.doesNotMatch(to("res-0012"), /never started/);
  assert.match(to("co-0010"), /hold is released/);
  assert.doesNotMatch(to("co-0010"), /never started/);
});

test("0182: a release where every braid is Done still tells the PM", async () => {
  const d = demo(BRAIDS, planText({ "0017": "Done" }, []).replace("| T 0017 | done", "| T 0017 | running"));
  holdDemo(d);
  await Holding.goAction(d.root, d.run, () => t3(false), () => at(5), d.gh)({ programme: "demo" }, async () => ({ braids: [], programmes: [{ slug: "demo", thread: PM, section: "working", braids: ["0017"] }] }));
  assert.deepEqual(d.sends.map((s) => s.thread), [PM]);
  assert.match(d.sends[0]?.input ?? "", /programme demo is released from the hold; no braid of it had anything to go on with/);
});

test("0182: old local records read the lifecycle once per read of the holds, however many there are", () => {
  const d = demo();
  oldLocal(d.root, Array.from({ length: 25 }, (_, i) => String(100 + i).padStart(4, "0")));
  let reads = 0;
  const facts = Holds.factsIn(d.root, OPEN, (root: string) => {
    reads += 1;
    return Life.loadLifecycle(root);
  });
  assert.equal(Holds.holdsOf(Store.loadPauses(d.root).pauses, Plans.readPlansSync(d.root), at(1), facts).size, 25);
  assert.equal(reads, 1);
});

test("0182: a programme's release of only old local records tells nobody to go on while Hold all is on", async () => {
  for (const release of [
    (d: Demo) => Pauses.releaseCommand(d.root, ["--programme", "demo"], d.opts),
    (d: Demo) => Holding.goAction(d.root, d.run, () => t3(false), () => at(5), d.gh)({ programme: "demo" }, async () => ({ braids: [], programmes: [{ slug: "demo", thread: PM, section: "working", braids: OPEN }] })),
  ]) {
    const d = demo();
    oldLocal(d.root, ["0010", "0011"]);
    Holds.holdAll(d.root, OPEN, H());
    await release(d);
    assert.deepEqual(d.sends, [], "neither the coordinators nor the PM are told to go on");
    assert.deepEqual(heldAll(d), OPEN);
    assert.ok(!Store.loadPauses(d.root).pauses.some((p: any) => p.programme === "demo"), "the old records are cleared");
  }
});

test("0182: a programme's release of old local records sends no go text to a braid that has a hold of its own", async () => {
  const d = demo();
  oldHoldFile(d.root, "0010", [[DAY("09"), "mine"]]);
  oldLocal(d.root, ["0010", "0011"]);
  await Holding.goAction(d.root, d.run, () => t3(false), () => at(5), d.gh)({ programme: "demo" }, async () => ({ braids: [], programmes: [{ slug: "demo", thread: PM, section: "working", braids: OPEN }] }));
  assert.deepEqual(d.sends.map((s) => s.thread).sort(), [PM, "co-0011"].sort());
  assert.doesNotMatch(d.sends.map((s) => s.input).join("\n"), /0010/);
  assert.deepEqual(heldAll(d), ["0010"]);
});

test("0182: releasing a braid whose old local record holds nothing only clears the record", async () => {
  const d = demo();
  oldLocal(d.root, ["0010"]);
  Life.recordEvent(d.root, "0010", { kind: "started", at: DAY("09"), thread: null, branch: "braid/0010-b" });
  const line = (): unknown => Plans.readPlansSync(d.root).find((p: any) => p.slug === "demo").plan.queue;
  const before = line();
  const said = await Pauses.releaseCommand(d.root, ["10"], d.opts);
  assert.match(said, /0010 was not held/);
  assert.deepEqual([d.sends, line(), Store.loadPauses(d.root).pauses], [[], before, []]);
});

test("kkky(5): releasing everything or one braid tells a never started braid's coordinator to start nothing", async () => {
  for (const body of [{ braid: "0012" }, { all: true }]) {
    const d = demo();
    if ("all" in body) {
      Holds.holdAll(d.root, OPEN, H());
    } else {
      Holds.holdBraid(d.root, "0012", H());
    }
    const snapshot = t3(false);
    await Holding.goAction(d.root, d.run, () => snapshot, () => at(5), d.gh)(body, async () => ({ braids: OPEN.map((id) => ({ id, lane: "Working", status: "Working" })), programmes: [] }));
    const to = (thread: string): string => d.sends.filter((s) => s.thread === thread).map((s) => s.input).join("\n");
    assert.match(to("co-0012"), /never started: start none of its items until your PM's or the user's Start\. Go on with any planning you were doing; otherwise end your turn\./, JSON.stringify(body));
    assert.doesNotMatch(to("co-0012"), /Go on where you left off|Finish the current step/);
    if ("all" in body) {
      assert.doesNotMatch(to("co-0010"), /never started/);
      assert.match(to("co-0010"), /hold is released/);
    }
  }
});
