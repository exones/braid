// 0086/C and 0180: the one reader of holds. A braid's own hold is a record with its words, who held it, since when and what it waits for;
// a programme's hold is the `hold:` line of its plan, one switch over its open braids; records tagged with a programme, from before 0180,
// read as that programme's one hold; and an older `braid` (its `valid()` copied below) still reads a record of today's shape as a hold.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tagGo, tagHold } from "./support/tagged-holds.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { loadPauses, pausesFile, setPause, readPausesFile }: any = await load("../dist/braids/pauses.js");
const { holdsOf, holdsAt: holdsWith, withHolds, holdBraid, goBraid, NO_FACTS, pausedOrHeld, releasedIn }: any = await load("../dist/braids/holds.js");
const { pauseCommand, resumeHoldCommand, resumeLimitCommand }: any = await load("../dist/commands/pauses.js");
const { resumeAction }: any = await load("../dist/commands/board.js");
const { pausedNow, programmeHeld }: any = await load("../dist/board/wake.js");
const { planOf, readPlansSync }: any = await load("../dist/board/plans.js");
const { recordReview }: any = await load("../dist/braids/reviews.js");
const { mainCheckout }: any = await load("../dist/board/t3.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-holds-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const NOW = new Date("2026-11-29T12:00:00.000Z");
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const CO = "c0000000-aaaa-4bbb-8ccc-444444444444";

function git(cwd: string, ...args: string[]): void {
  const r = spawnSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
}
const brief = (id: string, status = "In Progress") => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
const planText = (extra: string[] = []) =>
  ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", ...extra, "rows:", "  - P1 | 0061 | One | running", "  - P2 | 0062 | Two | running", "  - P3 | 0063 | Three | done", "  - P4 | - | Later | planned", "---", ""].join("\n");

/** A repository with braids 0061 to 0063 on main and the programme p's plan on its branch pm/p. */
function project(plan = planText()): string {
  const root = mkdtempSync(join(scratch, "p-"));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  git(root, "init", "-q", "-b", "main");
  put("BRAID.md", "---\nmain: main\n---\n");
  for (const n of ["0061", "0062", "0063"]) {
    put(`braids/${n}-x/brief.md`, brief(n, n === "0063" ? "Done" : "In Progress"));
  }
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "switch", "-q", "-c", "pm/p");
  put("pm/p.md", plan);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "plan");
  git(root, "switch", "-q", "main");
  return root;
}

const stored = (root: string): any[] => (existsSync(pausesFile(root)) ? JSON.parse(readFileSync(pausesFile(root), "utf8")) : []);
const quiet = { gh: () => ({ status: 1, stdout: "", stderr: "offline" }), t3: async () => ({ status: 0, stdout: "[]", stderr: "" }) };
/** `braid resume`, with no GitHub and a T3 that knows no thread. */
const resume = (root: string, args: string[], o: object = {}): Promise<string> => resumeHoldCommand(root, args, { now: NOW, ...quiet, ...o });
const holdsAt = (root: string, plans: unknown[], now = NOW): Map<string, any> => holdsWith(root, plans, [], now);
const commitsOn = (root: string, ref: string): number => Number(spawnSync("git", ["rev-list", "--count", ref], { cwd: root, encoding: "utf8" }).stdout.trim() || "0");
/** A braid's hold file on the record branch (0162/C): its events, the last one the hold now. */
const published = (root: string, braid: string): any => {
  const r = spawnSync("git", ["show", `braid-requests:holds/${braid}.json`], { cwd: root, encoding: "utf8" });
  return r.status === 0 ? JSON.parse(r.stdout) : null;
};
const byBraid = (root: string) => new Map(loadPauses(root).pauses.map((p: any) => [p.braid, p]));

