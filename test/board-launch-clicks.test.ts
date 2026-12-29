import "./support/git-pin.ts";
// 0204/D: Start and Merge as clicks of the outgoing list. They reply at once, say under way until they happened, are never sent twice by
// themselves, and what the checks refuse comes back with the reason.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { git, load, scratch } from "./support/done-fixtures.ts";
import { clickId, offline, until } from "./support/outgoing.ts";
import { read, startClick, type Rig } from "./support/launch-clicks.ts";
import { fakeT3 } from "./support/launch-t3.ts";
import { board as movesBoard, fakeT3 as movesT3, heldHere, moves, pmHold, programmeHeld, programmeHeldHere, type FakeT3 } from "./support/moves.ts";
import type { World } from "./support/outgoing.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { UsageError, NotNow }: any = await load("../../dist/commands/usage-error.js");
const Board: any = await load("../../dist/commands/board.js");
const Holds: any = await load("../../dist/braids/holds.js");
const HoldRecord: any = await load("../../dist/braids/holdrecord.js");
const Pauses: any = await load("../../dist/braids/pauses.js");

const HEAD = "a".repeat(12);
const merge = { id: "0001/B", head: HEAD, pr: 12 };

/** A repository and a folder for the fake T3 of one test. */
function place(): { root: string; dir: string } {
  const root = mkdtempSync(join(scratch, "launch-root-"));
  git(root, "init", "-q");
  return { root, dir: mkdtempSync(join(scratch, "launch-t3-")) };
}
const rows = (r: Rig): any[] => r.list.rows(r.good());
const row = (r: Rig): any => rows(r)[0];
const go = (r: Rig): void => r.list.start({ changed: () => {}, refresh: () => {}, good: () => r.good() });
const running: Rig[] = [];
after(() => Promise.all(running.map((r) => r.list.stop())));
const rig = async (...args: Parameters<typeof startClick>): Promise<Rig> => {
  const r = await startClick(...args);
  running.push(r);
  return r;
};

test("Start and Merge reply at once while T3 hangs, and stay until the read shows the coordinator running and the PR merged", async () => {
  const { root, dir } = place();
  let hang = true;
  const t3 = fakeT3(dir, () => (hang ? "after" : null));
  const r = await rig(root, t3);
  go(r);
  const at = Date.now();
  await r.list.save("start", { id: "0001" }, clickId(1));
  await r.list.save("merge", merge, clickId(2));
  // T3 answers nothing here, so a reply that waited for it would never come; the bound only leaves room for a busy computer.
  assert.ok(Date.now() - at < 10_000, "the reply doesn't wait for T3");
  await until("the launch is asked", () => existsSync(join(dir, "t3.at")));
  assert.equal(rows(r)[0].ask.sent, undefined);
  // The hung launch is one the board will look up, as after a restart.
  await r.list.stop(100);
  hang = false;
  const next = await rig(root, t3);
  agingLocks(root);
  go(next);
  await until("both are asked", () => rows(next).every((x) => x.ask?.sent === true));
  assert.deepEqual([t3.calls("start").length, t3.calls("send").length], [1, 1]);
  assert.deepEqual(rows(next).map((x) => [x.label, x.steps.told]), [["Start 0001", true], ["Merge 0001/B", true]]);
  assert.match(row(next).note, /other-model/, "the warning about another model stays on the card");

  next.show(read({ running: ["0001"], prs: [{ number: 12, state: "open" }] }));
  await until("the Start is seen", () => rows(next).find((x) => x.action === "start")?.state === "noted");
  assert.equal(rows(next).find((x) => x.action === "merge").state, "waiting", "not merged yet");
  next.show(read({ prs: [{ number: 12, state: "merged" }] }));
  await until("the merge is seen", () => rows(next).every((x) => x.action !== "merge"));
});

