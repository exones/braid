// 0135/C: the speed, the forecast, the rule for the places and what takes one: pure, with worked numbers.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const V = await load("../dist/pace/speed.js");
const P = await load("../dist/pace/places.js");
const Taken = await load("../dist/pace/taken.js");

const MIN = 60_000;
const H = 60 * MIN;
const T0 = Date.parse("2026-12-22T00:00:00.000Z");
const at = (hours: number): number => T0 + hours * H;
const near = (got: number | null, want: number, what = "", by = 1e-6): void => assert.ok(got !== null && Math.abs(got - want) < by, `${what} ${got} is not ${want}`);
/** The measure after these readings (hours, percent used), for a window that resets at hour 109. */
const measured = (...readings: [number, number][]) => readings.reduce((m: any, [h, used]) => V.addReading(m, { used, resetsAt: at(109), at: at(h) }, at(h)).measure, undefined);

// Steps 20→21 (hour 1 to 2), 21→22 (3 to 5) and 22→24 (6 to 8).
const STEPS: [number, number][] = [[0, 20], [1, 20], [2, 21], [3, 21], [5, 22], [6, 22], [8, 24], [9, 24]];

test("the speed from two steps or more: the points between the first and the last over the longest and the shortest time between them", () => {
  const m = measured(...STEPS);
  assert.deepEqual(m.runs, [[20, at(0), at(1)], [21, at(2), at(3)], [22, at(5), at(6)], [24, at(8), at(9)]]);
  const s = V.speedOf(m, null, 4);
  assert.equal(s.hours, 9);
  near(s.low, 3 / 7, "3 points in at most 7 hours");
  // 3 points in at least 4 hours is 0.75, but under 4 points were used in the 7 hours since the first step.
  near(s.high, 4 / 7, "the cap");
  const f = V.forecastOf(m, s, 60, at(9));
  near(f.low, 24 + (3 / 7) * 100);
  near(f.high, 24 + (4 / 7) * 100);
  near(f.reachedFrom, at(9 + 63), "the aim at the higher speed", 1);
  near(f.reachedTo, at(9 + 84), "the aim at the lower speed", 1);
  assert.equal(V.forecastOf(m, s, 95, at(9)).reachedFrom, null, "the aim isn't reached before the reset");
  near(V.lastingSpeed(m, 95, at(9)), 0.71);
});

test("a stop after the last step shows before the next one: both ends come down", () => {
  const s = V.speedOf(measured(...STEPS, [20, 24]), null, 4);
  near(s.low, 4 / 18);
  near(s.high, 4 / 18);
});

test("six hours without a reading widen the step they fall in, not the points", () => {
  const s = V.speedOf(measured([0, 20], [1, 20], [2, 21], [8, 25], [9, 26]), null, 4);
  near(s.low, 5 / 8);
  near(s.high, 5 / 6);
});

test("one step or none: the points counted, one either way, and never below 0; under the needed hours nothing", () => {
  const one = V.speedOf(measured([0, 20], [3, 20], [4, 21], [6, 21]), null, 4);
  near(one.low, 0);
  near(one.high, 2 / 6);
  const none = V.speedOf(measured([0, 20], [5, 20]), null, 4);
  near(none.low, 0);
  near(none.high, 1 / 5);
  const jump = V.speedOf(measured([0, 20], [5, 25]), null, 4);
  near(jump.low, 4 / 5);
  near(jump.high, 6 / 5);
  const early = V.speedOf(measured([0, 20], [1, 21], [2, 22], [3.9, 24]), null, 4);
  assert.deepEqual([early.low, early.high], [null, null]);
  assert.equal(V.forecastOf(measured([0, 20]), early, 95, at(4)), null);
});

test("the measuring starts at the last change of places, and looks back a day at most", () => {
  const s = V.speedOf(measured(...STEPS), at(2.5), 4);
  assert.equal(s.hours, 6.5);
  near(s.low, 2 / 5);
  near(s.high, 3 / 4);
  const later = V.speedOf(measured(...STEPS), at(10), 4);
  assert.deepEqual([later.hours, later.low], [0, null], "no reading since the change");
  const long = V.speedOf(measured([0, 0], [10, 30], [16, 31], [28, 32], [40, 33]), null, 4);
  assert.equal(long.hours, 24, "the fast first hours don't count any more");
  assert.ok(long.high < 0.25);
});