// ---- The older reader: `valid()` and `PAUSERS` as braid shipped them before 0086/C (src/braids/pauses.ts at 29a07573), verbatim but for types.
const OLD_PAUSERS = ["coordinator", "pm", "board"];
const OLD_REASONS = ["limit", "hold"];
const isIso = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v));
const strOrNull = (v: unknown) => v === null || typeof v === "string";
function oldValid(v: unknown): boolean {
  if (typeof v !== "object" || v === null) {
    return false;
  }
  const p = v as Record<string, any>;
  return (
    typeof p.braid === "string" &&
    /^\d{4}$/.test(p.braid) &&
    (p.reason === undefined || OLD_REASONS.includes(p.reason)) &&
    (p.reason === "hold" ? p.provider === null && p.resumeAt === null && typeof p.words === "string" && p.words !== "" : typeof p.provider === "string" && p.provider !== "" && isIso(p.resumeAt)) &&
    strOrNull(p.window) &&
    strOrNull(p.label) &&
    (p.usedPercent === null || typeof p.usedPercent === "number") &&
    (p.resetsAt === null || isIso(p.resetsAt)) &&
    strOrNull(p.task) &&
    typeof p.thread === "string" &&
    OLD_PAUSERS.includes(p.by) &&
    isIso(p.at) &&
    (p.targets === undefined || (Array.isArray(p.targets) && p.targets.every((t: any) => typeof t === "object" && t !== null && typeof t.thread === "string" && typeof t.item === "string"))) &&
    (p.steering === undefined || (typeof p.steering === "object" && p.steering !== null && typeof p.steering.outcome === "string" && isIso(p.steering.started))) &&
    (p.replies === undefined || (typeof p.replies === "object" && p.replies !== null && typeof p.replies.outcome === "string" && isIso(p.replies.sent)))
  );
}

test("a braid's hold records its words, who, since and what it waits for; --by user keeps by in today's values", () => {
  const root = project();
  const out = pauseCommand(root, ["0062", "--hold", "  my own   hold ", "--thread", CO, "--by", "user", "--waits-for", "the user's go"], { now: NOW });
  assert.match(out, /^0062 held: Held/);
  // The hold is a record on braid-requests (0162/C), not in .braid/pauses.json.
  assert.equal(stored(root).length, 0);
  const r = published(root, "0062").events.at(-1).hold;
  assert.deepEqual(
    { words: r.words, who: r.who, by: r.by, waitsFor: r.waitsFor, at: r.at, reason: r.reason, programme: r.programme },
    { words: "my own hold", who: "user", by: "coordinator", waitsFor: "the user's go", at: NOW.toISOString(), reason: undefined, programme: undefined },
  );
  assert.throws(() => pauseCommand(root, ["0062", "--hold", "x", "--thread", CO, "--by", "board"]), /--by is user, pm, coordinator; got: board/);
  assert.throws(() => pauseCommand(root, ["0062", "--provider", "claude", "--thread", CO, "--waits-for", "x"]), /--waits-for goes with --hold/);
  // The board's actions (0086/E) call the same pair.
  const { record, done } = holdBraid(root, "0061", { words: "card hold", who: "user", waitsFor: null, thread: CO, at: NOW });
  assert.deepEqual([done, record.who, record.by, "waitsFor" in record], ["recorded", "user", "coordinator", false]);
  assert.equal(goBraid(root, "0061")?.words, "card hold");
  assert.equal(goBraid(root, "0061"), null, "gone");
});

