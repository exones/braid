// 0162/C: holds live on braid-requests. A hold made by `braid hold`, `braid pause --hold`, the board's Hold or Hold all is one record
// there, read from another checkout of the repository after a fetch, and `braid release`, `braid resume` and the board's Go close it.
// A braid with no programme, a queued braid and a programme each go back where they were on release; a hold in `.braid/pauses.json`
// from before the upgrade still holds; a hold over a limit pause releases back to it; hold text with a local path is refused.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { test } from "node:test";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Pauses: any = await load("../../dist/commands/pauses.js");
const Store: any = await load("../../dist/braids/pauses.js");
const Holds: any = await load("../../dist/braids/holds.js");
const Holding: any = await load("../../dist/board/holding.js");
const HoldRecord: any = await load("../../dist/braids/holdrecord.js");
const Queue: any = await load("../../dist/commands/queue.js");
const Rec: any = await load("../../dist/braids/requests.js");
const model: any = await load("../../dist/board/model.js");
const signals: any = await load("../../dist/board/signals.js");

const CO = "c0001111-aaaa-4bbb-8ccc-333333333333";
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const NOW = new Date("2026-12-15T10:00:00.000Z");
const t3 = { run: async () => ({ status: 0, stdout: "[]", stderr: "" }) };
const opts = { t3: t3.run, now: NOW };

/** The holds a checkout reads now, by braid: words, or `limit` for a limit pause. */
const view = (root: string): Record<string, string> => Object.fromEntries(Store.loadPauses(root).pauses.map((p: any) => [p.braid, p.reason === "hold" ? p.words : "limit"]));
/** A checkout's fetch of the record branch, as `braid` commands and the board do, then the board's next refresh of its holds (this process runs board actions too). */
const fetch = async (root: string): Promise<void> => {
  git(root, "fetch", "-q", "origin", "+refs/heads/braid-requests:refs/remotes/origin/braid-requests");
  await HoldRecord.primeHolds(root);
};
/** A `.braid/pauses.json` as an older braid left it. */
const oldFile = (root: string, records: unknown[]): void => {
  mkdirSync(dirname(Store.pausesFile(root)), { recursive: true });
  writeFileSync(Store.pausesFile(root), JSON.stringify(records, null, 2));
};
const published = (root: string, braid: string): any => JSON.parse(git(root, "show", `origin/braid-requests:holds/${braid}.json`));

test("a hold by braid hold, braid pause --hold, the board's Hold or Hold all is one record on braid-requests, read in another checkout after a fetch; release, resume and Go close it", async () => {
  const w = world();
  const [a, b] = [w.root, w.worker];

  // braid hold in one checkout, braid release in the other.
  assert.match(await Pauses.holdCommand(a, ["1", "freeze for the restart", "--thread", CO, "--waits-for", "the restart"], opts), /^0001 held: /);
  assert.deepEqual(view(b), {}, "not fetched yet");
  await fetch(b);
  assert.deepEqual(view(b), { "0001": "freeze for the restart" });
  const hold = published(b, "0001").events.at(-1).hold;
  assert.deepEqual([hold.words, hold.waitsFor, hold.thread, hold.by], ["freeze for the restart", "the restart", CO, "coordinator"]);
  assert.match(await Pauses.releaseCommand(b, ["1"], opts), /^0001 resumed: cleared /);
  await fetch(a);
  assert.deepEqual(view(a), {});
  assert.deepEqual(
    published(a, "0001").events.map((e: any) => e.hold?.words ?? null),
    ["freeze for the restart", null],
    "the file keeps the hold and its release",
  );

  // braid pause --hold, then braid resume from the other checkout.
  Pauses.pauseCommand(b, ["1", "--hold", "the PM's hold", "--thread", PM, "--by", "pm"], opts);
  await fetch(a);
  assert.deepEqual(view(a), { "0001": "the PM's hold" });
  assert.match(Pauses.resumeCommand(a, ["1"], opts), /^0001 resumed/);
  await fetch(b);
  assert.deepEqual(view(b), {});

  // The board's Hold and Go.
  await Holding.holdAction(a, () => NOW)({ braid: "0001", words: "card hold" });
  await fetch(b);
  assert.deepEqual(view(b), { "0001": "card hold" });
  await Holding.goAction(b, t3.run, () => undefined, () => NOW)({ braid: "0001" });
  await fetch(a);
  assert.deepEqual(view(a), {});

  // The board's Hold all and Go all.
  const board = async () => ({ holdAll: { braids: ["0001", "0002"], under: [] }, braids: [] });
  await Holding.holdAction(a, () => NOW)({ all: true, words: "hold everything" }, board);
  await fetch(b);
  assert.deepEqual(view(b), { "0001": "hold everything", "0002": "hold everything" });
  await Holding.goAction(b, t3.run, () => undefined, () => NOW)({ all: true });
  await fetch(a);
  assert.deepEqual(view(a), {});
});

