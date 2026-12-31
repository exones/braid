import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The board with several open requests on one item (0084/F, 0084/C): a card shows the newest question, and none of the others is lost.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const model: any = await load("../dist/board/model.js");
const signals: any = await load("../dist/board/signals.js");
const plans: any = await load("../dist/board/plans.js");
const message: any = await load("../dist/notify/message.js");
const board: any = await load("../dist/commands/board.js");
const { newRecord, openRequest }: any = await load("../dist/braids/requests.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-several-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const NOW = new Date("2026-11-28T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const HEAD = "a".repeat(40);
let n = 0;
const req = (id: string, kind: string, minutes: number, extra: object = {}): any => newRecord({ id, kind, text: `a ${kind} ${(n += 1)}`, at: ago(minutes), thread: `coordinator-${n}`, code: `q-s${String(n).padStart(3, "0")}`, ...extra });

const item = (id: string, status: string) => ({ id, title: `Item ${id}`, status, labels: [], dependencies: [], order: null, delivery: null, body: "" });
const BRAIDS: any = [{ logs: [], hasReport: false, number: "0001", folder: "braids/0001-a", brief: item("0001", "In Progress"), strands: [] }];
const PLAN = plans.planOf("shop", "pm/shop", "---\nprogramme: shop\ntitle: Shop\ngoal: g\nstate: running\nrows:\n  - P1 | 0001 | One | running\n---\n");
const gh: any = { status: { state: "ok" }, prs: new Map([["0001", { number: 7, url: "https://example.test/7", state: "open", checks: "passing", base: "main", branch: "b", head: HEAD }]]) };
const t3: any = { status: { state: "ok" }, threads: new Map(), states: new Map([["pm", "idle"]]), links: new Map() };

/** The signals as `readSignals` makes them of these open requests; the board orders them itself. */
function signalsOf(open: any[], programme = false): any {
  const sorted = [...open].sort((a, b) => a.at.localeCompare(b.at));
  const byAsker = (pm: boolean) => new Map(sorted.filter((r) => (r.by === "pm") === pm).map((r) => [r.id, r]));
  return { now: NOW, requests: byAsker(false), asks: byAsker(true), open: sorted, programmes: [], plans: programme ? [PLAN] : [], closed: [], waits: [], alarm: signals.brokeClock({}, NOW).alarm };
}
const boardOf = (open: any[], programme = false): any => model.toBoard("shop", BRAIDS, gh, t3, signalsOf(open, programme));

test("a newer question still with the PM doesn't hide one that is yours: lane, need and push", () => {
  const mine = req("0001", "decision", 10);
  const b = boardOf([mine, req("0001", "question", 1, { to: "pm", pm: "pm" })]);
  assert.equal(b.braids[0].lane, "In Progress");
  assert.equal(b.braids[0].need.code, mine.code);
  assert.equal(b.braids[0].pm, null);
  assert.deepEqual(message.pushesOf(b).map((p: any) => p.body.includes(mine.text)), [true]);
});

test("an escalated question is shown over a younger one still with the PM", () => {
  const old = req("0001", "question", 30, { to: "pm", pm: "pm" });
  const b = boardOf([old, req("0001", "question", 1, { to: "pm", pm: "pm" })]);
  assert.equal(b.braids[0].need.code, old.code);
  assert.equal(b.braids[0].need.via, "timeout");
});

test("the Questions panel and the Requests tab list every open question; the card shows the newest", () => {
  const open = [req("0001", "question", 30), req("0001", "decision", 20), req("0001", "question", 10, { by: "pm" }), req("0001", "question", 5, { by: "pm" })];
  const b = boardOf(open);
  assert.deepEqual(b.questions.map((q: any) => q.code).sort(), open.map((r) => r.code).sort());
  assert.equal(b.braids[0].need.code, open[3].code, "the newest question, the PM's included");
  assert.equal(b.braids[0].pmAsk.code, open[3].code);
  assert.deepEqual(b.braids[0].asks.map((n: any) => n.code), [open[3], open[2], open[1], open[0]].map((r) => r.code), "newest first, the PM's and the coordinator's together");
  const detail = model.toDetail({ read: () => null }, BRAIDS[0], BRAIDS[0], gh, t3, signalsOf(open));
  assert.deepEqual(detail.requests.open.map((r: any) => r.code).sort(), open.map((r) => r.code).sort());
});

test("a forwarded question stays on the programme and pushes when a newer one is still with the PM, or is yours", () => {
  const forwarded = req("0001", "question", 15, { to: "pm", pm: "pm", forwarded: ago(10) });
  for (const newer of [req("0001", "question", 1, { to: "pm", pm: "pm" }), req("0001", "decision", 1)]) {
    const b = boardOf([forwarded, newer], true);
    assert.deepEqual(b.programmes[0].forwards.map((f: any) => f.need.code), [forwarded.code]);
    const pushed = message.pushesOf(b).filter((p: any) => p.body.includes(forwarded.text));
    assert.equal(pushed.length, 1);
    if (newer.to === undefined) {
      assert.equal(b.braids[0].need.code, newer.code);
      assert.ok(message.pushesOf(b).some((p: any) => p.body.includes(newer.text)));
    }
  }
});

test("a question after a review: it waits for you, the Merge button kept (D124)", () => {
  const review = req("0001", "review", 20, { pr: 7, head: HEAD });
  const question = req("0001", "question", 5);
  const b = boardOf([review, question]);
  assert.equal(b.braids[0].lane, "In Progress");
  assert.equal(b.braids[0].need.code, question.code);
  assert.equal(b.braids[0].merge.pr, 7);
  assert.equal(b.questions.find((q: any) => q.code === review.code).merge.pr, 7);
});

test("the merge action asks the review's thread, whatever was asked after it", async () => {
  const review = req("0001", "review", 20, { pr: 7, head: HEAD });
  const calls: string[][] = [];
  const src = { ...board.demoSources(), github: () => gh, t3: () => t3, signals: () => signalsOf([review, req("0001", "question", 5)]) };
  const run = board.mergeAction(src, scratch, (_root: string, args: string[]) => (calls.push(args), Promise.resolve({ status: 0, stdout: "", stderr: "" })));
  await run({ id: "0001", head: HEAD });
  assert.deepEqual(calls, [["thread", "send", review.thread, `Merge #7 at ${HEAD}, from the board.`]]);
});

test("the signals hold every open question of an item, not only the newest", () => {
  const git = (...args: string[]) => assert.equal(spawnSync("git", args, { cwd: scratch }).status, 0, args.join(" "));
  git("init", "-q");
  git("-c", "user.name=t", "-c", "user.email=t@example.test", "commit", "-q", "--allow-empty", "-m", "x");
  const codes = [1, 2, 3].map((i) => openRequest(scratch, { id: "0001", kind: "question", text: `q ${i}`, at: ago(10 - i), thread: null }).code);
  const sig = signals.readSignals(scratch, gh, NOW);
  assert.deepEqual(sig.open.map((r: any) => r.code), codes);
  assert.equal(sig.requests.get("0001").code, codes[2]);
});

test("a programme's own requests and the Questions panel list the newest first (D0128.1)", () => {
  const open = [req("pm/shop", "decision", 40, { by: "pm" }), req("pm/shop", "question", 5, { by: "pm" }), req("pm/shop", "question", 20, { by: "pm" })];
  const b = model.toBoard("shop", BRAIDS, gh, t3, { ...signalsOf([], true), programmes: open });
  const newestFirst = [open[1], open[2], open[0]].map((r) => r.code);
  assert.deepEqual(b.programmes[0].asks.map((n: any) => n.code), newestFirst);
  assert.deepEqual(b.questions.map((q: any) => q.code), newestFirst);
});

// An FYI blocks nothing (0149, D0149.1): it never marks a card as waiting; a question beside it still does.
test("an item whose only open request is an FYI keeps its lane and shows the FYI as the card's quiet line", () => {
  const cases: [string, any][] = [
    ["the coordinator's", req("0001", "look", 5)],
    ["the PM's own", req("0001", "look", 5, { by: "pm" })],
    ["an escalated one", req("0001", "look", 30, { to: "pm", pm: "pm" })],
  ];
  for (const [what, fyi] of cases) {
    const b = boardOf([fyi]);
    const card = b.braids[0];
    assert.equal(card.lane, "In Progress", what);
    assert.equal(card.need, null, what);
    assert.equal(card.reason, null, what);
    assert.equal(card.pm?.fyi, true, what);
    assert.ok(card.pm?.text.includes(fyi.text), what);
    assert.deepEqual(card.asks.map((n: any) => n.code), [fyi.code], `${what}: still listed among the requests`);
    assert.equal(b.braids.filter((c: any) => c.lane === "Waiting").length, 0, what);
    assert.deepEqual(b.questions.map((q: any) => q.code), [fyi.code], `${what}: still in the Questions panel`);
  }
});

test("a question beside an FYI marks the card as before, and the FYI never is the headline", () => {
  const fyi = req("0001", "look", 1);
  const question = req("0001", "question", 10);
  const b = boardOf([fyi, question]);
  assert.equal(b.braids[0].lane, "In Progress");
  assert.equal(b.braids[0].need.code, question.code, "the older question, not the newer FYI");
  assert.equal(b.braids[0].pm, null);
  const mixed = boardOf([fyi, req("0001", "question", 10, { by: "pm" })]);
  assert.equal(mixed.braids[0].lane, "In Progress");
});

test("an FYI beside a handover leaves the item To Review", () => {
  const b = boardOf([req("0001", "look", 1), req("0001", "review", 5, { pr: 7, head: HEAD })]);
  assert.equal(b.braids[0].lane, "In Progress");
  assert.equal(b.braids[0].need.kind, "review");
});

test("an FYI marks no card as needing someone (0149)", async () => {
  const list: any = await load("../dist/board/question-list.js");
  const only = boardOf([req("0001", "look", 5)]);
  assert.equal(only.braids.filter(list.needsSomeone).length, 0);
  assert.equal(boardOf([req("0001", "look", 5), req("0001", "question", 9)]).braids.filter(list.needsSomeone).length, 1);
});

test("the FYI card line says FYI, and for the PM's own FYI says so, without \"asks you\" (0149)", () => {
  const mine = req("0001", "look", 5);
  assert.equal(boardOf([mine]).braids[0].pm.text, `FYI: ${mine.text}`);
  const pm = req("0001", "look", 5, { by: "pm" });
  assert.equal(boardOf([pm]).braids[0].pm.text, `FYI from the PM: ${pm.text}`);
  const escalated = req("0001", "look", 30, { to: "pm", pm: "pm" });
  assert.ok(boardOf([escalated]).braids[0].pm.text.startsWith(`FYI: ${escalated.text}`));
});
