// 0205/D: the lane comes from the work alone. One table over every stored status x in the programme's line or not x held or not x
// each kind of need: the lane is what those facts give, the same with and without the need, and what is needed is a field beside it.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// Computed specifiers keep the compiled modules out of the typecheck.
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
/* eslint-disable @typescript-eslint/no-explicit-any */
const model: any = await load("../dist/board/model.js");
const signals: any = await load("../dist/board/signals.js");

const NOW = new Date("2026-11-29T12:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString();
const HEAD = "a".repeat(40);
const PM = "pm";

const braid = (status: string, strands: string[] = [], extra: object = {}): any => ({
  number: "0001",
  folder: "braids/0001-a",
  brief: { id: "0001", title: "A", status, labels: [], dependencies: [], body: "" },
  strands: strands.map((s, i) => ({ letter: String.fromCharCode(65 + i), folder: `braids/0001-a/${i}`, brief: { id: `0001/${String.fromCharCode(65 + i)}`, title: "S", status: s, labels: [], dependencies: [], body: "" } })),
  ...extra,
});
const pr = (checks = "passing"): any => ({ number: 7, url: "u", state: "open", checks, head: HEAD, base: "main", failed: ["verify"] });
const request = (kind: string, extra: object = {}): any => ({ id: "0001", kind, text: `a ${kind}`, at: ago(5), thread: "t", code: `q-${kind.slice(0, 4)}`, state: "open", events: [], ...extra });
const hold = { braid: "0001", reason: "hold", words: "w", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: "t", by: "coordinator", who: "user", waitsFor: null, at: ago(40) };
const plan = { slug: "p", branch: "pm/p", error: null, plan: { title: "P", goal: "g", state: "running", thread: PM, hold: null, next: null, digest: null, limit: 3, rows: [{ row: "P1", braid: "0001", title: "A", state: "running" }], queue: [{ braid: "0001", since: ago(10) }] } };

interface Facts {
  readonly requests?: readonly any[];
  readonly prs?: readonly [string, any][];
  readonly threads?: readonly [string, any[]][];
  readonly turns?: readonly [string, any][];
  readonly events?: readonly any[];
  readonly waits?: readonly any[];
  /** Something of the braid runs. */
  readonly runs?: boolean;
  /** The alarm clocks that have run. */
  readonly seen?: Readonly<Record<string, string>>;
}

const worker = (pending: number): [string, any[]] => ["0001", [{ id: "w", role: "worker", pending, link: null }]];

/** Every alarm that holds has held for half an hour. */
const SEEN = { "0001 stalled": ago(30), "0001 checks failed": ago(30), "0001 merge": ago(30), "0001 wait stalled": ago(30) };

/** One scenario per kind of need. `shows` says in which status a braid that nothing else holds off has it. */
const NEEDS: readonly { name: string; facts: Facts; kind: string | null; only?: string }[] = [
  { name: "none", facts: {}, kind: null },
  { name: "a question", facts: { requests: [request("question")] }, kind: "question" },
  { name: "an action", facts: { requests: [request("action")] }, kind: "action" },
  { name: "a handover", facts: { requests: [request("review", { pr: 7 })], prs: [["0001", pr()]] }, kind: "review" },
  { name: "the PM's question", facts: { requests: [request("question", { by: "pm", thread: PM })] }, kind: "question" },
  { name: "a T3 wait", facts: { requests: [request("action", { doneWhen: "t3:t/1" })] }, kind: "action" },
  { name: "an agent's question", facts: { threads: [worker(1)], runs: true }, kind: "question" },
  { name: "an accepted PR with no request", facts: { seen: SEEN, prs: [["0001", pr()]], events: [{ kind: "accepted", at: ago(5), head: HEAD, review: "", thread: null }] }, kind: "review", only: "Working" },
  { name: "failed checks", facts: { prs: [["0001", pr("failing")]], seen: SEEN }, kind: "checks failed" },
  { name: "a stall", facts: { seen: SEEN }, kind: "stalled", only: "Working" },
  { name: "a long turn", facts: { threads: [worker(0)], turns: [["w", { run: "r", startedAt: ago(72), pending: 0, link: null }]], runs: true }, kind: "long turn" },
  { name: "a broken wait", facts: { waits: [{ id: "0001", code: "q-w", to: "0002", state: "open", at: ago(60), eta: ago(30), doneWhen: "braid:0002", thread: "t", events: [], text: "w", kind: "question" }], seen: SEEN }, kind: "stalled" },
];

function card(status: string, inLine: boolean, held: boolean, facts: Facts, strands: string[] = []): any {
  const gh = { status: { state: "ok" }, prs: new Map(facts.prs ?? []) };
  const t3 = { status: { state: "ok" }, threads: new Map(facts.threads ?? []), coordinators: new Map(), states: new Map([[PM, "idle"], ["t", "idle"]]), turns: new Map(facts.turns ?? []) };
  const sig = {
    now: NOW,
    requests: new Map((facts.requests ?? []).map((r) => [r.id, r])),
    open: facts.requests ?? [],
    waits: facts.waits ?? [],
    pauses: new Map(held ? [["0001", hold]] : []),
    plans: inLine ? [plan] : [],
    lifecycle: new Map(facts.events === undefined ? [] : [["0001", { id: "0001", events: facts.events }]]),
    alarm: signals.brokeClock(facts.seen ?? {}, NOW).alarm,
  };
  return model.toCard(braid(status, strands), gh, t3, sig);
}

/**
 * What the stored status reads as beside these facts (`statusOf`, unchanged here): an open PR makes a stored Done a relaunched
 * Working item, and an `accepted` event at its head makes a Planned one Working.
 */
const reads = (status: string, facts: Facts): string =>
  (facts.prs !== undefined && status === "Done") || (facts.events !== undefined && status === "Planned") ? "Working" : status;

function expected(status: string, inLine: boolean, held: boolean, runs: boolean): string {
  if (status === "Done" || status === "Dropped") return "Done";
  if (held) return "Held";
  // The line holds Planned and started braids only, and only while nothing of them runs.
  if (inLine && !runs && status !== "Backlog") return "Queued";
  return status === "Working" || runs ? "In Progress" : "To Do";
}

test("the lanes", () => {
  assert.deepEqual([...model.LANES], ["In Progress", "Queued", "Held", "To Do", "Done"]);
});

for (const need of NEEDS) {
  test(`${need.name}: every status, in the line or not, held or not, sits in the lane of its work`, () => {
    for (const status of ["Backlog", "Planned", "Working", "Done", "Dropped"]) {
      for (const inLine of [false, true]) {
        for (const held of [false, true]) {
          const at = `${status}${inLine ? ", in the line" : ""}${held ? ", held" : ""}`;
          const got = card(status, inLine, held, need.facts);
          assert.equal(got.lane, expected(reads(status, need.facts), inLine, held, need.facts.runs === true), at);
          if (status === "Working" && !inLine && !held) {
            assert.equal(got.need?.kind ?? null, need.kind, `${at}: the need is there`);
          }
          // A need that only a request or an agent makes is shown whatever the lane.
          if (need.kind !== null && need.only === undefined && need.facts.requests !== undefined && !held) {
            assert.equal(got.need?.kind, need.kind, `${at}: the need stays`);
          }
        }
      }
    }
  });
}

test("a goal's card: a need of a strand or of the braid moves it nowhere", () => {
  const asked = card("Working", false, false, { requests: [request("question", { id: "0001/A" })] }, ["Working"]);
  assert.deepEqual([asked.lane, asked.strands[0].lane, asked.need.kind, asked.need.who], ["In Progress", "In Progress", "question", "0001/A"]);
  const own = card("Planned", false, false, { requests: [request("question")] }, ["Planned"]);
  assert.deepEqual([own.lane, own.need.kind], ["To Do", "question"]);
  // Every strand merged, the final PR open: Working, with the merge as its need.
  const final = card("Working", false, false, { requests: [request("review", { pr: 7 })], prs: [["0001", pr()]] }, ["Done"]);
  assert.deepEqual([final.lane, final.need.kind], ["In Progress", "review"]);
  const done = card("Done", false, false, { requests: [request("question")] }, ["Done"]);
  assert.deepEqual([done.lane, done.need.kind], ["Done", "question"]);
});

test("a brief that can't be read keeps the lane of its last status on the record; without one it is Not started", () => {
  const unreadable = (events: any[]) => {
    const sig = { now: NOW, requests: new Map(), lifecycle: new Map(events.length === 0 ? [] : [["0001", { id: "0001", events }]]), alarm: signals.brokeClock({}, NOW).alarm };
    const t3 = { status: { state: "ok" }, threads: new Map(), states: new Map() };
    return model.toCard(braid("Planned", [], { unreadable: { file: "brief.md", reason: "line 2" } }), { status: { state: "ok" }, prs: new Map() }, t3, sig);
  };
  const event = (kind: string) => ({ kind, at: ago(60) });
  for (const [events, lane] of [[[], "To Do"], [[event("started")], "In Progress"], [[event("backlog")], "To Do"], [[event("done")], "Done"], [[event("dropped")], "Done"]] as const) {
    const got = unreadable([...events]);
    assert.deepEqual([got.lane, got.need?.kind], [lane, "unreadable"], JSON.stringify(events));
  }
});
