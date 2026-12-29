import "./support/git-pin.ts";
// 0204/A: an answer, a snooze and the like are saved on this computer before the page gets its reply; the board's list then gets each on the
// record once, pushed and told, whatever the network, another computer or a second board does. A killed board: board-outgoing-kill.test.ts.
import assert from "node:assert/strict";
import fs, { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import { syncBuiltinESMExports } from "node:module";
import { after, mock, test } from "node:test";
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

const Out: any = await load("../../dist/board/outgoing.js");
/** The board's own lines while `run` goes. */
async function logged(run: () => Promise<void>): Promise<string> {
  const lines: string[] = [];
  const write = process.stderr.write.bind(process.stderr);
  (process.stderr as any).write = (chunk: any) => (lines.push(String(chunk)), true);
  try {
    await run();
  } finally {
    (process.stderr as any).write = write;
  }
  return lines.join("");
}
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
      // A Start's and a Merge's `id` is the braid's, so the click's own goes as `click`.
      ["start", { id: "0001", click: clickId(5) }],
      ["merge", { id: "0002", head: "a".repeat(40), click: clickId(6) }],
    ];
    for (const [i, [name, body]] of bodies.entries()) {
      const from = performance.now();
      const reply = await board.post(name, body);
      assert.ok(performance.now() - from < 1000, `${name} took ${performance.now() - from} ms`);
      assert.deepEqual(reply, { status: 200, body: { ok: true, saved: clickId(i + 1) } });
    }
    assert.equal(saved(w).length, 6);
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

test("a project whose folder is no repository keeps the board up: its clicks are refused in words, and go once it is one", async () => {
  const w = world();
  const q = ask(w, "When?");
  renameSync(join(w.root, ".git"), join(w.root, "git-away"));
  // A folder of its own name: the main checkout of a known one is remembered.
  const root = join(w.root, "..", "moved");
  renameSync(w.root, root);
  const src = Board.repoSources(root, w.opts.gh, sender().t3);
  const board = await served(src);
  try {
    assert.deepEqual((await board.all()).outgoing, []);
    const refused = await board.post("answer", { handle: q.handle, text: "a", id: clickId(1) });
    assert.deepEqual([refused.status, refused.body.error], [400, "Not saved: the board can't read this project's folder as a Git repository; nothing was sent"]);
    renameSync(join(root, "git-away"), join(root, ".git"));
    assert.equal((await board.post("answer", { handle: q.handle, text: "a", id: clickId(1) })).status, 200);
    await until("the click is out", () => src.outgoing.rows(undefined).length === 0);
  } finally {
    await board.close();
  }
  assert.deepEqual(onOrigin(w), [clickId(1)]);
});

test("a click sent twice is saved, recorded and told once: resent while it waits, once it is out, and after a restart", async () => {
  const w = world();
  const q = ask(w, "When?");
  const t = sender();
  const s = sources(w, { t3: t.t3 });
  assert.deepEqual([await s.answer(q.handle, "a", 1), await s.answer(q.handle, "a", 1)], [{ ok: true, saved: clickId(1) }, { ok: true, saved: clickId(1) }]);
  assert.equal(saved(w).length, 1, "the page that was hidden sent it, and sent it again when it came back");
  const at = fileOf(w).at;
  s.run();
  await s.empty();
  assert.deepEqual(await s.answer(q.handle, "a", 1), { ok: true, saved: clickId(1) });
  assert.equal(saved(w).length, 0);
  await s.stop();
  const later = sources(w, { t3: t.t3 });
  later.run();
  assert.deepEqual(await later.answer(q.handle, "a", 1), { ok: true, saved: clickId(1) });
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
    await s.src.action(name)({ ...body, id: clickId(i + 1) });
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
  await s.answer(q.handle, "b", 1);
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
    await s.answer(q.handle, "a", 1);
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
      await s.answer(q.handle, "a", 1);
      s.run();
      await until("the click is on this computer's record", () => s.row(1)?.steps.recorded === true && s.row(1)?.error !== null);
      await other();
      online();
    } else {
      await other();
      await s.answer(q.handle, "a", 1);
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
  await s.answer(q.handle, "a", 1);
  await s.answer(q.handle, "b", 2, { change: fileOf(w).at });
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
  await s.answer(q.handle, "a", 1);
  await s.answer(q.handle, "b", 2);
  assert.deepEqual(saved(w).map((n) => n.slice(-19, -5)), [clickId(2)]);
  const slow = hook(w, "pre-push");
  s.run();
  await until("the write is under way", () => s.row(2)?.tries === 1);
  await assert.rejects(s.answer(q.handle, "a", 3), /is still going out; change that one/);
  await assert.rejects(s.src.action("outgoing-take-back")({ id: clickId(2) }), /write has begun/);
  await assert.rejects(s.src.action("outgoing-close")({ id: clickId(2) }), /still going out/);
  slow.end(0);
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [clickId(2)]);
});

