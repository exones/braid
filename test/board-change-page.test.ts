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
const Private: any = await load("../../dist/braids/private-text.js");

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
  // The board's own refusal of a changed answer (0093/B): the text names this machine's user.
  Private.namesForTest(["robinvale"]);
  const t = setup();
  await t.answer("A");
  const act = Board.answerAction(() => new Map(), t.w.root, T3, undefined, undefined, { thread: async () => null });
  const message: string = await act({ handle: t.handle, text: "ask robinvale", change: Rec.closing(t.record()).at }).then(() => "recorded", (e: Error) => e.message);
  Private.namesForTest(undefined);
  const { note } = sends.refusal(message);
  const typed = kept({ send: "ask robinvale", label: "ask robinvale" });
  const after = Change.refusedUnsent(typed, note, null, "2026-12-01T10:00:00.000Z", new Date("2026-12-01T10:05:00.000Z"));
  assert.equal(after.send, typed.send);
  assert.match(after.refused, /^your answer would be published on braid-requests and name this machine's user or host name \(robinvale\)/);
  assert.deepEqual(sends.parseUnsent(JSON.stringify([after])), [after], "after a reload");
  // A newer answer is named instead.
  const newer: any = { closed: { at: "2026-12-01T10:04:00.000Z", by: "pm", event: "answered", text: "A. Half-up", reason: null }, outcome: null };
  assert.match(Change.refusedUnsent(typed, note, newer, "2026-12-01T10:00:00.000Z", new Date("2026-12-01T10:05:00.000Z")).refused, /^the PM answered again at .*A\. Half-up.*was not recorded\.$/);
});

test("two tabs keep each other's text: each write starts from what is stored", () => {
  const held = new Map<string, string>();
  const storage = { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v) };
  const [a, b] = [sends.unsentStore(() => storage), sends.unsentStore(() => storage)];
  const other = kept({ handle: "amber-lynx-4qpm", send: "in the other tab" });
  a.change((now: any) => sends.keepUnsent(now, kept()));
  b.change((now: any) => sends.keepUnsent(now, other));
  assert.deepEqual(sends.unsentStore(() => storage).list().map((u: any) => u.send), [kept().send, "in the other tab"]);
  a.change((now: any) => sends.dropUnsent(now, KEY));
  assert.deepEqual(sends.unsentStore(() => storage).list().map((u: any) => u.send), ["in the other tab"]);
  // A storage that can't be written: the tab keeps its own.
  const full = sends.unsentStore(() => ({ getItem: () => null, setItem: () => { throw new Error("full"); } }));
  full.change((now: any) => sends.keepUnsent(now, kept()));
  full.change((now: any) => sends.keepUnsent(now, other));
  assert.equal(full.list().length, 2);
});

test("a change that was recorded though its reply was lost isn't called refused", () => {
  const read: any = { closed: { at: "2026-12-01T10:04:00.000Z", by: "user", event: "answered", text: "B. Banker's", reason: null }, outcome: null };
  const over = "2026-12-01T10:00:00.000Z";
  const at = new Date("2026-12-01T10:05:00.000Z");
  const pressed = kept({ send: "B", label: "B · Banker's", option: true });
  assert.equal(Change.refusedUnsent(pressed, "no reply", read, over, at), null);
  // A lone letter typed in the field is recorded as that option too.
  assert.equal(Change.refusedUnsent(kept({ send: "b", label: "b" }), "no reply", read, over, at), null);
  assert.deepEqual(sends.lateOnes([kept({ send: "b" })], new Set(), [], new Map([[KEY, { by: "user", answer: "B. Banker's", outcome: null }]])), []);
  assert.match(Change.refusedUnsent(pressed, "no reply", { ...read, closed: { ...read.closed, by: "pm" } }, over, at).refused, /was not recorded/);
});

test("closing a change card keeps its text, which is no late card; a change that then fails is said at the bottom", () => {
  const draft = kept({ change: true, question: null });
  assert.deepEqual(sends.lateOnes(sends.parseUnsent(JSON.stringify([draft])), new Set(), [], new Map()), [], "after a reload");
  const failed = { project: "p", handle: "calm-otter-7k2m", press: "text", label: "Half-up", started: 0, phase: "failed", note: "the board said no", gone: 1, change: true };
  assert.deepEqual(sends.noticesOf([failed], [draft], null, new Map(), ["p"]), [failed]);
  assert.deepEqual(sends.noticesOf([failed], [draft], KEY, new Map(), ["p"]), [], "its open card says it");
  assert.deepEqual(sends.noticesOf([failed], [kept()], null, new Map(), ["p"]), [], "its late card says it");
  assert.equal(sends.goneLine(failed, { by: "user", answer: "A. Half-up", outcome: null }), "your change “Half-up” was not confirmed: the board said no");
});

test("only the recorded text goes: what was typed meanwhile, or before an acknowledgement, stays", () => {
  const list = [kept({ send: "typed while the send was on its way" })];
  assert.deepEqual(sends.afterRecorded(list, KEY, "A"), list);
  assert.deepEqual(sends.afterRecorded(list, KEY, undefined), list);
  assert.deepEqual(sends.afterRecorded(list, KEY, list[0].send), []);
});

