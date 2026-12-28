import "./support/git-pin.ts";
// 0204/C: every earlier click that ends a hold against every later Hold. The clicks are made twice: each when the one before it is out, and
// with the earlier ones unable to go out until the Hold has gone. What holds each braid, in which words, the line, what is left under a
// braid's own hold and what the agents heard last must be the same. An agent that a hold held all along isn't told again of one that joins it
// or outlives it, as ever; only a Hold made anew says its words again (`anew`).
import assert from "node:assert/strict";
import { chmodSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { load } from "./support/done-fixtures.ts";
import { clickId, offline, until, type World } from "./support/outgoing.ts";
import { board, CO, CO3, done, fakeT3, heldHere, heldThere, lastEvent, lock, moves, planOf, PM, pmLine, programmeHeldHere } from "./support/moves.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Holds: any = await load("../../dist/braids/holds.js");
const HoldRecord: any = await load("../../dist/braids/holdrecord.js");
const Switch: any = await load("../../dist/board/switch.js");
const { passes }: any = await load("../../dist/board/move-clicks.js");
const { readPlansSync }: any = await load("../../dist/board/plans.js");

const gh = () => ({ status: 0, stdout: "[]", stderr: "" });
const BRAIDS = ["0001", "0003", "0004", "0006", "0007"];
type Step = (w: World) => Promise<void>;
const own = (id: string): Step => (w) => heldHere(w, id);
const demo: Step = (w) => programmeHeldHere(w, "demo");
const all: Step = async (w) => {
  await HoldRecord.primeHolds(w.root);
  Holds.holdAll(w.root, [...BRAIDS, "0005", "0008"], { words: "first", who: "user", waitsFor: null, thread: "", at: new Date() });
};
const only = (id: string): Step => async (w) => {
  await HoldRecord.primeHolds(w.root);
  Switch.letOnly(w.root, id, new Date(), gh);
};

/** The one that works has a place in the line, which its "Only" takes away. */
const inLine: Step = async (w) => pmLine(w, "demo", ["0001", "0004", "0003"]);

type Click = readonly [action: string, body: object];
const go = (body: object): Click => ["go", body];
const onlyX = (id: string): Click => go({ braid: id, only: true });
const off = (action: "queue" | "backlog"): Click => [action, { id: "0003", release: true, ...(action === "queue" ? { at: 1 } : {}) }];
const hold = (target: object): Click => ["hold", { ...target, words: "stop now", waitsFor: "the fix" }];
const [X, Y, S, ALL] = [{ braid: "0001" }, { braid: "0003" }, { programme: "demo" }, { all: true }];

/** What is on origin and on the board at the end. */
async function end(w: World, b: any, anew: boolean, sent: readonly { thread: string; text: string }[]): Promise<Record<string, unknown>> {
  await b.read();
  const there = await heldThere(w);
  await HoldRecord.primeHolds(w.root);
  const facts = Holds.factsIn(w.root, BRAIDS);
  const plan = planOf(w);
  const heard = (thread: string): string | null => {
    const text = sent.filter((m) => m.thread === thread).at(-1)?.text;
    return text === undefined ? null : `${text.slice(0, 4).trim()}${anew && text.includes("stop now") ? ", the new words" : ""}`;
  };
  return {
    cards: BRAIDS.map((id) => {
      const c = b.card(id);
      const p = c.pause?.record;
      const over = Switch.switchesOver(w.root, id, readPlansSync(w.root));
      return [id, c.lane, c.heldWith?.by ?? null, p?.reason === "hold" && p.via === undefined ? [p.words, p.waitsFor ?? null] : null, [over?.programme?.words ?? null, over?.all == null ? null : "all"], there.includes(id)];
    }),
    programme: plan.hold?.words ?? null,
    all: facts.all === null ? null : [facts.all.hold.words, facts.all.hold.waitsFor ?? null],
    line: plan.queue.map((e: any) => e.braid),
    moved: lastEvent(w, "0003"),
    heard: [heard(CO), heard(CO3)],
  };
}

/** Origin refuses the pushes with a commit of one of these clicks, or every push. */
function refuse(w: World, ids: readonly string[] | null): () => void {
  const file = join(w.remote, "hooks", "update");
  writeFileSync(file, `#!/bin/sh\n${ids === null ? "" : `git log --format=%B "$2..$3" | grep -qE "${ids.join("|")}" || exit 0\n`}echo no >&2\nexit 1\n`);
  chmodSync(file, 0o755);
  return () => rmSync(file);
}

const target = ([, body]: Click): Record<string, unknown> => {
  const { words: _words, waitsFor: _waits, ...rest } = body as Record<string, unknown>;
  return rest;
};

/** `back`: the Hold is taken back before it is out. */
async function play(anew: boolean, setup: readonly Step[], first: readonly Click[], last: Click | null, how: "in turn" | "passed" | "back"): Promise<Record<string, unknown>> {
  const w = moves(["0004", "0003"]);
  for (const step of setup) {
    await step(w);
  }
  const t = fakeT3();
  const b = board(w, t, how === "back" ? { waits: [3000] } : {});
  b.run();
  await b.read();
  // The PM hears of a hold after the others.
  await until("the holds there were are told", () => setup.length === 0 || t.sent.some((m) => m.thread === PM));
  for (let n = -1; n !== t.sent.length; ) {
    n = t.sent.length;
    await new Promise((r) => setTimeout(r, 700));
  }
  const ids = first.map((_, i) => clickId(i + 1));
  const mine = clickId(9);
  // A programme's Hold has to reach origin; without a network every Release that may have a line to write waits, also one that writes only the record.
  const free = how === "in turn" ? null : how === "back" ? refuse(w, null) : last !== null && target(last)["programme"] === undefined ? offline(w) : refuse(w, ids);
  for (const [i, [action, body]] of first.entries()) {
    await b.click(action, body, ids[i] as string);
    await (free === null ? done(w, b) : until("it was tried", () => b.rows()[0]?.error != null));
    await b.read();
  }
  if (last !== null) {
    // A Hold of a braid needs no origin: the record's lock keeps it back.
    const unlock = how === "back" ? lock(w, "requests") : null;
    const older = ids.map((id) => b.rows().find((r) => r.id === id));
    if (how !== "in turn") {
      assert.deepEqual(older.map((r) => r?.steps.recorded), ids.map(() => false), "none of the older clicks is made");
    }
    const line = target(last)["braid"] === undefined ? {} : { line: "demo" };
    const marked = older.map((r) => r !== undefined && passes({ action: "hold", body: { ...last[1], ...line } }, r) !== null);
    await b.click(last[0], last[1], mine);
    const row = (): any => b.rows().find((r) => r.id === mine);
    if (how === "passed") {
      // The state this play is about: none of the older clicks is made when the Hold goes, and each has its mark where the Hold matters to it.
      const passed = new Set<string>();
      await until("the hold went first", () => {
        b.rows().filter((r) => !r.steps.recorded && r.passed?.some((p: any) => p.by === mine) === true).forEach((r) => passed.add(r.id));
        return row() === undefined || row().steps.told;
      });
      assert.deepEqual([...passed].sort(), ids.filter((_, i) => marked[i]), "the Hold passed them");
    } else if (how === "back") {
      await until("the hold was tried", () => row()?.error != null);
      for (let taken = false, n = 0; !taken; ) {
        assert.ok(n++ < 2000, "it can be taken back");
        taken = await b.src.outgoing.takeBack(mine).then(() => true, () => new Promise<boolean>((r) => setTimeout(() => r(false), 25)));
      }
    }
    unlock?.();
  }
  free?.();
  await done(w, b);
  assert.deepEqual(b.rows().map((r) => [r.label, r.error]), [], "nothing came back");
  const out = await end(w, b, anew, t.sent);
  if (last !== null && how !== "back") {
    // Not only the same as the other play: held, in the Hold's words, and its agents stopped.
    const { braid, programme } = last[1] as { braid?: string; programme?: string };
    const words = braid !== undefined ? b.card(braid).pause?.record.words : programme !== undefined ? planOf(w).hold?.words : Holds.factsIn(w.root, []).all?.hold.words;
    assert.match(String(words), /^stop now/);
    for (const [id, thread] of [["0001", CO], ["0003", CO3]] as const) {
      if (braid === undefined || braid === id) {
        assert.ok(b.card(id).lane === "Held" || b.card(id).heldWith !== undefined, `${id} is held`);
        assert.match(t.sent.filter((m) => m.thread === thread).at(-1)?.text ?? "nothing", /^Hold from/, `${id}'s coordinator heard the Hold last`);
      }
    }
  }
  await b.stop();
  return out;
}

const cases: readonly [name: string, setup: readonly Step[], first: readonly Click[], last: Click][] = [
  ["Release, then Hold of the braid", [own("0001")], [go(X)], hold(X)],
  ["Release, then Hold of the braid, under a held programme", [demo, own("0001")], [go(X)], hold(X)],
  ["Release, then Hold of the braid, let run before", [demo, only("0001"), own("0001")], [go(X)], hold(X)],
  ["Release, then its programme's Hold", [own("0001")], [go(X)], hold(S)],
  ["Release, then Hold all", [own("0001")], [go(X)], hold(ALL)],
  ["a programme's Release, then its Hold", [demo], [go(S)], hold(S)],
  ["a programme's Release, then its Hold, with one let run before", [demo, only("0001")], [go(S)], hold(S)],
  ["a programme's Release with one first, then its Hold", [demo], [go({ ...S, first: "0003" })], hold(S)],
  ["a programme's Release with one first that is in no line, then its Hold", [demo], [go({ ...S, first: "0006" })], hold(S)],
  ["a programme's Release with one first, then a Hold of that one", [demo], [go({ ...S, first: "0003" })], hold(Y)],
  ["a programme's Release, then a Hold of a braid of it", [demo, only("0001")], [go(S)], hold(X)],
  ["a programme's Release, then Hold all", [demo], [go(S)], hold(ALL)],
  ["Go all, then Hold all", [all], [go(ALL)], hold(ALL)],
  ["Go all, then Hold all, with one let run before", [all, only("0001")], [go(ALL)], hold(ALL)],
  ["Go all, then Hold all, with a braid's own hold under it", [own("0001"), all], [go(ALL)], hold(ALL)],
  ["Go all, then a Hold of a braid", [all], [go(ALL)], hold(X)],
  ["Go all, then a programme's Hold", [all], [go(ALL)], hold(S)],
  ["Only, then Hold of the braid", [demo], [onlyX("0001")], hold(X)],
  ["Only, then Hold of the braid, under Hold all", [all], [onlyX("0001")], hold(X)],
  ["Only under Hold all, then its programme's Hold", [all], [onlyX("0003")], hold(S)],
  ["Only under Hold all, then its programme's Hold, of a held braid that works", [own("0001"), all, inLine], [onlyX("0001")], hold(S)],
  ["Only under its programme's hold, then Hold all", [demo], [onlyX("0001")], hold(ALL)],
  ["Only of a held braid under its programme's hold, then Hold all", [demo, own("0001")], [onlyX("0001")], hold(ALL)],
  ["Only and the programme's Release, then its Hold", [demo], [onlyX("0001"), go(S)], hold(S)],
  ["Only and Go all, then Hold all", [all], [onlyX("0001"), go(ALL)], hold(ALL)],
  ["Queue off Held, then Hold of the braid", [own("0003")], [off("queue")], hold(Y)],
  ["Queue off Held, then its programme's Hold", [own("0003")], [off("queue")], hold(S)],
  ["Queue off Held, then Hold all", [own("0003")], [off("queue")], hold(ALL)],
  ["To backlog off Held, then Hold of the braid", [own("0003")], [off("backlog")], hold(Y)],
  ["To backlog off Held, then its programme's Hold", [own("0003")], [off("backlog")], hold(S)],
  ["To backlog off Held, then Hold all", [own("0003")], [off("backlog")], hold(ALL)],
];
// Git is slow on CI's Windows machines, and none of this depends on the system: there only the cells whose code takes a path of its own.
const OWN = /^(Release, then Hold all|a programme's Release, then its Hold, with one let run before|a programme's Release with one first that is in no line, then its Hold|a programme's Release, then a Hold of a braid of it|Go all, then Hold all, with one let run before|Only, then Hold of the braid|Only under Hold all, then its programme's Hold|Only under its programme's hold, then Hold all|Queue off Held, then its programme's Hold|To backlog off Held, then Hold all)$/;
const short = process.platform === "win32" && process.env["CI"] !== undefined;
// The one known difference, in the line only: an "Only" that a Hold all passed leaves no mark that it ran despite the older one, so the Go all
// after it gives the braid, which stays held, a place. In turn it gets one at the next Go.
const LINE_DIFFERS = "Only and Go all, then Hold all";
for (const [name, setup, first, last] of cases.filter(([n]) => !short || OWN.test(n))) {
  test(`${name}: ${name === LINE_DIFFERS ? "the end differs in one place of the line, and in nothing else" : "the end is the same whichever goes out first"}`, async () => {
    const anew = first.some(([, f]) => Object.entries(target(last)).every(([k, v]) => (f as Record<string, unknown>)[k === "braid" && !("braid" in f) ? "id" : k] === v));
    const [passed, inTurn] = [await play(anew, setup, first, last, "passed"), await play(anew, setup, first, last, "in turn")];
    if (name === LINE_DIFFERS) {
      assert.deepEqual([passed.line, inTurn.line], [["0001", "0004", "0003"], ["0004", "0003"]]);
      inTurn.line = passed.line;
    }
    assert.deepEqual(passed, inTurn);
  });
}
for (const [name, setup, first, last] of cases.filter(([n]) => /^(a programme's Release with one first, then its Hold|Go all, then Hold all|Only, then Hold of the braid)$/.test(n) && (!short || n.startsWith("a programme's")))) {
  test(`${name}, taken back: the end is the first click's alone`, async () => {
    assert.deepEqual(await play(false, setup, first, last, "back"), await play(false, setup, first, null, "in turn"));
  });
}
