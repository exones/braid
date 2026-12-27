import "./support/git-pin.ts";
// 0204/A: an answer, a snooze and the like are saved on this computer before the page gets its reply; the board's list then gets each on the
// record once, pushed and told, whatever the network, another computer or a second board does. A killed board: board-outgoing-kill.test.ts.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import { after, test } from "node:test";
import { git, load, scratch, world } from "./support/done-fixtures.ts";
import { ask, clickId, closingOf, endingsOf, fileOf, folder, hook, offline, onOrigin, recordOf, saved, sender, snoozeOf, until, type World } from "./support/outgoing.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Board: any = await load("../../dist/commands/board.js");
const Feed: any = await load("../../dist/board/feed.js");
const Branch: any = await load("../../dist/braids/gitbranch.js");
const Private: any = await load("../../dist/braids/private-text.js");
const gitio: any = await load("../../dist/braids/gitio.js");
Private.namesForTest(["robinvale"]);
after(() => Private.namesForTest(undefined));

const never = (): Promise<never> => new Promise(() => {});
const DAY = 24 * 60 * 60_000;

/** A board's sources over `w` with quick retries, and its log. `run`: their list works, as a board's does. */
function sources(w: World, o: { t3?: any; gh?: any; now?: () => Date; waits?: number[]; good?: () => any } = {}) {
  const log: string[] = [];
  const src = Board.repoSources(w.root, o.gh ?? w.opts.gh, o.t3 ?? sender().t3, undefined, undefined, undefined, undefined, { waits: o.waits ?? [100], log: (l: string) => log.push(l), ...(o.now === undefined ? {} : { now: o.now }) });
  const run = () => src.outgoing.start({ changed: () => {}, refresh: () => {}, good: o.good ?? (() => undefined) });
  const row = (n: number): any => src.outgoing.rows(o.good?.()).find((r: any) => r.id === clickId(n));
  const answer = (handle: string, text: string, n: number, more: object = {}) => src.action("answer")({ handle, text, id: clickId(n), ...more });
  return { src, log, run, row, answer, stop: () => src.outgoing.stop(), empty: () => until("the list is empty", () => saved(w).length === 0).catch((e: Error) => assert.fail(`${e.message}: ${JSON.stringify(src.outgoing.rows(undefined))}`)) };
}

