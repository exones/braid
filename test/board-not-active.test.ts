import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// 0183/B: the Questions panel lists only the questions that are active. Questions of held, queued and not started braids
// fold under Not active, out of every count and push; a request says what it is about; "stops" shows only when true.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const model: any = await load("../dist/board/model.js");
const list: any = await load("../dist/board/question-list.js");
const signals: any = await load("../dist/board/signals.js");
const plans: any = await load("../dist/board/plans.js");
const holds: any = await load("../dist/braids/holds.js");
const filter: any = await load("../dist/board/filter.js");
const widths: any = await load("../dist/board/widths.js");
const message: any = await load("../dist/notify/message.js");
const { newRecord, parseRecord }: any = await load("../dist/braids/requests.js");

const NOW = new Date("2026-12-21T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
let n = 0;
const req = (id: string, kind: string, extra: object = {}): any => newRecord({ id, kind, text: `a ${kind} on ${id}`, at: ago(10), thread: null, code: `q-n${String((n += 1)).padStart(3, "0")}`, ...extra });

const item = (id: string, title: string, status: string, dependencies: string[] = []) => ({ id, title, status, labels: [], dependencies, order: null, delivery: null, body: "" });
const braid = (number: string, status: string, strands: [string, string][] = []): any => ({
  logs: [],
  hasReport: false,
  number,
  folder: `braids/${number}-a`,
  brief: item(number, `Braid ${number}`, status),
  strands: strands.map(([letter, state]) => ({ letter, folder: `braids/${number}-a/${letter}`, logs: [], hasReport: false, brief: item(`${number}/${letter}`, `Strand ${letter}`, state) })),
});
const BRAIDS = [
  braid("0010", "In Progress", [["A", "In Progress"], ["B", "In Progress"]]), // runs (its coordinator is running)
  braid("0011", "To Do"), // not started
  braid("0012", "To Do"), // queued in run's line
  braid("0013", "In Progress"), // its own hold
  braid("0014", "In Progress", [["A", "Done"], ["B", "In Progress"]]), // one live strand left
  braid("0015", "To Do"), // in no programme: its coordinator is planning it
  braid("0016", "To Do"), // idle's only braid
  braid("0017", "In Progress"), // in the held programme
  braid("0018", "In Progress"), // paused for a usage limit
  braid("0019", "In Progress"), // paused for a usage limit and in lim's line
];
const plan = (slug: string, lines: string[]) => plans.planOf(slug, `pm/${slug}`, ["---", `programme: ${slug}`, `title: ${slug}`, "goal: g", ...lines, "---", ""].join("\n"));
const RUN = plan("run", ["state: running", "limit: 2", "rows:", "  - P1 | 0010 | Ten | running", "  - P2 | 0011 | Eleven | planned", "  - P3 | 0012 | Twelve | queued", "  - P4 | - | Later | planned", "  - P5 | 0014 | Fourteen | running", "queue:", "  - 0012"]);
const IDLE = plan("idle", ["state: running", "rows:", "  - P1 | 0016 | Sixteen | planned"]);
const HELD = plan("held", ["state: held", `hold: ${ago(30)} wait for the release`, "rows:", "  - P1 | 0017 | Seventeen | running", "  - P2 | - | Later | planned"]);
const LIM = plan("lim", ["state: running", "rows:", "  - P1 | 0019 | Nineteen | queued", "queue:", "  - 0019"]);
const HOLD = { words: "freeze", who: "user", waitsFor: null, thread: "thread-0013-abcdef", at: new Date(ago(20)) };
const OWN = new Map([
  ["0013", holds.holdRecord("0013", HOLD)],
  ["0018", { ...holds.holdRecord("0018", HOLD), reason: "limit", provider: "Claude", resumeAt: ago(-60) }],
  ["0019", { ...holds.holdRecord("0019", HOLD), reason: "limit", provider: "Claude", resumeAt: ago(-60) }],
]);

const gh: any = { status: { state: "ok" }, prs: new Map() };
const t3: any = { status: { state: "ok" }, threads: new Map(), states: new Map(), links: new Map(), coordinators: new Map([["0010", { id: "c-0010", link: null, provider: null, model: null }]]) };

function board(open: any[], programmes: any[] = [RUN, IDLE, HELD], braids: any[] = BRAIDS, t3now: any = t3): any {
  const mine = open.filter((r) => !r.id.startsWith("pm/"));
  const sig = {
    now: NOW,
    requests: new Map(mine.filter((r) => r.by !== "pm").map((r) => [r.id, r])),
    asks: new Map(mine.filter((r) => r.by === "pm").map((r) => [r.id, r])),
    open: mine,
    programmes: open.filter((r) => r.id.startsWith("pm/")),
    plans: programmes,
    // As the board reads them: the hold records with the programmes' holds, through the one reader (src/braids/holds.ts).
    pauses: holds.withHolds(programmes, OWN, NOW),
    closed: [],
    waits: [],
    alarm: signals.brokeClock({}, NOW).alarm,
  };
  return model.toBoard("agento", braids, gh, t3now, sig);
}
const only = (r: any, more: { programmes?: any[]; braids?: any[]; t3?: any } = {}): any => board([r], more.programmes, more.braids, more.t3).questions.find((q: any) => q.code === r.code) ?? assert.fail(`${r.id} not listed`);

// Decision 8, one row per case: the request, then why it is Not active (null: it stays in the list).
const CASES: [string, any, string | null][] = [
  ["its own hold", req("0013", "question"), "held"],
  ["its programme's hold", req("0017", "question"), "held"],
  ["in its programme's line", req("0012", "question", { by: "pm" }), "queued"],
  ["a coordinator's question on a queued braid", req("0012", "question"), "queued"],
  ["a PM's question about a braid never started", req("pm/run", "question", { by: "pm", about: "0011" }), "not started"],
  ["a PM's own question on a braid never started", req("0011", "decision", { by: "pm" }), "not started"],
  ["a held programme's own question (decision 18)", req("pm/held", "question", { by: "pm" }), "held"],
  // Decision 18 on purpose: a question about a row with no braid yet is the PM's own about its plan, so it goes with the programme's hold.
  ["a held programme's question about a row with no braid yet (decision 18)", req("pm/held", "question", { by: "pm", about: "P2" }), "held"],
  ["a PM's question about a row whose braid is queued", req("pm/run", "question", { by: "pm", about: "P3" }), "queued"],
  ["stays: a plan request of a queued braid", req("0012", "plan"), null],
  ["stays: --before-start on a queued braid", req("0012", "question", { beforeStart: true }), null],
  ["stays: --before-start on a held braid", req("0013", "question", { beforeStart: true }), null],
  ["stays: a held programme's plan request", req("pm/held", "plan", { by: "pm" }), null],
  ["stays: a coordinator planning a braid that never started", req("0015", "question"), null],
  ["stays: a T3 approval on a held braid", req("0013", "action", { doneWhen: "t3:thread-t3-12345678", context: "**Who:** coordinator of 0013" }), null],
  ["stays: a braid the board doesn't know", req("pm/run", "question", { by: "pm", about: "0099" }), null],
  ["stays: a row with no braid yet", req("pm/run", "question", { by: "pm", about: "P4" }), null],
  ["stays: a braid paused for a usage limit", req("0018", "question"), null],
  ["stays: a running programme's own question", req("pm/run", "question", { by: "pm" }), null],
  ["stays: a question of a running braid", req("0010/A", "question"), null],
];

test("Not active holds exactly the questions of decision 8, and says why", () => {
  for (const [name, r, why] of CASES) {
    const q = only(r);
    assert.equal(q.inactive?.why ?? null, why, name);
    if (why !== null) {
      assert.ok(q.inactive.note.length > 0, `${name}: the row says why`);
      assert.equal(q.badge, null, `${name}: no badge in Not active`);
    }
  }
  assert.match(only(CASES[0]?.[1]).inactive.note, /^Held by you since/);
  assert.equal(only(CASES[1]?.[1]).inactive.note, "Held by its programme held");
  assert.equal(only(CASES[2]?.[1]).inactive.note, "Queued: place 1 of 1 in run");
});

test("a braid paused for a usage limit stays active though it is also in its programme's line (a limit pause is no hold, decision 8)", () => {
  const programmes = [RUN, IDLE, HELD, LIM];
  const plainQueued = only(req("0019", "question"), { programmes, braids: BRAIDS });
  assert.equal(plainQueued.inactive, null, "the limit pause wins over the line");
  assert.equal(only(req("pm/lim", "question", { by: "pm", about: "0019" }), { programmes }).inactive, null, "a PM's question about it too");
});

test("a --before-start question still shows after an older braid rewrote its record (it keeps every event whole)", () => {
  // As this braid writes it: the opened event carries beforeStart and about.
  const file = { code: "q-old1", item: "0012", kind: "question", text: "Which rule first?", by: "coordinator", thread: null, to: "user", doneWhen: "answered", eta: null, events: [{ event: "opened", at: ago(10), by: "coordinator", beforeStart: true }] };
  const pmFile = { ...file, code: "q-old2", item: "pm/run", by: "pm", events: [{ event: "opened", at: ago(10), by: "pm", about: "0012", beforeStart: true }] };
  // What an older braid's toFile writes back when it adds a reminder: only the fields it knows, the events as they were.
  const OLDER = ["code", "item", "kind", "text", "context", "options", "words", "key", "by", "thread", "to", "pm", "doneWhen", "pr", "head", "eta", "events", "queue"];
  const rewrite = (f: Record<string, unknown>) => JSON.stringify(Object.fromEntries([...OLDER.flatMap((k) => (k in f ? [[k, f[k]]] : [])), ["events", [...(f["events"] as object[]), { event: "reminded", at: ago(5), by: "board", text: "nudged" }]]]));
  for (const f of [file, pmFile]) {
    const r = parseRecord(`requests/${f.code}.json`, rewrite(f));
    assert.equal(r.beforeStart, true, f.code);
    const q = only(r);
    assert.equal(q.inactive, null, `${f.code}: shown while its braid is queued`);
    assert.equal(q.badge, "can't start", f.code);
  }
});

test("Not active is out of every count: header, rail and phone tab read shownCount; a programme's chip too, a braid's chip keeps it", () => {
  const b = board(CASES.map(([, r]) => r));
  const tagged = b.questions.map((q: any) => ({ ...q, project: "agento" }));
  const active = CASES.filter(([, , why]) => why === null).length;
  assert.equal(list.shownCount(tagged, list.NO_FILTER), active);
  const { active: shown, notActive } = list.splitActive(tagged);
  assert.deepEqual([shown.length, notActive.length], [active, CASES.length - active]);
  assert.equal(list.ownerQuestions(tagged, { programme: "agento/held" }).length, 1, "the held programme's chip counts only its plan request");
  assert.equal(list.ownerQuestions(tagged, { braid: "agento/0013" }).length, 3, "0013's card chip still counts its Not active question");
});

test("a question comes back when its braid runs: the hold released, the line started", () => {
  const held = req("0013", "question");
  assert.equal(only(held).inactive?.why, "held");
  // Without the hold record, the same request is active again.
  const sig = (pauses: Map<string, unknown>) => ({ now: NOW, requests: new Map([[held.id, held]]), asks: new Map(), open: [held], programmes: [], plans: [RUN], pauses, closed: [], waits: [], alarm: signals.brokeClock({}, NOW).alarm });
  assert.equal(model.toBoard("agento", BRAIDS, gh, t3, sig(new Map())).questions[0].inactive, null);
  const queued = req("0012", "question");
  assert.equal(only(queued).inactive?.why, "queued");
  const started = plan("run", ["state: running", "rows:", "  - P3 | 0012 | Twelve | running"]);
  const braids = BRAIDS.map((b: any) => (b.number === "0012" ? braid("0012", "In Progress") : b));
  assert.equal(only(queued, { programmes: [started, IDLE, HELD], braids }).inactive, null, "out of the line and started: active");
});

test("a PM's question names its braid, strand or row; the filter, owner code and folding follow it; without about it is the programme's own", () => {
  const strand = only(req("pm/run", "decision", { by: "pm", about: "0010/B" }));
  assert.deepEqual([strand.about, strand.owner, list.ownerCode(strand)], [{ id: "0010/B", row: null, title: "Strand B" }, { programme: "run", braid: "0010", title: "Braid 0010" }, "0010/B"]);
  assert.deepEqual(strand.blocks, ["0010/B"], "it blocks what it is about");
  const row = only(req("pm/run", "decision", { by: "pm", about: "P4" }));
  assert.deepEqual([row.about, row.owner.braid, list.ownerCode(row)], [{ id: null, row: "P4", title: "Later" }, null, "P4"]);
  // A row that gets its braid after the question was asked: the question follows that braid.
  const r = req("pm/run", "decision", { by: "pm", about: "P4" });
  const later = plan("run", ["state: running", "rows:", "  - P1 | 0010 | Ten | running", "  - P4 | 0015 | Later | planned"]);
  const follows = only(r, { programmes: [later, IDLE, HELD] });
  assert.deepEqual([follows.about.id, follows.owner.braid, list.ownerCode(follows)], ["0015", "0015", "0015"]);
  const tagged = [strand, row, follows].map((q: any) => ({ ...q, project: "agento" }));
  assert.equal(list.filterQuestions(tagged, { ...list.NO_FILTER, braids: ["agento/0010"] }).length, 1, "the braid filter finds the PM's question about its strand");
  const own = only(req("pm/run", "decision", { by: "pm" }));
  assert.deepEqual([own.about, own.owner.braid, list.ownerCode(own)], [null, null, "PM"]);
  // Folding: the PM's question about a held braid goes to Not active with it.
  assert.equal(only(req("pm/run", "decision", { by: "pm", about: "0013" })).inactive?.why, "held");
  // An older braid's rewrite dropped `about`: shown as the programme's own.
  const dropped = only({ ...req("pm/run", "decision", { by: "pm" }) });
  assert.deepEqual([dropped.inactive, list.ownerCode(dropped)], [null, "PM"]);
});

test("stops programme shows only while no braid of it runs and none in its line can start (decision 10)", () => {
  const running = only(req("pm/run", "decision", { by: "pm" }));
  assert.deepEqual([running.badge, running.rank], [null, "none"], "a braid of it runs: no badge (today's code said stops)");
  const idle = only(req("pm/idle", "decision", { by: "pm" }));
  assert.deepEqual([idle.badge, idle.rank], ["stops programme", "stops"], "nothing runs and nothing waits in its line");
  const lined = plan("idle", ["state: running", "rows:", "  - P1 | 0016 | Sixteen | queued", "queue:", "  - 0016"]);
  assert.equal(only(req("pm/idle", "decision", { by: "pm" }), { programmes: [RUN, lined, HELD] }).badge, null, "a queued braid can start");
  assert.equal(only(req("pm/idle", "look", { by: "pm" })).badge, null, "an FYI stops nothing");
  // A queued braid with a question of its own sits in Needs You, and can still start.
  const asking = req("0016", "question");
  const both = board([req("pm/idle", "decision", { by: "pm" }), asking], [RUN, lined, HELD]).questions.find((q: any) => q.id === "pm/idle");
  assert.equal(both.badge, null, "its question doesn't hide it from the line");
});

test("stops braid when the braid is active, nothing of it runs and every item it still has waits; can't start for a plan of a braid never started", () => {
  // 0014 has one live strand: its question stops the braid (leftover gxg6: the remaining-strands branch).
  assert.deepEqual([only(req("0014/B", "question")).badge, only(req("0014/B", "question")).rank], ["stops braid", "stops"]);
  // 0010 runs: no question of it stops it, and one of two strands isn't all of it.
  assert.equal(only(req("0010/A", "question")).badge, null);
  const idle = { ...t3, coordinators: new Map() };
  assert.equal(only(req("0010/A", "question"), { t3: idle }).badge, null, "nothing runs, but 0010/B doesn't wait on it");
  assert.equal(only(req("0010", "plan"), { t3: idle }).badge, "stops braid", "the braid's own plan request: every strand waits");
  assert.equal(only(req("0015", "plan")).badge, "can't start");
  assert.equal(only(req("0012", "question", { beforeStart: true })).badge, "can't start");
  assert.equal(only(req("0015", "question")).badge, null, "a coordinator's other question while planning: no badge");
});

test("an escalated FYI ranks as escalated (leftover gxg6)", () => {
  const fyi = req("0010/A", "look", { to: "pm", pm: "pm-thread-12345678", at: ago(300) });
  const q = only(fyi);
  assert.notEqual(q.escalated, null);
  assert.equal(q.rank, "escalated");
});

test("who asked is a field, never read from the text (leftover 0v6n)", () => {
  const t3q = req("0010/A", "action", { doneWhen: "t3:thread-t3-12345678", context: "**Who:** PM-like worker of 0010/A" });
  const q = only(t3q);
  assert.ok(q.who.startsWith("PM"), "the who line starts with PM");
  assert.equal(q.asker, "coordinator");
  assert.deepEqual(list.filterQuestions([{ ...q, project: "agento" }], { ...list.NO_FILTER, askers: ["pm"] }), []);
});

test("after an answer the next question comes only from what shows: folded groups and a folded Not active are skipped (leftover d1u8)", () => {
  const g = (key: string, items: string[], children: any[] = []) => ({ key, label: key, of: "braid", items, oldest: "1m", children });
  const grouped = { pinned: ["p"], groups: [g("demo", ["a", "b", "c"], [g("demo/p:x", ["a"]), g("demo/b:1", ["b", "c"])]), g("api", ["d"])] };
  assert.deepEqual(list.visibleOrder(grouped, new Set(), ["n"], false), ["p", "a", "b", "c", "d"]);
  const shut = new Set(["demo/b:1"]);
  assert.deepEqual(list.visibleOrder(grouped, shut, ["n"], true), ["p", "a", "d", "n"]);
  // Answering a, the next is d, not b out of sight.
  assert.equal(list.nextAfter(list.visibleOrder(grouped, shut, ["n"], true), "a"), "d");
  assert.deepEqual(list.visibleOrder(grouped, new Set(["demo"]), [], false), ["p", "d"], "a folded project hides its groups");
});

test("a ?qbraid= of a project the board doesn't show is dropped, as ?qproject= is (leftover zlyc)", () => {
  const choices = { projects: ["demo"], programmes: [], braids: ["demo/0004"], shown: ["demo"] };
  const view = filter.parseQuestionView("?qproject=api&qbraid=api/0007,demo/0011,demo/0004", choices);
  assert.deepEqual([view.filter.projects, view.filter.braids], [[], ["demo/0011", "demo/0004"]]);
  const all = filter.parseQuestionView("?qbraid=api/0007", { ...choices, shown: ["demo", "api"] });
  assert.deepEqual(all.filter.braids, ["api/0007"], "a shown project's braid with no open request stays (the panel says so)");
});

test("the panel's width: first 480, cut to what leaves the lanes their minimum, never below 360 nor above 720 (leftover t9k6)", () => {
  const five = widths.lanesMin(5, 1);
  assert.equal(five, 922, "five open lanes and Done folded");
  assert.equal(widths.PROGRAMMES_WIDTH + widths.QUESTIONS_MIN + five, 1602, "both side panels from 1602 px");
  assert.equal(widths.bothFit(1601, five), false);
  assert.equal(widths.bothFit(1602, five), true);
  const at = (stored: string | null, window: number, left: number) => widths.questionsWidth(stored, window, left, five);
  assert.equal(at(null, 1920, 320), 480);
  assert.equal(at(null, 1400, 56), 422, "1400 with the programmes rail: cut to 422");
  assert.equal(at(null, 1280, 56), 360, "1280: the smallest; the lanes scroll sideways");
  assert.equal(at("700", 1920, 320), 678, "the largest at 1920 with programmes open");
  assert.equal(at("700", 2200, 320), 700);
  assert.equal(at("5000", 1920, 320), 678, "a stored width wider than the window fits it");
  for (const bad of ["", "abc", "NaN", "-4"]) {
    assert.ok(at(bad, 1920, 320) >= 360 && at(bad, 1920, 320) <= 678, bad);
  }
  assert.equal(at(null, 1920, 0), 480, "local storage off: the first width");
  // The keys of the edge.
  const max = 678;
  assert.deepEqual(["ArrowLeft", "ArrowRight", "Home", "End", "Enter", "a"].map((k) => widths.keyWidth(480, k, false, max)), [464, 496, 360, 678, 480, null]);
  assert.deepEqual([widths.keyWidth(480, "ArrowLeft", true, max), widths.keyWidth(370, "ArrowLeft", true, max), widths.keyWidth(670, "ArrowRight", false, max)], [416, 360, 678]);
});

test("a question that isn't active sends no push, and one push when it comes back, over three refreshes", () => {
  const r = req("0012", "question");
  const push = (programmes: any[], braids: any[]) => message.pushesOf(board([r], programmes, braids)).filter((p: any) => p.item === `0012#${r.code}`);
  const started = plan("run", ["state: running", "rows:", "  - P3 | 0012 | Twelve | running"]);
  const working = BRAIDS.map((b: any) => (b.number === "0012" ? braid("0012", "In Progress") : b));
  // Refresh 1: queued, no push. Refresh 2: started, its push. Refresh 3: queued again, none; the notifier forgets the key, so a later return pushes once more.
  const one = push([RUN, IDLE, HELD], BRAIDS);
  const two = push([started, IDLE, HELD], working);
  const three = push([RUN, IDLE, HELD], BRAIDS);
  assert.deepEqual([one.length, two.length, three.length], [0, 1, 0]);
  assert.equal(push([started, IDLE, HELD], working)[0]?.key, two[0]?.key, "the same key at each return: sent once per return, never at every refresh");
});
