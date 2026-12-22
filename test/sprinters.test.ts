import "./support/git-pin.ts";
import "./support/scratch-home.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// A fast-lane sprinter belongs to its PM's programme with no plan row and no `PM-run` line (0134): its launch record
// (`.braid/reviews.json`, role sprinter, `pm`) ties the braid to the running plan whose thread is that PM. A row always wins.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const { tieSprinters, markDone, planOfBraid, sprinterLinks }: any = await load("../dist/braids/sprinters.js");
const { planOf, readPlans, readPlansSync }: any = await load("../dist/board/plans.js");
const { readInputs }: any = await load("../dist/board/inputs.js");
const { holdAction }: any = await load("../dist/board/holding.js");
const { loadBraids }: any = await load("../dist/braids/store.js");
const { holdsAt, holdsOf, openBraids }: any = await load("../dist/braids/holds.js");
const { pmThreadOf, addresseeOf }: any = await load("../dist/board/waits.js");
const { runByProgramme, throughPm }: any = await load("../dist/board/pm.js");
const { whoLine }: any = await load("../dist/board/t3-requests.js");
const { programmeHeld }: any = await load("../dist/board/wake.js");
const programme: any = await load("../dist/board/programme.js");
const signals: any = await load("../dist/board/signals.js");
const { programmeMap }: any = await load("../dist/trace/record.js");
const { recordReview, loadReviews }: any = await load("../dist/braids/reviews.js");
const { askCommand, handoverCommand }: any = await load("../dist/commands/requests.js");
const { loadRecord }: any = await load("../dist/braids/requests.js");
const { pauseCommand, resumeHoldCommand }: any = await load("../dist/commands/pauses.js");
const { loadPauses }: any = await load("../dist/braids/pauses.js");
const { mergedToday }: any = await load("../dist/commands/clean.js");

const NOW = new Date("2026-12-06T12:00:00.000Z");
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const OTHER = "pm111111-aaaa-4bbb-8ccc-444444444444";
const SPRINTER = "thread:delegated-task:command%3Asprinter0064";

const planText = (slug: string, thread: string, rows: string[], state = "running") =>
  ["---", `programme: ${slug}`, "title: P", "goal: G", `thread: ${thread}`, `state: ${state}`, "rows:", ...rows, "---", ""].join("\n");
const P_ROWS = ["  - P1 | 0061 | One | running", "  - P2 | 0062 | Two | done"];
const Q_ROWS = ["  - P1 | 0065 | Five | running"];
const sprinter = (id: string, pm: string | undefined, at = "2026-12-06T10:00:00.000Z", thread = SPRINTER): any => ({ id, thread, at, role: "sprinter", ...(pm === undefined ? {} : { pm }) });
/** Programme p (PM) runs 0061 and 0062 by rows; programme q (OTHER) runs 0065; `records` are the launch records. */
const plansWith = (records: any[], pState = "running", qRows = Q_ROWS): any[] =>
  tieSprinters([planOf("p", "pm/p", planText("p", PM, P_ROWS, pState)), planOf("q", "pm/q", planText("q", OTHER, qRows))], records);

test("a sprinter record ties its braid to the running plan whose thread is its PM; the newest record wins", () => {
  const plans = plansWith([sprinter("0064", OTHER, "2026-12-05T10:00:00.000Z", "old"), sprinter("0064", PM)]);
  assert.deepEqual(plans.find((p: any) => p.slug === "p").sprinters, [{ braid: "0064", thread: SPRINTER, pm: PM, at: "2026-12-06T10:00:00.000Z" }]);
  assert.equal(plans.find((p: any) => p.slug === "q").sprinters, undefined);
  assert.equal(planOfBraid("0064", plans).slug, "p");
  assert.equal(sprinterLinks([sprinter("0064", PM), sprinter("0064/A", PM), sprinter("0066", "")]).size, 1, "a strand's record or one without a PM ties nothing");
});

