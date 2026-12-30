import "./support/git-pin.ts";
// 0204/C: an old click that ends a hold, against a hold made after it was pressed. One row per click and hold; each is played in every order
// the two can meet, and each row says outright how it ends. `board-moves-pairs` compares the words and what the agents hear.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmodSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { git, load } from "./support/done-fixtures.ts";
import { clickId, fileOf, offline, until, type World } from "./support/outgoing.ts";
import { board, done, fakeT3, heldHere, lineOf, moves, planOf, pmLine, programmeHeldHere } from "./support/moves.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Holds: any = await load("../../dist/braids/holds.js");
const HoldRecord: any = await load("../../dist/braids/holdrecord.js");
const Switch: any = await load("../../dist/board/switch.js");
const { readPlansSync }: any = await load("../../dist/board/plans.js");

const EVERY = ["0001", "0003", "0004", "0005", "0006", "0007", "0008"];
type Step = (w: World) => Promise<void>;
const allHeld: Step = async (w) => {
  await HoldRecord.primeHolds(w.root);
  Holds.holdAll(w.root, EVERY, { words: "first", who: "user", waitsFor: null, thread: "", at: new Date() });
};
const demo: Step = (w) => programmeHeldHere(w, "demo");
/** The one that works has a place in the line, which its "Only" takes away. */
const inLine: Step = async (w) => pmLine(w, "demo", ["0004", "0001", "0003"]);

/** Of the braid the row is about; `demo` is its programme, `side` another one. */
type Target = "braid" | "programme" | "all" | "unrelated";
const TARGETS: Readonly<Record<Target, (braid: string) => object>> = { braid: (braid) => ({ braid }), programme: () => ({ programme: "demo" }), all: () => ({ all: true }), unrelated: () => ({ programme: "side" }) };
/** Another process, as a terminal is, in this clone or in the PM's: releases the target if it is held, and holds it with `words`, if any. */
const TERMINAL = `
const [dist, root, target, braid, words] = process.argv.slice(1);
const Holds = await import(dist + "braids/holds.js");
const { primeHolds } = await import(dist + "braids/holdrecord.js");
const Switch = await import(dist + "board/switch.js");
const gh = () => ({ status: 0, stdout: "[]", stderr: "" });
await primeHolds(root);
if (target === "braid") Holds.goBraid(root, braid);
else if (target !== "all") Switch.releaseProgramme(root, target, { gh });
else if (Holds.factsIn(root, []).all !== null) Holds.goAll(root);
if (words !== "") {
  await primeHolds(root);
  const h = { words, who: "pm", waitsFor: null, thread: "", at: new Date() };
  if (target === "braid") Holds.holdBraid(root, braid, h);
  else if (target === "all") Holds.holdAll(root, ${JSON.stringify(EVERY)}, h);
  else Switch.holdProgramme(root, target, h, { gh });
}`;
const run = promisify(execFile);
const terminal = async (root: string, target: Target, braid: string, words = ""): Promise<void> => {
  const name = target === "programme" ? "demo" : target === "unrelated" ? "side" : target;
  await run(process.execPath, ["--input-type=module", "-e", TERMINAL, new URL("../dist/", import.meta.url).href, root, name, braid, words]);
};
/** Held from outside: by the PM on its own computer, or (`here`, and everything) by a terminal on this one. What is held already is released and held anew. */
const outside = async (w: World, target: Target, braid: string, here: boolean): Promise<void> => {
  const root = here || target === "all" ? w.root : w.worker;
  if (root === w.worker) {
    git(root, "fetch", "-q", "origin", "+refs/heads/braid-records:refs/remotes/origin/braid-records", "+refs/heads/pm/*:refs/remotes/origin/pm/*");
  }
  await terminal(root, target, braid, "from outside");
};