const ago = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();
const story = (status: string): any => ({ number: "0001", folder: "braids/0001-alpha", brief: { id: "0001", title: "Alpha", status, labels: [], dependencies: [] }, strands: [] });
const GH = { status: { state: "ok" }, prs: new Map() };
const T3 = { status: { state: "ok" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0001", { id: CO, link: null }]]), states: new Map([[PM, "idle"]]) };
const plans = [{ slug: "p", branch: "pm/p", error: null, plan: { title: "P", goal: "g", state: "running", thread: PM, hold: null, next: null, digest: null, limit: 3, rows: [{ row: "P1", braid: "0001", title: "Alpha", state: "running" }] }, sprinters: [] }];
/** The lane the board shows braid 0001 in, from the records as this checkout reads them. */
function lane(root: string, status: string): string {
  const pauses = new Map(Store.loadPauses(root).pauses.map((p: any) => [p.braid, p]));
  const waits = Rec.loadRequests(root).filter((r: any) => Rec.isWait(r));
  const sig = { now: NOW, requests: new Map(), open: [], waits, pauses, alarm: signals.brokeClock({}, NOW).alarm, plans };
  return model.toBoard("w", [story(status)], GH, T3, sig).braids.find((c: any) => c.id === "0001").lane;
}
const h = (words: string): any => ({ words, who: "user", waitsFor: null, thread: "", at: NOW });

test("a braid with no programme goes back where it was: not started, or Working", async () => {
  for (const status of ["Planned", "Working"]) {
    const w = world();
    const before = lane(w.root, status);
    assert.equal(before, status === "Planned" ? "To Do" : "In Progress");
    await Pauses.holdCommand(w.root, ["1", "not now", "--thread", CO], opts);
    assert.equal(lane(w.root, status), "Held");
    await Pauses.releaseCommand(w.root, ["1"], opts);
    assert.equal(lane(w.root, status), before, status);
  }
});

test("a queued braid can be held, and release leaves it in the line: it reads Queued again", async () => {
  const w = world();
  Queue.queueCommand(w.root, ["1", "the PM's go when a slot frees", "--for", "pm", "--thread", CO], { now: () => new Date(ago(30)), env: {} });
  assert.equal(lane(w.root, "Working"), "Queued");
  await Pauses.holdCommand(w.root, ["1", "hold the line", "--thread", CO, "--by", "user"], opts);
  assert.equal(lane(w.root, "Working"), "Held");
  assert.equal(Rec.loadRequests(w.root).filter((r: any) => Rec.isQueued(r)).length, 1, "the hold leaves the queued record alone");
  await Pauses.releaseCommand(w.root, ["1"], opts);
  assert.equal(lane(w.root, "Working"), "Queued");
});

test("a programme's hold is a hold record tagged with the programme; its release returns its braids where they were", () => {
  const w = world();
  assert.equal(lane(w.root, "Working"), "In Progress");
  Holds.holdProgramme(w.root, "p", ["0001"], { ...h("freeze the programme"), who: "pm", thread: PM });
  assert.equal(lane(w.root, "Working"), "Held");
  const hold = JSON.parse(git(w.root, "show", "braid-requests:holds/0001.json")).events.at(-1).hold;
  assert.deepEqual([hold.programme, hold.words, hold.by], ["p", "freeze the programme", "pm"]);
  assert.deepEqual(Holds.goProgramme(w.root, "p", NOW).map((p: any) => p.braid), ["0001"]);
  assert.equal(lane(w.root, "Working"), "In Progress");
});

const older = (extra: object = {}): any => ({ braid: "0001", reason: "hold", words: "older hold", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: CO, by: "coordinator", who: "user", waitsFor: null, at: ago(60), ...extra });
const limit = (extra: object = {}): any => ({ braid: "0001", provider: "claude", window: "five_hour", label: "Session", usedPercent: 97, resetsAt: ago(-50), resumeAt: ago(-60), task: null, thread: "", by: "board", at: ago(30), ...extra });

test("upgrade: a hold in .braid/pauses.json from before 0162/C still holds and releases, and is never published", async () => {
  const w = world();
  oldFile(w.root, [older()]);
  assert.equal(lane(w.root, "Working"), "Held");
  assert.equal(Holds.pausedOrHeld(w.root, "0001", []), true);
  assert.match(await Pauses.releaseCommand(w.root, ["1"], opts), /^0001 resumed: cleared /);
  assert.equal(lane(w.root, "Working"), "In Progress");
  assert.throws(() => git(w.root, "show", "braid-requests:holds/0001.json"), "the older hold's words never went to the record branch");
});

test("upgrade: a hold over a limit pause releases back to the limit pause, whether the hold is older (kept under it) or new (the limit stays on the machine)", async () => {
  // Today's format: the limit record kept under the hold.
  const w = world();
  oldFile(w.root, [older({ limit: limit() })]);
  assert.equal(lane(w.root, "Working"), "Held");
  await Pauses.releaseCommand(w.root, ["1"], opts);
  assert.deepEqual(view(w.root), { "0001": "limit" });
  assert.equal(Store.loadPauses(w.root).pauses[0].provider, "claude");

  // A new hold over a limit pause: the hold is published, the limit pause stays in .braid/pauses.json, the view shows both.
  const v = world();
  Store.setPause(v.root, limit());
  await Pauses.holdCommand(v.root, ["1", "freeze", "--thread", CO], opts);
  const [held] = Store.loadPauses(v.root).pauses;
  assert.deepEqual([held.reason, held.words, held.limit?.provider], ["hold", "freeze", "claude"]);
  assert.equal(JSON.parse(git(v.root, "show", "braid-requests:holds/0001.json")).events.at(-1).hold.words, "freeze");
  const local = Store.readPausesFile(Store.pausesFile(v.root)).pauses;
  assert.deepEqual(local.map((p: any) => [p.braid, p.reason ?? "limit"]), [["0001", "limit"]], "the limit pause stays on the machine");
  assert.match(await Pauses.releaseCommand(v.root, ["1"], opts), /^0001 resumed: cleared /);
  assert.deepEqual(view(v.root), { "0001": "limit" }, "the limit pause is back");
  assert.match(await Pauses.releaseCommand(v.root, ["1"], opts), /^0001 is paused for a limit, not held; nothing changed/);
});

test("hold text naming a local path is refused before anything is written: a Windows and a POSIX path, in the words or what it waits for", async () => {
  const w = world();
  for (const args of [
    ["1", "see C:\\Users\\someone\\notes.txt first", "--thread", CO],
    ["1", "see /home/someone/notes.txt first", "--thread", CO],
    ["1", "fine words", "--thread", CO, "--waits-for", "the file /Users/someone/plan.md"],
  ]) {
    await assert.rejects(Pauses.holdCommand(w.root, args, opts), /would be published on braid-requests: leave out local paths, user and host names; nothing was held/, args[1]);
  }
  await assert.rejects(Holding.holdAction(w.root, () => NOW)({ braid: "0001", words: "D:\\work\\x is broken" }), /would be published on braid-requests/);
  assert.deepEqual(view(w.root), {});
  assert.throws(() => git(w.root, "show", "braid-requests:holds/0001.json"));
});

test("a dropped braid's hold is over, as a Done one's: the board's Hold refuses it and Hold all leaves it out", async () => {
  const w = world();
  const board = (status: string) => async () => ({ braids: [{ id: "0001", status, lane: "Done", strands: [] }], holdAll: { braids: [], under: [] } });
  await assert.rejects(Holding.holdAction(w.root, () => NOW)({ braid: "0001", words: "x" }, board("Dropped")), /Hold: 0001 is dropped/);
  await assert.rejects(Holding.holdAction(w.root, () => NOW)({ braid: "0001", words: "x" }, board("Done")), /Hold: 0001 is Done/);
  const Holdall: any = await load("../../dist/board/holdall.js");
  const card = (status: string): any => ({ id: "0001", status, lane: "In Progress", running: true, strands: [], thread: CO });
  assert.deepEqual(Holdall.holdAllView([card("Dropped")], new Map(), T3, NOW).braids, []);
  assert.deepEqual(Holdall.holdAllView([card("Working")], new Map(), T3, NOW).braids, ["0001"]);
});
