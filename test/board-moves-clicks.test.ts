import "./support/git-pin.ts";
// 0204/C: Queue, Unqueue, Back to the queue, the order, To backlog, Undo drop, Hold and Release as clicks of the outgoing list: each replies
// before any `git`, `gh` or `t3` with the card where it goes, they go out in the order they were made, and what the record refuses comes back.
import assert from "node:assert/strict";
import { rmSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git, load } from "./support/done-fixtures.ts";
import { clickId, offline, saved, until, type World } from "./support/outgoing.ts";
import { board, CO, done, fakeT3, heldHere, heldThere, lastEvent, lineOf, lock, moves, planOf, PM, pmGo, pmHold, pmLine, programmeHeld, stepsOnOrigin } from "./support/moves.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const GitIo: any = await load("../../dist/braids/gitio.js");
const Moves: any = await load("../../dist/commands/moves.js");
const PlanQueue: any = await load("../../dist/braids/planqueue.js");

/** Origin refuses every push to `ref`, until the result is called. */
function refusing(w: World, ref: string): () => void {
  const file = join(w.remote, "hooks", "update");
  writeFileSync(file, `#!/bin/sh\n[ "$1" = "refs/heads/${ref}" ] && { echo no >&2; exit 1; }\nexit 0\n`);
  chmodSync(file, 0o755);
  return () => rmSync(file);
}
const texts = (t: { sent: { thread: string; text: string }[] }, thread: string): string[] => t.sent.filter((m) => m.thread === thread).map((m) => (/^(Hold|Go) from/.exec(m.text)?.[1] ?? m.text));

const places: readonly [name: string, line: readonly string[], prepare: ((w: World) => unknown) | null, action: string, body: object, where: (b: any) => unknown, expected: unknown][] = [
  ["Queue at a place", ["0003", "0004"], null, "queue", { id: "0006", at: 2 }, (b) => [b.card("0006").lane, b.card("0006").queue.place, b.card("0004").queue.place], ["Queued", 2, 3]],
  ["Unqueue", ["0003", "0004"], null, "unqueue", { id: "0004" }, (b) => [b.card("0004").lane, b.card("0003").queue.place], ["To Do", 1]],
  ["Back to the queue", ["0003"], null, "requeue", { id: "0001" }, (b) => b.card("0001").queue?.place, 2],
  ["the order", ["0003", "0004", "0006"], null, "order", { order: ["0006", "0003", "0004"], moved: "0006" }, (b) => ["0003", "0004", "0006"].map((id) => b.card(id).queue.place), [2, 3, 1]],
  ["To backlog", [], null, "backlog", { id: "0004" }, (b) => b.card("0004").section, "Backlog"],
  ["Undo drop", [], (w) => Moves.dropCommand(w.root, ["0004", "--why", "x", "--force"], w.opts), "undrop", { id: "0004" }, (b) => [b.card("0004").lane, b.card("0004").section], ["To Do", "Backlog"]],
  ["Hold: not shown as held before it is on the record", [], null, "hold", { braid: "0001", words: "wait" }, (b) => [b.card("0001").lane, b.card("0001").pause], ["In Progress", null]],
  ["Release", [], (w) => heldHere(w, "0004"), "go", { braid: "0004" }, (b) => [b.card("0004").lane, b.card("0004").pause], ["To Do", null]],
  ["Queue from Held", ["0003"], (w) => heldHere(w, "0004"), "queue", { id: "0004", release: true, at: 1 }, (b) => [b.card("0004").lane, b.card("0004").queue.place], ["Queued", 1]],
  ["To backlog from Held", ["0004"], (w) => heldHere(w, "0004"), "backlog", { id: "0004", release: true }, (b) => [b.card("0004").section, b.card("0004").queue], ["Backlog", null]],
  ["Release of a programme, one first", ["0003", "0004"], (w) => programmeHeld(w, "demo"), "go", { programme: "demo", first: "0004" }, (b) => [b.shown().programmes.find((p: any) => p.slug === "demo").held, b.card("0004").queue.place], [null, 1]],
];
for (const [name, line, prepare, action, body, where, expected] of places) {
  test(`${name} replies without git, gh or t3, and the page's data shows where the card goes`, async () => {
    const w = moves(line);
    await prepare?.(w);
    git(w.root, "fetch", "-q", "origin");
    const never = { up: false };
    const t = fakeT3([], () => null);
    const b = board({ ...w, opts: { ...w.opts, gh: (r: string, a: readonly string[]) => (never.up ? new Promise(() => {}) : w.opts.gh(r, a)) } } as any, { ...t, run: (r, a, i) => (never.up ? new Promise(() => {}) : t.run(r, a, i)) });
    const free = lock(w, "outgoing");
    b.run();
    await b.read();
    never.up = true;
    let gits = 0;
    GitIo.spyOnGit(() => void gits++);
    try {
      assert.deepEqual(await b.click(action, body, clickId(1)), { ok: true, saved: clickId(1) });
      assert.deepEqual(where(b), expected);
      assert.equal(gits, 0, "no git ran");
    } finally {
      GitIo.spyOnGit(undefined);
      free();
      await b.src.outgoing.stop(1);
    }
    assert.equal(saved(w).length, 1);
  });
}