async function served(src: any): Promise<{ post(name: string, body: object): Promise<{ status: number; body: any }>; all(): Promise<any>; close(): Promise<void> }> {
  const started: { server: Server; url: string; token: string; close(): Promise<void> } = await Board.startBoardWith(src, join(scratch, "no-web"));
  const headers = { "content-type": "application/json", "x-braid-token": started.token };
  return {
    post: async (name, body) => {
      const r = await fetch(`${started.url}api/action/${name}`, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
      return { status: r.status, body: await r.json() };
    },
    all: async () => (await fetch(`${started.url}api/all`, { headers, signal: AbortSignal.timeout(60_000) })).json(),
    close: () => started.close(),
  };
}

test("the reply comes once the click is on disk, though git, gh and t3 never answer", async () => {
  const w = world();
  const [a, b, c] = [ask(w, "First?"), ask(w, "Second?"), ask(w, "Third?")];
  const s = sources(w, { gh: never, t3: never });
  let release = (): void => {};
  const held = new Promise<void>((done) => (release = done));
  gitio.delayGit(() => held);
  const board = await served(s.src);
  try {
    const bodies: [string, object][] = [
      ["answer", { handle: a.handle, text: "a", id: clickId(1) }],
      ["answer", { handle: b.handle, close: "dismiss", id: clickId(2) }],
      ["snooze", { handle: c.handle, until: new Date(Date.now() + DAY).toISOString(), id: clickId(3) }],
      ["snooze", { handle: c.handle, lift: true, id: clickId(4) }],
    ];
    for (const [i, [name, body]] of bodies.entries()) {
      const from = performance.now();
      const reply = await board.post(name, body);
      assert.ok(performance.now() - from < 1000, `${name} took ${performance.now() - from} ms`);
      assert.deepEqual(reply, { status: 200, body: { ok: true, saved: clickId(i + 1) } });
    }
    assert.equal(saved(w).length, 4);
    const file = fileOf(w);
    assert.deepEqual(Object.keys(file), ["version", "id", "at", "action", "body", "label", "tries", "lastTry", "error", "state"]);
    assert.deepEqual([file.version, file.id, file.action, file.body], [1, clickId(1), "answer", { handle: a.handle, text: "a" }]);
  } finally {
    gitio.delayGit(undefined);
    release();
    // Runners that never answer hold the feed's read: only the list and the server are ended.
    await s.stop();
    void board.close().catch(() => {});
  }
});

test("a click that can't be saved, or that names this machine, is refused at once in words; nothing is sent", async () => {
  const w = world();
  const q = ask(w, "When?");
  mkdirSync(join(w.root, ".braid"), { recursive: true });
  writeFileSync(folder(w), "not a folder");
  const s = sources(w);
  const board = await served(s.src);
  try {
    const refused = await board.post("answer", { handle: q.handle, text: "a", id: clickId(1) });
    assert.equal(refused.status, 400);
    assert.match(refused.body.error, /^Not saved: the board can't write to \.braid\/outgoing on its computer \(E[A-Z]+\); nothing was sent$/);
    rmSync(folder(w));
    const named = await board.post("answer", { handle: q.handle, text: "Ask robinvale", id: clickId(1) });
    assert.equal(named.status, 400);
    assert.deepEqual(saved(w), []);
    assert.equal(recordOf(w.root, q.code).state, "open");
  } finally {
    await board.close();
  }
});

test("a click sent twice is saved, recorded and told once: resent while it waits, once it is out, and after a restart", async () => {
  const w = world();
  const q = ask(w, "When?");
  const t = sender();
  const s = sources(w, { t3: t.t3 });
  assert.deepEqual([s.answer(q.handle, "a", 1), s.answer(q.handle, "a", 1)], [{ ok: true, saved: clickId(1) }, { ok: true, saved: clickId(1) }]);
  assert.equal(saved(w).length, 1, "the page that was hidden sent it, and sent it again when it came back");
  const at = fileOf(w).at;
  s.run();
  await s.empty();
  assert.deepEqual(s.answer(q.handle, "a", 1), { ok: true, saved: clickId(1) });
  assert.equal(saved(w).length, 0);
  await s.stop();
  const later = sources(w, { t3: t.t3 });
  later.run();
  assert.deepEqual(later.answer(q.handle, "a", 1), { ok: true, saved: clickId(1) });
  await until("the resent click is looked up", () => saved(w).length === 0);
  await later.stop();
  assert.deepEqual(onOrigin(w), [clickId(1)]);
  assert.deepEqual(endingsOf(w.worker, q.code).map((e) => [e.at, e.text]), [[at, "A. Now"]], "with the time of the click");
  assert.equal(t.sent.length, 1);
});

test("offline for an hour with five clicks, then online: five events in the order of the clicks, pushed once each", async () => {
  const w = world();
  const qs = [1, 2, 3, 4].map((n) => ask(w, `Number ${n}?`));
  let clock = Date.now() - 60 * 60_000;
  let snap: any;
  const s = sources(w, { now: () => new Date(clock), good: () => snap });
  snap = await Feed.readSnapshot(s.src, true);
  const online = offline(w);
  s.run();
  const until1 = new Date(Date.now() + DAY).toISOString();
  const clicks: [string, object][] = [
    ["answer", { handle: qs[0]?.handle, text: "a" }],
    ["answer", { handle: qs[1]?.handle, close: "dismiss" }],
    ["snooze", { handle: qs[2]?.handle, until: until1 }],
    ["answer", { handle: qs[3]?.handle, text: "In my own words" }],
    ["snooze", { handle: qs[2]?.handle, lift: true }],
  ];
  const times: string[] = [];
  for (const [i, [name, body]] of clicks.entries()) {
    times.push(new Date(clock).toISOString());
    s.src.action(name)({ ...body, id: clickId(i + 1) });
    await until(`click ${i + 1} is on this computer's record`, () => s.row(i + 1)?.steps.recorded === true && s.row(i + 1)?.error !== null);
    clock += 12 * 60_000;
  }
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => [s.row(n).steps.pushed, s.row(n).back]), Array.from({ length: 5 }, () => [false, false]), "recorded, so none comes back; not pushed yet");
  assert.match(s.row(1).error, /fetch|offline|remote|repository/i);
  online();
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [1, 2, 3, 4, 5].map(clickId));
  assert.deepEqual([0, 1, 3].map((i) => endingsOf(w.worker, qs[i]?.code as string).map((e) => e.at)), [[times[0]], [times[1]], [times[3]]]);
  assert.deepEqual([snoozeOf(w.worker, qs[2]?.code as string).until, snoozeOf(w.worker, qs[2]?.code as string).at], [null, times[4]]);
});