test("a row wins over a sprinter record for another PM, everywhere", () => {
  const plans = plansWith([sprinter("0065", PM)]);
  assert.equal(plans.find((p: any) => p.slug === "p").sprinters, undefined);
  assert.equal(planOfBraid("0065", plans).slug, "q");
  assert.equal(pmThreadOf("0065", plans), OTHER);
  assert.equal(programmeMapOf(plans).get("0065"), "q");
  // A row in a stopped plan still wins: the braid belongs to no running programme, not to the sprinter's.
  const stopped = plansWith([sprinter("0065", PM)], "running", Q_ROWS).map((p: any) => (p.slug === "q" ? { ...p, plan: { ...p.plan, state: "stopped" } } : p));
  assert.equal(runByProgramme(tieSprinters(stopped, [sprinter("0065", PM)]), "0065"), false);
});

/** The trace's map as `programmeMap` builds it from the tied plans (rows first, then sprinters). */
function programmeMapOf(plans: any[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of plans) for (const r of p.plan?.rows ?? []) if (r.braid !== null && !map.has(r.braid)) map.set(r.braid, p.slug);
  for (const p of plans) for (const s of p.sprinters ?? []) if (!map.has(s.braid)) map.set(s.braid, p.slug);
  return map;
}

test("a record whose PM no plan names, whose plan is done or stopped, or an older record without role or pm, ties to nothing", () => {
  for (const plans of [plansWith([sprinter("0064", "pm-nobody")]), plansWith([sprinter("0064", PM)], "done"), plansWith([sprinter("0064", PM)], "stopped"), plansWith([{ id: "0064", thread: SPRINTER, at: NOW.toISOString() }]), plansWith([{ id: "0064", thread: SPRINTER, at: NOW.toISOString(), role: "sprinter" }])]) {
    assert.equal(planOfBraid("0064", plans, true), undefined);
    assert.equal(runByProgramme(plans, "0064"), false);
    assert.equal(whoLine({ item: "0064", role: "worker" }, [], plans), "braid 0064 · worker of 0064");
  }
  assert.equal(pmThreadOf("0064", plansWith([sprinter("0064", "pm-nobody")])), null, "no escalation to that thread");
});

test("stall and reminder escalation, forwards, whoLine and the hold reach a sprinter item without a row", () => {
  const plans = plansWith([sprinter("0064", PM)]);
  // The stall's nudge and the reminders' PM (nudgeOf, remind) read pmThreadOf; a wait of 0064 with no coordinator goes to the PM.
  assert.equal(pmThreadOf("0064", plans), PM);
  const t3 = { status: { state: "ok" }, threads: new Map(), states: new Map([[PM, "idle"]]), coordinators: new Map(), idleCoordinators: new Map() };
  assert.deepEqual(addresseeOf({ id: "0064", to: "0061" }, t3, plans), { to: "pm", thread: PM, braid: "0061" });
  // A forwarded merge handover is the PM asking the user, shown in the programme's panel.
  assert.equal(runByProgramme(plans, "0064"), true);
  assert.equal(throughPm({ id: "0064" }, { to: "user", via: "forwarded", since: NOW.toISOString(), words: "w" }, plans), true);
  assert.equal(whoLine({ item: "0064", role: "worker" }, [], plans), "PM of p · braid 0064 · worker of 0064");
  // The programme hold: an older plan's own hold reads on the sprinter braid too; the wake's programme check counts it.
  assert.deepEqual(openBraids(plans[0].plan, plans[0].sprinters), ["0061", "0064"]);
  const held = tieSprinters([planOf("p", "pm/p", planText("p", PM, P_ROWS, "held"))], [sprinter("0064", PM)]);
  assert.deepEqual([...holdsOf([], held, NOW).keys()], ["0061", "0064"]);
  assert.equal(programmeHeld({ id: "pm/p" }, plans, new Map([["0061", { braid: "0061" }]])), false, "0064 isn't held yet");
  assert.equal(programmeHeld({ id: "pm/p" }, plans, new Map([["0061", { braid: "0061" }], ["0064", { braid: "0064" }]])), true);
});

