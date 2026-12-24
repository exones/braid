import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// 0183/C: while a question is snoozed it is in no reader of the board, and it is back in each once its time passes, with one push.
// Every reader asks one function (src/board/snoozed.ts); each assertion below is one reader, so dropping the check from any of them
// fails its line. A programme's snooze covers its questions, its braids' and later ones; bringing back one question lifts it alone;
// the later of two dates counts.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const model: any = await load("../dist/board/model.js");
const list: any = await load("../dist/board/question-list.js");
const signals: any = await load("../dist/board/signals.js");
const plans: any = await load("../dist/board/plans.js");
const message: any = await load("../dist/notify/message.js");
const { newRecord }: any = await load("../dist/braids/requests.js");

const NOW = new Date("2026-12-21T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const later = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);
let n = 0;
const req = (id: string, kind: string, extra: object = {}): any => newRecord({ id, kind, text: `a ${kind} on ${id} number ${n + 1}`, at: ago(30), thread: `asker-${id.replace("/", "-")}`, code: `q-s${String((n += 1)).padStart(3, "0")}`, ...extra });

const item = (id: string, title: string, status: string) => ({ id, title, status, labels: [], dependencies: [], order: null, delivery: null, body: "" });
const braid = (number: string, status: string, strands: [string, string][] = []): any => ({
  logs: [],
  hasReport: false,
  number,
  folder: `braids/${number}-a`,
  brief: item(number, `Braid ${number}`, status),
  strands: strands.map(([letter, state]) => ({ letter, folder: `braids/${number}-a/${letter}`, logs: [], hasReport: false, brief: item(`${number}/${letter}`, `Strand ${letter}`, state) })),
});
const BRAIDS = [braid("0010", "In Progress", [["A", "In Progress"]]), braid("0011", "To Do")];
const plan = (slug: string, lines: string[]) => plans.planOf(slug, `pm/${slug}`, ["---", `programme: ${slug}`, `title: ${slug}`, "goal: g", ...lines, "---", ""].join("\n"));
const RUN = plan("run", ["state: running", "limit: 2", "rows:", "  - P1 | 0010 | Ten | running", "  - P2 | 0011 | Eleven | planned"]);

const gh: any = { status: { state: "ok" }, prs: new Map() };
// 0010's coordinator is alive and idle: it takes a slot of its programme (0171 decision 3) unless a snoozed question frees it.
const t3: any = { status: { state: "ok" }, threads: new Map(), states: new Map(), links: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0010", { id: "c-0010", link: null, provider: null, model: null }]]) };

type Snoozes = [string, { at: string; until: string | null }][];
function board(open: any[], snoozes: Snoozes, now: Date): any {
  const mine = open.filter((r) => !r.id.startsWith("pm/"));
  const sig = {
    now,
    requests: new Map(mine.filter((r) => r.by !== "pm").map((r) => [r.id, r])),
    asks: new Map(mine.filter((r) => r.by === "pm").map((r) => [r.id, r])),
    open: mine,
    programmes: open.filter((r) => r.id.startsWith("pm/")),
    plans: [RUN],
    pauses: new Map(),
    snoozes: new Map(snoozes.map(([of, e]) => [of, { ...e, by: "user" }])),
    closed: [],
    waits: [],
    alarm: signals.brokeClock({}, now).alarm,
  };
  return model.toBoard("agento", BRAIDS, gh, t3, sig);
}

/** What each reader of the board says of request `r`: true where it shows it (or, for slots, where 0010 takes one). */
function readers(b: any, r: any): Record<string, boolean> {
  const tagged = b.questions.map((q: any) => ({ ...q, project: "agento" }));
  const q = tagged.find((x: any) => x.code === r.code);
  const c10 = b.braids.find((x: any) => x.id === "0010");
  const needs = (x: any): any[] => [x?.need, ...(x?.asks ?? []), ...(x?.strands ?? []).flatMap((s: any) => [s.need, ...(s.asks ?? [])])].filter(Boolean);
  const p = b.programmes.find((x: any) => x.slug === "run");
  const pushes = message.pushesOf(b);
  return {
    listed: q !== undefined,
    panel: q !== undefined && list.isActive(q),
    count: list.shownCount(tagged, list.NO_FILTER) > 0,
    group: list.splitActive(tagged).active.some((x: any) => x.code === r.code),
    braidChip: list.ownerQuestions(tagged, { braid: "agento/0010" }).some((x: any) => x.code === r.code),
    programmeChip: list.ownerQuestions(tagged, { programme: "agento/run" }).some((x: any) => x.code === r.code),
    card: needs(c10).some((x: any) => x.code === r.code),
    programmeNeeds: [p?.need, ...(p?.asks ?? [])].some((x: any) => x?.code === r.code),
    slot: (p?.running ?? 0) > 0,
    push: pushes.some((x: any) => x.body.includes(r.text) || x.title.includes(r.text)),
  };
}

test("a snoozed question is in no reader, and back in each once its time passed, marked and at the top of its group", () => {
  const q = req("0010/A", "question");
  const until = later(20).toISOString();
  const snoozes: Snoozes = [[q.code, { at: ago(5), until }]];
  const before = readers(board([q], [], NOW), q);
  const during = readers(board([q], snoozes, NOW), q);
  const after = readers(board([q], snoozes, later(21)), q);
  // Without the snooze every reader sees it; the programme reader sees a coordinator's question only through the card, so it isn't listed.
  const readersOfIt = ["panel", "count", "group", "braidChip", "programmeChip", "card", "push"] as const;
  for (const k of readersOfIt) {
    assert.equal(before[k], true, `${k} shows it unsnoozed`);
    assert.equal(during[k], false, `${k} leaves it out while snoozed`);
    assert.equal(after[k], true, `${k} shows it again after its time`);
  }
  assert.equal(during.listed, true, "still listed, in the Snoozed group");
  assert.deepEqual([before.slot, during.slot, after.slot], [true, false, true], "0010 takes no slot of its programme while it waits on the snoozed question");
  const back = board([q], snoozes, later(21)).questions.find((x: any) => x.code === q.code);
  assert.equal(back.back, until, "marked back from snooze");
  assert.equal(back.since, until, "its time is the snooze's end: newest first puts it at the top");
  const card = board([q], snoozes, NOW).braids.find((x: any) => x.id === "0010");
  assert.deepEqual(card.snoozed.map((s: any) => [s.handle.endsWith(q.code.slice(2)), s.until, s.by]), [[true, until, "question"]], "the card says so");
});

test("pushes: a snoozed question pushes nothing; its return pushes once (the sent key was dropped while it was quiet)", () => {
  const q = req("0010/A", "question");
  const snoozes: Snoozes = [[q.code, { at: ago(5), until: later(2).toISOString() }]];
  const key = (b: any) => message.pushesOf(b).filter((x: any) => x.body.includes(q.text)).map((x: any) => x.key);
  assert.deepEqual(key(board([q], snoozes, NOW)), []);
  const back = key(board([q], snoozes, later(3)));
  assert.equal(back.length, 1);
  assert.deepEqual(key(board([q], [], NOW)), back, "the same push as before the snooze: the notifier sends it once its key is new to it");
});

test("a programme's snooze covers its own questions, its braids', a forward, an escalation, a T3 approval and later ones; bring back lifts one alone", () => {
  const own = req("pm/run", "question", { by: "pm" });
  const coordinator = req("0010/A", "question");
  const forwarded = { ...req("0010/A", "decision", { to: "pm" }), to: "user", forwarded: ago(10), pm: "pm-thread" };
  const escalated = req("0010/A", "question", { to: "pm", at: ago(60 * 24 * 3) });
  const approval = req("0010/A", "action", { doneWhen: "t3:thread-t3-12345678", context: "**Who:** coordinator of 0010" });
  const fresh = req("0010", "question", { at: ago(1) });
  const all = [own, coordinator, forwarded, escalated, approval, fresh];
  const pmSnooze: Snoozes = [["pm/run", { at: ago(20), until: later(48).toISOString() }]];
  const unsnoozed = board(all, [], NOW).questions.map((q: any) => q.code).sort();
  for (const r of all) {
    assert.ok(unsnoozed.includes(r.code), `${r.code} (${r.kind}${r.to === "pm" ? " to the PM" : ""}) is the user's without the snooze`);
  }
  const b = board(all, pmSnooze, NOW);
  for (const r of all) {
    const q = b.questions.find((x: any) => x.code === r.code);
    assert.equal(q.snoozed?.by, "programme", `${r.code} covered by its programme's snooze`);
  }
  const p = b.programmes.find((x: any) => x.slug === "run");
  assert.equal(p.section, "snoozed");
  assert.deepEqual(p.snoozed, { until: later(48).toISOString(), at: ago(20) });
  assert.deepEqual(p.asks, [], "nothing asks on the programme card");
  assert.equal(list.ownerQuestions(b.questions.map((q: any) => ({ ...q, project: "agento" })), { programme: "agento/run" }).length, 0, "the programme's chip counts none");

  // Brought back one question: that one shows; the rest stay snoozed; a new snooze of the programme covers it again.
  const lifted: Snoozes = [...pmSnooze, [coordinator.code, { at: ago(1), until: null }]];
  const b2 = board(all, lifted, NOW);
  assert.equal(b2.questions.find((x: any) => x.code === coordinator.code).snoozed, null, "brought back alone");
  assert.equal(b2.questions.find((x: any) => x.code === own.code).snoozed?.by, "programme", "the others stay snoozed");
  const anew: Snoozes = [["pm/run", { at: ago(0), until: later(24).toISOString() }], [coordinator.code, { at: ago(1), until: null }]];
  assert.equal(board(all, anew, NOW).questions.find((x: any) => x.code === coordinator.code).snoozed?.by, "programme", "snoozed anew");

  // Both snoozed: the later date counts.
  const both = (mine: number, theirs: number): any => board([coordinator], [["pm/run", { at: ago(20), until: later(theirs).toISOString() }], [coordinator.code, { at: ago(10), until: later(mine).toISOString() }]], later(30)).questions[0].snoozed;
  assert.equal(both(120, 48)?.by, "question", "its own, later");
  assert.equal(both(24, 48)?.by, "programme", "the programme's, later");
  assert.equal(both(24, 26), null, "both over");
});

test("a programme snooze over before a question was opened marks no return; a closed question doesn't come back", () => {
  const q = req("pm/run", "question", { by: "pm", at: later(30).toISOString() });
  const snoozes: Snoozes = [["pm/run", { at: ago(20), until: later(24).toISOString() }]];
  assert.equal(board([q], snoozes, later(31)).questions[0].back, null, "opened after the snooze ended");
  const old = req("pm/run", "question", { by: "pm" });
  assert.equal(board([old], snoozes, later(25)).questions[0].back, later(24).toISOString(), "opened before: back");
  // Answered while snoozed: it leaves the open list as usual, so nothing of it returns.
  assert.deepEqual(board([], snoozes, later(25)).questions, []);
});
// A PM idle because its questions are snoozed is neither nudged nor stalled: test/board-nudge.test.ts (0183/C).
