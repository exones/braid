import "./support/git-pin.ts";
// 0204/H: a Hold that is out before a read has it is in `landed`, and no longer once a later click ended it. The outgoing list with the
// moves' own `passes`, over kinds that write nothing.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { git, load, scratch } from "./support/done-fixtures.ts";
import { read } from "./support/launch-clicks.ts";
import { clickId, until } from "./support/outgoing.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { outgoing }: any = await load("../../dist/board/outgoing.js");
const { passes }: any = await load("../../dist/board/move-clicks.js");
const { cardMarks, cardOf }: any = await load("../../dist/board/move-words.js");
const { settle }: any = await load("../../dist/board/sends.js");

const running: any[] = [];
after(() => Promise.all(running.map((list) => list.stop(100))));

function rig(): { list: any; landed: () => string[]; marks: () => string[]; send: (action: string, body: object) => Promise<void> } {
  const root = mkdtempSync(join(scratch, "landed-root-"));
  git(root, "init", "-q");
  const several = { thing: cardOf, fetch: () => Promise.resolve({ state: "present" }), plan: () => false, heardFirst: false, card: cardOf };
  const kind = (name: string): object => ({ checked: (b: object) => b, label: () => name, key: () => "line:*", name: () => name, several: name === "hold" ? { ...several, passes } : several, record: () => Promise.resolve(null), tell: () => Promise.resolve(null), apply: () => null, recorded: () => false });
  const list = outgoing(root, Object.fromEntries(["hold", "go", "queue", "backlog"].map((n) => [n, kind(n)])), { waits: [100], log: () => {} });
  running.push(list);
  // A read that began before every click: it has none of them.
  const old = { ...read(), began: 0 };
  list.start({ changed: () => {}, refresh: () => {}, good: () => read() });
  let n = 0;
  return {
    list,
    landed: () => list.landed(old).map((c: any) => c.id),
    marks: () => [...cardMarks([], [], () => true, (e: string) => e, Date.now(), list.landed(old).map((c: any) => ({ ...c, project: "demo" }))).keys()],
    send: async (action, body) => {
      await list.save(action, body, clickId(++n));
      await until(`${action} is out`, () => list.rows(undefined).length === 0);
    },
  };
}

const braid = { braid: "0012", line: "ios" };
const programme = { programme: "ios", line: "ios" };
const all = { all: true };

for (const [name, held, action, body] of [
  ["Go of the braid", braid, "go", braid],
  ["Only this braid", braid, "go", { ...braid, only: true }],
  ["Queue that lifts the braid's hold", braid, "queue", { id: "0012", line: "ios", release: true }],
  ["To backlog that lifts the braid's hold", braid, "backlog", { id: "0012", line: "ios", release: true }],
  ["Go of the programme", programme, "go", programme],
  ["Go of the programme with a first braid", programme, "go", { ...programme, first: "0012" }],
  ["Go all", all, "go", all],
] as const) {
  test(`a Hold that is out is gone from landed once ${name} is out, and a Hold pressed again shows`, async () => {
    const r = rig();
    await r.send("hold", held);
    assert.deepEqual(r.landed(), [clickId(1)]);
    await r.send(action, body);
    assert.deepEqual(r.landed(), []);
    assert.deepEqual(r.marks(), []);
    await r.send("hold", held);
    assert.deepEqual(r.landed(), [clickId(3)]);
    assert.equal(r.marks().length, 1);
  });
}

for (const [name, held, action, body] of [
  ["a braid's Hold after its programme's Go", braid, "go", programme],
  ["a braid's Hold after Go all", braid, "go", all],
  ["a programme's Hold after Go all", programme, "go", all],
  ["a programme's Hold after Only one of its braids", programme, "go", { ...braid, only: true }],
  ["Hold all after a programme's Go", all, "go", programme],
  ["a braid's Hold after a Queue that lifts no hold", braid, "queue", { id: "0012", line: "ios" }],
] as const) {
  test(`${name} stays in landed`, async () => {
    const r = rig();
    await r.send("hold", held);
    await r.send(action, body);
    assert.deepEqual(r.landed(), [clickId(1)]);
  });
}

test("the page's own Hold doesn't come back on the card once a read had it in landed", () => {
  const at = Date.now();
  const hold = { project: "demo", handle: "card 0012", id: clickId(1), press: "hold", action: "hold", body: { braid: "0012" }, label: "Hold 0012", phase: "sent", started: at, saved: at };
  const sent = (sends: any[]): string[] => [...cardMarks([], sends, () => true, (e: string) => e).keys()];
  assert.deepEqual(sent([hold]), ["demo/0012"]);
  // A read that began before the save: it has the Hold in `landed`. Later ones don't, as after a Release from anywhere.
  const kept = settle([hold], new Set(), at + 1, new Set(), new Map(), at - 1, new Set([clickId(1)]));
  assert.equal(kept.length, 1, "the list still has it");
  assert.deepEqual(sent(settle(kept, new Set(), at + 2, new Set(), new Map(), at - 1)), []);
});
