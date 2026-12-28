import "./support/git-pin.ts";
// 0204/C: a Hold passes the clicks before it that can't go out, and wins over an earlier Release or a move off Held that hasn't gone yet:
// its agents are told without origin, and the older click doesn't release it afterwards. Also how long a Release waits for its Hold.
import assert from "node:assert/strict";
import { chmodSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git, load } from "./support/done-fixtures.ts";
import { clickId, fileOf, offline, until, type World } from "./support/outgoing.ts";
import { board, CO, done, fakeT3, heldHere, heldThere, lastEvent, lineOf, lock, moves, planOf, PM, pmGo, pmHold, programmeHeldHere, stepsOnOrigin, waiting, waits } from "./support/moves.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Holds: any = await load("../../dist/braids/holds.js");
const Requests: any = await load("../../dist/braids/requests.js");
const HoldRecord: any = await load("../../dist/braids/holdrecord.js");
const { holdAction }: any = await load("../../dist/board/holding.js");
const { workOnClick }: any = await load("../../dist/braids/gitbranch.js");
const Switch: any = await load("../../dist/board/switch.js");

/** Origin refuses every push, or those whose commits name `click`. */
function refused(w: World, click?: string): () => void {
  const file = join(w.remote, "hooks", "update");
  writeFileSync(file, click === undefined ? "#!/bin/sh\necho no >&2\nexit 1\n" : `#!/bin/sh\ngit log --format=%B "$2..$3" | grep -q "${click}" && { echo no >&2; exit 1; }\nexit 0\n`);
  chmodSync(file, 0o755);
  return () => rmSync(file);
}
const allHere = async (w: World): Promise<void> => {
  await HoldRecord.primeHolds(w.root);
  Holds.holdAll(w.root, ["0001", "0003", "0004", "0005", "0006", "0007", "0008"], { words: "first", who: "user", waitsFor: null, thread: "", at: new Date() });
};
const allButOne = async (w: World): Promise<void> => {
  await allHere(w);
  Switch.letOnly(w.root, "0001", new Date(), () => ({ status: 0, stdout: "[]", stderr: "" }));
};
const kinds = (sent: { thread: string; text: string }[], thread: string): string[] => sent.filter((m) => m.thread === thread).map((m) => /^(Hold|Go) from/.exec(m.text)?.[1] ?? m.text);
const holds = { braid: (id: string) => ({ braid: id, words: "stop now" }), all: { all: true, words: "stop now" }, demo: { programme: "demo", words: "stop now" } };