test("a programme's hold is one line of its plan over every open braid, with no record on any; a braid's own hold stays; its go clears only the programme's (0180)", async () => {
  const root = project();
  pauseCommand(root, ["0062", "--hold", "own", "--thread", CO], { now: NOW });
  const [records, plan] = [commitsOn(root, "braid-requests"), commitsOn(root, "pm/p")];
  const HOLD = ["--programme", "p", "--hold", "freeze for now", "--waits-for", "the T3 restart", "--by", "user"];
  const out = pauseCommand(root, HOLD, { now: NOW, ...quiet });
  assert.equal(out, "p held (“freeze for now”; waits for the T3 restart): 0061, and every braid added later\nat the front of its line when their step ends: 0061\n0062: keeps its own hold (“own”)\n");
  assert.deepEqual([commitsOn(root, "pm/p") - plan, commitsOn(root, "braid-requests") - records], [1, 0], "one commit on the plan's branch, none on the record branch");
  assert.deepEqual([...byBraid(root).keys()], ["0062"], "no record on a braid of the programme");
  const held = holdsAt(root, readPlansSync(root));
  assert.deepEqual([...held.keys()].sort(), ["0061", "0062"], "0063 is done: not held");
  const p61 = held.get("0061");
  assert.deepEqual({ via: p61.via, programme: p61.programme, who: p61.who, words: p61.words, waitsFor: p61.waitsFor }, { via: "programme", programme: "p", who: "user", words: "freeze for now", waitsFor: "the T3 restart" });
  assert.deepEqual([held.get("0062").via, held.get("0062").words], [undefined, "own"]);
  assert.match(pauseCommand(root, HOLD, { now: NOW, ...quiet }), /^p already held, unchanged: 0061/);
  assert.equal(commitsOn(root, "pm/p") - plan, 1, "the same hold again writes nothing");
  assert.throws(() => pauseCommand(root, ["0061", "--programme", "p", "--hold", "x"]), /--programme takes --hold and no braid number/);
  assert.throws(() => pauseCommand(root, ["--programme", "nope", "--hold", "x"]), /no programme nope/);

  assert.match(await resume(root, ["--programme", "p"]), /^p released: 0061; a braid's own hold stays\n/);
  assert.deepEqual([...holdsAt(root, readPlansSync(root)).keys()], ["0062"], "the braid's own hold survives the programme's go");
  assert.equal(await resume(root, ["--programme", "p"]), "p: not held; nothing changed\n");
});

test("records tagged with a programme, from before 0180, are its one hold over every open braid; its go clears them and a limit pause under one comes back", async () => {
  const root = project();
  setPause(root, { braid: "0061", provider: "claude", window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: NOW.toISOString(), task: null, thread: CO, by: "board", at: NOW.toISOString() });
  assert.deepEqual(tagHold(root, "p", ["0061"], { words: "again", who: "pm", waitsFor: null, thread: PM, at: NOW }), ["0061"]);
  const held = holdsAt(root, readPlansSync(root));
  assert.deepEqual([...held].map(([n, p]) => [n, p.via, p.words, p.limit?.provider ?? null]).sort(), [["0061", "programme", "again", "claude"], ["0062", "programme", "again", null]], "0062 has no record, and is held with its programme");
  await resume(root, ["--programme", "p"]);
  assert.equal(holdsAt(root, readPlansSync(root)).size, 0);
  assert.equal((byBraid(root).get("0061") as any).provider, "claude", "the limit pause is back");
});

test("holdsOf: every hold of a project, an older plan's as a fallback only while no record is tagged with its programme", () => {
  const older = { braid: "0062", reason: "hold", words: "older shape", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: CO, by: "coordinator", at: NOW.toISOString() };
  const limit = { braid: "0061", provider: "claude", window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: NOW.toISOString(), task: null, thread: "", by: "board", at: NOW.toISOString() };
  const held = [planOf("p", "pm/p", planText(["hold: 2026-11-29T11:00:00Z wait for the account"]).replace("state: running", "state: held"))];
  const all = holdsOf([older, limit], held, NOW);
  assert.deepEqual([...all.keys()].sort(), ["0061", "0062"], "0063 is done; 0061 is held by the plan over its limit record");
  assert.deepEqual({ by: all.get("0061").by, who: all.get("0061").who, programme: all.get("0061").programme, words: all.get("0061").words, at: all.get("0061").at }, { by: "pm", who: "pm", programme: "p", words: "wait for the account", at: "2026-11-29T11:00:00.000Z" });
  assert.equal(all.get("0062").words, "older shape", "a braid's own (older-shape) hold wins over the plan's");
  // The display: a hold wins over a limit record.
  assert.equal(withHolds(held, new Map([["0061", limit]]), NOW).get("0061").reason, "hold");
  // Records from before 0180 beside the plan's line: every open braid is held, none reads free.
  const tagged = { ...older, braid: "0061", words: "recorded", programme: "p", by: "pm" };
  assert.deepEqual([...holdsOf([tagged], held, NOW)].map(([n, p]: any) => [n, p.words]).sort(), [["0061", "wait for the account"], ["0062", "wait for the account"]], "records and plan are one hold, since the older of the two (0180)");
  assert.deepEqual([...holdsOf([], [planOf("p", "pm/p", planText())], NOW).keys()], [], "a running plan holds nothing");
});

test("a plain braid resume of a braid its programme holds changes nothing and names both commands (0180)", async () => {
  const root = project(planText(["hold: 2026-11-29T11:00:00Z wait"]).replace("state: running", "state: held"));
  await assert.rejects(resume(root, ["0061"]), /0061 .*braid release 0061 --only.*braid release --programme p --first 0061/s);
  assert.equal(holdsAt(root, readPlansSync(root)).size, 2, "still held");
  assert.match(await resume(root, ["0063"]), /^0063 was not paused/, "a done row isn't held");
  pauseCommand(root, ["--programme", "p", "--hold", "recorded"], { now: NOW, ...quiet });
  assert.match(await resume(root, ["--programme", "p"]), /^p released: 0061, 0062; /);
  assert.equal(holdsAt(root, readPlansSync(root)).size, 0, "state: held goes with the line");
});

test("older readers: a hold in .braid/pauses.json from before 0162/C reads as a hold, and stays there until released", () => {
  const root = project();
  pauseCommand(root, ["0062", "--hold", "own", "--thread", CO, "--by", "user", "--waits-for", "x"], { now: NOW });
  const older = { braid: "0063", reason: "hold", words: "older", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: CO, by: "pm", at: NOW.toISOString() };
  const today = { ...older, braid: "0061", words: "today's shape", who: "user", waitsFor: "the go", programme: "p" };
  writeFileSync(pausesFile(root), JSON.stringify([today, older]));
  for (const r of stored(root)) {
    assert.ok(oldValid(r), `the old valid() keeps ${r.braid}`);
  }
  const read = readPausesFile(pausesFile(root));
  assert.equal(read.note, null, "the new reader leaves none out");
  const all = byBraid(root) as Map<string, any>;
  assert.deepEqual([...all.keys()].sort(), ["0061", "0062", "0063"], "the older holds and the published one, in one view");
  assert.deepEqual([all.get("0061").words, all.get("0061").who, all.get("0063").who ?? null, all.get("0062").words], ["today's shape", "user", null, "own"]);
  assert.equal(published(root, "0061"), null, "an older hold's words are not published");
  // Releasing it clears it from the file, and nothing is published.
  assert.equal(goBraid(root, "0063")?.words, "older");
  assert.deepEqual(stored(root).map((p: any) => p.braid), ["0061"]);
  assert.equal(published(root, "0063"), null);
  // A who this version doesn't know is ignored, not the hold: the record still reads, without it.
  writeFileSync(pausesFile(root), JSON.stringify([{ ...older, who: "robot" }]));
  const robot = readPausesFile(pausesFile(root));
  assert.deepEqual([robot.note, robot.pauses.length, robot.pauses[0].reason, "who" in robot.pauses[0]], [null, 1, "hold", false]);
});

const heldText = (since = "2026-11-29T11:00:00Z") => planText([`hold: ${since} wait for the account`]).replace("state: running", "state: held");
const plansOf = (root: string) => {
  const r = spawnSync("git", ["show", "pm/p:pm/p.md"], { cwd: root, encoding: "utf8" });
  return [planOf("p", "pm/p", r.stdout)];
};
/** A board's limit record on 0061, with one paused worker to send the resume text to. */
const limitOn = (braid: string) => ({ braid, reason: "limit", provider: "claude", window: "five_hour", label: "Session", usedPercent: 98, resetsAt: NOW.toISOString(), resumeAt: NOW.toISOString(), task: null, thread: "", by: "board", at: NOW.toISOString(), targets: [{ thread: `work-${braid}`, kind: "worker", item: `${braid}/A` }], replies: { sent: NOW.toISOString(), outcome: "paused", answered: 1, total: 1, got: [`work-${braid}`], failed: [], noAnswer: [], reason: null } });
function fakeT3() {
  const calls: string[][] = [];
  const run = async (_root: string, args: string[]) => {
    calls.push(args);
    return { status: 0, stdout: "{}", stderr: "" };
  };
  return { run, calls };
}

test("braid pause --provider refuses a braid only its plan holds, as one a record holds", () => {
  const root = project(heldText());
  const until = new Date(NOW.getTime() + 3_600_000).toISOString();
  assert.throws(() => pauseCommand(root, ["0061", "--provider", "claude", "--until", until, "--thread", CO], { now: NOW }), /0061 not paused: it is held with its programme pm\/p \(“wait for the account”\), and a hold outlives a limit pause\. braid release --programme p lifts it/);
  assert.deepEqual(loadPauses(root).pauses, [], "no limit record");
  assert.throws(() => pauseCommand(root, ["0063", "--provider", "claude", "--until", until, "--thread", CO], { now: NOW }), /BRAID\.md has no models key/, "a done row isn't held: it gets as far as the reading");
});

test("the resume paths leave a braid its plan holds: resume --limit (one braid and --all), the board's resume action", async () => {
  const root = project(heldText());
  setPause(root, limitOn("0061"));
  const t3 = fakeT3();
  assert.equal(await resumeLimitCommand(root, ["0061", "--limit"], { t3: t3.run, now: NOW }), "0061 is held with its programme pm/p; its limit pause stays until the hold goes\n");
  assert.match(await resumeLimitCommand(root, ["--limit", "--all"], { t3: t3.run, now: NOW }), /^no board pause to resume/);
  assert.deepEqual(t3.calls, [], "no resume text to a held braid's agents");
  assert.equal(stored(root)[0].reason, "limit");
  assert.equal(stored(root)[0].resuming, undefined);
  const act = resumeAction(root, () => NOW);
  await assert.rejects(act({ braid: "0061" }), /0061 is held, not paused for a limit/);
  await assert.rejects(act({ programme: "p" }, async () => ({ programmes: [{ slug: "p", braids: ["0061", "0062"] }] })), /not paused for a limit/);
  assert.equal(stored(root)[0].resuming, undefined, "nothing marked for a resume");
  // A braid resume of it is refused while its programme holds it: the limit record stays too.
  await assert.rejects(resume(root, ["0061"]), /0061 .*--only/s);
  assert.equal(stored(root)[0].reason, "limit");
  // Without the plan's hold the same record resumes.
  const free = project();
  setPause(free, limitOn("0061"));
  assert.match(await resumeLimitCommand(free, ["--limit", "--all"], { t3: t3.run, now: NOW }), /0061 resumed: sent the resume text/);
  assert.equal(t3.calls.length, 1);
});

test("the wake's pausedNow, braid start's and braid accept's paused flag read a plan's own hold", async () => {
  const root = project(heldText());
  assert.equal(await pausedNow(root, { id: "0061/A" }), true, "held by the plan only");
  assert.equal(await pausedNow(root, { id: "0063" }), false, "a done row");
  assert.equal(pausedOrHeld(root, "0061", plansOf(root)), true);
  assert.equal(pausedOrHeld(root, "0063", plansOf(root)), false);
  const free = project();
  assert.equal(await pausedNow(free, { id: "0061/A" }), false);
});

test("a programme's release lets go of a stale copy of its plan's hold for good; only a newer hold: in the plan reads again", async () => {
  const stale = [planOf("p", "pm/p", heldText())];
  const root = project(heldText());
  assert.equal(holdsAt(root, readPlansSync(root)).size, 2);
  assert.match(await resume(root, ["--programme", "p"]), /^p released: 0061, 0062; /);
  assert.equal(holdsAt(root, readPlansSync(root)).size, 0);
  assert.equal(holdsAt(root, stale).size, 0, "nor by a copy of the plan that still says held");
  // A hold: written in the plan after the release is a new hold, and reads.
  assert.equal(holdsAt(root, [planOf("p", "pm/p", heldText("2026-11-29T13:00:00Z"))]).size, 2, "newer than the release");
  // Tagged records (before 0180) over the plan's own hold: one release ends both.
  const both = project(heldText());
  tagHold(both, "p", ["0061"], { words: "freeze", who: "pm", waitsFor: null, thread: PM, at: NOW });
  assert.deepEqual([...holdsAt(both, readPlansSync(both)).keys()].sort(), ["0061", "0062"]);
  await resume(both, ["--programme", "p"]);
  assert.equal(holdsAt(both, readPlansSync(both)).size, 0);
  // The tagged record of one braid released by itself, as an older braid does it: that braid runs despite the hold, the rest stay held.
  const one = project(heldText());
  tagHold(one, "p", ["0061"], { words: "freeze", who: "pm", waitsFor: null, thread: PM, at: NOW });
  tagGo(one, "p");
  assert.deepEqual([...holdsAt(one, readPlansSync(one)).keys()], ["0062"]);
  const bare = project(planText().replace("state: running", "state: held"));
  assert.equal(holdsAt(bare, readPlansSync(bare)).size, 2);
  await resume(bare, ["--programme", "p"]);
  assert.equal(holdsAt(bare, readPlansSync(bare)).size, 0, "state: held with no time goes too");
});
test("a held programme with no open braid (before its first braid, or between braids) still holds its pm/<slug> requests while its plan's hold reads", () => {
  const rows = (lines: string[], state = "held", hold = "hold: 2026-11-29T11:00:00Z not yet") =>
    [planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, `state: ${state}`, ...(hold === "" ? [] : [hold]), "rows:", ...lines, "---", ""].join("\n"))];
  const none = new Map();
  const before = rows(["  - P1 | - | Later | planned"]);
  const between = rows(["  - P1 | 0061 | One | done", "  - P2 | - | Later | planned"]);
  assert.equal(programmeHeld({ id: "pm/p" }, before, none), true, "held before its first braid");
  assert.equal(programmeHeld({ id: "pm/p" }, between, none), true, "held between braids");
  assert.equal(programmeHeld({ id: "pm/p" }, rows(["  - P1 | - | Later | planned"], "held", ""), none), true, "a bare state: held");
  assert.equal(programmeHeld({ id: "pm/p" }, rows(["  - P1 | - | Later | planned"], "running", ""), none), false, "a running plan");
  assert.equal(programmeHeld({ id: "pm/p" }, before, none, { ...NO_FACTS, released: () => Date.parse("2026-11-29T12:00:00Z") }), false, "let go after its hold: time");
  assert.equal(programmeHeld({ id: "pm/p" }, before, none, { ...NO_FACTS, released: () => Date.parse("2026-11-29T10:00:00Z") }), true, "a hold: newer than the Go");
});

