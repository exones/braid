import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./support/done-fixtures.ts";

// The programme card's words and numbers (0190/G): sprinter states, a hold with no time, the date of an old hold, the checks of an
// early PR, the one question the PM has, and the labels of the metrics views.
/* eslint-disable @typescript-eslint/no-explicit-any */
const programme: any = await load("../../dist/board/programme.js");
const model: any = await load("../../dist/board/model.js");
const demo: any = await load("../../dist/board/demo.js");
const signals: any = await load("../../dist/board/signals.js");
const { planOf }: any = await load("../../dist/board/plans.js");
const { holdsOf, NO_TIME }: any = await load("../../dist/braids/holds.js");
const pauses: any = await load("../../dist/board/pause.js");
const stats: any = await load("../../dist/trace/stats.js");
const autonomy: any = await load("../../dist/board/autonomy-words.js");

const NOW = new Date("2026-12-23T12:00:00");
const PM = "11111111-aaaa-4bbb-8ccc-222222222222";
const planText = (rows: string[], extra: string[] = ["state: running"]): string => ["---", "programme: demo", "title: Demo", "goal: G", `thread: ${PM}`, ...extra, "rows:", ...rows, "---", ""].join("\n");
const card = (id: string, lane: string, extra: object = {}): any => ({ id, title: `B ${id}`, lane, running: false, activity: null, pause: null, pm: null, need: null, pmAsk: null, asks: [], strands: [], doneAt: null, pr: null, merge: null, waitsOn: null, ...extra });
const t3 = (more: object = {}): any => ({ status: { state: "ok" }, threads: new Map(), states: new Map([[PM, "idle"]]), links: new Map(), coordinators: new Map(), idleCoordinators: new Map(), ...more });
const sig = (more: object = {}): any => {
  const clock = signals.brokeClock({}, NOW);
  return { now: NOW, requests: new Map(), programmes: [], closed: [], pauses: new Map(), alarm: clock.alarm, nudged: clock.nudged, ...more };
};
const one = (text: string, cards: any[], more: { sig?: object; t3?: object } = {}, alarms: any[] = []): any => {
  const read = planOf("demo", "pm/demo", text);
  return programme.toProgrammes("repo", [read], cards, t3(more.t3), sig(more.sig), { status: { state: "ok" } }, alarms)[0];
};

test("a sprinter read only by its record is idle, not unknown, and one under a hold reads held", () => {
  const read = { ...planOf("demo", "pm/demo", planText([])), sprinters: [{ braid: "0009", thread: "s-1" }, { braid: "0010", thread: "s-2" }, { braid: "0011", thread: "s-3" }] };
  const cards = new Map([
    ["0009", card("0009", "In Progress")],
    ["0010", card("0010", "Held", { pause: { hold: { who: "the user", since: "11:00" } } })],
    ["0011", card("0011", "Queued", { heldWith: { programme: "demo", since: NOW.toISOString() } })],
  ]);
  const items = programme.sprintersOf(read, cards, [], t3({ idleCoordinators: new Map([["0009", { id: "s-1", link: null }]]) }), NOW);
  assert.deepEqual(items.map((s: any) => [s.id, s.state, s.detail]), [
    ["0009", "running", "sprinter idle"],
    ["0010", "held", "held by the user since 11:00"],
    ["0011", "held", "held with demo"],
  ]);
});

test("a plan that says held with no hold line has no time: nothing prints the time of the read", () => {
  const read = planOf("demo", "pm/demo", planText(["  - P1 | 0001 | One | running"], ["state: held"]));
  const held = holdsOf([], [read], NOW).get("0001");
  assert.equal(held.run, NO_TIME);
  const view = pauses.pauseView(held, NOW);
  assert.equal(view.hold.since, "not recorded");
  assert.match(view.note, /^held by the PM of demo since not recorded/);
  assert.match(pauses.pauseBox(view, NOW).head, /^Held · since not recorded$/);
  const p = one(planText(["  - P1 | 0001 | One | running"], ["state: held"]), [card("0001", "Held")]);
  assert.equal(p.held.since, null);
  assert.equal(p.hold.since, null);
  assert.equal(p.status, "On hold: the plan says held");
});

test("a hold of another day says its date on the programme card", () => {
  const p = one(planText(["  - P1 | 0001 | One | running"], ["state: running", "hold: 2026-12-21T13:05:00 usage pause (held by the user)"]), [card("0001", "Held")]);
  assert.match(p.status, /^On hold since Dec 21 13:05: “usage pause”$/);
});