test("a new window, a drop with the same reset, an older reading, a reset or a clock that moved back", () => {
  const m = measured(...STEPS);
  const next = V.addReading(m, { used: 1, resetsAt: at(109 + 168), at: at(110) }, at(110));
  assert.deepEqual([next.event, next.measure.runs], ["new-window", [[1, at(110), at(110)]]]);
  assert.equal(V.addReading(m, { used: 0, resetsAt: at(180), at: at(12) }, at(12)).event, "new-window", "a reset that came early");
  const drop = V.addReading(m, { used: 5, resetsAt: at(109), at: at(10) }, at(10));
  assert.deepEqual([drop.event, drop.measure.runs.length], ["reading-drop", 1]);
  assert.equal(V.addReading(m, { used: 30, resetsAt: at(109), at: at(8) }, at(10)).measure, m, "an older reading changes nothing");
  assert.equal(V.addReading(m, { used: 24, resetsAt: at(109) + MIN, at: at(10) }, at(10)).event, null, "the same reset, a moment apart");
  const back = V.addReading(m, { used: 25, resetsAt: at(60), at: at(10) }, at(10));
  assert.deepEqual([back.event, back.measure.runs.length], [null, 1], "a reset moved back measures anew");
  const clock = V.addReading(m, { used: 25, resetsAt: at(109), at: at(3) }, at(3));
  assert.deepEqual(clock.measure.runs, [[25, at(3), at(3)]], "a clock set back measures anew");
  assert.equal(V.addReading(undefined, { used: 28.999999999999996, resetsAt: null, at: at(0) }, at(0)).measure.runs[0][0], 29);
  assert.equal(V.forecastOf(m, V.speedOf(m, null, 4), 95, at(110)), null, "a passed reset has no forecast");
});

/** Like `measured`, but with the event of each reading. */
const followed = (...readings: [number, number][]) =>
  readings.reduce(
    (was: any, [h, used]) => {
      const added = V.addReading(was.measure, { used, resetsAt: at(109), at: at(h) }, at(h));
      return { measure: added.measure, events: [...was.events, added.event] };
    },
    { measure: undefined, events: [] },
  );

test("one point down with the same reset is noise: the runs, the hours and the next step stay", () => {
  const back = followed([0, 88], [4, 87], [5, 88], [6, 89]);
  assert.deepEqual(back.events, [null, null, null, null]);
  assert.deepEqual(back.measure.runs, [[88, at(0), at(5)], [89, at(6), at(6)]]);
  const s = V.speedOf(back.measure, null, 4);
  assert.equal(s.hours, 6);
  assert.ok(s.high !== null, "the speed is still known");
  const stays = followed([0, 88], [1, 87], [2, 87], [3, 87]);
  assert.deepEqual([stays.events, stays.measure.runs], [[null, null, null, null], [[88, at(0), at(3)]]]);
});

test("a real fall still starts the measuring anew: two points at once or one after another, and a new reset", () => {
  const atOnce = followed([0, 88], [1, 86]);
  assert.deepEqual([atOnce.events, atOnce.measure.runs], [[null, "reading-drop"], [[86, at(1), at(1)]]]);
  const slow = followed([0, 88], [1, 87], [2, 86]);
  assert.deepEqual([slow.events, slow.measure.runs], [[null, null, "reading-drop"], [[86, at(2), at(2)]]]);
  const reset = V.addReading(followed([0, 88]).measure, { used: 87, resetsAt: at(109 + 168), at: at(110) }, at(110));
  assert.deepEqual([reset.event, reset.measure.runs], ["new-window", [[87, at(110), at(110)]]]);
});

test("the aim in force stays 3 points under the pause; a short window needs less time", () => {
  assert.deepEqual([V.aimInForce(95, 98), V.aimInForce(95, 90), V.aimInForce(80, 90)], [95, 87, 80]);
  assert.deepEqual([V.neededHours(4, 10_080), V.neededHours(4, 300)], [4, 1]);
});