test("a release that changes nothing records nothing; a braid's own go names the programme that still holds it", async () => {
  const root = project();
  assert.equal(await resume(root, ["--programme", "p"]), "p: not held; nothing changed\n");
  assert.equal(releasedIn(root)("p"), 0, "no release stamp: a later bare state: held still holds");
  assert.match(await resume(root, ["--programme", "nope"]), /nothing changed/);
  assert.equal(releasedIn(root)("nope"), 0);
  // braid resume <n> on a braid's own hold says when its programme still holds it.
  const own = project(heldText());
  pauseCommand(own, ["0061", "--hold", "own", "--thread", CO], { now: NOW });
  assert.match(await resume(own, ["0061"]), /^0061 resumed: cleared Held: “own”.*; it stays held with its programme pm\/p\n[^]*still held, nothing sent for: 0061/);
  assert.equal(holdsAt(own, readPlansSync(own)).get("0061").via, "programme");
});
test("signed in, a programme's go leaves a braid out of the line while its recorded worker runs in another T3 project (0097/O)", async () => {
  const root = project(heldText());
  recordReview(root, "0061", "elsewhere", undefined, null, "worker");
  const rows = [{ threadId: "elsewhere", projectId: "p2", title: "x", status: "running", relationshipToParent: "subagent", settled: false, pendingBackgroundTasks: [] }];
  const client = {
    call: async () => ({}),
    callTool: async (tool: string, args: any) => {
      if (tool === "t3_project_list") {
        return { projects: [{ id: "p1", workspaceRoot: mainCheckout(root) }] };
      }
      if (tool === "t3_thread_list") {
        return { threads: rows.filter((t) => (args.allProjects === true || t.projectId === args.projectId) && (args.includeSubagents === true || t.relationshipToParent !== "subagent")) };
      }
      return { thread: { ...rows[0], worktreePath: null, branch: null, pendingRequestCount: 0 }, recentRuns: [] };
    },
  };
  await resume(root, ["--programme", "p"], { signIn: async () => client });
  assert.deepEqual(readPlansSync(root)[0].plan.queue.map((e: any) => e.braid), ["0062"]);
});