/** `thread`: who hears of the Hold, "" for agents that heard one and no Go since; `held`: the braids origin's record has held at the end. */
const cases: readonly [name: string, prepare: ((w: World) => Promise<void>) | null, first: [string, object], hold: object, thread: string, end: (w: World, b: any) => unknown][] = [
  ["a waiting Queue, then a Hold of another braid of its programme", null, ["queue", { id: "0004" }], holds.braid("0001"), CO, async (w) => assert.deepEqual([await heldThere(w), lineOf(w)], [["0001"], ["0003", "0004"]])],
  ["a waiting Queue, then Hold all", null, ["queue", { id: "0004" }], holds.all, CO, async (w, b) => assert.deepEqual([b.card("0001").heldWith?.by, (await heldThere(w)).includes("0001"), lineOf(w)], ["all", true, ["0003", "0004"]])],
  ["a waiting Release, then a Hold of the same braid", (w) => heldHere(w, "0001"), ["go", { braid: "0001" }], holds.braid("0001"), CO, async (w, b) => assert.deepEqual([await heldThere(w), b.card("0001").pause?.record.words], [["0001"], "stop now"])],
  ["a waiting Release, then Hold all", (w) => heldHere(w, "0001"), ["go", { braid: "0001" }], holds.all, "", async (w, b) => assert.deepEqual([(await heldThere(w)).includes("0001"), b.card("0001").heldWith?.by], [true, "all"])],
  ["a waiting Queue off Held, then a Hold of the same braid", (w) => heldHere(w, "0004"), ["queue", { id: "0004", release: true, at: 1 }], holds.braid("0004"), PM, async (w) => assert.deepEqual([await heldThere(w), lineOf(w)], [["0004"], ["0004", "0003"]])],
  ["a waiting Queue off Held, then Hold all", (w) => heldHere(w, "0004"), ["queue", { id: "0004", release: true, at: 1 }], holds.all, CO, async (w, b) => assert.deepEqual([(await heldThere(w)).includes("0004"), b.card("0004").heldWith?.by, lineOf(w)], [true, "all", ["0004", "0003"]])],
  ["a waiting To backlog off Held, then a Hold of the same braid", (w) => heldHere(w, "0003"), ["backlog", { id: "0003", release: true }], holds.braid("0003"), PM, async (w) => assert.deepEqual([await heldThere(w), lineOf(w), lastEvent(w, "0003")], [["0003"], [], "backlog"])],
  ["a waiting Go all, then Hold all", allHere, ["go", { all: true }], holds.all, "", async (w, b) => assert.deepEqual([(await heldThere(w)).includes("0001"), b.card("0001").heldWith?.by], [true, "all"])],
  ["a waiting Go all with one braid let run before, then Hold all", allButOne, ["go", { all: true }], { ...holds.all, waitsFor: "the fix" }, CO, async (w, b) => assert.deepEqual([(await heldThere(w)).includes("0001"), b.card("0001").heldWith?.by, ...[Holds.factsIn(w.root, []).all.hold].map((h: any) => [h.words, h.waitsFor])], [true, "all", ["stop now", "the fix"]])],
];
for (const [how, block] of [["offline", offline], ["with a push that origin refuses", refused]] as const) {
  // With one let run before, this Go all has no place to write: it needs no push, and is out at once unless origin is away.
  for (const [name, prepare, [action, body], hold, thread, end] of cases.filter(([, p]) => p !== allButOne || block === offline)) {
    test(`${how}: ${name}: the agents are told at once, and it stays held`, async () => {
      const w = moves(["0003"]);
      await prepare?.(w);
      const t = fakeT3();
      const b = board(w, t);
      b.run();
      await b.read();
      if (prepare !== null) {
        await until("the first hold is told", () => kinds(t.sent, PM).length > 0);
      }
      const back = block(w);
      await b.click(action, body, clickId(1));
      await until("the first was tried", () => b.rows()[0]?.error != null);
      const before = t.sent.length;
      await b.click("hold", hold, clickId(2));
      await until("the hold is recorded and told, or there was nothing to write", () => b.rows().every((r) => r.id !== clickId(2) || r.steps.told));
      if (thread !== "") {
        assert.ok(kinds(t.sent.slice(before), thread).includes("Hold"), JSON.stringify(t.sent.slice(before)));
      }
      back();
      await done(w, b);
      await b.read();
      await end(w, b);
      assert.deepEqual(b.rows(), [], "nothing came back");
      await b.stop();
      assert.equal(t.sent.some((m) => m.text.startsWith("Go from")), false, JSON.stringify(t.sent));
    });
  }
}

test("a programme's Hold passes a waiting Queue, which then goes to its place in the held line", async () => {
  const w = moves(["0003"]);
  const t = fakeT3();
  const b = board(w, t);
  b.run();
  await b.read();
  const back = refused(w, clickId(1));
  await b.click("queue", { id: "0004", at: 1 }, clickId(1));
  await until("the first was tried", () => b.rows()[0]?.error != null);
  await b.click("hold", holds.demo, clickId(2));
  await until("the hold is out", () => b.rows().every((r) => r.id !== clickId(2)));
  assert.match(planOf(w).hold?.words, /^stop now/);
  assert.deepEqual([kinds(t.sent, CO), b.rows().length], [["Hold"], 1]);
  back();
  await done(w, b);
  await b.stop();
  assert.match(planOf(w).hold?.words, /^stop now/);
  assert.deepEqual(lineOf(w), ["0001", "0004", "0003"], "first after the one that works, which the Hold put there");
});

test("offline: a programme's Hold can't be made, and goes before the clicks that waited once origin is back; a waiting Release of it frees nobody", async () => {
  const w = moves(["0003"]);
  await programmeHeldHere(w, "demo");
  const t = fakeT3();
  const b = board(w, t);
  b.run();
  await b.read();
  await until("the first hold is told", () => kinds(t.sent, CO).length === 1);
  const back = offline(w);
  await b.click("go", { programme: "demo" }, clickId(1));
  await until("the first was tried", () => b.rows()[0]?.error != null);
  await b.click("hold", holds.demo, clickId(2));
  await until("the hold was tried", () => b.rows()[1]?.error != null);
  assert.equal(b.rows()[1].steps.recorded, false);
  back();
  await done(w, b);
  await b.stop();
  assert.match(planOf(w).hold?.words, /^stop now/);
  assert.deepEqual(b.rows(), []);
  assert.equal(t.sent.some((m) => m.text.startsWith("Go from")), false);
  assert.deepEqual(stepsOnOrigin(w), [`${clickId(2)} hold`]);
});