/** A served board that has read its project: `n` questions are open. */
async function read(src: any, n: number): ReturnType<typeof served> {
  const board = await served(src);
  for (const end = Date.now() + 90_000; (await board.all()).questions.length < n; ) {
    assert.ok(Date.now() < end, "the board never read its questions");
    await new Promise((done) => setTimeout(done, 100));
  }
  return board;
}

test("on a served board a saved answer is changed through its facts, and a second one replaces it while nothing has begun", async () => {
  const w = world();
  const [q, z] = [ask(w, "When?"), ask(w, "And then?")];
  const s = sources(w);
  const lock = join(w.root, ".braid", "outgoing.lock");
  writeFileSync(lock, "another board");
  const board = await read(s.src, 2);
  try {
    assert.equal((await board.post("answer", { handle: q.handle, text: "a", id: clickId(1) })).status, 200);
    const { facts } = (await board.post("answer", { handle: q.handle, facts: true })).body;
    assert.deepEqual([facts.closed.text, facts.closed.at, facts.told], ["A. Now", fileOf(w).at, null]);
    const change = await board.post("answer", { handle: q.handle, text: "b", id: clickId(2), change: facts.closed.at });
    assert.deepEqual(change, { status: 200, body: { ok: true, saved: clickId(2) } });
    assert.equal((await board.post("answer", { handle: q.handle, facts: true })).body.facts.closed.text, "B. Later");
    const stale = await board.post("answer", { handle: q.handle, text: "In March", id: clickId(3), change: facts.closed.at });
    assert.equal(stale.status, 400);
    assert.match(stale.body.error, /was closed again meanwhile/);
    await board.post("answer", { handle: z.handle, text: "a", id: clickId(4) });
    assert.deepEqual(await board.post("answer", { handle: z.handle, text: "b", id: clickId(5) }), { status: 200, body: { ok: true, saved: clickId(5) } });
    assert.deepEqual((await board.all()).decided.map((d: any) => [d.code, d.answer]).sort(), [[q.code, "B. Later"], [z.code, "B. Later"]].sort());
    rmSync(lock);
    await s.empty();
  } finally {
    await board.close();
  }
  assert.deepEqual(onOrigin(w), [1, 2, 5].map(clickId));
  assert.deepEqual(endingsOf(w.worker, q.code).map((e) => e.text), ["A. Now", "B. Later"]);
  assert.deepEqual(endingsOf(w.worker, z.code).map((e) => e.text), ["B. Later"]);
});