// The rule. By default: 2 places, both taken all the time, the last change exactly four hours ago.
const RULE = { room: 5, hours: 4, min: 1, max: 4 };
const range = (low: number, high: number) => ({ low, high, reachedFrom: null, reachedTo: null });
const rule = (low: number | null, high = 0, more: object = {}, set: object = {}) =>
  P.decide({ places: 2, taken: 2, changedAt: at(0), now: at(4), paused: false, fresh: true, windows: [{ aim: 95, forecast: low === null ? null : range(low, high) }], fullShare: 1, ...more }, { ...RULE, ...set });

test("the rule: one fewer only with the whole range above the aim, one more only with room and every place in use", () => {
  assert.deepEqual(rule(96, 104), { places: 1, why: "fewer" });
  assert.deepEqual(rule(95, 104), { places: 2, why: "steady" }, "exactly at the aim is not above it");
  assert.deepEqual(rule(80, 90), { places: 3, why: "more" });
  assert.deepEqual(rule(86, 94), { places: 2, why: "steady" }, "a middle of exactly 90 is not under it");
  assert.deepEqual(rule(70, 95), { places: 2, why: "steady" }, "the whole range has to be under the aim");
  assert.deepEqual(rule(91, 97), { places: 2, why: "steady" });
  assert.deepEqual(rule(80, 90, { fullShare: 0.5 }), { places: 2, why: "room-free" }, "half of the time is not more than half");
  assert.deepEqual(rule(80, 90, { fullShare: 0.51 }), { places: 3, why: "more" });
});

test("the rule's limits: hours between changes, min and max, a stale reading, no count, a limit pause, measuring", () => {
  assert.deepEqual(rule(96, 104, { now: at(3.99) }), { places: 2, why: "too-soon" });
  assert.deepEqual(rule(80, 90, { now: at(3.99) }), { places: 2, why: "too-soon" });
  assert.deepEqual(rule(96, 104, { places: 1 }), { places: 1, why: "at-min" });
  assert.deepEqual(rule(80, 90, { places: 4 }), { places: 4, why: "at-max" });
  assert.deepEqual(rule(96, 104, { fresh: false }), { places: 2, why: "no-reading" });
  assert.deepEqual(rule(96, 104, { taken: null }), { places: 2, why: "count-unknown" });
  assert.deepEqual(rule(96, 104, { paused: true }), { places: 2, why: "paused" });
  assert.deepEqual(rule(null), { places: 2, why: "measuring" });
});

test("the first number is what is at work, within min and max; a changed min or max holds at once", () => {
  assert.deepEqual(rule(null, 0, { places: null, taken: 3 }), { places: 3, why: "start" });
  assert.deepEqual(rule(null, 0, { places: null, taken: 0 }), { places: 1, why: "start" });
  assert.deepEqual(rule(null, 0, { places: null, taken: 9 }), { places: 4, why: "start" });
  assert.deepEqual(rule(null, 0, { places: null, taken: null }), { places: null, why: "count-unknown" });
  assert.deepEqual(rule(null, 0, { places: 4 }, { max: 3 }), { places: 3, why: "bounds" });
  assert.deepEqual(rule(null, 0, { places: 1 }, { min: 2 }), { places: 2, why: "bounds" });
});

test("with two long windows one above its aim is enough for fewer, and more needs room in both", () => {
  const two = (a: [number, number] | null, b: [number, number] | null) => rule(null, 0, { windows: [a, b].map((f) => ({ aim: 95, forecast: f === null ? null : range(...f) })) }).why;
  assert.equal(two([96, 104], [60, 70]), "fewer");
  assert.equal(two([96, 104], null), "fewer");
  assert.equal(two([60, 70], [80, 90]), "more");
  assert.equal(two([60, 70], [91, 94]), "steady");
  assert.equal(two([60, 70], null), "measuring");
});

test("the share of the time with every place taken", () => {
  const spans = P.addSpan(P.addSpan(P.addSpan([], [at(0), at(1)], 0), [at(1), at(2)], 0), [at(5), at(6)], 0);
  assert.deepEqual(spans, [[at(0), at(2)], [at(5), at(6)]]);
  near(P.shareOf(spans, at(1), at(6)), 0.4);
  assert.deepEqual(P.addSpan(spans, [at(30), at(31)], at(5.5)), [[at(5), at(6)], [at(30), at(31)]]);
});