test("a Hold taken back gives the click it passed its release again", async () => {
  const w = moves(["0003"]);
  await programmeHeldHere(w, "demo");
  const b = board(w, fakeT3(), { waits: [6000] });
  b.run();
  await b.read();
  const back = refused(w);
  await b.click("go", { programme: "demo" }, clickId(1));
  await until("the first was tried", () => b.rows()[0]?.error != null);
  await b.click("hold", holds.demo, clickId(2));
  await until("the hold was tried", () => b.rows()[1]?.error != null);
  assert.deepEqual(fileOf(w).passed, [{ by: clickId(2), card: "pm/demo" }]);
  // Between two of its tries: one that runs can't be taken back.
  for (let taken = false; !taken; ) {
    taken = await b.src.outgoing.takeBack(clickId(2)).then(() => true, () => new Promise<boolean>((end) => setTimeout(() => end(false), 25)));
  }
  assert.deepEqual(fileOf(w).passed, []);
  back();
  await done(w, b);
  await b.stop();
  assert.equal(planOf(w).hold, null);
});

test("a Release whose place in the line is made when a Hold passes it stops there: the braid stays held", async () => {
  const w = moves(["0003"]);
  await heldHere(w, "0001");
  const t = fakeT3();
  const b = board(w, t);
  b.run();
  await b.read();
  await until("the first hold is told", () => kinds(t.sent, CO).length === 1);
  // The line is pushed; the record's lock stops the release after it.
  const free = lock(w, "requests");
  await b.click("go", { braid: "0001" }, clickId(1));
  await until("its line is made and its release isn't", () => b.rows()[0]?.error != null && stepsOnOrigin(w).includes(`${clickId(1)} line`));
  const back = offline(w);
  await b.click("hold", holds.braid("0001"), clickId(2));
  free();
  await until("the hold is told", () => b.rows().find((r) => r.id === clickId(2))?.steps.told === true);
  back();
  await done(w, b);
  await b.stop();
  assert.deepEqual(await heldThere(w), ["0001"]);
  assert.deepEqual(kinds(t.sent, CO), ["Hold", "Hold"]);
});

test("offline on their own: a Hold is recorded here and told; a Release outside a line too; one in a line waits, still held", async () => {
  const w = moves(["0003"]);
  await heldHere(w, "0005");
  await heldHere(w, "0004");
  const t = fakeT3();
  const b = board(w, t);
  b.run();
  await b.read();
  const back = offline(w);
  await b.click("hold", holds.braid("0001"), clickId(1));
  await until("the hold is told", () => b.rows()[0]?.steps.told === true);
  assert.deepEqual([b.rows()[0].steps, kinds(t.sent, CO)], [{ recorded: true, pushed: false, told: true }, ["Hold"]]);
  await b.click("go", { braid: "0005" }, clickId(2));
  await b.click("go", { braid: "0004" }, clickId(3));
  await until("both were tried", () => b.rows()[1]?.steps.recorded === true && b.rows()[2]?.error != null);
  assert.equal(b.rows()[2].steps.recorded, false);
  assert.deepEqual((await heldThere(w)), ["0004", "0005"], "nothing reached origin");
  back();
  await done(w, b);
  await b.stop();
  assert.deepEqual(await heldThere(w), ["0001"]);
});

test("a Release waits only so long for its Hold's texts: the end is released, and the last text is Go", async () => {
  const w = moves(["0003"]);
  let stuck: (() => void) | null = null;
  let first = true;
  const t = fakeT3([], (when) => {
    if (when !== "before" || !first) {
      return null;
    }
    first = false;
    return new Promise<void>((end) => (stuck = end));
  });
  const b = board(w, t, { heardMs: 1500 });
  b.run();
  await b.read();
  await b.click("hold", holds.braid("0001"), clickId(1));
  await until("its first text hangs", () => stuck !== null);
  await b.click("go", { braid: "0001" }, clickId(2));
  await until("the release went without it", () => stepsOnOrigin(w).includes(`${clickId(2)} release`));
  (stuck as unknown as () => void)();
  await done(w, b);
  await until("the text that hung is taken back", () => kinds(t.sent, CO).at(-1) === "Go" && kinds(t.sent, CO).includes("Hold"));
  await b.stop();
  assert.equal(kinds(t.sent, CO).at(-1), "Go", JSON.stringify(kinds(t.sent, CO)));
  assert.deepEqual(await heldThere(w), []);
});