test("on a served board an answer whose write has begun takes a change, not a second answer; the log never has an answer's text", async () => {
  const w = world();
  const q = ask(w, "When?");
  const slow = hook(w, "pre-push");
  const s = sources(w);
  const board = await read(s.src, 1);
  const said = await logged(async () => {
    try {
      await board.post("answer", { handle: q.handle, text: "a", id: clickId(1) });
      await until("the write is under way", () => existsSync(slow.at));
      const second = await board.post("answer", { handle: q.handle, text: "b", id: clickId(2) });
      assert.equal(second.status, 400);
      assert.match(second.body.error, /^Answer: your answer of .* is still going out; change that one/);
      const { facts } = (await board.post("answer", { handle: q.handle, facts: true })).body;
      assert.equal((await board.post("answer", { handle: q.handle, text: "b", id: clickId(3), change: facts.closed.at })).status, 200);
      slow.end(0);
      await s.empty();
      const late = await board.post("answer", { handle: q.handle, text: "a", id: clickId(4) });
      assert.equal(late.status, 400);
      assert.match(late.body.error, /is already answered by the user at .*: B\. Later; nothing changed$/, "the page says with what");
      const again = await board.post("answer", { handle: q.handle, text: "a", id: clickId(5), change: facts.closed.at });
      assert.match(again.body.error, /was closed again meanwhile: .*: B\. Later/);
      assert.equal((await board.post("answer", { handle: q.handle, text: "Ask robinvale", id: clickId(6), change: facts.closed.at })).status, 400);
    } finally {
      slow.end(0);
      await board.close();
    }
  });
  assert.deepEqual(onOrigin(w), [clickId(1), clickId(3)]);
  assert.match(said, /refused 400 after [\d.]+ s: Answer: your answer of .* is still going out/);
  assert.match(said, /is already answered by the user at [\d-]+ [\d:]+Z; nothing changed/);
  assert.match(said, /was closed again meanwhile/);
  assert.match(said, /names a private detail/);
  assert.doesNotMatch(said, /Now|Later|robinvale/);
});

test("a superseded click comes back also after a restart, when another write had pushed it; one changed later on purpose is out", async () => {
  const w = world();
  const [q, z] = [ask(w, "When?"), ask(w, "And then?")];
  const other = (handle: string, more: object) => Board.answerAction(() => new Map(), w.worker, sender().t3)({ handle, ...more });
  const online = offline(w);
  const first = sources(w);
  await first.answer(q.handle, "a", 1);
  first.run();
  await until("the click is on this computer's record", () => first.row(1)?.error != null && first.row(1).steps.recorded);
  await first.stop();
  await other(q.handle, { text: "b" });
  online();
  ask(w, "Something else?");
  assert.deepEqual(onOrigin(w), [clickId(1)], "that write took the click along");
  // The second is out but its agent can't be told; somebody who saw it then changes it.
  const t = sender();
  t.down = true;
  const second = sources(w, { t3: t.t3, waits: [100] });
  second.run();
  await until("the first came back", () => second.row(1)?.state === "refused");
  assert.match(second.row(1).error, /answered by the user at .*: B\. Later, after your answer/);
  await second.answer(z.handle, "a", 2);
  await until("the second is pushed, not told", () => second.row(2)?.error != null && second.row(2).steps.pushed);
  const at = fileOf(w, 1).at;
  await second.stop();
  await other(z.handle, { text: "b", change: at });
  await Board.pageWakes();
  t.down = false;
  const third = sources(w, { t3: t.t3 });
  third.run();
  await until("the second is out", () => saved(w).length === 1);
  await third.stop();
  assert.equal(third.row(1).state, "refused");
});

test("a write that failed after its commit counts as begun: no take-back and no replacement", async () => {
  const w = world();
  const q = ask(w, "When?");
  const real = Board.answerAction(() => new Map(), w.root, sender().t3);
  const kind = {
    checked: (body: any) => ({ handle: body.handle, text: body.text }),
    label: () => "x",
    key: (b: any) => b.handle,
    name: (b: any) => b.handle,
    again: () => "still going out",
    record: async (c: any) => {
      await real(c.body, undefined, undefined, c);
      throw new Error("cut off");
    },
    tell: () => Promise.resolve(null),
    apply: () => null,
    recorded: () => false,
  };
  const list = Out.outgoing(w.root, { answer: kind }, { waits: [60_000], log: () => {} });
  list.start({ changed: () => {}, refresh: () => {}, good: () => undefined });
  await list.save("answer", { handle: q.handle, text: "a" }, clickId(1));
  await until("the try failed", () => list.rows(undefined)[0]?.error === "cut off");
  assert.equal(list.rows(undefined)[0].steps.recorded, true);
  await assert.rejects(list.takeBack(clickId(1)), /write has begun/);
  await assert.rejects(list.save("answer", { handle: q.handle, text: "b" }, clickId(2)), /still going out/);
  await list.stop();
});