test("the card of a programme's Close says that another answer reopens it, and the hints follow the frames", async () => {
  const facts = async (text: string): Promise<any> => {
    const r = Rec.newRecord({ id: "pm/launch", by: "pm", kind: "decision", text: "launch is finished: close it?", at: "2026-12-01T10:00:00.000Z", thread: null, code: "q-c001", options: ["Close", "Not yet"], key: "programme-close" });
    return Facts.answerFacts({ ...r, state: "answered", events: [...r.events, { event: "answered", at: "2026-12-01T10:01:00.000Z", by: "user", text }] }, reads);
  };
  assert.equal((await facts("A. Close")).reopens, true);
  assert.equal((await facts("B. Not yet")).reopens, undefined);
  assert.deepEqual([Change.keptTitle(false, false), Change.keptTitle(false, true), Change.keptTitle(true, true)], ["Your text, not sent:", "Your text, kept:", "Your answer, kept:"]);
  assert.equal(Change.fieldHint(0, false), "The new answer, in one line");
});


test("a kept text is shown by the line or by its late card, never by neither: recorded with text kept, before and after the 2 minutes", () => {
  const closed = new Map([[KEY, { by: "user", answer: "A. Half-up", outcome: null }]]);
  for (const press of ["A", "dismiss", "ack"]) {
    // Typed while the answer was on its way, or before Dismiss or Acknowledge: the text stays.
    const list = [kept({ send: "one more thing" })];
    const sent = { project: "p", handle: "calm-otter-7k2m", press, label: press, started: 0, phase: "sent", note: null, gone: null };
    for (const [now, line] of [[1_000, true], [1_000 + sends.KEPT_MS - 1, true], [1_000 + sends.KEPT_MS, false]] as const) {
      const state = sends.settle(sends.settle([sent], new Set(), 1_000), new Set(), now);
      const lines = sends.noticesOf(state, list, null, closed, ["p"]).length;
      const cards = sends.lateOnes(list, new Set(), state, closed).length;
      assert.deepEqual([lines, cards], line ? [1, 0] : [0, 1], `${press} at ${now}`);
    }
  }
  // A project that isn't shown has no card, so its line stays.
  const failed = { project: "p", handle: "calm-otter-7k2m", press: "A", label: "A", started: 0, phase: "failed", note: "no", gone: 1 };
  assert.equal(sends.noticesOf([failed], [kept()], null, new Map(), ["p"]).length, 0);
  assert.equal(sends.noticesOf([failed], [kept()], null, new Map(), ["other"]).length, 1);
});

test("a refusal marks only the text that was sent", () => {
  const typedSince = [kept({ send: "typed meanwhile" })];
  assert.deepEqual(sends.markRefused(typedSince, KEY, "Half-up, but log it", "the board said no"), typedSince);
  assert.equal(sends.markRefused([kept()], KEY, kept().send, "the board said no")[0].refused, "the board said no");
});

test("a change card's draft that the record shows as the answer goes away, also one left by a reload", () => {
  const draft = kept({ change: true, question: null, send: "B", label: "B · Banker's", option: true });
  assert.deepEqual(sends.arrivedTexts([draft], new Map([[KEY, { by: "user", answer: "B. Banker's", outcome: null }]])), [draft]);
  assert.deepEqual(sends.arrivedTexts([draft], new Map([[KEY, { by: "user", answer: "A. Half-up", outcome: null }]])), []);
  assert.deepEqual(sends.arrivedTexts([draft], new Map()), []);
});

test("after a failed write the next one rereads the store first, and keeps this tab's unwritten text", () => {
  const held = new Map<string, string>();
  let full = false;
  const storage = { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error("full"); held.set(k, v); } };
  const [a, b] = [sends.unsentStore(() => storage), sends.unsentStore(() => storage)];
  const named = (handle: string): any => kept({ handle, send: handle });
  b.change((now: any) => sends.keepUnsent(now, named("gone-later-aaaa")));
  full = true;
  a.change((now: any) => sends.keepUnsent(now, named("unwritten-bbbb")));
  full = false;
  // The other tab discards its text and types another.
  b.change((now: any) => sends.dropUnsent(now, "p/gone-later-aaaa"));
  b.change((now: any) => sends.keepUnsent(now, named("other-tab-cccc")));
  a.change((now: any) => sends.keepUnsent(now, named("mine-dddd")));
  assert.deepEqual(a.list().map((u: any) => u.send).sort(), ["mine-dddd", "other-tab-cccc", "unwritten-bbbb"]);
  assert.deepEqual(sends.unsentStore(() => storage).list().map((u: any) => u.send).sort(), ["mine-dddd", "other-tab-cccc", "unwritten-bbbb"]);
});

test("a late card stays while its field is retyped: emptied, or passing through the answer the record shows", () => {
  const closed = new Map([[KEY, { by: "user", answer: "keep", outcome: null }]]);
  for (const send of ["", "keep", "keep it, but log it"]) {
    const list = sends.keepUnsent([kept({ send: "keep it" })], kept({ send, editing: true }));
    assert.equal(sends.lateOnes(list, new Set(), [], closed).length, 1, `"${send}"`);
    assert.deepEqual(sends.arrivedTexts(list, closed), [], `"${send}"`);
  }
  // Sent, it is judged by the record again.
  assert.equal(sends.lateOnes([kept({ send: "keep" })], new Set(), [], closed).length, 0);
});

test("the box holds what was typed here, else the kept text, else a refused send's: one rule", () => {
  const refused = { project: "p", handle: "calm-otter-7k2m", press: "text", label: "refused words", started: 0, phase: "failed", note: "no", gone: null };
  assert.equal(sends.boxText(null, refused, kept({ send: "typed since" })), "typed since");
  assert.equal(sends.boxText(null, refused, kept({ send: "B", option: true })), "refused words");
  assert.equal(sends.boxText("", refused, kept()), "");
});