for (const [name, prepare, body, noted] of [
  ["a Release", (w: World) => heldHere(w, "0003"), { braid: "0003" }, true],
  ["Go all", allHere, { all: true }, false],
] as const) {
  test(`${name} of a braid that got Done meanwhile says so: ${noted ? "on its card until it is read, also after a restart" : "as an FYI, as it has no card"}`, async () => {
    const w = moves([]);
    await prepare(w);
    const b = board(w, fakeT3());
    b.run();
    await b.read();
    const free = lock(w, "outgoing");
    await b.click("go", body, clickId(1));
    const brief = join(w.root, "braids", "0003-x", "brief.md");
    writeFileSync(brief, readFileSync(brief, "utf8").replace("status: Planned", "status: Done"));
    git(w.root, "commit", "-qam", "0003 is done");
    git(w.root, "push", "-q", "origin", "HEAD:main");
    free();
    const why = "0003 is done: its hold is cleared, nothing to start";
    if (!noted) {
      await until("it is out", () => b.rows().length === 0);
      await b.stop();
      const fyi = Requests.loadRequests(w.root).filter((r: any) => r.kind === "look");
      assert.deepEqual(fyi.map((r: any) => [r.id, r.text, r.context]), [["0003", "Go all cleared the holds of finished braids", why]]);
      return;
    }
    await until("it is out", () => b.rows()[0]?.state === "noted");
    await b.stop();
    assert.equal(b.rows()[0].note, why);
    const again = board(w, fakeT3());
    again.run();
    await again.read();
    assert.deepEqual(again.rows().map((r) => [r.state, r.note, r.back, r.tries]), [["noted", why, false, 1]], "it isn't sent again");
    assert.deepEqual(again.src.outgoing.going("go"), []);
    await assert.rejects(again.src.outgoing.takeBack(clickId(1)), /already sent/);
    await again.src.outgoing.close(clickId(1));
    assert.deepEqual(again.rows(), []);
    await again.stop();
  });
}

test("Hold all: no card reads Held before it is on the record, nor before the agents were told", async () => {
  const w = moves(["0003"]);
  let stuck: (() => void) | null = null;
  const t = fakeT3([], (when) => (when === "before" && stuck === null ? new Promise<void>((end) => (stuck = end)) : null));
  const b = board(w, t);
  const free = lock(w, "outgoing");
  b.run();
  await b.read();
  await b.click("hold", holds.all, clickId(1));
  const heldCards = (): string[] => b.shown().braids.filter((c: any) => c.lane === "Held" || c.pause !== null || (b.rows()[0]?.steps.recorded !== true && c.heldWith !== undefined)).map((c: any) => c.id);
  assert.deepEqual(heldCards(), [], "saved only");
  free();
  await until("its first text is on its way", () => stuck !== null);
  await b.read();
  assert.deepEqual([heldCards(), b.card("0001").lane, b.card("0001").heldWith.by, b.rows()[0].steps.told], [[], "In Progress", "all", false]);
  (stuck as unknown as () => void)();
  await done(w, b);
  await b.stop();
});