test("a push origin refuses is tried again without another write, and then arrives", async () => {
  const w = world();
  const q = ask(w, "When?");
  const refuse = hook(w, "pre-receive");
  refuse.end(1);
  const t = sender();
  const s = sources(w, { t3: t.t3 });
  s.answer(q.handle, "b", 1);
  s.run();
  await until("the first push failed", () => s.row(1)?.error != null && s.row(1).tries >= 2);
  assert.deepEqual(onOrigin(w), []);
  assert.deepEqual([s.row(1).steps.recorded, s.row(1).steps.pushed], [true, false]);
  assert.equal(t.sent.length, 1, "the agent was told once this computer's record had it");
  const tip = git(w.root, "rev-parse", "braid-records");
  refuse.remove();
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [clickId(1)]);
  assert.equal(git(w.root, "merge-base", "--is-ancestor", tip, "braid-records"), "", "the commit of the first try is the one that arrived");
  assert.equal(t.sent.length, 1);
});

test("a push cut off after origin took it isn't made again", async () => {
  const w = world();
  const q = ask(w, "When?");
  const slow = hook(w, "post-receive");
  Branch.setRemoteLimit(4000);
  const s = sources(w);
  try {
    s.answer(q.handle, "a", 1);
    s.run();
    await until("the push reached origin", () => onOrigin(w).length === 1);
    await new Promise((done) => setTimeout(done, 4500));
  } finally {
    slow.end(0);
    Branch.setRemoteLimit();
  }
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [clickId(1)]);
  assert.equal(endingsOf(w.worker, q.code).length, 1);
});

for (const away of [false, true]) {
  test(`somebody answers on origin first${away ? " while this computer is offline" : ""}: the click comes back with who and what, and one answer counts`, async () => {
    const w = world();
    const q = ask(w, "When?");
    const online = away ? offline(w) : () => {};
    git(w.worker, "fetch", "-q", "origin", "+refs/heads/braid-records:refs/remotes/origin/braid-records");
    const s = sources(w);
    const other = () => Board.answerAction(() => new Map(), w.worker, sender().t3)({ handle: q.handle, text: "b" });
    if (away) {
      s.answer(q.handle, "a", 1);
      s.run();
      await until("the click is on this computer's record", () => s.row(1)?.steps.recorded === true && s.row(1)?.error !== null);
      await other();
      online();
    } else {
      await other();
      s.answer(q.handle, "a", 1);
      s.run();
    }
    await until("the click came back", () => s.row(1)?.state === "refused");
    assert.match(s.row(1).error, /answered by the user at .*: B\. Later/);
    assert.equal(s.row(1).back, true);
    await Board.pageWakes();
    git(w.root, "fetch", "-q", "origin", "+refs/heads/braid-records:refs/remotes/origin/braid-records");
    assert.equal(closingOf(w.root, q.code).text, "B. Later");
    assert.equal(s.log.some((l) => l.includes("Later")), false, "the log has no text of an answer");
    await assert.rejects(s.src.action("outgoing-take-back")({ id: clickId(2) }), /no longer on the outgoing list/);
    await s.src.action("outgoing-close")({ id: clickId(1) });
    assert.deepEqual(saved(w), []);
    await s.stop();
  });
}

test("an answer and its change, both outgoing: recorded in that order, and the change counts", async () => {
  const w = world();
  const q = ask(w, "When?");
  const s = sources(w);
  s.answer(q.handle, "a", 1);
  s.answer(q.handle, "b", 2, { change: fileOf(w).at });
  const at = [0, 1].map((n) => fileOf(w, n).at);
  assert.ok((at[0] as string) < (at[1] as string));
  s.run();
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [clickId(1), clickId(2)]);
  assert.deepEqual(endingsOf(w.worker, q.code).map((e) => [e.at, e.text]), [[at[0], "A. Now"], [at[1], "B. Later"]]);
  assert.equal(closingOf(w.worker, q.code).text, "B. Later");
});