test("the programme runs the sprinter braid: its braids list it (the 🧭 tag, Only these, the stall) without a row in its table", () => {
  const clock = signals.brokeClock({}, NOW);
  const sig = { now: NOW, requests: new Map(), programmes: [], closed: [], pauses: new Map(), alarm: clock.alarm, nudged: clock.nudged };
  const card = (id: string, lane: string): any => ({ id, title: `B ${id}`, lane, running: false, activity: null, pause: null, pm: null, need: null, pmAsk: null, asks: [], strands: [], merge: null, pr: null, doneAt: null });
  const t3 = { status: { state: "ok" }, threads: new Map(), states: new Map([[PM, "idle"]]), links: new Map() };
  const [p] = programme.toProgrammes("agento", plansWith([sprinter("0064", PM)]).slice(0, 1), [card("0061", "Working"), card("0062", "Done"), card("0064", "Working")], t3, sig, { status: { state: "ok" } }, []);
  assert.deepEqual(p.braids, ["0061", "0062", "0064"]);
  assert.deepEqual(p.rows.map((r: any) => r.braid), ["0061", "0062"]);
  assert.equal(p.total, 2);
  assert.equal(programme.programmeOfBraid([p]).get("0064"), "p");
});

test("a Done sprinter item is not open: the programme hold skips it and it can't make a held programme read as not held", () => {
  // 0064 ran and merged after the programme was held: its record stays until the next day's clean, but it is Done.
  const plans = markDone(tieSprinters([planOf("p", "pm/p", planText("p", PM, P_ROWS))], [sprinter("0064", PM)]), (b: string) => b === "0064");
  assert.deepEqual(plans[0].sprinters.map((s: any) => [s.braid, s.done]), [["0064", true]], "still tied: the Sprinters section shows it as done today");
  assert.deepEqual(openBraids(plans[0].plan, plans[0].sprinters), ["0061"]);
  assert.equal(programmeHeld({ id: "pm/p" }, plans, new Map([["0061", { braid: "0061" }]])), true);
  const held = markDone(tieSprinters([planOf("p", "pm/p", planText("p", PM, P_ROWS, "held"))], [sprinter("0064", PM)]), (b: string) => b === "0064");
  assert.deepEqual([...holdsOf([], held, NOW).keys()], ["0061"]);
});

// ---- the CLI, in a temporary repository ----

const scratch = mkdtempSync(join(tmpdir(), "braid-sprinters-"));
after(() => rmSync(scratch, { recursive: true, force: true }));
const git = (cwd: string, ...args: string[]) => {
  const r = spawnSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
};
const brief = (id: string, status = "In Progress") => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: ['kind:story', 'tier:S', 'sprinter']\ndependencies: []\n---\n\n## Goal\n\nx\n`;

/** Braids 0061, 0062 (rows of p), 0064 (a sprinter story, no row, no PM-run line) and 0065 (a sprinter story whose PR merged, its brief still To Do, as `braid accept` leaves it); p's plan on pm/p. */
function project(): string {
  const root = mkdtempSync(join(scratch, "p-"));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  git(root, "init", "-q", "-b", "main");
  put("BRAID.md", "---\nmain: main\n---\n");
  for (const n of ["0061", "0062", "0064", "0065"]) {
    put(`braids/${n}-x/brief.md`, brief(n, n === "0062" ? "Done" : n === "0065" ? "To Do" : "In Progress"));
  }
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "switch", "-q", "-c", "pm/p");
  put("pm/p.md", planText("p", PM, P_ROWS));
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "plan");
  git(root, "switch", "-q", "main");
  return root;
}

test("the CLI reads plans with their sprinters, and the trace attributes the sprinter braid to the programme", () => {
  const root = project();
  assert.equal(programmeMap(root).get("0064"), undefined, "no record: no programme");
  recordReview(root, "0064", SPRINTER, "2026-12-06T10:00:00.000Z", null, "sprinter", PM);
  assert.deepEqual(readPlansSync(root)[0].sprinters.map((s: any) => s.braid), ["0064"]);
  assert.equal(programmeMap(root).get("0064"), "p");
  assert.equal(programmeMap(root).get("0061"), "p");
});