// What takes a place.
const LINES = [{ role: "worker", instanceId: "Claude_Everix", model: "claude-sonnet-5-5", options: {} }];
const agent = (role: string, provider: string | null = "Claude_Everix") => ({ id: `${role}-1`, role, provider, pending: 0, link: null });
/** One item's card as the board derives it: started, with nothing running, unless said otherwise. */
const card = (id: string, more: object = {}) => ({ id, status: "Working", lane: "In Progress", pr: null, running: false, activity: null, need: null, pause: null, heldFrom: null, strands: [], ...more });
/** Every item has a commit of an hour before; the signs of work one by one are in pace-tick.test.ts. */
function snapshot(cards: any[], o: { threads?: [string, any[]][]; idle?: [string, any[]][] } = {}): any {
  const item = { source: null, logs: [], committed: at(-1) / 1000 };
  return {
    braids: cards.map((c) => ({ ...item, number: c.id, brief: { labels: ["tier:M"] }, strands: c.strands.map((s: any) => ({ ...item, letter: s.id.split("/")[1], brief: { labels: [] } })) })),
    github: { status: { state: "ok" }, prs: new Map() },
    t3: { status: { state: "ok" }, threads: new Map(o.threads ?? []), idle: new Map(o.idle ?? []) },
    sig: {},
    board: { braids: cards },
  };
}
const ids = (good: any, launched: string[] = []) => Taken.takenIn("shop", good, launched.map((id) => ({ id, thread: `w-${id}`, role: "worker", at: new Date(at(-1)).toISOString() })), LINES, at(0), () => []).filter((t: any) => !t.quiet).map((t: any) => t.id);
const PR = { number: 7, state: "open" };
const ASKED = { kind: "review", verb: "asked" };

test("a worker and its reviewer take one place, CI alone keeps it, and strands count one each", () => {
  assert.deepEqual(ids(snapshot([card("0001", { running: true })], { threads: [["0001", [agent("worker"), agent("reviewer")]]] })), ["0001"]);
  assert.deepEqual(ids(snapshot([card("0001", { pr: PR, activity: "checks" })])), ["0001"], "CI running, no agent");
  assert.deepEqual(ids(snapshot([card("0001", { pr: PR })])), ["0001"], "an open PR with nothing asked: the coordinator goes on with it");
  const strands = [card("0002/A", { running: true }), card("0002/B", { pr: PR }), card("0002/C", { status: "To Do", lane: "To Do" }), card("0002/D", { lane: "Done", pr: { ...PR, state: "merged" } })];
  assert.deepEqual(ids(snapshot([card("0002", { strands })], { threads: [["0002/A", [agent("worker")]], ["0002", [agent("coordinator")]]] })), ["0002/A", "0002/B"]);
});

test("a place starts with the first worker: a coordinator, a researcher or a brief alone takes none", () => {
  assert.deepEqual(ids(snapshot([card("0001", { running: true })], { threads: [["0001", [agent("researcher"), agent("coordinator")]]] })), []);
  assert.deepEqual(ids(snapshot([card("0001")])), []);
  assert.deepEqual(ids(snapshot([card("0001")]), ["0001"]), ["0001"], "its worker was recorded and is between two turns");
  assert.deepEqual(ids(snapshot([card("0001")], { idle: [["0001", [agent("worker")]]] })), ["0001"]);
});

test("a PR that waits only for the user takes none; with checks or an alarm it does; merged or closed it doesn't", () => {
  const waits = card("0001", { pr: PR, lane: "Waiting", need: ASKED });
  assert.deepEqual(ids(snapshot([waits], { idle: [["0001", [agent("worker")]]] }), ["0001"]), []);
  assert.deepEqual(ids(snapshot([{ ...waits, activity: "checks" }])), ["0001"]);
  assert.deepEqual(ids(snapshot([{ ...waits, need: { kind: "checks failed", verb: "for" } }])), ["0001"]);
  assert.deepEqual(ids(snapshot([card("0001", { pr: { ...PR, state: "merged" } })]), ["0001"]), []);
  assert.deepEqual(ids(snapshot([card("0001", { pr: { ...PR, state: "closed" } })]), ["0001"]), []);
});

