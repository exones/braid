// 0205/D: what the two marks of a card say (src/board/signs.ts). "Waits for you" is the panel's own questions and rows of the braid;
// "Something broke" the card's needs and coordinator, with who was told, or the row once it is the user's.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// Computed specifiers keep the compiled modules out of the typecheck.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const { cardSigns }: any = await load("../dist/board/signs.js");

const card = (extra: object = {}): any => ({ id: "0001", lane: "In Progress", need: null, strands: [], total: 0, coordinator: null, ...extra });
const q = (id: string, code: string, extra: object = {}): any => ({ id, code, kind: "question", programme: null, since: "2026-11-29T10:00:00Z", ...extra });
const review = (id: string, code: string, pr: number): any => q(id, code, { kind: "review", pr: { number: pr } });
const row = (kind: string, extra: object = {}): any => ({ kind, name: `0001 ${kind}`, code: `0001 ${kind}`, id: "0001", chip: kind, text: kind, detail: "d", owner: { braid: "0001" }, since: "2026-11-29T10:00:00Z", pr: null, ...extra });
const waits = (c: any, questions: any[], rows: any[] = []): [string, string[]] | null => {
  const sign = cardSigns(c, questions, rows).waits;
  return sign === null ? null : [sign.text, [...sign.codes]];
};

test("what waits: one merge by its number, else a count, of strands when two or more wait", () => {
  assert.equal(waits(card(), []), null);
  assert.deepEqual(waits(card(), [review("0001", "q-a", 9)]), ["Merge PR #9", ["q-a"]]);
  assert.equal(waits(card(), [], [row("alarm", { chip: "merge", pr: { number: 7 } })]), null, "a forgotten merge is no wait (0227)");
  assert.deepEqual(waits(card(), [q("0001", "q-a")]), ["Waits for you: 1 question", ["q-a"]]);
  assert.deepEqual(waits(card(), [review("0001", "q-a", 9), review("0001", "q-b", 10)]), ["Waits for you: 2 merges", ["q-a", "q-b"]]);
  assert.deepEqual(waits(card({ total: 3 }), [q("0001/A", "q-a"), q("0001/B", "q-b"), q("0001/B", "q-c")]), ["Waits for you: 2 of 3 strands", ["q-a", "q-b", "q-c"]]);
  assert.deepEqual(waits(card(), [review("0001", "q-a", 9), q("0001", "q-b")]), ["Waits for you: 1 question, 1 merge", ["q-a", "q-b"]]);
  assert.deepEqual(waits(card(), [], [row("t3")]), ["Waits for you: 1 question", ["0001 t3"]]);
});

test("what doesn't wait: an FYI, a snoozed question, a programme's own, another braid's", () => {
  assert.equal(waits(card(), [q("0001", "q-a", { kind: "look" }), q("0001", "q-b", { snoozed: { by: "question", until: "2026-12-31T00:00:00Z" } }), q("pm/p", "q-c", { programme: "p" }), q("0002", "q-d")]), null);
});

test("a Not active question doesn't wait: the card keeps its chip instead (0183/B)", () => {
  const idle = q("0001", "q-a", { inactive: "held" });
  assert.equal(waits(card(), [idle]), null);
  assert.deepEqual(waits(card(), [idle, q("0001", "q-b")]), ["Waits for you: 1 question", ["q-b"]]);
});

test("a forgotten merge's row is on the card as what broke, once, also when another need replaced the merge (0227)", () => {
  const merge = (who: string, pr: number): any => ({ id: who, need: { kind: "review", text: "Merge", age: null, who, pr, alarm: alarm({ name: `${who} merge`, title: `PR #${pr} waits`, merge: true, user: true, line: null }) } });
  const forgotten = (who: string, pr: number): any => row("alarm", { name: `${who} merge`, id: who, chip: "merge", text: `Forgotten merge: PR #${pr}`, pr: { number: pr } });
  const two = card({ total: 2, strands: [merge("0001/A", 7), merge("0001/B", 8)] });
  assert.deepEqual(broke(two, [forgotten("0001/A", 7)]), [["PR #7 waits", null, "0001/A merge", true], ["PR #8 waits", null, null, true]]);
  assert.deepEqual(broke(card({ need: stalled({ kind: "question", code: "q-a" }) }), [forgotten("0001", 7)]), [["Forgotten merge: PR #7", null, "0001 merge", true]]);
});

const alarm = (extra: object = {}): any => ({ name: "0001 stalled", title: "Stalled 25 min ago", line: "coordinator told 10:10 · to you at 10:40", left: null, user: false, merge: false, ...extra });
const stalled = (extra: object = {}): any => ({ kind: "stalled", text: "Stalled", age: "25 min", who: null, ...extra });
const broke = (c: any, rows: any[] = []): unknown[] => cardSigns(c, [], rows).broke.map((b: any) => [b.title, b.line, b.row, b.red]);

test("what broke: who was told; grey once left; the panel's row once it is the user's; a request is no alarm", () => {
  assert.deepEqual(broke(card({ need: stalled({ alarm: alarm() }) })), [["Stalled 25 min ago", "coordinator told 10:10 · to you at 10:40", null, true]]);
  assert.deepEqual(broke(card({ need: stalled({ alarm: alarm({ left: "13:05" }) }) })), [["Stalled 25 min ago", "you left it at 13:05", null, false]]);
  assert.deepEqual(broke(card({ need: stalled({ alarm: alarm({ user: true, line: null }) }) }), [row("alarm", { name: "0001 stalled" })]), [["Stalled 25 min ago", null, "0001 stalled", true]]);
  assert.deepEqual(broke(card({ need: stalled() })), [["Stalled 25 min ago", null, null, true]], "no clock: the plain words");
  assert.deepEqual(broke(card({ need: stalled({ kind: "question", code: "q-a" }) })), []);
  assert.deepEqual(broke(card({ need: stalled({ kind: "review", alarm: alarm({ merge: true }) }) })).map((b: any) => b[3]), [false], "a merge the PM still has is grey");
});

test("what broke: each strand's, the coordinator's model, and a limit's row on each of its braids", () => {
  const strands = [{ id: "0001/A", need: stalled({ who: "0001/A" }) }, { id: "0001/B", need: { kind: "checks failed", text: "Checks failed", age: null, who: "0001/B" } }];
  assert.deepEqual(cardSigns(card({ strands, total: 2 }), [], []).broke.map((b: any) => [b.title, b.who]), [["Stalled 25 min ago", "0001/A"], ["Checks failed", "0001/B"]]);
  const model = card({ coordinator: { warning: "it runs on another model", alarm: alarm({ name: "0001 model", title: "Wrong model 12 min ago" }) } });
  assert.deepEqual(cardSigns(model, [], []).broke.map((b: any) => [b.title, b.text]), [["Wrong model 12 min ago", "it runs on another model"]]);
  const limit = row("limit", { name: "limit codex", text: "Weekly limit used up", braids: ["0001", "0002"], owner: { braid: null } });
  assert.deepEqual(broke(card(), [limit]), [["Weekly limit used up", null, "limit codex", true]]);
  assert.deepEqual(broke(card({ need: { kind: "limit", text: "Weekly limit of codex", age: "50m", who: null } }), [limit]), [["Weekly limit used up", null, "limit codex", true]], "the row says it once");
  assert.deepEqual(broke(card({ id: "0003" }), [limit]), []);
});