test("checks pending on an early PR keep the braid's card busy, so its PM isn't nudged", () => {
  const base = demo.demoBraids().find((b: any) => b.number === "0007");
  const braid = { ...base, brief: { ...base.brief, status: "Working" }, strands: base.strands.map((s: any, i: number) => ({ ...s, brief: { ...s.brief, status: i === 0 ? "Done" : "Planned", dependencies: [] } })) };
  const prs = new Map([["0007", { number: 296, state: "open", checks: "pending", url: "u", head: "a" }]]);
  const gh = { status: { state: "ok" }, prs };
  const got = model.toCard(braid, gh, t3(), { now: NOW, requests: new Map(), pauses: new Map(), alarm: () => null, nudged: () => false });
  assert.equal(got.activity, "checks");
  assert.equal(programme.busy(got, t3()), true);
  const quiet = model.toCard(braid, { status: { state: "ok" }, prs: new Map() }, t3(), { now: NOW, requests: new Map(), pauses: new Map(), alarm: () => null, nudged: () => false });
  assert.equal(quiet.activity, null, "without the PR nothing of it works");
  const alarms: any[] = [];
  one(planText(["  - P1 | 0007 | One | running"]), [got], {}, alarms);
  assert.equal(alarms.find((a) => a.id === "repo/demo pm")?.holds, false, "no stall of the PM");
});

test("a card's waits badge and its PM line name the same question, and +N more counts the rest", () => {
  const base = demo.demoBraids().find((b: any) => b.number === "0007");
  const braid = { ...base, brief: { ...base.brief, status: "Working" }, strands: [] };
  const request = (code: string, text: string, at: string): any => ({ code, id: "0007", by: "coordinator", to: "pm", kind: "question", text, at, thread: "c-1", pm: PM, doneWhen: "answered", eta: null, state: "open", key: null, events: [] });
  const asked = [request("q-old", "first question", "2026-12-23T11:50:00"), request("q-new", "second question", "2026-12-23T11:55:00")];
  const got = model.toCard(braid, { status: { state: "ok" }, prs: new Map() }, t3(), { now: NOW, requests: new Map(), open: asked, pauses: new Map(), alarm: () => null, nudged: () => false });
  assert.equal(got.pm.text, "The PM is handling: second question");
  assert.equal(got.pm.more, 1);
  assert.equal(got.waitsOn.words, "second question");
});

test("threads with the same title are told apart by a short id, a single one keeps its title", () => {
  const title = "🧭 repo pm: a programme";
  const got = stats.threadLabels([
    { id: "mcp:aaaaaaaa-1111", title },
    { id: "mcp:bbbbbbbb-2222", title },
    { id: "mcp:cccccccc-3333", title: "worker" },
  ]);
  assert.deepEqual([...got.values()], [`${title} · 1111`, `${title} · 2222`, "worker"]);
});

test("the autonomy chip writes the date as the board's other times do", () => {
  assert.equal(autonomy.shortTime("2026-11-23T21:05:00", NOW), "Nov 23 21:05");
  assert.match(autonomy.changeWords("2026-12-15: autonomy: none → free until 2026-12-16T09:00:00, by the PM"), /^Dec 15: set to free until Dec 16 09:00, by the PM$/);
});

test("strands out of letter order: the waits badge and the PM line name the question of the first strand in run order", () => {
  const base = demo.demoBraids().find((b: any) => b.number === "0007");
  const strand = (letter: string, order: number) => ({ ...base.strands[0], letter, brief: { ...base.strands[0].brief, id: `0007/${letter}`, title: `Strand ${letter}`, status: "Working", order, dependencies: [] } });
  const braid = { ...base, brief: { ...base.brief, status: "Working" }, strands: [strand("K", 45), strand("E", 50)] };
  const request = (letter: string): any => ({ code: `q-${letter}`, id: `0007/${letter}`, by: "coordinator", to: "pm", kind: "question", text: `question of ${letter}`, at: "2026-12-23T11:55:00", thread: "c-1", pm: PM, doneWhen: "answered", eta: null, state: "open", key: null, events: [] });
  const got = model.toCard(braid, { status: { state: "ok" }, prs: new Map() }, t3(), { now: NOW, requests: new Map(), open: [request("E"), request("K")], pauses: new Map(), alarm: () => null, nudged: () => false });
  assert.equal(got.pm.text, "The PM is handling: question of K");
  assert.equal(got.pm.more, 1);
  assert.equal(got.waitsOn.words, "question of K");
});
