import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { load, world } from "./support/done-fixtures.ts";

// A programme whose braid stands in the plan's `queue:` line with nothing running is idle, not waiting: the PM is still nudged (0172's waits are
// `braid wait` records, not the line).

/* eslint-disable @typescript-eslint/no-explicit-any */
const { nudger }: any = await load("../../dist/board/nudge.js");
const signals: any = await load("../../dist/board/signals.js");
const programme: any = await load("../../dist/board/programme.js");
const { planOf }: any = await load("../../dist/board/plans.js");

const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const T0 = new Date("2026-11-23T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);
const GH = { status: { state: "ok" }, prs: new Map() };
const read = planOf("p", "pm/p", ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", "rows:", "  - P1 | 0001 | One | queued", "queue:", "  - 0001", "---", ""].join("\n"));
const card: any = { id: "0001", title: "B 0001", lane: "Queued", running: false, activity: null, pause: null, pm: null, need: null, pmAsk: null, asks: [], strands: [], queue: { place: 1, of: 1, programme: "p", since: null } };

test("a braid in the queue line with nothing running doesn't hold off the PM nudge", async () => {
  const w = world();
  const sent: string[] = [];
  const step = nudger((_root: string, args: readonly string[]) => {
    sent.push(args[2] ?? "");
    return Promise.resolve({ status: 0, stdout: "", stderr: "" });
  });
  for (const minutes of [0, 10]) {
    const sig = signals.readSignals(w.root, GH, at(minutes));
    const t3 = { status: { state: "ok" }, threads: new Map(), states: new Map([[PM, "idle"]]), links: new Map() };
    const alarms: unknown[] = [];
    const [p] = programme.toProgrammes("agento", [read], [card], t3, sig, GH, alarms);
    assert.equal(p.queued, 1, "the braid is counted as queued");
    sig.commit(alarms);
    await step({ root: w.root, good: { sig } }, at(minutes), () => {});
  }
  assert.deepEqual(sent, [PM]);
});
