// 0194/C: changing an answer from the board's page, and keeping what was typed into a question that closed. Pure rules of the page,
// Decided, and the facts before a change.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const sends: any = await load("../../dist/board/sends.js");
const Board: any = await load("../../dist/commands/board.js");
const Cmd: any = await load("../../dist/commands/requests.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Questions: any = await load("../../dist/board/questions.js");
const Change: any = await load("../../dist/board/change.js");
const Facts: any = await load("../../dist/board/answerfacts.js");
const Github: any = await load("../../dist/board/github.js");

const ASKER = "coord-thread-1111";
const T3 = () => Promise.resolve({ status: 0, stdout: "{}", stderr: "" });
const reads = { thread: async () => null, github: () => ({ status: { state: "ok" }, prs: new Map() }), braid: () => undefined, lifecycle: () => new Map() };

/** A question with two options on item 0002, with what reads it. */
function setup() {
  const w = world();
  const opts = { ...w.opts, env: {} };
  const out = Cmd.askCommand(w.root, ["--context", "Why.", "0002", "Which rounding rule?", "--option", "Half-up", "--option", "Banker's", "--thread", ASKER], opts);
  const handle: string = out.split(" ")[0];
  const code = `q-${handle.split("-").at(-1)}`;
  const record = (): any => Rec.loadRecord(w.root).requests.find((r: any) => r.code === code);
  const answer = (...args: string[]): Promise<string> => Cmd.answerOrChange(w.root, w.root, [code, ...args], opts);
  return { w, handle, record, answer };
}

const kept = (extra: object = {}): any => ({ project: "p", handle: "calm-otter-7k2m", send: "Half-up, but log it", label: "Half-up, but log it", option: false, text: "Which rule?", options: ["Half-up", "Banker's"], question: { project: "p", handle: "calm-otter-7k2m", rank: "one", inactive: null, snoozed: null }, ...extra });
const KEY = "p/calm-otter-7k2m";

test("text typed into a question that closes stays, before and during the send, also after a reload", () => {
  const list = sends.parseUnsent(JSON.stringify([kept(), { nonsense: true }]));
  assert.deepEqual(list, [kept()], "after a reload");
  assert.deepEqual(sends.parseUnsent("{oops"), []);
  // Before the send: the request left the open list.
  assert.deepEqual(sends.lateOnes(list, new Set(), [], new Map()), list);
  assert.deepEqual(sends.lateOnes(list, new Set([KEY]), [], new Map()), [], "still open: the text stays in its card");
  // During the send, and after a refusal: still kept; only a recorded send, or a record that shows this very answer, drops it.
  for (const phase of ["sending", "closed", "failed"]) {
    assert.equal(sends.lateOnes(list, new Set(), [{ project: "p", handle: "calm-otter-7k2m", phase }], new Map()).length, 1, phase);
  }
  assert.deepEqual(sends.lateOnes(list, new Set(), [{ project: "p", handle: "calm-otter-7k2m", phase: "sent" }], new Map()), []);
  assert.deepEqual(sends.lateOnes(list, new Set(), [], new Map([[KEY, { by: "user", answer: "Half-up, but log it", outcome: null }]])), []);
  assert.equal(sends.lateOnes(list, new Set(), [], new Map([[KEY, { by: "pm", answer: "Half-up, but log it", outcome: null }]])).length, 1);
  const letter = [kept({ send: "B", label: "B · Banker's", option: true })];
  assert.deepEqual(sends.lateOnes(letter, new Set(), [], new Map([[KEY, { by: "user", answer: "B. Banker's", outcome: null }]])), []);
  assert.deepEqual(sends.keepUnsent(list, kept({ send: "new" })).map((u: any) => u.send), ["new"]);
  assert.deepEqual(sends.keepUnsent(list, kept({ send: " " })), [], "an emptied field keeps nothing");
  assert.deepEqual(sends.dropUnsent(list, KEY), []);
});

test("the card of unsent text stays where its question was, only in a shown project", () => {
  const open = [{ project: "p", handle: "amber-lynx-4qpm", rank: "one" }];
  const { list, keys } = sends.withLate(open, [kept({ question: { project: "p", handle: "calm-otter-7k2m", rank: "one", inactive: { why: "held" }, snoozed: {} } })], ["p"]);
  assert.deepEqual(list.map((q: any) => [q.handle, q.inactive ?? null, q.snoozed ?? null]), [["amber-lynx-4qpm", null, null], ["calm-otter-7k2m", null, null]]);
  assert.deepEqual([...keys], [KEY]);
  assert.equal(sends.withLate(open, [kept()], ["other"]).list.length, 1);
});

test("a change based on an answer that is no longer the newest is refused, and the newest is read back", async () => {
  const s = setup();
  await s.answer("A");
  const act = Board.answerAction(() => new Map(), s.w.root, T3, undefined, undefined, reads);
  // Two pages read the same answer.
  const one = (await act({ handle: s.handle, facts: true })).facts;
  const two = (await act({ handle: s.handle, facts: true })).facts;
  await act({ handle: s.handle, text: "B", change: two.closed.at });
  await assert.rejects(act({ handle: s.handle, text: "keep the raw amount", change: one.closed.at }), /was closed again meanwhile.*B\. Banker's.*nothing changed/);
  const now = (await act({ handle: s.handle, facts: true })).facts;
  assert.equal(now.closed.text, "B. Banker's");
  assert.notEqual(now.closed.at, one.closed.at);
});

test("Decided carries the options, the answer before, and whether the agent has the new one", async () => {
  const s = setup();
  await s.answer("A");
  const decided = (): any => Questions.decidedOf([], [], { closed: [s.record()], now: new Date() })[0];
  assert.deepEqual([decided().options, decided().changed, decided().mergeWaits], [["Half-up", "Banker's"], null, false]);
  await s.answer("B", "--change");
  const d = decided();
  assert.deepEqual([d.answer, d.changed.what, d.changed.answer, d.changed.by, d.told, d.mergeWaits], ["B. Banker's", "answered", "A. Half-up", "user", null, true]);
});

test("a second change before the first was delivered still says braid can't tell what else the agent did", async () => {
  const s = setup();
  await s.answer("A");
  await Rec.markAnswerWokenAsync(s.w.root, s.record().code, new Date().toISOString(), "asker", Rec.closing(s.record()).at);
  await s.answer("B", "--change");
  const { facts } = await Cmd.boardFacts(s.w.root, s.handle, reads);
  assert.deepEqual([facts.told, facts.had], [null, true]);
  assert.ok(facts.lines.includes("braid can't tell what else the agent did, and undoes nothing"), facts.lines.join("\n"));
});

test("a full list of PRs that doesn't hold the item's says unknown, not that there is none", async () => {
  const rows = Array.from({ length: 1000 }, (_, i) => ({ number: i + 1, url: "u", state: "MERGED", headRefName: `other/${i}` }));
  const github = await Github.readPrStatesAsync(".", () => ({ status: 0, stdout: JSON.stringify(rows), stderr: "" }));
  assert.equal(github.full, true);
  const s = setup();
  await s.answer("A");
  const facts = (await Facts.answerFacts(s.record(), { ...reads, github: () => github, braid: () => undefined })) as any;
  assert.deepEqual([facts.item.pr, facts.item.done], ["unknown", "unknown"]);
  assert.ok(facts.lines.some((l: string) => l.startsWith("unknown whether 0002's PR has merged: GitHub's list")), facts.lines.join("\n"));
});

test("a refused changed or late answer stays in its box with the refusal, also after a reload", async () => {
  // A refusal the board gives, as another check of the record will (0093/B), from a fake action; read as the page reads it.
  const fake = () => Promise.reject(new Error("Answer: the text names a private detail; nothing changed"));
  const { note } = sends.refusal(await fake().catch((e: Error) => e.message));
  const typed = kept({ send: "ask Sam on the home machine", label: "ask Sam on the home machine" });
  const after = Change.refusedUnsent(typed, note, null, "2026-12-01T10:00:00.000Z", new Date("2026-12-01T10:05:00.000Z"));
  assert.deepEqual([after.send, after.refused], [typed.send, "the text names a private detail"]);
  assert.deepEqual(sends.parseUnsent(JSON.stringify([after])), [after], "after a reload");
  // A newer answer is named instead.
  const newer: any = { closed: { at: "2026-12-01T10:04:00.000Z", by: "pm", event: "answered", text: "A. Half-up", reason: null }, outcome: null };
  assert.match(Change.refusedUnsent(typed, note, newer, "2026-12-01T10:00:00.000Z", new Date("2026-12-01T10:05:00.000Z")).refused, /^the PM answered again at .*A\. Half-up.*was not recorded\.$/);
});