test("a second answer never takes away a click another board is about to begin", async () => {
  const w = world();
  const q = ask(w, "When?");
  const s = sources(w);
  await s.answer(q.handle, "a", 1);
  const lock = join(w.root, ".braid", "outgoing-edit.lock");
  writeFileSync(lock, "the other board begins it");
  await assert.rejects(s.answer(q.handle, "b", 2), /being worked on; try again/);
  assert.deepEqual(saved(w).map((n) => n.slice(-19, -5)), [clickId(1)]);
  writeFileSync(join(folder(w), saved(w)[0] as string), JSON.stringify({ ...fileOf(w), tries: 1, lastTry: new Date().toISOString() }));
  rmSync(lock);
  await assert.rejects(s.answer(q.handle, "b", 2), /still going out/);
  assert.equal(saved(w).length, 1);
});

/** Two boards on one project: B's try fails before it writes, then A records the click and its push fails. B's last look at it says "not recorded". */
async function recordedByA(w: World, q: { handle: string }): Promise<{ a: any; b: any; refuse: ReturnType<typeof hook> }> {
  const refuse = hook(w, "pre-receive");
  refuse.end(1);
  const real = Board.answerAction(() => new Map(), w.root, sender().t3);
  const list = (record: (c: any) => Promise<any>) =>
    Out.outgoing(w.root, { answer: { checked: (b: any) => ({ handle: b.handle, text: b.text }), label: () => "x", key: (b: any) => b.handle, name: (b: any) => b.handle, again: () => "still going out", record, tell: () => Promise.resolve(null), apply: () => null, recorded: () => false } }, { waits: [60_000], log: () => {} });
  const hooks = { changed: () => {}, refresh: () => {}, good: () => undefined };
  const b = list(() => Promise.reject(new Error("the lock is held")));
  await b.save("answer", { handle: q.handle, text: "a" }, clickId(1));
  b.start(hooks);
  await until("B's try failed", () => b.rows(undefined)[0]?.error === "the lock is held");
  const a = list(async (c) => (await real(c.body, undefined, undefined, c)).warning);
  a.start(hooks);
  await a.retry(clickId(1));
  await until("A recorded it and its push failed", () => fileOf(w).tries === 2 && fileOf(w).error !== null);
  assert.equal(b.rows(undefined)[0].steps.recorded, false, "what B saw");
  assert.deepEqual(onOrigin(w), []);
  return { a, b, refuse };
}

test("two boards: a click the other one recorded and couldn't push is neither replaced nor taken back, and goes out", async () => {
  const w = world();
  const q = ask(w, "When?");
  const { a, b, refuse } = await recordedByA(w, q);
  await assert.rejects(b.save("answer", { handle: q.handle, text: "b" }, clickId(2)), /still going out/);
  await assert.rejects(b.takeBack(clickId(1)), /write has begun/);
  assert.deepEqual(saved(w).map((n) => n.slice(-19, -5)), [clickId(1)]);
  refuse.remove();
  await b.retry(clickId(1));
  await until("it is out", () => saved(w).length === 0);
  await Promise.all([a.stop(), b.stop()]);
  assert.deepEqual(onOrigin(w), [clickId(1)]);
  assert.deepEqual(endingsOf(w.worker, q.code).map((e) => e.text), ["A. Now"]);
});