test("offline: a Queue at a place, a drag and an Unqueue are only saved, and leave one line on origin once it is back", async () => {
  const w = moves(["0003"]);
  const b = board(w, fakeT3());
  b.run();
  await b.read();
  const back = offline(w);
  await b.click("queue", { id: "0004", at: 1 }, clickId(1));
  await b.click("queue", { id: "0006" }, clickId(2));
  await b.click("order", { order: ["0006", "0004", "0003"], moved: "0006" }, clickId(3));
  await b.click("unqueue", { id: "0003" }, clickId(4));
  await until("the first was tried", () => b.rows()[0]?.error != null);
  assert.deepEqual(b.rows().map((r) => [r.label, r.steps.recorded]), [["Queue 0004 at position 1", false], ["Queue 0006 at position 3", false], ["Move 0006 to position 1", false], ["Unqueue 0003", false]]);
  assert.deepEqual(["0006", "0004"].map((id) => b.card(id).queue.place), [1, 2]);
  assert.deepEqual(lineOf(w), ["0003"], "nothing is written");
  assert.equal(git(w.root, "for-each-ref", "refs/heads/pm/"), "", "nor kept here");
  back();
  await done(w, b);
  await b.stop();
  assert.deepEqual(lineOf(w), ["0006", "0004"]);
  assert.deepEqual(stepsOnOrigin(w), [1, 2, 3, 4].map((n) => `${clickId(n)} line`));
});

test("a push that origin refuses is tried again with its reason, and a click of another programme passes it", async () => {
  const w = moves(["0003"]);
  const t = fakeT3();
  const b = board(w, t);
  b.run();
  await b.read();
  const allow = refusing(w, "pm/side");
  await b.click("queue", { id: "0007" }, clickId(1));
  await b.click("queue", { id: "0008" }, clickId(2));
  await b.click("hold", { braid: "0001", words: "freeze" }, clickId(3));
  await until("the Hold is out", () => !b.rows().some((r) => r.id === clickId(3)));
  assert.deepEqual(b.rows().map((r) => [r.id, r.state, r.steps.recorded]), [[clickId(1), "waiting", false], [clickId(2), "waiting", false]]);
  assert.match(b.rows()[0].error ?? "", /push|refused|rejected|declined/);
  assert.deepEqual(await heldThere(w), ["0001"]);
  assert.deepEqual(texts(t, CO), ["Hold"]);
  allow();
  await done(w, b);
  await b.stop();
  assert.deepEqual(lineOf(w, "side"), ["0007", "0008"]);
});

test("Hold, then Release at once: the agent hears both in order and ends released; a second Release is refused", async () => {
  const w = moves();
  const t = fakeT3();
  const b = board(w, t);
  b.run();
  await b.read();
  await b.click("hold", { braid: "0001", words: "wait a moment" }, clickId(1));
  await b.click("go", { braid: "0001" }, clickId(2));
  await done(w, b);
  await assert.rejects(b.click("go", { braid: "0003" }, clickId(3)), /0003 is not held/);
  await b.read();
  await b.stop();
  assert.deepEqual(texts(t, CO), ["Hold", "Go"]);
  assert.deepEqual(await heldThere(w), []);
  assert.equal(b.card("0001").pause, null);
});

test("Holding until every agent is told: one T3 can't reach keeps the click, and is told late", async () => {
  const w = moves();
  const t = fakeT3();
  t.away.add(PM);
  const b = board(w, t);
  b.run();
  await b.read();
  await b.click("hold", { braid: "0001", words: "freeze" }, clickId(1));
  await until("the Hold says who isn't told", () => /1 of 2 agents/.test(b.rows()[0]?.error ?? ""));
  await until("the read has it", () => b.card("0001").pause !== null);
  assert.equal(b.card("0001").lane, "Held");
  assert.deepEqual(b.rows()[0].steps, { recorded: true, pushed: true, told: false });
  t.away.clear();
  await until("it is out once the last one is told", () => (void b.read(), saved(w).length === 0));
  await b.stop();
  assert.deepEqual([texts(t, CO), t.sent.filter((m) => m.thread === PM).length], [["Hold"], 1]);
});

test("a board that sends no hold texts (--no-pause): a recorded Hold is out", async () => {
  const w = moves();
  const t = fakeT3();
  const b = board(w, t, { pause: false });
  b.run();
  await b.read();
  await b.click("hold", { braid: "0001", words: "freeze" }, clickId(1));
  await done(w, b);
  await b.stop();
  assert.deepEqual([await heldThere(w), t.sent], [["0001"], []]);
});

