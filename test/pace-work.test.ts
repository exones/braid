// 0135/M: what holds a place once launches wait: 2 hours, an answer is work, work this computer can't see, and two small texts.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string): Promise<any> => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const Taken = await load("../dist/pace/taken.js");
const Percent = await load("../dist/braids/percent.js");
const Limits = await load("../dist/board/limits-view.js");
const Pace = await load("../dist/board/pace-view.js");

const MIN = 60_000;
const NOW = Date.parse("2026-12-26T12:00:00.000Z");
const ago = (hours: number): string => new Date(NOW - hours * 60 * MIN).toISOString();

interface Card {
  readonly id?: string;
  readonly status?: string;
  readonly lane?: string;
  readonly running?: boolean;
  readonly activity?: string | null;
  readonly pr?: object | null;
  readonly pause?: object | null;
  readonly heldFrom?: string | null;
}
const card = (c: Card = {}): any => ({ id: "0001", status: "Working", lane: "In Progress", running: false, activity: null, pr: null, need: null, pause: null, heldFrom: null, strands: [], ...c });

interface World {
  readonly cards?: any[];
  readonly records?: object[];
  readonly started?: Record<string, number>;
  readonly closed?: object[];
  readonly threads?: Record<string, object[]>;
}
/** The items counted as `taken` and as `quiet`, each `0001` or `0001/A`. */
function count({ cards = [card()], records = [], started = {}, closed = [], threads = {} }: World): { taken: string[]; quiet: string[] } {
  const braidId = cards[0].id;
  const good = {
    braids: [{ number: braidId, brief: { labels: [] }, source: null, logs: [], strands: [] }],
    github: { status: { state: "ok" }, prs: new Map() },
    t3: { status: { state: "ok" }, threads: new Map(Object.entries(threads)), idle: new Map(), lastRuns: new Map() },
    sig: { closed, lifecycle: new Map(Object.entries(started).map(([id, hours]) => [id, { id, events: [{ kind: "started", at: ago(hours), thread: null, branch: "b" }] }])) },
    board: { braids: cards },
  };
  const items = Taken.takenIn("shop", good, records, [], NOW, () => []);
  return { taken: items.filter((t: any) => !t.quiet).map((t: any) => t.id), quiet: items.filter((t: any) => t.quiet).map((t: any) => t.id) };
}
const worker = (hours: number, id = "0001"): object => ({ id, thread: `w-${id}`, role: "worker", at: ago(hours) });

test("2 hours after its last work an item lets its place go; a running agent or a pending check keeps it", () => {
  const at = (hours: number, c: Card = {}) => count({ cards: [card(c)], records: [worker(hours)] });
  assert.deepEqual(at(1 + 59 / 60), { taken: ["0001"], quiet: [] });
  assert.deepEqual(at(2 + 1 / 60), { taken: [], quiet: ["0001"] });
  assert.deepEqual(at(30, { running: true, activity: "agent" }).taken, ["0001"]);
  assert.deepEqual(at(30, { activity: "checks", pr: { number: 7, state: "open", checks: "pending" } }).taken, ["0001"]);
});

/** A request as the record has it, closed `hours` ago (null: open). */
function request(id: string, state: string, hours: number | null, more: Record<string, unknown> = {}): object {
  return { code: "q-1", id, kind: "question", text: "t", at: ago(100), thread: null, state, doneWhen: "answered", eta: null, events: hours === null ? [] : [{ event: state, at: ago(hours), by: "user", ...(more["said"] === undefined ? {} : { text: more["said"] }) }], ...more };
}