test("braid ask and braid handover --to pm on a sprinter item take the PM from its record; with neither, the refusal stays", async () => {
  const root = project();
  assert.throws(() => askCommand(root, ["--context", "Why.", "0064", "x", "--to", "pm"]), /no "PM-run \(thread <id>\)" line and no sprinter of it was launched under a PM/);
  await assert.rejects(Promise.resolve().then(() => handoverCommand(root, ["--context", "Why.", "0064", "--head", "abcdef0", "--to", "pm"], {})), /no sprinter of it was launched/);
  assert.equal(loadRecord(root).requests.length, 0, "the refusals opened nothing");
  recordReview(root, "0064", "old-sprinter", "2026-12-05T10:00:00.000Z", null, "sprinter", OTHER);
  recordReview(root, "0064", SPRINTER, "2026-12-06T10:00:00.000Z", null, "sprinter", PM);
  askCommand(root, ["--context", "Why.", "0064", "Which name?", "--to", "pm", "--kind", "decision"], { now: () => NOW });
  assert.deepEqual(loadRecord(root).requests.map((r: any) => [r.id, r.to, r.pm]), [["0064", "pm", PM]], "the newest record's PM");
  // The handover takes its addressee the same way (`addressee`), before it reads GitHub: past the PM, it stops on the PR.
  await assert.rejects(Promise.resolve().then(() => handoverCommand(root, ["--context", "Live check, please.", "0064", "--head", "abcdef0", "--to", "pm"], { now: () => NOW, gh: () => ({ status: 1, stdout: "", stderr: "offline" }) })), /GitHub could not be read/);
});

test("braid pause --programme holds an open sprinter item without a row, not a Done one, and its resume releases it", async () => {
  const root = project();
  recordReview(root, "0064", SPRINTER, "2026-12-06T10:00:00.000Z", null, "sprinter", PM);
  recordReview(root, "0065", "sprinter-65", "2026-12-06T09:00:00.000Z", null, "sprinter", PM);
  assert.equal(loadReviews(root).length, 2);
  assert.deepEqual(readPlansSync(root)[0].sprinters.map((s: any) => s.braid), ["0064", "0065"], "both tied: the Sprinters section shows 0065 as done today");
  // 0065 is Done by its merged PR (`live`), though its brief still says To Do.
  const out = pauseCommand(root, ["--programme", "p", "--hold", "freeze for now", "--by", "user"], { now: NOW, gh: mergedGh });
  assert.match(out, /^p held \(“freeze for now”\): 0061, 0064, and every braid added later\n/);
  assert.deepEqual(loadPauses(root).pauses, [], "no record on a braid (0180)");
  const held = () => { const [p] = markDone(readPlansSync(root), (n: string) => n === "0065"); return [...holdsAt(root, [p], [], NOW).keys()].sort(); };
  assert.deepEqual(held(), ["0061", "0064"]);
  assert.match(await resumeHoldCommand(root, ["--programme", "p"], { now: NOW, gh: mergedGh, t3: async () => ({ status: 0, stdout: "[]", stderr: "" }) }), /^p released: 0061, 0064/);
  assert.deepEqual(held(), []);
});

/** GitHub as `gh pr list` answers it: 0065's PR merged, 0064's open. */
const PRS = [
  { number: 65, url: "https://example.test/pr/65", state: "MERGED", headRefName: "braid/0065-x", headRefOid: "a".repeat(40), baseRefName: "main", mergedAt: "2026-12-06T11:00:00Z" },
  { number: 64, url: "https://example.test/pr/64", state: "OPEN", headRefName: "braid/0064-x", headRefOid: "b".repeat(40), baseRefName: "main" },
];
const mergedGh = (_root: string, args: readonly string[]) => (args[0] === "pr" && args[1] === "list" ? { status: 0, stdout: JSON.stringify(PRS), stderr: "" } : { status: 1, stdout: "", stderr: "offline" });