/**
 * - `in turn`: the click is out before the Hold is made.
 * - `passed`: it can't go out, and the Hold, a click too, goes first.
 * - `passed, held anew`: and before it goes, the PM or a terminal ends that hold and holds the same anew.
 * - `after`: a page kept it, and it arrives when the hold is on the record. By a click, or from outside.
 * - `waits`: it can't go out, and meanwhile the PM or a terminal holds.
 * `kept`: a page kept it, and says how old it is.
 * Can't happen: a click pressed now that arrives `after` a hold made after it; a hold from outside that passes a click, as only the list's
 * Holds do; a Hold on the list that finds the click waiting and doesn't go first (`waits`). Kept and in turn is the same as in turn: nothing
 * is there yet to compare it with. An unrelated hold can't be `held anew` for the click: it has nothing to do with it either time.
 * Held anew is played kept only: once the Hold passed it, how old the click is counts for nothing (`passed` plays both).
 */
const ORDERS = {
  "in turn": [{ kept: false }],
  passed: [{ kept: false }, { kept: true }],
  "passed, held anew": [{ kept: true }],
  "after a click's": [{ kept: true }],
  "after one from outside": [{ kept: true }],
  "waits for one from outside": [{ kept: false }, { kept: true }],
} as const;
type Order = keyof typeof ORDERS;

/** What holds the braid, what holds 0004 beside it (`-`: nothing), the line, and why the click came back (`out`: it didn't). */
type End = readonly [braid: string, other: string, line: string, back: string];
interface Row {
  readonly click: string;
  readonly hold: Target;
  readonly braid: string;
  readonly setup: readonly Step[];
  readonly send: readonly [action: string, body: object];
  /** The Hold's mark on a click it passes; `false`: neither matters to the other, and both do all they do. */
  readonly marked: boolean;
  /** When the click counts before the hold: in turn, and passed. */
  readonly before: End;
  /** The same, where the line differs: in turn; when what passed it was held anew. */
  readonly turn?: End;
  readonly anew?: End;
  /** When the hold was made meanwhile and didn't pass it. */
  readonly late: End;
}
const X = "0001";
const Y = "0003";
const AGAIN = (what: string): string => `${what} was held again after this click`;
const release = { click: "Release", braid: X, setup: [(w: World) => heldHere(w, X)], send: ["go", { braid: X }] } as const;
const programme = { click: "a programme's Release", braid: X, setup: [demo], send: ["go", { programme: "demo" }] } as const;
const goAll = { click: "Go all", braid: X, setup: [allHeld], send: ["go", { all: true }] } as const;
const only = { click: "Only", braid: X, setup: [demo, inLine], send: ["go", { braid: X, only: true }] } as const;
const queue = { click: "Queue at 1 off Held", braid: Y, setup: [(w: World) => heldHere(w, Y)], send: ["queue", { id: Y, release: true, at: 1 }] } as const;