test("an answer of the item or its braid counts as work from that moment, after 3 hours and after 2 days", () => {
  for (const [name, hours] of [["after 3 hours", 3], ["after 2 days", 48]] as const) {
    const answered = count({ records: [worker(hours)], closed: [request("0001", "answered", 0.1)] });
    assert.deepEqual(answered, { taken: ["0001"], quiet: [] }, name);
  }
  const strand = (closed: object[]) =>
    count({
      cards: [{ ...card(), strands: [card({ id: "0001/A" }), card({ id: "0001/B" })] }],
      records: [worker(48, "0001/A"), worker(48, "0001/B")],
      closed,
    });
  assert.deepEqual(strand([request("0001", "answered", 1)]).taken, ["0001/A", "0001/B"], "a request of the braid counts for each of its started items");
  assert.deepEqual(strand([request("0001/A", "answered", 1)]), { taken: ["0001/A"], quiet: ["0001/B"] }, "a strand's only for it");
  const quiet = { taken: [], quiet: ["0001"] };
  for (const [name, r] of [
    ["withdrawn", request("0001", "withdrawn", 0.1)],
    ["dismissed", request("0001", "withdrawn", 0.1, { said: "dismissed by the user without an answer" })],
    ["an acknowledged look", request("0001", "answered", 0.1, { kind: "look", said: "Acknowledged" })],
    ["another item's", request("0002", "answered", 0.1)],
    ["answered long ago", request("0001", "answered", 3)],
    ["a met review, which is no wait", request("0001", "met", 0.1, { kind: "review", doneWhen: "pr:7" })],
    ["the queued record of the line", request("0001", "met", 0.1, { to: "self", queue: { for: "pm", until: null } })],
  ] as const) {
    assert.deepEqual(count({ records: [worker(48)], closed: [r] }), quiet, name);
  }
});

test("the end of a recorded wait counts as work: met, or its time passed", () => {
  const after = (r: object) => count({ records: [worker(48)], closed: [r] }).taken;
  assert.deepEqual(after(request("0001", "met", 0.5, { to: "0002", doneWhen: "braid:0002" })), ["0001"]);
  assert.deepEqual(after(request("0001", "met", 0.5, { to: "self", doneWhen: `time:${ago(30)}` })), [], "its time passed 30 hours ago, the board only recorded it now");
  assert.deepEqual(after(request("0001", "open", null, { to: "self", doneWhen: `time:${ago(1)}` })), ["0001"], "no board recorded it yet");
  assert.deepEqual(after(request("0001", "open", null, { to: "self", doneWhen: `time:${ago(-1)}` })), [], "not passed yet");
});

test("a braid in the line and a held braid take no place, however recent the answer", () => {
  const closed = [request("0001", "answered", 0.1)];
  for (const c of [{ lane: "Queued" }, { lane: "Held", pause: { hold: {}, record: { at: ago(1) } } }]) {
    assert.deepEqual(count({ cards: [card(c)], records: [worker(48)], closed }), { taken: [], quiet: [] }, JSON.stringify(c));
  }
});

test("a Working item whose start is on the record counts without any agent known here, for 24 hours", () => {
  // The live check's inputs: no launch record, no T3 thread and no PR.
  assert.deepEqual(count({ started: { "0001": 0.5 } }).taken, ["0001"]);
  assert.deepEqual(count({ started: { "0001": 23 } }).taken, ["0001"], "its agent can't be seen: 24 hours, not 2");
  assert.deepEqual(count({ started: { "0001": 25 } }), { taken: [], quiet: [] }, "no sign in 24 hours and never an agent or a PR known here: left out");
  assert.deepEqual(count({ started: { "0001": 25 }, cards: [card({ pr: { number: 7, state: "open", checks: "passing" } })] }).quiet, ["0001"], "with a PR known here it is named quiet");
  assert.deepEqual(count({ started: { "0001": 3 }, records: [worker(3)] }).quiet, ["0001"], "with a record of its worker the 2 hours hold");
  assert.deepEqual(count({ started: { "0001": 3 }, cards: [card({ status: "Planned" })] }), { taken: [], quiet: [] }, "not Working");
});

test("an item started elsewhere goes on without a free place for 24 hours, and an answer counts for that too", () => {
  const braid = { number: "0001", strands: [] };
  const src = (hours: number, closed: object[] = []) => ({ records: [], life: new Map([["0001", { id: "0001", events: [{ kind: "started", at: ago(hours) }] }]]), answers: Taken.answeredAt(closed, NOW), now: NOW, logged: () => [] });
  assert.equal(Taken.goingOn(braid, src(3))("0001"), true);
  assert.equal(Taken.goingOn(braid, src(48))("0001"), false);
  assert.equal(Taken.goingOn(braid, src(48, [request("0001", "answered", 1)]))("0001"), true);
});