test("after a failed try that recorded nothing, a second answer replaces the first; offline, when origin might have it, it is refused", async () => {
  const w = world();
  const [q, z] = [ask(w, "When?"), ask(w, "And then?")];
  const s = sources(w);
  const bad = join(w.root, ".braid", "outgoing-tried.json");
  const tried = async (n: number, handle: string) => {
    await s.answer(handle, "a", n);
    const name = saved(w).find((x) => x.includes(clickId(n))) as string;
    writeFileSync(bad, JSON.stringify({ ...JSON.parse(readFileSync(join(folder(w), name), "utf8")), tries: 1, lastTry: new Date().toISOString(), error: "the lock is held" }));
    renameSync(bad, join(folder(w), name));
  };
  await tried(1, q.handle);
  await tried(2, z.handle);
  const online = offline(w);
  await assert.rejects(s.answer(q.handle, "b", 3), /can't tell yet whether your first answer is recorded/);
  await assert.rejects(s.src.action("outgoing-take-back")({ id: clickId(2) }), /can't tell yet/);
  assert.equal(saved(w).length, 2);
  online();
  await s.answer(q.handle, "b", 3);
  await s.src.action("outgoing-take-back")({ id: clickId(2) });
  assert.deepEqual(saved(w).map((n) => n.slice(-19, -5)), [clickId(3)]);
  s.run();
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [clickId(3)]);
});

test("a replacement the disk refuses half-way: the reply is true and one answer goes out", async () => {
  const w = world();
  const [q, z] = [ask(w, "When?"), ask(w, "And then?")];
  const s = sources(w);
  const [rename, unlink] = [fs.renameSync, fs.unlinkSync];
  const denied = (): never => {
    throw Object.assign(new Error("denied"), { code: "EACCES" });
  };
  /** Refuses the renames of the list that `when` names, and every removal of a click's file. */
  const refusing = async (when: (from: string, to: string) => boolean, run: () => Promise<void>) => {
    mock.method(fs, "renameSync", (from: string, to: string) => (String(to).includes("outgoing") && when(String(from), String(to)) ? denied() : rename(from, to)));
    mock.method(fs, "unlinkSync", (path: string) => (/outgoing.*-c-[0-9a-f]{12}\.json$/.test(String(path)) ? denied() : unlink(path)));
    syncBuiltinESMExports();
    try {
      await run();
    } finally {
      mock.restoreAll();
      syncBuiltinESMExports();
    }
  };
  await s.answer(q.handle, "a", 1);
  await refusing((from) => from.endsWith(".tmp"), () => assert.rejects(s.answer(q.handle, "b", 2), /^UsageError: Not saved: .*\(EACCES\); your first answer is still going out$/));
  await s.answer(z.handle, "a", 3);
  await refusing((from) => !from.endsWith(".tmp"), async () => assert.deepEqual(await s.answer(z.handle, "b", 4), { ok: true, saved: clickId(4) }));
  assert.equal(saved(w).length, 2);
  s.run();
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [clickId(1), clickId(4)]);
});

test("a change after one that came back is saved while the first answer still waits for its agent", async () => {
  const w = world();
  const q = ask(w, "When?");
  const t = sender();
  t.down = true;
  const s = sources(w, { t3: t.t3, waits: [60_000] });
  s.run();
  await s.answer(q.handle, "a", 1);
  await until("the first is recorded, not told", () => s.row(1)?.error != null && s.row(1).steps.pushed);
  const at = fileOf(w).at;
  await s.stop();
  await s.answer(q.handle, "b", 2, { change: at });
  writeFileSync(join(folder(w), saved(w)[1] as string), JSON.stringify({ ...fileOf(w, 1), tries: 1, lastTry: at, error: "refused", state: "refused" }));
  assert.deepEqual(await s.answer(q.handle, "In March", 3, { change: at }), { ok: true, saved: clickId(3) });
  assert.deepEqual(saved(w).map((n) => n.slice(-19, -5)), [clickId(1), clickId(3)]);
  t.down = false;
  s.run();
  await s.src.outgoing.retry(clickId(1));
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [clickId(1), clickId(3)]);
  assert.equal(closingOf(w.worker, q.code).text, "In March");
});