test("on hold, dropped or back in the line takes none; a limit pause keeps the place", () => {
  const busy = { threads: [["0001", [agent("worker")]]] as [string, any[]][] };
  assert.deepEqual(ids(snapshot([card("0001", { lane: "Held", pause: { hold: {} } })], busy)), []);
  assert.deepEqual(ids(snapshot([card("0001", { heldWith: { programme: "x" } })], busy)), []);
  assert.deepEqual(ids(snapshot([card("0001", { lane: "Queued" })], busy)), []);
  assert.deepEqual(ids(snapshot([card("0001", { lane: "Done", status: "Dropped" })], busy)), []);
  assert.deepEqual(ids(snapshot([card("0001", { lane: "Held", pause: { state: "paused", record: { at: new Date(at(-1)).toISOString() } }, heldFrom: "In Progress" })], { idle: [["0001", [agent("worker")]]] })), ["0001"]);
});

test("the provider of a place is its worker's, else the one of its model line", () => {
  const of = (threads: any[]) => Taken.takenIn("shop", snapshot([card("0001", { pr: PR })], { threads: [["0001", threads]] }), [], LINES, at(0), () => [])[0].provider;
  assert.equal(of([agent("worker", "codex")]), "codex");
  assert.equal(of([]), "Claude_Everix");
});

test("a snapshot counts only with T3 and GitHub read; a project without GitHub counts too", () => {
  const why = (t3: object, github: object) => Taken.uncountable({ t3: { status: t3 }, github: { status: github } });
  assert.equal(why({ state: "ok" }, { state: "ok" }), null);
  assert.equal(why({ state: "ok" }, { state: "unavailable", reason: "no remote", absent: true }), null);
  assert.match(why({ state: "unavailable", reason: "down" }, { state: "ok" }), /T3/);
  assert.match(why({ state: "ok" }, { state: "unavailable", reason: "offline" }), /GitHub/);
  const github = { status: { state: "ok" } };
  assert.match(Taken.uncountable({ t3: { status: { state: "ok" }, unasked: new Set(["0001"]) }, github }), /every thread/);
  assert.equal(Taken.uncountable({ t3: { status: { state: "ok" }, unasked: new Set() }, github }), null);
});

test("the pace's code reads no token table", () => {
  for (const file of ["speed", "places", "taken", "read", "state", "tick", "view", "log", "refresh"]) {
    assert.doesNotMatch(readFileSync(new URL(`../src/pace/${file}.ts`, import.meta.url), "utf8"), /\b(FROM|JOIN) (calls|threads|prices)\b/, file);
  }
});

test("under a limit a braid that waits for the user counts as it did; so does a broken pause's between two strands (0205/D)", () => {
  const limited = { lane: "Held", heldFrom: "Queued", heldByLimit: "Claude_Everix", need: { kind: "question", verb: "asked" } };
  assert.deepEqual(ids(snapshot([card("0001", limited)]), ["0001"]), ["0001"]);
  assert.deepEqual(ids(snapshot([card("0001", { ...limited, need: null })]), ["0001"]), []);
  assert.deepEqual(ids(snapshot([card("0001", { ...limited, pr: PR, need: ASKED })]), ["0001"]), [], "a PR that waits only for the user gives its place back");
  const broken = { lane: "Held", pause: { state: "paused", record: { at: new Date(at(-1)).toISOString() } }, heldFrom: "Queued", pauseBroken: true };
  assert.deepEqual(ids(snapshot([card("0001", broken)]), ["0001"]), ["0001"]);

  const between = (more: object) => {
    const strands = [card("0002/A", { lane: "Done", status: "Done", pr: { ...PR, state: "merged", mergedAt: new Date(at(0) - 60_000).toISOString() } }), card("0002/B", { status: "To Do", lane: "Held" })];
    const good = snapshot([card("0002", { strands, ...more })]);
    good.braids[0].strands[1].brief.dependencies = [];
    return Taken.betweenStrands("shop", good, LINES, at(0)).map((x: any) => x.id);
  };
  assert.deepEqual(between(broken), ["0002/B"]);
  assert.deepEqual(between({ lane: "Held", pause: broken.pause }), []);
});