const rows: readonly Row[] = [
  { ...release, hold: "braid", marked: true, before: ["braid", "-", "0001 0004 0003", "out"], late: ["braid", "-", "0004 0003", AGAIN(X)] },
  { ...release, hold: "programme", marked: true, before: ["programme", "programme", "0001 0004 0003", "out"], late: ["programme", "programme", "0004 0003", "out"] },
  { ...release, hold: "all", marked: true, before: ["all", "all", "0001 0004 0003", "out"], late: ["all", "all", "0004 0003", "out"] },
  { ...release, hold: "unrelated", marked: false, before: ["-", "-", "0001 0004 0003", "out"], late: ["-", "-", "0001 0004 0003", "out"] },
  { ...programme, hold: "braid", marked: true, before: ["braid", "-", "0004 0003", "out"], late: ["braid", "-", "0004 0003", "out"] },
  { ...programme, hold: "programme", marked: true, before: ["programme", "programme", "0001 0004 0003", "out"], late: ["programme", "programme", "0001 0004 0003", AGAIN("demo")] },
  { ...programme, hold: "all", marked: false, before: ["all", "all", "0004 0003", "out"], late: ["all", "all", "0004 0003", "out"] },
  { ...programme, hold: "unrelated", marked: false, before: ["-", "-", "0004 0003", "out"], late: ["-", "-", "0004 0003", "out"] },
  { ...goAll, hold: "braid", marked: true, before: ["braid", "-", "0001 0004 0003", "out"], late: ["braid", "-", "0004 0003", "out"] },
  { ...goAll, hold: "programme", marked: false, before: ["programme", "programme", "0001 0004 0003", "out"], late: ["programme", "programme", "0001 0004 0003", "out"] },
  { ...goAll, hold: "all", marked: true, anew: ["all", "all", "0004 0003", "out"], before: ["all", "all", "0001 0004 0003", "out"], late: ["all", "all", "0004 0003", AGAIN("everything")] },
  // Go all and an unrelated hold: there is none, everything is under Hold all.
  { ...only, hold: "braid", marked: true, before: ["braid", "programme", "0004 0003", "out"], late: ["braid programme", "programme", "0004 0001 0003", AGAIN(X)] },
  // Under its programme's hold an "Only" doesn't end it, so a second Hold of the programme is refused: it runs under Hold all here.
  { ...only, setup: [allHeld, inLine], hold: "programme", marked: true, turn: ["programme", "programme all", "0001 0004 0003", "out"], before: ["programme", "programme all", "0004 0001 0003", "out"], late: ["programme all", "programme all", "0004 0001 0003", AGAIN(X)] },
  { ...only, hold: "all", marked: true, before: ["all", "programme all", "0004 0003", "out"], late: ["programme all", "programme all", "0004 0001 0003", AGAIN(X)] },
  { ...only, hold: "unrelated", marked: false, before: ["-", "programme", "0004 0003", "out"], late: ["-", "programme", "0004 0003", "out"] },
  { ...queue, hold: "braid", marked: true, before: ["braid", "-", "0003 0004", "out"], late: ["braid", "-", "0004 0003", AGAIN(Y)] },
  { ...queue, hold: "programme", marked: true, before: ["programme", "programme", "0001 0003 0004", "out"], late: ["programme", "programme", "0003 0001 0004", "out"] },
  { ...queue, hold: "all", marked: true, before: ["all", "all", "0003 0004", "out"], late: ["braid all", "all", "0004 0003", `Hold all also holds ${Y}; Go all first`] },
  { ...queue, hold: "unrelated", marked: false, before: ["-", "-", "0003 0004", "out"], late: ["-", "-", "0003 0004", "out"] },
];

/** Origin refuses the pushes with a commit of this click. */
function refuse(w: World, id: string): () => void {
  const file = join(w.remote, "hooks", "update");
  writeFileSync(file, `#!/bin/sh\ngit log --format=%B "$2..$3" | grep -q "${id}" || exit 0\necho no >&2\nexit 1\n`);
  chmodSync(file, 0o755);
  return () => rmSync(file);
}
const pause = (): Promise<void> => new Promise((end) => setTimeout(end, 20));