test("on the board a sprinter whose PR merged (its brief still To Do) is not open: the lanes' holds and the board's programme Hold leave it out", async () => {
  const root = project();
  recordReview(root, "0064", SPRINTER, "2026-12-06T10:00:00.000Z", null, "sprinter", PM);
  recordReview(root, "0065", "sprinter-65", "2026-12-06T09:00:00.000Z", null, "sprinter", PM);
  const prs = new Map([["0065", { number: 65, url: "u", state: "merged", mergedAt: "2026-12-06T11:00:00Z", checks: "passing" }], ["0064", { number: 64, url: "u", state: "open", checks: "none" }]]);
  const inputs = await readInputs({
    braids: async () => loadBraids(root),
    github: async () => ({ status: { state: "ok" }, prs }),
    t3: async () => ({ status: { state: "ok" }, threads: new Map(), states: new Map(), coordinators: new Map(), idleCoordinators: new Map(), links: new Map() }),
    signals: () => ({ now: NOW, requests: new Map(), pauses: new Map() }),
    plans: () => readPlans(root),
    start: () => ({ main: "main", expected: null }),
  });
  const p = inputs.sig.plans.find((x: any) => x.slug === "p");
  assert.deepEqual(p.sprinters.map((s: any) => [s.braid, s.done ?? false]), [["0064", false], ["0065", true]]);
  assert.deepEqual(openBraids(p.plan, p.sprinters), ["0061", "0064"]);
  assert.equal(programmeHeld({ id: "pm/p" }, inputs.sig.plans, new Map([["0061", { braid: "0061" }], ["0064", { braid: "0064" }]])), true, "the merged 0065 doesn't keep the programme from reading held");
  // The board's Hold of the programme reads Done from the cards, as the Sprinters section does.
  const cards = [{ id: "0061", lane: "Working", status: "In Progress" }, { id: "0064", lane: "Working", status: "In Progress" }, { id: "0065", lane: "Done", status: "Done" }];
  const out = await holdAction(root, () => NOW, mergedGh)({ programme: "p", words: "freeze for now" }, async () => ({ braids: cards }));
  assert.deepEqual(out.braids, ["0061", "0064"]);
  assert.deepEqual([...holdsAt(root, inputs.sig.plans.map((x: any) => ({ ...x, plan: readPlansSync(root)[0].plan })), [], NOW).keys()].sort(), ["0061", "0064"]);
});

test("a merged sprinter's record is kept on the day of the merge and goes the next day", () => {
  const merged = new Date(2026, 11, 6, 12, 0).toISOString();
  assert.equal(mergedToday(merged, new Date(2026, 11, 6, 23, 59)), true);
  assert.equal(mergedToday(merged, new Date(2026, 11, 7, 0, 1)), false);
  assert.equal(mergedToday(undefined, new Date(2026, 11, 6, 13, 0)), false, "no merge time: dropped as before");
});

test("the Sprinters section lists each sprinter item once: waiting for your merge, running, done today; yesterday's and a row's are not listed", () => {
  const now = new Date(2026, 11, 6, 15, 0);
  const records = [sprinter("0064", PM), sprinter("0066", PM, undefined, "s66"), sprinter("0067", PM, undefined, "s67"), sprinter("0068", PM, undefined, "s68"), sprinter("0061", PM, undefined, "s61")];
  const [read] = tieSprinters([planOf("p", "pm/p", planText("p", PM, P_ROWS))], records);
  const card = (id: string, lane: string, extra: object = {}): any => ({ id, title: `B ${id}`, lane, merge: null, pr: null, doneAt: null, ...extra });
  const cards = new Map([
    ["0064", card("0064", "Working")],
    ["0066", card("0066", "To Review", { merge: { pr: 31, head: "4be1c2a0000" } })],
    ["0067", card("0067", "Done", { doneAt: new Date(2026, 11, 6, 9, 30).toISOString(), pr: { number: 30 } })],
    ["0068", card("0068", "Done", { doneAt: new Date(2026, 11, 5, 18, 0).toISOString() })],
    ["0061", card("0061", "Working")],
  ]);
  const t3 = { status: { state: "ok" }, threads: new Map(), states: new Map([[SPRINTER, "running"]]), links: new Map([[SPRINTER, "https://t3.example/thread/s64"]]) };
  const forwards = [{ id: "0066", title: "B 0066", need: { age: "8 min" } }];
  const list = programme.sprintersOf(read, cards, forwards, t3, now);
  assert.deepEqual(
    list.map((s: any) => [s.id, s.state, s.detail]),
    [
      ["0066", "merge", "forwarded by the PM 8 min ago · PR #31 at 4be1c2a"],
      ["0064", "running", "sprinter running"],
      ["0067", "done", `merged ${new Date(2026, 11, 6, 9, 30).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · PR #30`],
    ],
  );
  assert.equal(list[1].link, "https://t3.example/thread/s64");
  assert.equal(list.some((s: any) => s.id === "0061"), false, "0061 has a row: a row, not a sprinter");
});