test("a second answer replaces one that nothing can have recorded, and is refused while the first is being recorded", async () => {
  const w = world();
  const q = ask(w, "When?");
  const s = sources(w);
  s.answer(q.handle, "a", 1);
  s.answer(q.handle, "b", 2);
  assert.deepEqual(saved(w).map((n) => n.slice(-19, -5)), [clickId(2)]);
  const slow = hook(w, "pre-push");
  s.run();
  await until("the write is under way", () => s.row(2)?.tries === 1);
  assert.throws(() => s.answer(q.handle, "a", 3), /still being recorded/);
  await assert.rejects(s.src.action("outgoing-take-back")({ id: clickId(2) }), /write has begun/);
  await assert.rejects(s.src.action("outgoing-close")({ id: clickId(2) }), /still going out/);
  slow.end(0);
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [clickId(2)]);
});

test("two boards on one project: each click is recorded and told once", async () => {
  const w = world();
  const qs = [1, 2, 3].map((n) => ask(w, `Number ${n}?`));
  const t = sender();
  const [a, b] = [sources(w, { t3: t.t3 }), sources(w, { t3: t.t3 })];
  a.run();
  b.run();
  a.answer(qs[0]?.handle as string, "a", 1);
  b.answer(qs[1]?.handle as string, "a", 2);
  a.answer(qs[2]?.handle as string, "a", 3);
  await a.empty();
  await Promise.all([a.stop(), b.stop()]);
  assert.deepEqual(onOrigin(w).sort(), [1, 2, 3].map(clickId));
  assert.equal(t.sent.length, 3);
});

test("a damaged file and one of a newer braid are kept, shown by name and never guessed at; the others go", async () => {
  const w = world();
  const q = ask(w, "When?");
  mkdirSync(folder(w), { recursive: true });
  const bad = { "2026-12-01T00-00-00.000Z-c-aaaaaaaaaaaa.json": '{ "version": 1, "id": "c-aaa', "2026-12-01T00-00-01.000Z-c-bbbbbbbbbbbb.json": JSON.stringify({ version: 2, id: "c-bbbbbbbbbbbb", what: "new" }) };
  for (const [name, text] of Object.entries(bad)) {
    writeFileSync(join(folder(w), name), text);
  }
  const s = sources(w);
  s.run();
  s.answer(q.handle, "a", 1);
  await until("the readable click is out", () => saved(w).length === 2);
  await s.stop();
  const rows = s.src.outgoing.rows(undefined);
  assert.deepEqual(rows.map((r: any) => [r.id, r.state, r.back, r.unread]), Object.keys(bad).map((n) => [n, "failing", true, true]));
  assert.match(rows[0].error, /damaged/);
  assert.match(rows[1].error, /a newer braid wrote it \(version 2\)/);
  assert.deepEqual(Object.keys(bad).map((n) => readFileSync(join(folder(w), n), "utf8")), Object.values(bad));
  assert.deepEqual(onOrigin(w), [clickId(1)]);
});

test("the record's lock held for longer than a minute: the question is open again meanwhile, and the click still goes out once", async () => {
  const w = world();
  const q = ask(w, "When?");
  const lock = join(w.root, ".braid", "requests.lock");
  let clock = Date.now();
  writeFileSync(lock, "another braid command");
  const s = sources(w, { now: () => new Date(clock) });
  s.run();
  s.answer(q.handle, "a", 1);
  await until("the write waits for the lock", () => s.row(1)?.tries === 1);
  assert.equal(s.row(1).back, false);
  clock += 61_000;
  assert.deepEqual([s.row(1).back, s.row(1).state], [true, "waiting"]);
  rmSync(lock);
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [clickId(1)]);
});

