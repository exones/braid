import "./support/git-pin.ts";
// 0208: a tap on the phone waits and can be taken back; a tap just after the buttons moved by themselves is ignored; the
// board's log gets the numbers of each phone tap and no text.
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Tap: any = await load("../../dist/board/tap.js");

function fake(): { now: () => number; later: (ms: number, run: () => void) => () => void; pass: (ms: number) => void } {
  let at = 0;
  const timers = new Set<{ due: number; run: () => void }>();
  return {
    now: () => at,
    later: (ms, run) => {
      const timer = { due: at + ms, run };
      timers.add(timer);
      return () => void timers.delete(timer);
    },
    pass: (ms) => {
      const end = at + ms;
      for (;;) {
        const next = [...timers].filter((t) => t.due <= end).sort((a, b) => a.due - b.due)[0];
        if (next === undefined) {
          break;
        }
        timers.delete(next);
        at = next.due;
        next.run();
      }
      at = end;
    },
  };
}

function setup(): { clock: ReturnType<typeof fake>; waits: any; sent: string[]; tap: (handle?: string, press?: string, phone?: boolean) => void } {
  const clock = fake();
  const waits = Tap.createWaits(clock);
  const sent: string[] = [];
  const tap = (handle = "calm-otter-7k2m", press = "A", phone = true) =>
    waits.start({ project: "p", handle, press, label: `${press} · Build it now`, send: (closing: boolean) => sent.push(`${handle} ${press}${closing ? " closing" : ""}`) }, phone);
  return { clock, waits, sent, tap };
}
const key = "p/calm-otter-7k2m";

test("on a wide screen a click sends at once, as before", () => {
  const { sent, waits, tap } = setup();
  tap("calm-otter-7k2m", "A", false);
  assert.deepEqual(sent, ["calm-otter-7k2m A"]);
  assert.deepEqual(waits.list(), []);
});

test("on a phone a tap goes out once, 5 seconds later", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  clock.pass(4_999);
  assert.deepEqual(sent, [], "not before 5 seconds");
  assert.equal(waits.list()[0].state, "waiting");
  clock.pass(1);
  assert.deepEqual(sent, ["calm-otter-7k2m A"]);
  clock.pass(60_000);
  waits.flush();
  assert.deepEqual(sent, ["calm-otter-7k2m A"], "once");
});

test("after Take back nothing is sent, and the card can say so", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  clock.pass(3_000);
  waits.takeBack(key);
  assert.equal(waits.list()[0].state, "back");
  clock.pass(10_000);
  waits.flush();
  assert.deepEqual(sent, []);
  clock.pass(Tap.NOTE_MS);
  assert.deepEqual(waits.list(), [], "the note goes by itself");
});

test("a new tap after Take back waits its own 5 seconds", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  waits.takeBack(key);
  tap("calm-otter-7k2m", "B");
  clock.pass(5_000);
  assert.deepEqual(sent, ["calm-otter-7k2m B"]);
});

test("a refresh and a second tap neither end nor restart the wait; another request waits beside it", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  clock.pass(3_000);
  waits.settle(() => null);
  tap("calm-otter-7k2m", "B");
  tap("lazy-lynx-9a9a", "B");
  clock.pass(2_000);
  assert.deepEqual(sent, ["calm-otter-7k2m A"]);
  clock.pass(3_000);
  assert.deepEqual(sent, ["calm-otter-7k2m A", "lazy-lynx-9a9a B"]);
});

test("a hidden or closed page sends at once, once", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  clock.pass(1_000);
  waits.flush();
  assert.deepEqual(sent, ["calm-otter-7k2m A closing"]);
  waits.flush();
  clock.pass(10_000);
  assert.equal(sent.length, 1);
});

test("a request answered or withdrawn elsewhere is not sent, and the card says why", () => {
  const { clock, sent, waits, tap } = setup();
  tap();
  waits.settle((w: any) => (w.key === key ? "answered by the PM: B" : null));
  clock.pass(10_000);
  waits.flush();
  assert.deepEqual(sent, []);
  assert.deepEqual([waits.list()[0].state, waits.list()[0].why], ["closed", "answered by the PM: B"]);
  waits.dismiss(key);
  assert.deepEqual(waits.list(), []);
});

test("a tap just after the buttons moved by themselves is ignored; after the user's own scroll it counts", () => {
  let at = 0;
  const guard = Tap.createGuard(() => at);
  guard.see(300);
  at = 1_000;
  guard.down(300);
  assert.equal(guard.allows(300), true, "they stood still; the user's scroll leaves their place in the page as it is");
  guard.see(240);
  assert.equal(guard.allows(240), false, "the row above went a moment ago");
  at = 1_399;
  assert.equal(guard.allows(240), false);
  at = 1_400;
  assert.equal(guard.allows(240), true);
  guard.down(240);
  at = 3_000;
  assert.equal(guard.allows(180), false, "moved while the finger was down");
  at = 4_000;
  guard.down(180);
  guard.see(200);
  at = 5_000;
  assert.equal(guard.allows(200), false, "moved while the finger was down, however long it stayed down");
  at = 6_000;
  guard.down(200);
  assert.equal(guard.allows(200, 5_800), false, "the page scrolled itself a moment ago");
});

test("buttons that just appeared don't take a tap at once", () => {
  let at = 0;
  const guard = Tap.createGuard(() => at);
  guard.see(300);
  at = 200;
  assert.equal(guard.allows(300), false);
  at = 500;
  assert.equal(guard.allows(300), true);
});

const good = { button: "A", pageX: 100.25, pageY: 812, screenX: 100, screenY: 852, top: 290, height: 44, inner: 664, vv: 664, vvTop: 0, scrollY: 500, openMs: 90_000, shownMs: 4_000 };

test("the log line has the request's name, the button and the numbers", () => {
  assert.equal(
    Tap.tapLine("calm-otter-7k2m", good),
    "tap calm-otter-7k2m button=A pageX=100.3 pageY=812 screenX=100 screenY=852 top=290 height=44 inner=664 vv=664 vvTop=0 scrollY=500 openMs=90000 shownMs=4000",
  );
  assert.equal(Tap.tapLine("q-f005", { button: "take-back", of: "dismiss", pageY: 5 }), "tap q-f005 button=take-back of=dismiss pageY=5");
});

test("nothing but the known names and numbers in a sane range reaches the line", () => {
  const dirty = { ...good, button: "B", of: "the secret plan", pageX: 1e12, pageY: "812", screenX: Number.NaN, screenY: -1e9, top: { x: 1 }, text: "the secret plan", question: "secret".repeat(1000), openMs: -1 };
  const line = Tap.tapLine("calm-otter-7k2m", dirty);
  assert.equal(line, "tap calm-otter-7k2m button=B height=44 inner=664 vv=664 vvTop=0 scrollY=500 shownMs=4000");
  for (const bad of [undefined, null, 5, "A", [], {}, { ...good, button: "the secret plan" }]) {
    assert.equal(Tap.tapLine("calm-otter-7k2m", bad), null, JSON.stringify(bad));
  }
  assert.equal(Tap.tapLine("what is the secret plan", good), null);
  assert.equal(Tap.tapLine(undefined, good), null);
});