const meanwhile: readonly [name: string, line: readonly string[], prepare: ((w: World) => unknown) | null, action: string, body: object, change: (w: World) => unknown, why: RegExp | null, end: (w: World) => unknown][] = [
  ["a Queue at a place goes into the line as the PM left it", ["0003", "0004"], null, "queue", { id: "0006", at: 3 }, (w) => pmLine(w, "demo", ["0004"]), null, (w) => assert.deepEqual(lineOf(w), ["0004", "0006"])],
  ["a Queue of what the PM queued comes back", ["0003"], null, "queue", { id: "0006" }, (w) => pmLine(w, "demo", ["0006", "0003"]), /already in the line of pm\/demo, at place 1/, (w) => assert.deepEqual(lineOf(w), ["0006", "0003"])],
  ["an order that names a braid taken meanwhile comes back", ["0003", "0004", "0006"], null, "order", { order: ["0006", "0003", "0004"] }, (w) => pmLine(w, "demo", ["0004", "0006"]), /0003 is in no line of pm\/demo/, (w) => assert.deepEqual(lineOf(w), ["0004", "0006"])],
  ["an Unqueue of a braid taken meanwhile comes back", ["0003", "0004"], null, "unqueue", { id: "0003" }, (w) => pmLine(w, "demo", ["0004"]), /0003 is in no line/, (w) => assert.deepEqual(lineOf(w), ["0004"])],
  ["a Release of what the PM released comes back", [], (w) => pmHold(w, "0004"), "go", { braid: "0004" }, (w) => pmGo(w, "0004"), /0004 is not held/, async (w) => assert.deepEqual(await heldThere(w), [])],
  ["a Hold of what the PM held comes back", [], null, "hold", { braid: "0004", words: "mine" }, (w) => pmHold(w, "0004"), /0004 is already held by/, async (w) => assert.deepEqual(await heldThere(w), ["0004"])],
  ["a To backlog of what is there already comes back", [], null, "backlog", { id: "0004" }, (w) => Moves.backlogCommand(w.worker, ["0004"], w.opts), /already in the backlog/, (w) => assert.equal(lastEvent(w, "0004"), "backlog")],
  ["a Release of a programme the PM released comes back", ["0003"], (w) => programmeHeld(w, "demo"), "go", { programme: "demo" }, (w) => released(w), /demo is not held/, (w) => assert.equal(planOf(w).hold, null)],
];
const released = (w: World): void => void PlanQueue.editHold(w.worker, "demo", (p: any) => ({ hold: null, queue: p.queue, message: "released" }));
for (const [name, line, prepare, action, body, change, why, end] of meanwhile) {
  test(`the PM changed it meanwhile: ${name}`, async () => {
    const w = moves(line);
    await prepare?.(w);
    git(w.root, "fetch", "-q", "origin");
    const b = board(w, fakeT3());
    b.run();
    await b.read();
    const free = lock(w, "outgoing");
    await b.click(action, body, clickId(1));
    await change(w);
    free();
    await done(w, b);
    if (why === null) {
      assert.deepEqual(saved(w), []);
    } else {
      assert.deepEqual(b.rows().map((r) => [r.state, r.back, r.steps.recorded]), [["refused", true, false]]);
      assert.match(b.rows()[0].error, why);
      await b.src.action("outgoing-close")({ id: clickId(1) });
      assert.deepEqual(saved(w), []);
    }
    await b.stop();
    await end(w);
    assert.equal(stepsOnOrigin(w).length, why === null ? 1 : 0);
  });
}

test("two boards share the list, and a click sent twice is made once", async () => {
  const w = moves();
  const t = fakeT3();
  const [one, two] = [board(w, t), board(w, t)];
  one.run();
  two.run();
  await Promise.all([one.read(), two.read()]);
  await one.click("queue", { id: "0003" }, clickId(1));
  await two.click("queue", { id: "0003" }, clickId(1));
  await two.click("queue", { id: "0004", at: 1 }, clickId(2));
  await done(w, one);
  await done(w, two);
  await one.click("queue", { id: "0003" }, clickId(1));
  await Promise.all([one.stop(), two.stop()]);
  assert.deepEqual(saved(w), []);
  assert.deepEqual(lineOf(w), ["0004", "0003"]);
  assert.deepEqual(stepsOnOrigin(w), [`${clickId(1)} line`, `${clickId(2)} line`]);
});

test("what the board knows against a click is refused before it is saved", async () => {
  const w = moves(["0003"]);
  const b = board(w, fakeT3());
  b.run();
  await b.read();
  for (const [action, body, why] of [
    ["queue", { id: "0005" }, /no programme runs 0005/],
    ["queue", { id: "0003" }, /already in the line/],
    ["queue", { id: "0004", at: 0 }, /place in the line/],
    ["unqueue", { id: "0004" }, /in no line/],
    ["order", { order: "0003" }, /Order needs/],
    ["undrop", { id: "0004" }, /not Dropped/],
    ["hold", { braid: "0001", words: " " }, /give a reason/],
    ["hold", { braid: "0999", words: "x" }, /no braid 0999/],
    ["go", { programme: "demo" }, /demo is not held/],
  ] as const) {
    await assert.rejects(b.click(action, body, clickId(1)), why);
  }
  assert.deepEqual(saved(w), []);
  await b.stop();
});