test("a PR closed without a merge brings the Merge back", async () => {
  const { root, dir } = place();
  const r = await rig(root, fakeT3(dir));
  r.show(read({ prs: [{ number: 12, state: "closed" }] }));
  go(r);
  await r.list.save("merge", merge, clickId(1));
  await until("it comes back", () => row(r)?.state === "refused");
  assert.match(row(r).error, /closed without a merge/);
});

test("the same Start or Merge isn't taken twice while it is on its way", async () => {
  const { root, dir } = place();
  const r = await rig(root, fakeT3(dir));
  await r.list.save("start", { id: "0001" }, clickId(1));
  await assert.rejects(r.list.save("start", { id: "0001" }, clickId(2)), /already starting/);
  await r.list.save("merge", merge, clickId(3));
  await assert.rejects(r.list.save("merge", merge, clickId(4)), /already being asked/);
});

for (const [name, change, why] of [
  ["the head moved", (p: any) => (p.head = `b${"0".repeat(39)}`), /the PR head moved/],
  ["the checks turned red", (p: any) => ((p.checks = "failing"), (p.failed = ["verify"])), /Checks failed: verify/],
] as const) {
  test(`a PR where ${name} between the click and the send isn't asked for, and comes back with the reason`, async () => {
    const { root, dir } = place();
    const t3 = fakeT3(dir);
    let changed = false;
    const base = Board.demoSources();
    const src = { ...base, github: () => {
      const gh = base.github();
      if (changed) {
        change(gh.prs.get("0001/B"));
      }
      return gh;
    } };
    const head = `${(12).toString(16).padStart(7, "0")}${"0".repeat(33)}`.slice(0, 12);
    const r = await rig(root, t3, { merge: (body) => Board.mergeAsk(src, body, undefined, true) });
    await r.list.save("merge", { id: "0001/B", head }, clickId(1));
    changed = true;
    go(r);
    await until("it comes back", () => row(r)?.state === "refused");
    assert.match(row(r).error, why);
    assert.equal(t3.calls("send").length, 0, "nothing was asked");
  });
}

test("a reply that got lost is looked up, never sent again by itself: Retry looks once more and then asks", async () => {
  const { root, dir } = place();
  let mode: "before" | "lost" | null = "lost";
  const t3 = fakeT3(dir, () => mode);
  const r = await rig(root, t3);
  go(r);
  await r.list.save("start", { id: "0001" }, clickId(1));
  await until("T3 is found to have it", () => row(r)?.ask?.sent === true);
  assert.equal(t3.calls("start").length, 1);
  await r.list.save("merge", merge, clickId(2));
  await until("the message is found", () => rows(r)[1]?.ask?.sent === true);
  assert.equal(t3.calls("send").length, 1);

  // One T3 didn't take, and whose reply didn't come: it may have, so it stays.
  const other = place();
  const silent = fakeT3(other.dir, () => mode);
  const s = await rig(other.root, { ...silent, run: (root_, a) => (a[1] === "start" && mode === "lost" ? (silent.run(root_, ["thread", "other"]), Promise.resolve({ status: null, stdout: "", stderr: "" })) : silent.run(root_, a)) });
  go(s);
  await s.list.save("start", { id: "0001" }, clickId(3));
  await until("it can't tell", () => row(s)?.unsure === true);
  await new Promise((done) => setTimeout(done, 500));
  assert.equal(silent.calls("start").length, 0);
  await assert.rejects(s.list.save("start", { id: "0001" }, clickId(4)), /may have started/);
  mode = null;
  await s.list.retry(clickId(3));
  await until("it is asked now", () => row(s)?.ask?.sent === true);
  assert.equal(silent.calls("start").length, 1);
  await s.list.close(clickId(3));
  assert.deepEqual(rows(s), []);
});