async function play(r: Row, order: Order, kept: boolean): Promise<void> {
  const w = moves(["0004", "0003"]);
  for (const step of r.setup) {
    await step(w);
  }
  const b = board(w, fakeT3(), { pause: false });
  b.run();
  await b.read();
  const [older, mine] = [clickId(1), clickId(2)];
  await pause();
  const pressed = Date.now();
  await pause();
  const target = TARGETS[r.hold](r.braid);
  let back = "out";
  const send = async (): Promise<void> => {
    await b.click(r.send[0], { ...r.send[1], ...(kept ? { age: Date.now() - pressed } : {}) }, older).catch((e: Error) => void (back = e.message));
  };
  const hold = async (): Promise<void> => {
    await b.click("hold", { ...target, words: "stop now" }, mine);
  };
  const stopped = async (): Promise<() => void> => {
    // A programme's Hold has to reach origin; without a network each of these clicks waits, also one that writes only the record.
    const free = (order === "passed" || order === "passed, held anew") && "programme" in target ? refuse(w, older) : offline(w);
    await send();
    await until("it was tried", () => b.rows()[0]?.error != null);
    assert.deepEqual([b.rows()[0].id, b.rows()[0].steps.recorded, typeof fileOf(w).body.clicked], [older, false, kept ? "string" : "undefined"], "it waits, and is kept or not");
    return free;
  };
  switch (order) {
    case "in turn":
      await send();
      await done(w, b);
      await b.read();
      await hold();
      break;
    case "passed":
    case "passed, held anew": {
      const free = await stopped();
      await hold();
      await until("the hold went first", () => b.rows().every((x) => x.id !== mine || x.steps.told));
      assert.deepEqual([b.rows()[0].id, b.rows()[0].steps.recorded, (fileOf(w).passed ?? []).map((p: any) => p.by)], [older, false, r.marked ? [mine] : []], "the Hold passed it");
      if (order === "passed, held anew") {
        // The Hold may not be on origin yet.
        await outside(w, r.hold, r.braid, "braid" in target || "all" in target);
      }
      free();
      break;
    }
    case "after a click's":
      // What the kept click is about was released meanwhile, and is held anew.
      await terminal(w.root, r.hold, r.braid);
      await b.read();
      await hold();
      await done(w, b);
      await b.read();
      await send();
      break;
    case "after one from outside":
      await outside(w, r.hold, r.braid, false);
      await b.read();
      await send();
      break;
    case "waits for one from outside": {
      const free = await stopped();
      await outside(w, r.hold, r.braid, false);
      free();
      break;
    }
  }
  await done(w, b);
  back = b.rows()[0]?.error ?? back;
  await b.read();
  await HoldRecord.primeHolds(w.root);
  const what = (id: string): string => {
    const p = b.card(id).pause?.record;
    const over = Switch.switchesOver(w.root, id, readPlansSync(w.root));
    return [p?.reason === "hold" && p.via === undefined ? "braid" : "", over?.programme != null ? "programme" : "", over?.all != null ? "all" : ""].filter((x) => x !== "").join(" ") || "-";
  };
  const end = [what(r.braid), what("0004"), lineOf(w).join(" "), back.replace(/^[^:]*: /, "").replace(/; nothing changed$/, "")];
  const words = r.hold === "braid" ? b.card(r.braid).pause?.record.words : r.hold === "all" ? Holds.factsIn(w.root, []).all?.hold.words : planOf(w, r.hold === "programme" ? "demo" : "side").hold?.words;
  await b.stop();
  assert.deepEqual(end, [...((order === "in turn" ? r.turn : order === "passed, held anew" ? r.anew : null) ?? (order === "in turn" || order.startsWith("passed") ? r.before : r.late))]);
  assert.match(String(words), order === "in turn" || order === "passed" || order === "after a click's" ? /^stop now/ : /^from outside/, "the later hold is the one that is on");
}

// Git is slow on CI's Windows machines, and none of this depends on the system: there each click, each kind of hold and each order once at least.
const SOME = [
  "Release, Hold of the braid: passed, kept",
  "Release, Hold of everything: passed, held anew, kept",
  "a programme's Release, Hold of its programme: waits for one from outside",
  "Go all, Hold of everything: passed, kept",
  "Only, Hold of its programme: after a click's, kept",
  "Only, Hold of another programme: after one from outside, kept",
  "Queue at 1 off Held, Hold of the braid: waits for one from outside",
  "Queue at 1 off Held, Hold of its programme: in turn",
];
const short = process.platform === "win32" && process.env["CI"] !== undefined;
const names: string[] = [];
for (const r of rows) {
  for (const order of Object.keys(ORDERS) as Order[]) {
    for (const { kept } of order === "passed, held anew" && r.hold === "unrelated" ? [] : ORDERS[order]) {
      const name = `${r.click}, Hold of ${r.hold === "braid" ? "the braid" : r.hold === "programme" ? "its programme" : r.hold === "all" ? "everything" : "another programme"}: ${order}${kept ? ", kept" : ""}`;
      names.push(name);
      if (!short || SOME.includes(name)) {
        test(name, () => play(r, order, kept));
      }
    }
  }
}
assert.deepEqual(SOME.filter((n) => !names.includes(n)), [], "each of the few is one of them");