test("the used percent is rounded as T3's usage panel rounds it", () => {
  assert.equal(Percent.usedWhole(88.66), 89);
  assert.equal(Percent.usedWhole(88.5), 88);
  assert.equal(Percent.usedWhole(0), 0);
  const w = { used: 88.66, speed: null, forecast: null, knownAt: null };
  assert.match(Pace.shortLine({ fresh: true }, w, new Date(NOW)), /^89% used/);
});

test("just after a board's start the panel doesn't say that this board acts while the pace says none does", () => {
  const acting = (state: string) => [{ key: "repo-x", label: "shop", state, by: null }];
  const pace = (on: boolean) => ({ mode: "shadow", providers: [{ instanceId: "claude", runsWorkers: true, acting: on }] });
  const said = ["This board acts for the pauses, resumes and wakes."];
  assert.deepEqual(Limits.actingText({ acting: acting("free"), pace: pace(false) }), [], "the lease isn't taken yet");
  assert.deepEqual(Limits.actingText({ acting: acting("acting"), pace: pace(false) }), [], "the pace's read is from before it was taken");
  assert.deepEqual(Limits.actingText({ acting: acting("acting"), pace: pace(true) }), said);
});

test("what an item waits for: the user before the PM, another braid and a time; a look and the line are nothing", () => {
  const open = (id: string, more: Record<string, unknown> = {}) => request(id, "open", null, more);
  const on = (...rs: object[]) => Taken.waitsFor(rs, "0001/A");
  assert.equal(on(open("0001/A")), "user");
  assert.equal(on(open("0001", { to: "pm" })), "pm");
  assert.equal(on(open("0001/A", { to: "pm", forwarded: ago(1) })), "user");
  assert.equal(on(open("0001", { to: "self", doneWhen: `time:${ago(-1)}` }), open("0001", { to: "0002", doneWhen: "braid:0002" })), "0002");
  assert.equal(on(open("0001", { to: "self", doneWhen: `time:${ago(-1)}` })), `time:${ago(-1)}`);
  assert.equal(on(open("0001/A", { to: "pm" }), open("0001")), "user");
  assert.equal(on(open("0001/B"), open("0001", { kind: "look" }), open("0001", { to: "self", queue: { for: "pm", until: null } })), undefined);
});

test("the paused line says what each waits for and since when, else that nobody has worked on it", () => {
  const p = { runsWorkers: true, places: 2, taken: [], quiet: [] as object[], unread: [], takenAt: null, acting: true };
  const line = (more: Record<string, unknown>): string => Pace.placesNotes({ ...p, quiet: [{ project: "demo", id: "0050/G", ...more }] }, new Date(NOW), "demo")[0];
  assert.equal(line({ since: ago(3), why: "user" }), "Paused, holds no place: 0050/G waits for your answer, 3 h.");
  assert.equal(line({ since: ago(5), why: "pm" }), "Paused, holds no place: 0050/G waits for the PM’s answer, 5 h.");
  assert.equal(line({ since: ago(3), why: "0002" }), "Paused, holds no place: 0050/G waits for braid 0002, 3 h.");
  assert.match(line({ since: ago(4), why: `time:${ago(-1)}` }), /^Paused, holds no place: 0050\/G waits until .*\d\d:\d\d, 4 h\.$/);
  assert.equal(line({ since: ago(72) }), "Paused, holds no place: 0050/G nobody has worked on it for 3 d.");
  assert.equal(line({}), "Paused, holds no place: 0050/G nobody has worked on it.");
  const over = { ...p, places: 1, taken: [{ project: "demo", id: "0001" }, { project: "api", id: "0002", back: true }] };
  assert.equal(Pace.placesNotes(over, new Date(NOW), "demo")[0], "2 at work, 1 place: overbooked by 1, because api 0002 came back. Nobody is stopped.");
});