test("a Start that T3 fails and then can't list its threads may have started; with no `t3` at all it wasn't", async () => {
  const failed = (error?: Error) => Promise.resolve({ status: error === undefined ? 1 : null, stdout: "", stderr: "boom", ...(error === undefined ? {} : { error }) });
  for (const missing of [false, true]) {
    const { root, dir } = place();
    let down = true;
    const t3 = fakeT3(dir);
    let starts = 0;
    const none = missing ? Object.assign(new Error("spawn t3 ENOENT"), { code: "ENOENT" }) : undefined;
    const r = await rig(root, { ...t3, run: (root_, a) => ((starts += a[1] === "start" ? 1 : 0), down && (a[1] === "start" || a[1] === "list") ? failed(none) : t3.run(root_, a)) });
    go(r);
    await r.list.save("start", { id: "0001" }, clickId(1));
    await until("the try ends", () => row(r)?.unsure === true || row(r)?.state === "refused");
    assert.deepEqual([row(r).unsure === true, row(r).state === "refused"], [!missing, missing]);
    down = false;
    // A look-up or two pass.
    await new Promise((done) => setTimeout(done, 500));
    assert.equal(starts, 1, "it isn't asked again by itself");
  }
});

test("Retry while T3 still can't be read keeps a Start or a Merge as one that may have happened, and asks nothing", async () => {
  const { root, dir } = place();
  let down = false;
  const t3 = fakeT3(dir);
  const lost = { status: null, stdout: "", stderr: "" };
  let asks = 0;
  const run = (root_: string, a: readonly string[]) => {
    if (a[1] === "start" || a[1] === "send") {
      asks++;
      down = true;
      return Promise.resolve(lost);
    }
    return down && (a[1] === "list" || a[1] === "show") ? Promise.resolve({ status: 1, stdout: "", stderr: "T3 isn't running" }) : t3.run(root_, a);
  };
  const r = await rig(root, { ...t3, run }, {
    // The checks of a Retry read T3 too.
    check: () => {
      if (down) {
        throw new UsageError("T3 isn't reachable");
      }
    },
  });
  go(r);
  await r.list.save("start", { id: "0001" }, clickId(1));
  await until("it can't tell", () => row(r)?.unsure === true);
  down = false;
  await r.list.save("merge", merge, clickId(2));
  await until("nor of the Merge", () => rows(r)[1]?.unsure === true);
  for (const id of [clickId(1), clickId(2)]) {
    await r.list.retry(id);
  }
  await new Promise((done) => setTimeout(done, 800));
  assert.deepEqual(rows(r).map((x) => [x.state, x.unsure === true]), [["waiting", true], ["waiting", true]]);
  assert.equal(asks, 2, "nothing is asked again");
});

/** The locks a killed board left are made old, as they are half a minute later. */
function agingLocks(root: string): void {
  for (const name of readdirSync(join(root, ".braid")).filter((n) => n.endsWith(".lock"))) {
    const file = join(root, ".braid", name);
    const old = new Date(statSync(file).mtimeMs - 60_000);
    utimesSync(file, old, old);
  }
}

async function killedAt(mode: "before" | "after"): Promise<{ root: string; dir: string }> {
  const p = place();
  const child = spawn(process.execPath, [fileURLToPath(new URL("./support/launch-board.ts", import.meta.url)), p.root, p.dir, mode], { stdio: ["ignore", "ignore", "pipe"] });
  let err = "";
  child.stderr.on("data", (c: Buffer) => (err += c.toString()));
  after(() => void child.kill("SIGKILL"));
  await until("T3 is being asked", () => {
    assert.equal(child.exitCode, null, err);
    return existsSync(join(p.dir, "t3.at"));
  });
  const ended = new Promise((end) => child.once("exit", end));
  child.kill("SIGKILL");
  await ended;
  agingLocks(p.root);
  assert.equal(JSON.parse(readFileSync(join(p.root, ".braid", "outgoing", readdirSync(join(p.root, ".braid", "outgoing"))[0] as string), "utf8")).ask.branch, "braid/0001-x");
  return p;
}

