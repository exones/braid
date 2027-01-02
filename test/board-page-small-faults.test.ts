import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// Small faults of the board page (0190/C): the token URL, times in one format, the PM line's estimate and count, a
// question from a stale read, and the phone width of the "blocks" line. Computed specifiers keep the modules out of the typecheck.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const route: any = await load("../dist/board/route.js");
const pm: any = await load("../dist/board/pm.js");
const model: any = await load("../dist/board/model.js");
const signals: any = await load("../dist/board/signals.js");
const marks: any = await load("../dist/board/marks.js");
const list: any = await load("../dist/board/question-list.js");
const demo: any = await load("../dist/board/demo.js");
const { planOf }: any = await load("../dist/board/plans.js");
const { STATUSES }: any = await load("../dist/braids/brief.js");

const NOW = new Date("2026-11-22T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const request = (id: string, text: string, minutes: number, extra: object = {}): any => ({ id, kind: "question", text, at: ago(minutes), thread: null, to: "pm", pm: "pm-thread", eta: null, ...extra });
const gh: any = { status: { state: "ok" }, prs: new Map() };
const t3: any = { status: { state: "ok" }, threads: new Map(), states: new Map([["pm-thread", "idle"]]) };
const sig = (requests: any[]): any => ({ now: NOW, open: requests, requests: new Map(requests.map((r) => [r.id, r])), pauses: new Map(), alarm: signals.brokeClock({}, NOW).alarm });
const braid: any = {
  number: "0001",
  folder: "braids/0001-a",
  brief: { id: "0001", title: "A", status: "In Progress", labels: [], dependencies: [], body: "" },
  strands: [{ letter: "A", folder: "braids/0001-a/A", brief: { id: "0001/A", title: "S", status: "In Progress", labels: [], dependencies: [], body: "" } }],
};

test("the board's URL with a token is the board, not an item", () => {
  const token = "0a1b2c".repeat(8);
  assert.deepEqual(route.tokenOfHash(`#token=${token}`), { token });
  assert.equal(route.tokenOfHash("#/0003"), null);
  assert.deepEqual(route.parseHash(`#token=${token}`), { id: null, inbox: false, tab: "brief", project: null, programme: null });
});

test("the PM line says when the PM expects to answer, only while that time is ahead", () => {
  const ahead = new Date(NOW.getTime() + 3600_000).toISOString();
  assert.equal(pm.pmLine(request("0001", "q", 5, { eta: ahead }), NOW).eta, ahead);
  assert.equal(pm.pmLine(request("0001", "q", 5, { eta: ago(1) }), NOW).eta, undefined);
  assert.equal(pm.pmLine(request("0001", "q", 5), NOW).eta, undefined);
});

test("an estimate that has just passed reads 'just now', not '0 min ago'", () => {
  const passed = (minutes: number) => pm.viaNote("timeout", request("0001", "q", 60, { eta: ago(minutes) }), NOW);
  assert.equal(passed(0), " (the PM's estimate passed just now)");
  assert.equal(passed(3), " (the PM's estimate passed 3 min ago)");
});

test("a card with several requests to the PM says how many more, its strands' too", () => {
  const two = model.derive("In Progress", [], "0001/A", gh, t3, sig([request("0001/A", "first", 5), request("0001/A", "second", 3)]), null);
  assert.equal(two.pm.text, "The PM is handling: second");
  assert.equal(two.pm.more, 1);
  assert.equal(model.derive("In Progress", [], "0001/A", gh, t3, sig([request("0001/A", "only", 3)]), null).pm.more, undefined);
  const card = model.toCard(braid, gh, t3, sig([request("0001", "own", 5), request("0001/A", "first", 4), request("0001/A", "second", 3)]));
  assert.equal(card.pm.text, "The PM is handling: own");
  assert.equal(card.pm.more, 2);
  assert.equal(card.strands[0].pm.more, 1);
  assert.match(marks.cardMarks(card).pm, /^The PM is handling: own \+2 more · to the PM /);
});

test("a question from a project whose read failed says how old the read is", () => {
  assert.equal(list.staleReadNote({ failure: "timed out", readAt: ago(300), ageMs: 5 * 3600_000 }), "Read failed: shown as read 5 h ago, it may be closed already");
  assert.equal(list.staleReadNote({ failure: null, readAt: ago(1), ageMs: 60_000 }), null);
  assert.equal(list.staleReadNote({ failure: "timed out", readAt: null, ageMs: null }), null);
});

test("the page's cards, dialogs and Questions panel write times with the one 24-hour helper", () => {
  for (const file of ["App.tsx", "Questions.tsx"]) {
    const source = readFileSync(new URL(`../web/src/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /toLocaleTimeString|toLocaleString\(/, file);
  }
});

test("the 'blocks' list wraps on a narrow page; only its act pill stays unbroken", () => {
  const app = readFileSync(new URL("../web/src/App.tsx", import.meta.url), "utf8");
  const line = app.slice(app.indexOf("export function BlockLine("), app.indexOf("export function CodeChip("));
  assert.doesNotMatch(line, /<span className="whitespace-nowrap">/);
  assert.match(line, /<b className="whitespace-nowrap rounded-full/);
});

test("the demo's sample error names the statuses braid accepts now", () => {
  assert.match(demo.apiProblems()[0].reason, new RegExp(`status must be one of ${STATUSES.join(", ")};`));
});

test("beside a forwarded request the line counts those still with the PM", () => {
  // Forwarded by the PM of a programme that runs the braid: the card says so quietly and the user answers in the programme.
  const plans = [planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", "thread: pm-thread", "state: running", "rows:", "  - P1 | 0001 | A | running", "---", ""].join("\n"))];
  const run = (requests: any[]) => ({ ...sig(requests), plans, closed: [] });
  const forwarded = (id: string) => request(id, "for you", 6, { to: "user", forwarded: ago(1) });
  const one = model.derive("In Progress", [], "0001/A", gh, t3, run([forwarded("0001/A"), request("0001/A", "still", 3)]), null);
  assert.equal(one.pm.forwarded, true);
  assert.equal(one.pm.more, 1);
  const card = model.toCard(braid, gh, t3, run([forwarded("0001"), request("0001/A", "first", 4), request("0001/A", "second", 3)]));
  assert.equal(card.pm.forwarded, true);
  assert.equal(card.pm.more, 2);
});
