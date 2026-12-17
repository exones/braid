// What a `braid` build makes of a plan whose line lists a started braid, or a row with no braid (0171/A).
// Usage: node older-reader.mjs <path to a braid checkout with a built dist/>
// Prints, for that build: the plan reader, the board's lane and slot count for a started braid in the line, and how a row item reads.
import { pathToFileURL } from "node:url";
import { join } from "node:path";

const root = process.argv[2];
const load = (p) => import(pathToFileURL(join(root, "dist", p)).href);
const Plan = await load("braids/plan.js");
const model = await load("board/model.js");
const signals = await load("board/signals.js");

const plan = (queue) =>
  ["---", "programme: demo", "title: Demo", "goal: g", "state: running", "limit: 2", "rows:", "  - P1 | 0001 | Alpha | running", "  - P2 | - | Beta | planned", "queue:", ...queue.map((q) => `  - ${q}`), "---", ""].join("\n");

const read = (text) => {
  try {
    return { ok: Plan.parsePlan(text, "pm/demo.md") };
  } catch (error) {
    return { error: String(error.message ?? error) };
  }
};

const started = read(plan(["0001 2026-12-16T10:00:00Z"]));
console.log("plan with a started braid in queue:", started.error ?? `reads; queue ${JSON.stringify(started.ok.queue)}`);
const row = read(plan(["P2 2026-12-16T10:00:00Z"]));
console.log("plan with a row item (P2):", row.error ?? `reads; queue ${JSON.stringify(row.ok.queue)}`);

const NOW = new Date("2026-12-16T12:00:00Z");
const braid = { number: "0001", folder: "braids/0001-x", brief: { id: "0001", title: "T", status: "Working", labels: [], dependencies: [] }, strands: [] };
const c = signals.brokeClock({}, NOW);
const t3 = { status: { state: "ok" }, threads: new Map(), coordinators: new Map(), idleCoordinators: new Map([["0001", { id: "co", link: null }]]), states: new Map() };
const board = model.toBoard("r", [braid], { status: { state: "ok" }, prs: new Map() }, t3, { now: NOW, requests: new Map(), open: [], waits: [], pauses: new Map(), alarm: c.alarm, plans: [{ slug: "demo", branch: "pm/demo", error: null, plan: started.ok }] });
const card = board.braids[0];
const p = board.programmes[0];
console.log(`board, started braid 0001 in the line, nothing running: lane ${card.lane}, queue ${JSON.stringify(card.queue)}, programme running ${p.running}, queued ${p.queued}`);
