import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// The Questions panel's model (0082/E): one ranked list of the open requests that reach the user, and Decided.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const model: any = await load("../dist/board/model.js");
const list: any = await load("../dist/board/question-list.js");
const signals: any = await load("../dist/board/signals.js");
const plans: any = await load("../dist/board/plans.js");
const combined: any = await load("../dist/board/combined.js");
const { newRecord }: any = await load("../dist/braids/requests.js");

const NOW = new Date("2026-11-27T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
let n = 0;
const req = (id: string, kind: string, minutes: number, extra: object = {}): any => newRecord({ id, kind, text: `a ${kind} on ${id}`, at: ago(minutes), thread: null, code: `q-t${String((n += 1)).padStart(3, "0")}`, ...extra });
const ended = (r: any, by: string, text: string, minutes: number, reason?: string): any => ({ ...r, state: "answered", events: [...r.events, { event: "answered", at: ago(minutes), by, text, ...(reason === undefined ? {} : { reason }) }] });

const item = (id: string, title: string, status: string, dependencies: string[] = []) => ({ id, title, status, labels: [], dependencies, order: null, delivery: null, body: "" });
const braid = (number: string, status: string, strands: [string, string, string[]?][] = []): any => ({
  logs: [],
  hasReport: false,
  number,
  folder: `braids/${number}-a`,
  brief: item(number, `Braid ${number}`, status),
  strands: strands.map(([letter, state, deps]) => ({ letter, folder: `braids/${number}-a/${letter}`, logs: [], hasReport: false, brief: item(`${number}/${letter}`, `Strand ${letter}`, state, deps ?? []) })),
});
const BRAIDS = [
  // 0001: B and C wait for A; D stands alone.
  braid("0001", "In Progress", [["A", "In Progress"], ["B", "To Do", ["0001/A"]], ["C", "To Do", ["0001/A"]], ["D", "In Progress"]]),
  // 0002: E and F wait for D; so D blocks three, A (below) two.
  braid("0002", "In Progress", [["A", "In Progress"], ["B", "To Do", ["0002/A"]], ["D", "In Progress"], ["E", "To Do", ["0002/D"]], ["F", "To Do", ["0002/D"]], ["G", "In Progress"]]),
  braid("0003", "In Progress"),
  braid("0004", "Done", [["A", "Done"]]),
  braid("0005", "In Progress", [["A", "Done"], ["B", "In Progress"], ["C", "In Progress"]]),
];
const PLAN = plans.planOf("shop", "pm/shop", "---\nprogramme: shop\ntitle: Shop\ngoal: g\nstate: running\nrows:\n  - P1 | 0003 | Three | running\n---\n");

const gh: any = { status: { state: "ok" }, prs: new Map([["0003", { number: 7, url: "https://example.test/7", state: "open", checks: "passing", base: "main", branch: "b", head: "a".repeat(40) }]]) };
const t3: any = { status: { state: "ok" }, threads: new Map(), states: new Map([["pm", "idle"]]), links: new Map() };

function board(open: any[], more: { closed?: any[]; waits?: any[] } = {}): any {
  const mine = open.filter((r) => !r.id.startsWith("pm/"));
  const sig = {
    now: NOW,
    requests: new Map(mine.filter((r) => r.by !== "pm").map((r) => [r.id, r])),
    asks: new Map(mine.filter((r) => r.by === "pm").map((r) => [r.id, r])),
    programmes: open.filter((r) => r.id.startsWith("pm/")),
    plans: [PLAN],
    closed: more.closed ?? [],
    waits: more.waits ?? [],
    alarm: signals.brokeClock({}, NOW).alarm,
  };
  return model.toBoard("agento", BRAIDS, gh, t3, sig);
}

test("every rank, in order; the newest first inside a rank; more blocked first among several", () => {
  const b = board([
    req("0001/D", "question", 5),
    req("0002/G", "question", 40),
    req("0001/A", "decision", 50),
    req("0002/D", "decision", 2),
    req("0002/A", "question", 90),
    req("pm/shop", "decision", 10, { by: "pm" }),
    req("0001", "plan", 30),
    req("0005/B", "question", 25, { to: "pm", pm: "pm" }),
    req("0004/A", "question", 600),
    req("0005/C", "look", 700),
  ]);
  assert.deepEqual(
    b.questions.map((q: any) => [q.rank, q.id]),
    [
      ["escalated", "0005/B"],
      ["stops", "pm/shop"],
      ["stops", "0001"],
      ["several", "0002/D"],
      ["several", "0001/A"],
      ["several", "0002/A"],
      ["one", "0001/D"],
      ["one", "0002/G"],
      ["none", "0004/A"],
      ["look", "0005/C"],
    ],
  );
  const [escalated, programme] = b.questions;
  assert.match(escalated.escalated, /^The PM hasn't answered for 25 min/);
  assert.deepEqual([programme.programme, programme.who, programme.blocks], ["shop", "PM of shop", []]);
  const { ranked, looks } = list.splitQuestions(b.questions);
  assert.deepEqual([ranked.length, looks.map((q: any) => q.id)], [9, ["0005/C"]], "the rail counts the ranked ones: looks are folded");
});

test("a request the PM is still handling, and a wait, aren't listed; the PM's own is", () => {
  const b = board([req("0001/D", "question", 3, { to: "pm", pm: "pm" }), req("0003", "action", 4, { by: "pm", thread: "pm" })], { waits: [req("0002/A", "question", 9, { to: "0001" })] });
  assert.deepEqual(b.questions.map((q: any) => [q.id, q.act, q.who]), [["0003", "do", "PM of shop, for 0003 Braid 0003"]]);
});

test("a question that is the last thing open in its braid stops it", () => {
  const b = board([req("0003", "question", 5)]);
  assert.equal(b.questions[0].rank, "stops");
});

test("a PR waiting for the user's merge is ranked, with its PR link and Merge; context and options come along", () => {
  const b = board([
    req("0003", "review", 50, { pr: 7, head: "a".repeat(40), thread: "coordinator" }),
    req("0002/G", "question", 5, { context: "Why", options: ["Yes", "No"] }),
  ]);
  const [review, question] = b.questions;
  assert.deepEqual([review.text, review.act, review.pr, review.merge.pr, review.merge.reason], ["Merge PR #7: Braid 0003", "merge", { number: 7, url: "https://example.test/7" }, 7, null]);
  assert.deepEqual([question.context, question.options, question.who, question.blocks], ["Why", ["Yes", "No"], "coordinator of 0002 Braid 0002", ["0002/G"]]);
});

test("a strand's own request is listed under a braid whose card shows another; a Done strand's too", () => {
  const b = board([req("0005", "question", 5), req("0005/B", "question", 15), req("0005/A", "question", 20), req("0005/B", "action", 4, { by: "pm", thread: "pm" })]);
  assert.deepEqual(b.questions.map((q: any) => q.id).sort(), ["0005", "0005/A", "0005/B", "0005/B"]);
  const card = b.braids.find((c: any) => c.id === "0005");
  assert.deepEqual(model.doneAsks(card).map((s: any) => s.id), ["0005/A"], "the Done strand's line shows on the compact card with Details off");
  assert.deepEqual(model.doneAsks(b.braids.find((c: any) => c.id === "0001")), []);
});

test("Decided lists the answered requests of braids and programmes, newest first, with who and why; waits are left out", () => {
  const b = board([], {
    closed: [
      ended(req("0001/D", "question", 100), "user", "half-up", 90),
      ended(req("pm/shop", "decision", 80, { by: "pm" }), "user", "A. export first", 40),
      ended(req("0003", "question", 70), "pm", "no", 60, "the goal says so"),
      ended(req("0002/A", "question", 50, { to: "0001" }), "coordinator", "yes", 5),
      ended(req("0002/A", "question", 50, { to: "0001" }), "user", "yes", 4),
      { ...req("0001/A", "question", 30), state: "withdrawn" },
    ],
  });
  assert.deepEqual(
    b.decided.map((d: any) => [d.id, d.by, d.answer, d.reason, d.programme, d.who]),
    [
      ["pm/shop", "user", "A. export first", null, "shop", "PM of shop"],
      ["0003", "pm", "no", "the goal says so", null, "coordinator of 0003 Braid 0003"],
      ["0001/D", "user", "half-up", null, null, "coordinator of 0001 Braid 0001"],
    ],
  );
});

test("the combined board ranks the questions of every project together and tags each with its project", () => {
  const one = board([req("0002/G", "question", 5)], { closed: [ended(req("0001/D", "question", 100), "user", "a", 90)] });
  const two = board([req("0003", "question", 4)], { closed: [ended(req("0001/D", "question", 100), "user", "b", 10)] });
  const held = (name: string, b: any) => ({ name, repo: name, board: b, readAt: NOW.getTime(), failure: null, problems: [] });
  const all = combined.combine([held("x", one), held("y", two)], false);
  assert.deepEqual(all.questions.map((q: any) => [q.project, q.rank]), [["y", "stops"], ["x", "one"]]);
  assert.deepEqual(all.decided.map((d: any) => d.answer), ["b", "a"]);
});

test("after an answer the next question opens", () => {
  assert.equal(list.nextAfter(["a", "b", "c"], "b"), "c");
  assert.equal(list.nextAfter(["a", "b"], "b"), "a");
  assert.equal(list.nextAfter(["a"], "a"), null);
});

// Grouping and filtering of the panel (0166/A): a fixed list, every grouping, the pinned ones first.
const q = (handle: string, project: string, extra: Record<string, unknown> = {}): any => ({
  handle,
  project,
  act: "decide",
  who: "coordinator of 0004 Billing",
  asker: "coordinator",
  text: `question ${handle}`,
  escalated: null,
  t3: false,
  rank: "one",
  blocks: ["0004/B"],
  since: ago(30),
  age: "30m",
  owner: { programme: null, braid: "0004", title: "Billing" },
  ...extra,
});
const LIST: any[] = [
  q("a-plain", "demo", { owner: { programme: "wp", braid: "0004", title: "Billing" }, since: ago(35), age: "35m" }),
  q("b-newer", "demo", { owner: { programme: "wp", braid: "0003", title: "Export" }, act: "merge", since: ago(5), age: "5m", rank: "none", blocks: [] }),
  q("c-pm", "demo", { owner: { programme: "wp", braid: null, title: "Working" }, who: "PM of wp", asker: "pm", rank: "stops", blocks: [], since: ago(12), age: "12m" }),
  q("d-braid", "demo", { owner: { programme: null, braid: "0007", title: "Import" }, act: "do", since: ago(20), age: "20m" }),
  q("e-escalated", "demo", { escalated: "the PM did not answer", rank: "escalated", since: ago(190), age: "3h" }),
  q("f-t3", "api", { t3: true, rank: "t3", act: "do", owner: { programme: "wp", braid: "0005", title: "Search" }, since: ago(26), age: "26m" }),
  q("g-fyi", "api", { act: "FYI", rank: "look", blocks: [], owner: { programme: null, braid: "0001", title: "Limits" }, since: ago(300), age: "5h" }),
];
const handles = (xs: any[]) => xs.map((x) => x.handle);

test("every grouping takes the escalated and T3 requests out first, most urgent first", () => {
  for (const by of ["owner", "kind", "none"]) {
    const g = list.groupQuestions(LIST, by);
    assert.deepEqual(handles(g.pinned), ["e-escalated", "f-t3"], by);
    assert.ok(!g.groups.some((x: any) => handles(x.items).some((h: string) => h === "e-escalated" || h === "f-t3")), `${by}: no pinned request in a group`);
  }
  // Urgency has no separate box: escalated and T3 are its first two groups.
  const urgency = list.groupQuestions(LIST, "urgency");
  assert.deepEqual(urgency.pinned, []);
  assert.deepEqual(urgency.groups.map((g: any) => g.key), ["rank:escalated", "rank:t3", "rank:stops", "rank:one", "rank:none", "rank:look"]);
});

test("group by owner: project, then programmes before braids, each with its count and oldest age, newest first inside", () => {
  const g = list.groupQuestions(LIST, "owner");
  assert.deepEqual(g.groups.map((x: any) => [x.key, x.items.length, x.oldest]), [["demo", 4, "35m"], ["api", 1, "5h"]].sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
  const demo = g.groups.find((x: any) => x.key === "demo");
  assert.deepEqual(demo.children.map((c: any) => [c.key, c.label, handles(c.items), c.oldest]), [
    ["demo/p:wp", "programme wp", ["b-newer", "c-pm", "a-plain"], "35m"],
    ["demo/b:0007", "braid 0007 Import", ["d-braid"], "20m"],
  ]);
});

test("group by kind reads decide, do, merge, FYI in that order; none is one list, newest first", () => {
  assert.deepEqual(list.groupQuestions(LIST, "kind").groups.map((x: any) => [x.label, handles(x.items)]), [
    ["decide", ["c-pm", "a-plain"]],
    ["do", ["d-braid"]],
    ["merge", ["b-newer"]],
    ["FYI", ["g-fyi"]],
  ]);
  assert.deepEqual(handles(list.groupQuestions(LIST, "none").groups[0].items), ["b-newer", "c-pm", "d-braid", "a-plain", "g-fyi"]);
});

test("the filters (project, programme, braid, kind, who asked) and the search each narrow the list, and combine", () => {
  const f = (extra: object) => handles(list.filterQuestions(LIST, { ...list.NO_FILTER, ...extra }));
  assert.equal(f({}).length, 7);
  assert.deepEqual(f({ projects: ["api"] }), ["f-t3", "g-fyi"]);
  assert.deepEqual(f({ programmes: ["demo/wp"] }), ["a-plain", "b-newer", "c-pm"]);
  assert.deepEqual(f({ braids: ["demo/0004"] }), ["a-plain", "e-escalated"]);
  assert.deepEqual(f({ kinds: ["do", "FYI"] }), ["d-braid", "f-t3", "g-fyi"]);
  assert.deepEqual(f({ askers: ["pm"] }), ["c-pm"]);
  assert.deepEqual(f({ search: "BILLING" }), ["a-plain", "b-newer", "d-braid", "e-escalated", "f-t3", "g-fyi"]);
  assert.deepEqual(f({ search: "wp" }), ["c-pm"]);
  assert.deepEqual(f({ search: "question b-" }), ["b-newer"]);
  // Together: every filter that is set must accept.
  assert.deepEqual(f({ programmes: ["demo/wp"], kinds: ["decide"], askers: ["coordinator"] }), ["a-plain"]);
  assert.deepEqual(f({ projects: ["api"], programmes: ["demo/wp"] }), []);
});

test("questionsOf gives each request its owner: the programme, the braid's number and the title of the one it names", () => {
  const b = board([
    req("0003", "question", 5),
    req("0005/B", "question", 6),
    req("0001/D", "question", 7),
    req("pm/shop", "decision", 8, { by: "pm" }),
  ]);
  const owner = (id: string) => b.questions.find((q: any) => q.id === id).owner;
  // A braid in a programme: that programme, its number, its title.
  assert.deepEqual(owner("0003"), { programme: "shop", braid: "0003", title: "Braid 0003" });
  // A strand's request: the braid's title, not the strand's.
  assert.deepEqual(owner("0005/B"), { programme: null, braid: "0005", title: "Braid 0005" });
  // A braid no programme lists.
  assert.deepEqual(owner("0001/D"), { programme: null, braid: "0001", title: "Braid 0001" });
  // A programme's own request: no braid, the programme's title.
  assert.deepEqual(owner("pm/shop"), { programme: "shop", braid: null, title: "Shop" });
  assert.equal(list.programmeKey({ project: "agento", owner: owner("0003") }), "agento/shop");
  assert.equal(list.braidKey({ project: "agento", owner: owner("pm/shop") }), null);
  // Who asked is a field set where the request is read (leftover 0v6n), never read from the `who` text.
  assert.deepEqual(b.questions.map((x: any) => [x.id, x.asker]).sort(), [["0001/D", "coordinator"], ["0003", "coordinator"], ["0005/B", "coordinator"], ["pm/shop", "pm"]]);
});

test("the count chip reads kinds in KIND_ORDER, leaves out kinds with none, and its parts add up (0166/B)", () => {
  const { countByKind, chipText } = list;
  const acts = ["do", "decide", "FYI", "decide", "decide", "merge"];
  assert.deepEqual(countByKind(acts), [{ act: "decide", count: 3 }, { act: "do", count: 1 }, { act: "merge", count: 1 }, { act: "FYI", count: 1 }]);
  assert.equal(chipText(["decide", "decide", "do"]), "❓ 3 · 2 decide · 1 do");
  assert.equal(chipText(["FYI"]), "❓ 1 · 1 FYI");
  assert.equal(chipText(["do", "weird", undefined]), "❓ 2 · 1 do · 1 weird", "an unknown act counts after the known ones; a missing one isn't counted");
  assert.equal(chipText([]), "", "no request, no chip");
});

test("a count chip equals the filtered panel for its programme or braid: FYIs and a finished programme's requests included (0166/B)", () => {
  const board = [
    ...LIST,
    q("h-fyi", "demo", { act: "FYI", rank: "look", blocks: [], owner: { programme: "wp", braid: "0006", title: "Notes" }, since: ago(40), age: "40m" }),
    q("i-finished", "demo", { act: "decide", owner: { programme: "old", braid: null, title: "Old" }, who: "PM of old", since: ago(60), age: "1h" }),
  ];
  const chip = (owner: object) => list.chipText(list.ownerQuestions(board, owner).map((x: any) => x.act));
  const panel = (extra: object) => list.filterQuestions(board, { ...list.NO_FILTER, ...extra });
  const wp = panel({ programmes: ["demo/wp"] });
  assert.deepEqual(handles(list.ownerQuestions(board, { programme: "demo/wp" })), handles(wp), "the same requests as the ?qprogramme= filter");
  assert.deepEqual(handles(wp).sort(), ["a-plain", "b-newer", "c-pm", "h-fyi"]);
  assert.equal(chip({ programme: "demo/wp" }), "❓ 4 · 2 decide · 1 merge · 1 FYI", "the braid FYI counts");
  assert.equal(chip({ programme: "demo/old" }), "❓ 1 · 1 decide", "a programme the board no longer lists as working still counts");
  assert.equal(chip({ programme: "demo/none" }), "");
  assert.equal(chip({ braid: "demo/0006" }), "❓ 1 · 1 FYI");
  assert.deepEqual(handles(list.ownerQuestions(board, { braid: "demo/0004" })), handles(panel({ braids: ["demo/0004"] })));
});

test("a row's code is its owner: the strand, the braid, or PM for a programme's own request (0166/E)", () => {
  assert.equal(list.ownerCode({ id: "0004/B", programme: null }), "0004/B");
  assert.equal(list.ownerCode({ id: "0006", programme: null }), "0006");
  assert.equal(list.ownerCode({ id: "pm/working-product", programme: "working-product" }), "PM");
  const filtered = list.filterQuestions([q("a", "demo"), q("b", "demo", { act: "FYI", rank: "look" }), q("c", "api")], { ...list.NO_FILTER, projects: ["demo"] });
  assert.equal(filtered.length, 2, "the count the header and the 'x of N' line share includes FYIs and follows the filter");
});

test("every count of the panel's requests is the one shownCount: the panel's header, line and rail follow its filter, the header's chip and the phone tab don't (0166/E, 0205/D)", async () => {
  const { readFile } = await import("node:fs/promises");
  const all = [q("a", "demo"), q("b", "demo", { act: "FYI", rank: "look" }), q("c", "api"), q("d", "demo", { owner: { programme: null, braid: "0007", title: "Import" } })];
  const f = { ...list.NO_FILTER, projects: ["demo"] };
  assert.equal(list.shownCount(all, list.NO_FILTER), 4, "FYIs count, unfiltered");
  assert.equal(list.shownCount(all, f), 3, "the filter applies");
  assert.equal(list.shownCount(all, f), list.filterQuestions(all, f).length, "and equals the 'x of N' line's x");
  assert.deepEqual(list.idleBraids(all, { ...f, braids: ["demo/0004", "demo/0011"] }), ["demo/0011"]);
  // This scan guards the spelling of the call sites: a reformat may need the patterns below updated.
  const app = await readFile(new URL("../web/src/App.tsx", import.meta.url), "utf8");
  const panel = await readFile(new URL("../web/src/Questions.tsx", import.meta.url), "utf8");
  assert.match(app, /function PhoneSwitch\([\s\S]*?const waiting = shownCount<TaggedQuestion \| TaggedRow>\(\[\.\.\.questions, \.\.\.rows\], NO_FILTER\);[\s\S]*?tab\("requests", "Requests", waiting\)/, "the phone tab shows the unfiltered shownCount");
  assert.match(app, /function ForYouChip\(\) \{\s*const count = shownCount\(useForYou\(\), NO_FILTER\);/, "the header's chip shows the unfiltered shownCount");
  assert.doesNotMatch(app, /tab\("requests", "Requests", [^)]*length/, "not the length of a list");
  assert.match(panel, /const count = shownCount<Item>\(\[\.\.\.questions, \.\.\.rows\], f\)/, "the panel's own heading and rail read shownCount with its filter");
  assert.doesNotMatch(panel, /\{shown\.length\}|open_\.length/, "no other count in the panel");
});