test("a click that a page kept, and that would end a hold made after it, is refused: also by a board that has forgotten the Hold's click", async () => {
  const w = moves(["0003"]);
  await programmeHeldHere(w, "side");
  let b = board(w, fakeT3());
  b.run();
  await b.read();
  // Both were kept, and come in order: as old as their presses, the Release is the later one.
  await b.click("hold", { ...holds.braid("0005"), age: 9000 }, clickId(1));
  await b.click("go", { braid: "0005", age: 5000 }, clickId(2));
  await done(w, b);
  assert.deepEqual(await heldThere(w), []);
  for (const [i, hold] of [holds.braid("0003"), holds.demo, holds.all].entries()) {
    await b.click("hold", hold, clickId(3 + i));
  }
  const late = async (when: string): Promise<void> => {
    for (const [action, body, what] of [
      ["go", { braid: "0003" }, "0003"],
      ["queue", { id: "0003", release: true }, "0003"],
      ["backlog", { id: "0003", release: true }, "0003"],
      ["go", { programme: "demo" }, "demo"],
      ["go", { all: true }, "everything"],
      ["go", { braid: "0004", only: true }, "0004"],
      ["go", { braid: "0007", only: true }, "0007"],
    ] as const) {
      await assert.rejects(b.click(action, { ...body, age: 600_000 }, clickId(9)), new RegExp(`: ${what} was held again after this click; nothing changed`), `${when}: ${JSON.stringify(body)}`);
    }
  };
  await late("on their way");
  await done(w, b);
  await b.read();
  await late("just out");
  await b.stop();
  b = board(w, fakeT3());
  b.run();
  await b.read();
  await late("after a restart");
  // Its own hold is older than none of these: a Queue that lifts nothing, and a Release pressed since.
  await b.click("queue", { id: "0004", age: 600_000 }, clickId(10));
  await b.click("go", { all: true }, clickId(11));
  await b.click("go", { braid: "0003" }, clickId(12));
  await done(w, b);
  await b.stop();
  assert.deepEqual([await heldThere(w), lineOf(w).includes("0004"), planOf(w).hold?.words.slice(0, 8)], [[], true, "stop now"]);
});

/** `body` as a page sends it that kept it since `then`. */
const kept = (body: object, then: number): object => ({ ...body, age: Date.now() - then });
const moment = async (): Promise<number> => {
  await new Promise((end) => setTimeout(end, 20));
  const at = Date.now();
  await new Promise((end) => setTimeout(end, 20));
  return at;
};
const AGAIN = /was held again after this click/;

for (const [name, target, terminal, isHeld] of [
  ["a braid", { braid: "0003" }, (w: World) => heldHere(w, "0003"), async (w: World) => (await heldThere(w)).includes("0003")],
  ["a programme", { programme: "demo" }, (w: World) => programmeHeldHere(w, "demo"), async (w: World) => planOf(w).hold !== null],
  ["everything", { all: true }, allHere, async (w: World) => Holds.factsIn(w.root, []).all !== null],
] as const) {
  test(`a kept Release of ${name} doesn't end a newer hold made without a click, though the board knows an older Hold click; one pressed after a kept Hold does`, async () => {
    const w = moves(["0003"]);
    const b = board(w, fakeT3());
    b.run();
    await b.read();
    await b.click("hold", { ...target, words: "older" }, clickId(1));
    await done(w, b);
    await b.read();
    await b.click("go", target, clickId(2));
    await done(w, b);
    const pressed = await moment();
    await terminal(w);
    await b.read();
    await assert.rejects(b.click("go", kept(target, pressed), clickId(3)), AGAIN);
    await b.click("go", target, clickId(4));
    await done(w, b);
    await b.read();
    assert.equal(await isHeld(w), false, "a press of now ends it");
    // The page kept both, and the Hold gets there first: its hold is younger on the record than the Release's press.
    const [first, second] = [await moment(), await moment()];
    await b.click("hold", { ...kept(target, first), words: "kept" }, clickId(5));
    await done(w, b);
    await b.read();
    assert.equal(await isHeld(w), true);
    await b.click("go", kept(target, second), clickId(6));
    await done(w, b);
    assert.deepEqual([b.rows(), await isHeld(w)], [[], false]);
    await b.stop();
  });
}

test("a kept Only is refused for a later Hold of its own programme, not for one of another programme", async () => {
  const w = moves(["0003"]);
  await allHere(w);
  const b = board(w, fakeT3());
  b.run();
  await b.read();
  const pressed = await moment();
  await b.click("hold", { programme: "side", words: "stop now" }, clickId(1));
  await b.click("go", kept({ braid: "0003", only: true }, pressed), clickId(2));
  await done(w, b);
  await b.read();
  assert.deepEqual([b.rows(), b.card("0003").heldWith], [[], undefined], "it runs");
  await b.click("hold", holds.demo, clickId(3));
  await assert.rejects(b.click("go", kept({ braid: "0004", only: true }, pressed), clickId(4)), AGAIN);
  await done(w, b);
  await b.read();
  await assert.rejects(b.click("go", kept({ braid: "0004", only: true }, pressed), clickId(4)), AGAIN);
  await b.stop();
});