test("a click that goes out while it is being taken back: the reply says it was sent", async () => {
  const w = world();
  const q = ask(w, "When?");
  const s = sources(w);
  await s.answer(q.handle, "a", 1);
  const click = fileOf(w);
  const lock = join(w.root, ".braid", "outgoing-edit.lock");
  writeFileSync(lock, "the other board");
  const taken = s.src.outgoing.takeBack(clickId(1)).then(() => "taken back", (e: Error) => e.message);
  await Board.answerAction(() => new Map(), w.root, sender().t3)(click.body, undefined, undefined, click);
  rmSync(join(folder(w), saved(w)[0] as string));
  rmSync(lock);
  assert.match(await taken, /^It was already sent, so it can't be taken back/);
});

test("a click another board took back isn't taken for one that is out", async () => {
  const w = world();
  const q = ask(w, "When?");
  let snap: any;
  const [a, b] = [sources(w), sources(w, { good: () => snap })];
  snap = Object.assign(await Feed.readSnapshot(b.src, true), { began: Date.now() });
  await a.answer(q.handle, "a", 1);
  const open = (): string[] => b.src.outgoing.over(snap).board.questions.map((x: any) => x.code);
  assert.deepEqual(open(), [], "the other board shows it as answered");
  await a.src.action("outgoing-take-back")({ id: clickId(1) });
  b.src.outgoing.over(snap);
  await until("the question is open again on the other board", () => open().includes(q.code));
  await a.answer(q.handle, "a", 2);
  assert.deepEqual(open(), []);
  await a.src.action("outgoing-take-back")({ id: clickId(2) });
  b.run();
  await b.answer(q.handle, "b", 3);
  await b.empty();
  await b.stop();
  assert.deepEqual(onOrigin(w), [clickId(3)]);
});

test("somebody answered on origin before this computer, offline, answers: both are kept and the newest counts", async () => {
  const w = world();
  const q = ask(w, "When?");
  git(w.worker, "fetch", "-q", "origin", "+refs/heads/braid-records:refs/remotes/origin/braid-records");
  const online = offline(w);
  await Board.answerAction(() => new Map(), w.worker, sender().t3)({ handle: q.handle, text: "b" });
  await Board.pageWakes();
  const s = sources(w);
  await s.answer(q.handle, "a", 1);
  s.run();
  await until("the click is on this computer's record", () => s.row(1)?.error != null && s.row(1).steps.recorded);
  online();
  await s.empty();
  await s.stop();
  assert.deepEqual(onOrigin(w), [clickId(1)]);
  assert.deepEqual(endingsOf(w.worker, q.code).map((e) => e.text), ["B. Later", "A. Now"]);
  assert.equal(closingOf(w.worker, q.code).text, "A. Now");
});

test("two boards on one project: each click is recorded and told once", async () => {
  const w = world();
  const qs = [1, 2, 3].map((n) => ask(w, `Number ${n}?`));
  const t = sender();
  const [a, b] = [sources(w, { t3: t.t3 }), sources(w, { t3: t.t3 })];
  a.run();
  b.run();
  await a.answer(qs[0]?.handle as string, "a", 1);
  await b.answer(qs[1]?.handle as string, "a", 2);
  await a.answer(qs[2]?.handle as string, "a", 3);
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
  await s.answer(q.handle, "a", 1);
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
  await s.answer(q.handle, "a", 1);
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
  await s.answer(a.handle, "a", 1);
  await until("the send failed", () => s.row(1)?.error != null);
  assert.deepEqual([s.row(1).steps, s.row(1).back], [{ recorded: true, pushed: true, told: false }, false]);
  assert.match(s.row(1).error, /isn't told yet/);
  await s.answer(b.handle, "a", 2);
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
  const acted: any[] = [];
  const snap = await Feed.readSnapshot(s.src, true);
  assert.equal(snap.ok, true, String(snap.error));
  // No write gets anywhere: the board shows the click by itself.
  writeFileSync(join(w.root, ".braid", "requests.lock"), "another braid command");
  const board = await served({ ...s.src, notify: (b: any) => pushed.push(b), act: (g: any) => acted.push(g) });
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
    // A read while neither is recorded: no push of the question, and no agent is woken, reminded or paused for an answer the record lacks.
    const reads = acted.length;
    writeFileSync(join(w.root, "braids", "0002-story", "note.md"), "x");
    await until("the board read again", () => acted.length > reads);
    assert.deepEqual([open(pushed.at(-1)), open(acted.at(-1).board)], [[], [q.code, z.code].sort()]);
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
  await s.answer(a.handle, "a", 1);
  await s.answer(b.handle, "a", 2);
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