test("an agent that can't be reached: the entry stays until it is told, and one of another request passes it", async () => {
  const w = world();
  const [a, b] = [ask(w, "First?"), ask(w, "Second?")];
  const t = sender();
  t.down = true;
  const s = sources(w, { t3: t.t3 });
  s.run();
  s.answer(a.handle, "a", 1);
  await until("the send failed", () => s.row(1)?.error != null);
  assert.deepEqual([s.row(1).steps, s.row(1).back], [{ recorded: true, pushed: true, told: false }, false]);
  assert.match(s.row(1).error, /isn't told yet/);
  s.answer(b.handle, "a", 2);
  await until("the second was tried too", () => s.row(2)?.error != null);
  t.down = false;
  await s.empty();
  await s.stop();
  assert.equal(t.sent.length, 2);
  assert.deepEqual(onOrigin(w), [clickId(1), clickId(2)]);
  assert.equal(s.log.filter((l) => / out [\d.]+ s after the click$/.test(l)).length, 2);
  assert.ok(s.log.some((l) => l.startsWith(`answer ${a.handle}: failed (`)), s.log.join("\n"));
});

test("every page, count and push takes a saved click as done, and one that came back as open", async () => {
  const w = world();
  const [q, z] = [ask(w, "Which one?", { escalated: true }), ask(w, "Later?", { id: "0002" })];
  let clock = Date.now();
  const s = sources(w, { now: () => new Date(clock) });
  const pushed: any[] = [];
  const snap = await Feed.readSnapshot(s.src, true);
  assert.equal(snap.ok, true, String(snap.error));
  // No write gets anywhere: the board shows the click by itself.
  writeFileSync(join(w.root, ".braid", "requests.lock"), "another braid command");
  const board = await served({ ...s.src, notify: (b: any) => pushed.push(b) });
  const open = (b: any): string[] => b.questions.filter((x: any) => x.snoozed == null).map((x: any) => x.code).sort();
  try {
    let all = await board.all();
    for (const end = Date.now() + 90_000; all.questions.length < 2 && Date.now() < end; all = await board.all()) {
      await new Promise((done) => setTimeout(done, 100));
    }
    assert.deepEqual(open(all), [q.code, z.code].sort());
    assert.deepEqual(all.outgoing, []);
    const lanes = (x: any): string | undefined => x.braids.find((c: any) => c.id === "0001")?.need?.text;
    const before = lanes(all);
    await board.post("answer", { handle: q.handle, text: "b", id: clickId(1) });
    await board.post("snooze", { handle: z.handle, until: new Date(clock + DAY).toISOString(), id: clickId(2) });
    for (const page of [await board.all(), await board.all()]) {
      assert.deepEqual(open(page), []);
      assert.deepEqual(page.decided.map((d: any) => [d.code, d.answer]), [[q.code, "B. Later"]]);
      assert.deepEqual(page.outgoing.map((o: any) => [o.id, o.project, o.back, o.steps.recorded]), [[clickId(1), page.projects[0].name, false, false], [clickId(2), page.projects[0].name, false, false]]);
      assert.notEqual(before, undefined);
      assert.equal(lanes(page), undefined, "the card needs nothing any more");
    }
    // What the notifier gets of a read that doesn't have the click yet.
    const over = s.src.outgoing.over({ ...snap, began: 0 });
    assert.deepEqual(open(over.board), []);
    clock += 61_000;
    const back = await board.all();
    assert.deepEqual(open(back), [q.code, z.code].sort(), "not written after a minute: open again");
    assert.deepEqual(back.outgoing.map((o: any) => o.back), [true, true]);
    assert.deepEqual(open(s.src.outgoing.over({ ...snap, began: 0 }).board), [q.code, z.code].sort(), "and pushed again");
  } finally {
    rmSync(join(w.root, ".braid", "requests.lock"), { force: true });
    await s.empty();
    // The read after it, which the phone's pushes come from.
    await until("the notifier gets neither question", () => open(pushed.at(-1)).length === 0).finally(() => board.close());
  }
});

test("a stopping board waits for the step that runs, at most as long as it is told, and leaves the rest on the list", async () => {
  const w = world();
  const [a, b] = [ask(w, "First?"), ask(w, "Second?")];
  const slow = hook(w, "pre-push");
  const s = sources(w);
  s.answer(a.handle, "a", 1);
  s.answer(b.handle, "a", 2);
  s.run();
  await until("the push is under way", () => existsSync(slow.at));
  const from = performance.now();
  await s.src.outgoing.stop(300);
  assert.ok(performance.now() - from < 5000);
  assert.match(s.log.at(-1) ?? "", /^2 clicks are still outgoing/);
  slow.end(0);
  await until("the first write ended", () => onOrigin(w).length === 1);
  await new Promise((done) => setTimeout(done, 500));
  assert.equal(fileOf(w, 1).tries, 0, "the second wasn't begun");
  slow.remove();
  const next = sources(w);
  next.run();
  await next.empty();
  await next.stop();
  assert.deepEqual(onOrigin(w), [clickId(1), clickId(2)]);
});