test("a kept click that comes before the board's first read, or after a hold that read doesn't have, is checked when it goes out", async () => {
  const w = moves(["0003"]);
  for (const id of ["0001", "0003", "0005"]) {
    await heldHere(w, id);
  }
  const early = await moment();
  await programmeHeldHere(w, "side");
  const late = await moment();
  const b = board(w, fakeT3());
  await b.click("go", kept({ programme: "side" }, early), clickId(1));
  await b.click("go", kept({ braid: "0005" }, late), clickId(2));
  b.run();
  await b.read();
  await done(w, b);
  assert.deepEqual(b.rows().map((r) => [r.id, r.state, AGAIN.test(r.error)]), [[clickId(1), "refused", true]]);
  assert.deepEqual([planOf(w, "side").hold !== null, await heldThere(w)], [true, ["0001", "0003"]]);
  await b.src.outgoing.close(clickId(1));
  await b.read();
  // The PM's hold from the other computer: this board still shows the older one.
  const between = await moment();
  await pmGo(w, "0003");
  await pmHold(w, "0003");
  await b.click("go", kept({ braid: "0003" }, between), clickId(3));
  await done(w, b);
  await b.stop();
  assert.deepEqual([b.rows().map((r) => [r.id, AGAIN.test(r.error)]), await heldThere(w)], [[[clickId(3), true]], ["0001", "0003"]]);
});

test("a kept Release that waits still knows after a restart that the Hold on the record was pressed before it", async () => {
  const w = moves(["0003"]);
  let b = board(w, fakeT3());
  b.run();
  await b.read();
  const [first, second] = [await moment(), await moment()];
  const back = refused(w, clickId(2));
  await b.click("hold", kept(holds.braid("0001"), first), clickId(1));
  await b.click("go", kept({ braid: "0001" }, second), clickId(2));
  await until("the Release was tried", () => b.rows()[0]?.id === clickId(2) && b.rows()[0].error !== null);
  assert.deepEqual(fileOf(w).holds.map((h: any) => h.card), ["0001"]);
  await b.stop();
  b = board(w, fakeT3());
  b.run();
  await b.read();
  back();
  await done(w, b);
  await b.stop();
  assert.deepEqual([b.rows(), await heldThere(w)], [[], []]);
});

test("a programme's Hold over a passed Release that also lifts a wait of its braid: another try finds the hold's own commit", async () => {
  const w = moves(["0003"]);
  await programmeHeldHere(w, "demo");
  waits(w, "0001");
  const b = board(w, fakeT3());
  b.run();
  await b.read();
  const back = refused(w, clickId(1));
  await b.click("go", { programme: "demo" }, clickId(1));
  await until("the first was tried", () => b.rows()[0]?.error != null);
  await b.click("hold", holds.demo, clickId(2));
  await until("the hold is out", () => b.rows().every((r) => r.id !== clickId(2)));
  back();
  await done(w, b);
  await b.stop();
  assert.deepEqual([waiting(w), stepsOnOrigin(w)], [[], [`${clickId(2)} hold`, `${clickId(2)} records`]]);
  workOnClick(clickId(2));
  try {
    assert.deepEqual(await holdAction(w.root)({ ...holds.demo, over: {} }), { ok: true });
  } finally {
    workOnClick(null);
  }
});

test("a Release pressed now ends the hold it is about, also one that says no time, or whose computer's clock is ahead", async () => {
  const w = moves(["0003"]);
  git(w.worker, "checkout", "-q", "pm/side");
  const file = join(w.worker, "pm", "side.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("state: running", "state: held"));
  git(w.worker, "commit", "-q", "-am", "docs(pm): held by hand");
  git(w.worker, "push", "-q", "origin", "pm/side");
  git(w.worker, "checkout", "-q", "--detach", "origin/main");
  git(w.root, "fetch", "-q", "origin");
  await HoldRecord.primeHolds(w.root);
  Holds.holdBraid(w.root, "0005", { words: "ahead", who: "user", waitsFor: null, thread: "", at: new Date(Date.now() + 3_600_000) });
  const b = board(w, fakeT3());
  b.run();
  await b.read();
  assert.deepEqual([b.card("0007").heldWith?.by, await heldThere(w)], ["programme", ["0005"]]);
  await b.click("go", { programme: "side" }, clickId(1));
  await b.click("go", { braid: "0005" }, clickId(2));
  await done(w, b);
  await b.read();
  await b.stop();
  assert.deepEqual([b.rows(), b.card("0007").heldWith, await heldThere(w)], [[], undefined, []]);
});