test("a board killed before T3 took the launch says it may have started, and launches no coordinator by itself", async () => {
  const { root, dir } = await killedAt("before");
  const t3 = fakeT3(dir);
  const r = await rig(root, t3);
  go(r);
  await until("it can't tell", () => row(r)?.unsure === true);
  await new Promise((done) => setTimeout(done, 500));
  assert.equal(t3.calls("start").length, 1, "only the killed board's own call");
});

test("a board killed after T3 took the launch finds the thread and launches no second one", async () => {
  const { root, dir } = await killedAt("after");
  const t3 = fakeT3(dir);
  const r = await rig(root, t3);
  go(r);
  await until("it finds the thread", () => row(r)?.ask?.sent === true);
  assert.equal(row(r).ask.thread, "new-1");
  assert.equal(t3.calls("start").length, 1, "no second launch");
});

test("what the card of a Start or a Merge says, from the click to an hour after T3 took it", async () => {
  const Words: any = await load("../../dist/board/move-words.js");
  const at = "2026-12-28T14:02:00.000Z";
  const row = (action: string, more: object = {}): object => ({ project: "p", id: "c-1", action, body: action === "merge" ? { id: "0001/B", pr: 88 } : { id: "0002" }, label: "", at, tries: 1, lastTry: at, error: null, state: "waiting", steps: {}, back: false, ...more });
  const mark = (o: object, card: string, minutes = 1): any => Words.cardMarks([o], [], () => false, (e: string) => e, Date.parse(at) + minutes * 60_000).get(`p/${card}`);
  const asked = { ask: { sent: true, at, link: "http://127.0.0.1:1/env/thread" }, note: "It runs on another model" };

  assert.match(mark(row("merge"), "0001/B").text, /asking the coordinator/);
  const merging = mark(row("merge", asked), "0001"); // the braid's card too
  assert.match(merging.text, /^Merging PR #88: asked at \d\d:\d\d, not merged yet$/);
  assert.deepEqual([merging.busy, merging.act, merging.open, merging.warning], [true, null, undefined, "It runs on another model"]);
  const late = mark(row("merge", asked), "0001/B", 61);
  assert.match(late.text, /not merged an hour later$/);
  assert.deepEqual([late.act, late.open], ["ok", asked.ask.link]);
  assert.equal(mark(row("start", asked), "0002").text, "Starting: its agent isn't running yet");
  const unsure = mark(row("start", { unsure: true }), "0002");
  assert.match(unsure.text, /may have started/);
  assert.deepEqual([unsure.act, unsure.busy, unsure.open], ["retry", true, "t3code://"]);
  assert.match(mark(row("start", { state: "refused", error: "no branch" }), "0002").text, /^Not started: no branch\.$/);

  // One that was never asked can be taken back on its card too, also while a try runs.
  for (const more of [{}, { tries: 0, lastTry: null }, { error: "offline" }, { error: "offline", back: true }]) {
    assert.equal(mark(row("start", more), "0002").takeBack, true);
    assert.equal(mark(row("merge", more), "0001/B").takeBack, true);
  }
  assert.equal(mark(row("start", { error: "offline", ask: {} }), "0002").takeBack, undefined);
  assert.equal(mark(row("start", { retried: true }), "0002").takeBack, undefined, "it may have been asked before");
});

/** A fake T3 whose calls of `verb` answer nothing while `off()`. */
const failing = (t3: ReturnType<typeof fakeT3>, verb: string, off: () => boolean): ReturnType<typeof fakeT3> => ({ ...t3, run: (root, a) => (a[1] === verb && off() ? Promise.resolve({ status: 1, stdout: "", stderr: "not running" }) : t3.run(root, a)) });

test("a launch that may have happened is looked up again by itself once T3 answers, and asks nothing", async () => {
  const { root, dir } = place();
  const t3 = fakeT3(dir, () => "lost");
  let off = true;
  const r = await rig(root, failing(t3, "list", () => off));
  go(r);
  await r.list.save("start", { id: "0001" }, clickId(1));
  await until("it can't tell", () => row(r)?.unsure === true);
  off = false;
  await until("it finds the thread", () => row(r)?.ask?.sent === true);
  assert.equal(row(r).unsure, undefined);
  assert.equal(t3.calls("start").length, 1);
});

test("the look-up takes a thread by its branch too, and no thread made before the click", async () => {
  const { root, dir } = place();
  // Of an earlier launch whose branch Git no longer has: the same title and branch, made before this click.
  writeFileSync(join(dir, "threads.jsonl"), `${JSON.stringify(["old-1", "braid/0001-x", "coordinator 0001", "2020-01-01T00:00:00.000Z"])}\n`);
  const t3 = fakeT3(dir);
  const r = await rig(root, { ...t3, run: (root_, a) => (a[1] === "start" ? Promise.resolve({ status: null, stdout: "", stderr: "" }) : t3.run(root_, a)) });
  go(r);
  await r.list.save("start", { id: "0001" }, clickId(1));
  await until("it can't tell", () => row(r)?.unsure === true);
  await new Promise((done) => setTimeout(done, 500));
  assert.equal(row(r).ask.sent, undefined);

  const other = place();
  const renamed = fakeT3(other.dir, () => "lost");
  const s = await rig(other.root, { ...renamed, run: (root_, a) => renamed.run(root_, a[1] === "start" ? a.map((x) => (x === "coordinator 0001" ? "renamed" : x)) : a) });
  go(s);
  await s.list.save("start", { id: "0001" }, clickId(2));
  await until("its branch says it", () => row(s)?.ask?.sent === true);
});

test("an earlier message that said the same isn't taken for this Merge", async () => {
  const { root, dir } = place();
  writeFileSync(join(dir, "sent.jsonl"), `${JSON.stringify(["co-1", `Merge #12 at ${HEAD}, from the board.`])}\n`);
  const t3 = fakeT3(dir);
  const r = await rig(root, { ...t3, run: (root_, a) => (a[1] === "send" ? Promise.resolve({ status: null, stdout: "", stderr: "" }) : t3.run(root_, a)) });
  go(r);
  await r.list.save("merge", merge, clickId(1));
  await until("it can't tell", () => row(r)?.unsure === true);
  await new Promise((done) => setTimeout(done, 500));
  assert.equal(row(r).ask.sent, undefined);
});

for (const [name, body] of [["its own", { braid: "0001" }], ["its programme's", { programme: "tools" }]] as const) {
  test(`a Hold of ${name} that is saved and not on the record stops a Start and a Merge`, async () => {
    const { root, dir } = place();
    const t3 = fakeT3(dir);
    const r = await rig(root, t3);
    r.show({ ...read(), board: { braids: [{ id: "0001", programme: "tools", strands: [] }], questions: [] } });
    await r.list.save("hold", body, clickId(1));
    await r.list.save("start", { id: "0001" }, clickId(2));
    await r.list.save("merge", merge, clickId(3));
    go(r);
    await until("both come back", () => rows(r).filter((x) => x.action !== "hold" && x.state === "refused").length === 2);
    for (const x of rows(r).filter((c) => c.action !== "hold")) {
      assert.match(x.error, /Hold is on its way and not on the record yet/);
    }
    assert.deepEqual([t3.calls("start").length, t3.calls("send").length], [0, 0]);
  });
}

// 0204/G: a Merge that waits stops at a Hold pressed after it.
const stop = () => ({ words: "stop", who: "user", waitsFor: null, thread: "", at: new Date() });
const holding: Readonly<Record<string, (w: World) => Promise<unknown>>> = {
  "its own": (w) => heldHere(w, "0001"),
  "its programme's": (w) => programmeHeldHere(w, "demo"),
  "Hold all": async (w) => {
    await HoldRecord.primeHolds(w.root);
    Holds.holdAll(w.root, ["0001", "0003"], stop());
  },
};
const heldPause = (w: World, braid: string): any => (Pauses.knownPauses(w.root).pauses ?? []).find((p: any) => p.braid === braid && p.reason === "hold");
const later = () => new Promise((done) => setTimeout(done, 20));

/** A board whose GitHub can be taken away, over a record with two programmes. */
async function waiting(): Promise<{ w: World; r: Rig; t3: ReturnType<typeof fakeT3>; github: { down: boolean } }> {
  const w = moves();
  const t3 = fakeT3(mkdtempSync(join(scratch, "launch-t3-")));
  const github = { down: true };
  const r = await rig(w.root, t3, {
    merge: async (body) => {
      if (github.down) {
        throw new NotNow("Merge: GitHub couldn't be read");
      }
      return { pr: 12, thread: "co-1", message: `Merge #12 at ${body.head}, from the board.` };
    },
  });
  return { w, r, t3, github };
}

for (const [name, hold] of Object.entries(holding)) {
  for (const kept of [false, true]) {
    test(`a Merge ${kept ? "the browser kept" : "that waits for GitHub"} isn't sent after a later Hold: ${name}`, async () => {
      const { w, r, t3, github } = await waiting();
      if (kept) {
        await hold(w);
        await later();
        await r.list.save("merge", { ...merge, age: 60_000 }, clickId(1));
      } else {
        await r.list.save("merge", merge, clickId(1));
      }
      go(r);
      if (!kept) {
        await until("GitHub was asked", () => row(r)?.error !== null);
        await later();
        await hold(w);
      }
      github.down = false;
      await until("it comes back", () => row(r)?.state === "refused");
      assert.match(row(r).error, /was held after you pressed Merge/);
      assert.equal(t3.calls("send").length, 0, "nothing was asked");
    });
  }

  test(`a Merge pressed on a braid already held goes out: ${name}`, async () => {
    const { w, r, t3, github } = await waiting();
    await hold(w);
    await later();
    github.down = false;
    await r.list.save("merge", merge, clickId(1));
    go(r);
    await until("it is asked", () => row(r)?.ask?.sent === true);
    assert.equal(t3.calls("send").length, 1);
  });
}

test("a Hold pressed while a Start's launch runs, before the thread exists, is told to the coordinator once it does", async () => {
  const w = moves();
  const base = movesT3();
  let release = (): void => {};
  const launching = new Promise<void>((done) => (release = done));
  let made: { threadId: string; title: string } | null = null;
  let asked = false;
  // T3 has no thread of 0005 until the launch ends.
  const t3: FakeT3 = {
    ...base,
    run: async (root, args, input) => {
      if (args[1] === "start") {
        asked = true;
        await launching;
        made = { threadId: "c0000005-f696-4f45-8e45-f35a4a90cf9b", title: args[args.indexOf("--title") + 1] as string };
        return { status: 0, stdout: JSON.stringify({ threadId: made.threadId }), stderr: "" };
      }
      const out = await base.run(root, args, input);
      if (args[1] !== "list" || made === null) {
        return out;
      }
      return { ...out, stdout: JSON.stringify([...JSON.parse(out.stdout), { ...made, projectId: "p1", status: "running", updatedAt: new Date().toISOString(), settled: false, relationshipToParent: null, pendingBackgroundTasks: [] }]) };
    },
  };
  const b = movesBoard(w, t3);
  try {
    await b.read();
    b.run();
    await b.click("start", { id: "0005" }, clickId(1));
    await until("T3 is asked to launch", () => asked);
    await b.click("hold", { braid: "0005", words: "stop now" }, clickId(2));
    // Recorded and acted on with no thread of the braid yet.
    // One read at a time: queued ones would outlive a failure.
    const readUntil = async (what: string, cond: () => boolean): Promise<void> => {
      for (const end = Date.now() + 90_000; !cond(); await b.read()) {
        assert.ok(Date.now() < end, `waited in vain: ${what}`);
      }
    };
    await readUntil("the Hold is on the record", () => heldPause(w, "0005")?.replies !== undefined);
    assert.equal(base.sent.filter((s) => s.text.includes("Hold from")).length, 0);
    release();
    await readUntil("the new coordinator is told", () => base.sent.some((s) => s.thread === made?.threadId && s.text.includes("Hold from")));
  } finally {
    release();
    await b.stop();
  }
});

for (const [name, hold] of [["its own", (w: World) => pmHold(w, "0001")], ["its programme's", async (w: World) => programmeHeld(w, "demo")]] as const) {
  test(`a Hold that is only on origin stops a waiting Merge, and with a fetch that fails nothing is asked: ${name}`, async () => {
    const { w, r, t3, github } = await waiting();
    await r.list.save("merge", merge, clickId(1));
    go(r);
    await until("GitHub was asked", () => row(r)?.error !== null);
    await later();
    await hold(w);
    const back = offline(w);
    github.down = false;
    await until("the fetch fails", () => row(r)?.error !== null && !/GitHub/.test(row(r).error));
    // A try or two pass.
    await new Promise((done) => setTimeout(done, 500));
    assert.equal(row(r).state, "waiting");
    assert.equal(t3.calls("send").length, 0, "nothing was asked unchecked");
    back();
    await until("it comes back", () => row(r)?.state === "refused");
    assert.match(row(r).error, /was held after you pressed Merge/);
    assert.equal(t3.calls("send").length, 0);
  });
}

test("a hold file that can't be read stops a waiting Merge: which came first can't be told", async () => {
  const { w, r, t3, github } = await waiting();
  await r.list.save("merge", merge, clickId(1));
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-B", "damaged", "origin/braid-records");
  mkdirSync(join(w.worker, "holds"), { recursive: true });
  writeFileSync(join(w.worker, "holds", "0001.json"), "not a hold file");
  git(w.worker, "add", "-A");
  git(w.worker, "commit", "-q", "-m", "damaged");
  git(w.worker, "push", "-q", "origin", "HEAD:braid-records");
  github.down = false;
  go(r);
  await until("it comes back", () => row(r)?.state === "refused");
  assert.match(row(r).error, /the hold record of 0001 can't be read/);
  assert.equal(t3.calls("send").length, 0);
});

test("a programme's hold that says no time stops a Merge, and says that its time isn't known", async () => {
  const { w, r, t3, github } = await waiting();
  git(w.worker, "checkout", "-q", "-B", "pm/demo", "origin/pm/demo");
  const file = join(w.worker, "pm", "demo.md");
  writeFileSync(file, readFileSync(file, "utf8").replace("state: running", "state: held"));
  git(w.worker, "commit", "-q", "-a", "-m", "held");
  git(w.worker, "push", "-q", "origin", "pm/demo");
  await later();
  github.down = false;
  await r.list.save("merge", merge, clickId(1));
  go(r);
  await until("it comes back", () => row(r)?.state === "refused");
  assert.match(row(r).error, /programme demo is held, and when isn't known/);
  assert.equal(t3.calls("send").length, 0);
});

test("a Retry of a Merge that may have been asked, after a later Hold: the card says it isn't asked again", async () => {
  const Words: any = await load("../../dist/board/move-words.js");
  const w = moves();
  const t3 = fakeT3(mkdtempSync(join(scratch, "launch-t3-")));
  const r = await rig(w.root, { ...t3, run: (root, a) => (a[1] === "send" ? Promise.resolve({ status: null, stdout: "", stderr: "" }) : t3.run(root, a)) });
  go(r);
  await r.list.save("merge", merge, clickId(1));
  await until("it can't tell", () => row(r)?.unsure === true);
  await later();
  await heldHere(w, "0001");
  await r.list.retry(clickId(1));
  await until("it comes back", () => row(r)?.state === "refused");
  assert.match(Words.cardMarks([{ ...row(r), project: "p" }], [], () => false, (e: string) => e).get("p/0001/B").text, /^Not asked again: .*was held after you pressed Merge/);
});
