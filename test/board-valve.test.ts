// The size valve: the board reads each coordinator and PM thread's T3 item count, marks a card past `limits.thread-items`, asks
// the thread for its handover only at a safe moment (idle, no child running, no open request from it, not held), and once the
// handover turn ran, restarts it in a fresh context over MCP; signed out it only marks and asks. Nothing here reaches a real T3.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const V: any = await load("../dist/board/valve.js");
const { readLimits }: any = await load("../dist/braids/limits.js");
const { snapshotOf }: any = await load("../dist/board/t3.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-valve-test-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

const CO = "c0009999-aaaa-4bbb-8ccc-111111111111";
const PM = "pm000000-aaaa-4bbb-8ccc-222222222222";
const LIMIT = 3000;
const T0 = new Date("2026-12-02T10:00:00.000Z");

const card = (over: object = {}): any => ({ id: "0009", lane: "Working", pause: null, ...over });
const programme = (over: object = {}): any => ({ slug: "fast", section: "working", thread: PM, pmState: "idle", braids: ["0009"], hold: null, asks: [], forwards: [], handling: [], ...over });
const board = (cards: any[] = [card()], programmes: any[] = []): any => ({ braids: cards, programmes });
const t3 = (o: { co?: number; pm?: number; coState?: "idle" | "running" | "archived"; agents?: [string, unknown[]][]; checks?: string[] } = {}): any => {
  const c = { id: CO, link: null, provider: null, model: null };
  const state = o.coState ?? "idle";
  return {
    status: { state: "ok" },
    threads: new Map(o.agents ?? []),
    coordinators: new Map(state === "running" ? [["0009", c]] : []),
    idleCoordinators: new Map(state !== "running" ? [["0009", c]] : []),
    states: new Map([[CO, state], [PM, "idle"]]),
    sizes: new Map([...(o.co === undefined ? [] : [[CO, o.co] as [string, number]]), ...(o.pm === undefined ? [] : [[PM, o.pm] as [string, number]])]),
    pmChecks: o.checks ?? [],
  };
};
const sig = (open: object[] = [], over: object = {}): any => ({ now: T0, requests: new Map(), open, waits: [], alarm: () => null, ...over });
const req = (over: object): any => ({ code: "q-7f3k", id: "0009", kind: "question", text: "x", at: T0.toISOString(), state: "open", doneWhen: "answered", events: [], ...over });

test("the size check: T3's itemCount reaches the snapshot, and only a coordinator or PM thread at or past the limit is long", async () => {
  const snap = await snapshotOf({ root: scratch, named: [{ threadId: CO, status: "idle", itemCount: 3412 }, { threadId: "other", status: "idle" }], show: async () => null, ask: () => [], seen: () => {}, agents: join(scratch, "agents"), reviews: [], now: T0 });
  assert.equal(snap.sizes.get(CO), 3412);
  assert.equal(snap.sizes.has("other"), false);

  assert.deepEqual(V.longThreads(board(), t3({ co: 2999 }), sig(), LIMIT), []);
  assert.deepEqual(V.longThreads(board(), t3({ co: 3000 }), sig(), LIMIT), [{ kind: "coordinator", who: "0009", thread: CO, items: 3000, unsafe: null }]);
  assert.deepEqual(V.longThreads(board([card({ lane: "Done" })]), t3({ co: 5000 }), sig(), LIMIT), [], "a Done braid's coordinator is left alone");
  assert.deepEqual(V.longThreads(board(), t3({ co: 5000, coState: "archived" }), sig(), LIMIT), [], "an archived thread is left alone");
  assert.deepEqual(V.longThreads(board(), { ...t3({ co: 5000 }), status: { state: "unavailable", reason: "down" } }, sig(), LIMIT), [], "T3 unread: nothing");
  const pm = V.longThreads(board([], [programme()]), t3({ pm: 4100 }), sig(), LIMIT);
  assert.deepEqual(pm, [{ kind: "pm", who: "fast", thread: PM, items: 4100, unsafe: null }]);
  assert.deepEqual(V.longThreads(board([], [programme({ section: null })]), t3({ pm: 4100 }), sig(), LIMIT), [], "a done or stopped programme's PM is left alone");

  // The mark: the card of a long coordinator and the programme of a long PM, with what the valve did.
  const marked = V.markLong(board([card()], [programme()]), t3({ co: 3412, pm: 100 }), LIMIT, { [CO]: { kind: "coordinator", who: "0009", asked: T0.toISOString(), items: 3412, fresh: null } });
  assert.match(marked.braids[0].long, /^Long thread: 3,412 items \(limit 3,000\) · handover asked \d\d:\d\d$/);
  assert.equal(marked.programmes[0].long, undefined);
  // After a restart the count starts from the restart: the card is no longer long.
  assert.deepEqual(V.longThreads(board(), t3({ co: 3500 }), sig(), LIMIT, { [CO]: { kind: "coordinator", who: "0009", asked: T0.toISOString(), items: 3412, fresh: T0.toISOString() } }), []);
});

test("limits.thread-items in BRAID.md sets the limit; the default is 3000; a bad value is an error naming the key", () => {
  const project = (name: string, front: string) => {
    const dir = join(scratch, name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "BRAID.md"), `---\n${front}\n---\n`);
    return dir;
  };
  assert.equal(readLimits(project("none", "main: main")).threadItems, 3000);
  assert.equal(readLimits(project("set", "limits:\n  session: 80\n  thread-items: 1500")).threadItems, 1500);
  assert.throws(() => readLimits(project("bad", "limits:\n  thread-items: 12.5")), /limits\.thread-items must be a whole number of T3 items, 100 or more/);
  assert.throws(() => readLimits(project("small", "limits:\n  thread-items: 5")), /limits\.thread-items must be/);
});

test("the safe-moment rule for a coordinator: idle, no agent of its braid running, no open request or wait of it, not paused", () => {
  const why = (b: any, t: any, s: any = sig()) => V.longThreads(board([b]), t, s, LIMIT)[0]?.unsafe;
  assert.equal(why(card(), t3({ co: 3000 })), null);
  assert.equal(why(card(), t3({ co: 3000, coState: "running" })), "the thread is working");
  assert.equal(why(card(), t3({ co: 3000, agents: [["0009/A", [{ id: "w", role: "worker" }]]] })), "an agent of 0009/A runs");
  assert.equal(why(card(), t3({ co: 3000, agents: [["0010", [{ id: "w", role: "worker" }]]] })), null, "another braid's agent doesn't count");
  assert.equal(why(card({ pause: { text: "held" } }), t3({ co: 3000 })), "the braid is paused or held");
  assert.match(why(card(), t3({ co: 3000 }), sig([req({ id: "0009/B" })])), /^its request \S+ is open$/);
  assert.match(why(card(), t3({ co: 3000 }), sig([], { waits: [req({ to: "0010", doneWhen: "braid:0010" })] })), /^its request \S+ is open$/, "a wait on another braid is open too");
  assert.equal(why(card(), t3({ co: 3000 }), sig([req({ by: "pm" })])), null, "the PM's own request is not the coordinator's");
  assert.equal(why(card(), t3({ co: 3000 }), sig([], { failures: new Map([[CO, { kind: "limit" }]]) })), "its last run stopped on a usage limit");
});

test("the safe-moment rule for a PM: idle, no live checker running, not held, nothing of it open or being handled", () => {
  const why = (p: any, t: any = t3({ pm: 3000 })) => V.longThreads(board([], [p]), t, sig(), LIMIT)[0]?.unsafe;
  assert.equal(why(programme()), null);
  assert.equal(why(programme({ pmState: "running" })), "the thread is working");
  assert.equal(why(programme(), t3({ pm: 3000, checks: ["0009 Fast fix"] })), "its live checker runs");
  assert.equal(why(programme({ hold: { since: T0.toISOString(), words: "wait" } })), "the programme is held");
  assert.equal(why(programme({ asks: [{}] })), "its request to the user is open");
  assert.equal(why(programme({ handling: ["0009 live check (3m)"] })), "it is handling 0009 live check (3m)");
});

test("the steps: ask once, restart after the handover turn when signed in, else ask again only after another limit; a new cycle after a restart", () => {
  const long = (items: number, unsafe: string | null = null) => ({ kind: "coordinator", who: "0009", thread: CO, items, unsafe });
  const asked = (items: number) => ({ kind: "coordinator", who: "0009", asked: T0.toISOString(), items, fresh: null });
  const fresh = (items: number) => ({ ...asked(items), fresh: T0.toISOString() });
  assert.equal(V.stepOf(long(3000), undefined, LIMIT, true), "ask");
  assert.equal(V.stepOf(long(3000, "the thread is working"), undefined, LIMIT, true), null, "never at an unsafe moment");
  assert.equal(V.stepOf(long(3000), asked(3000), LIMIT, true), null, "asked, and it hasn't run since");
  assert.equal(V.stepOf(long(3020), asked(3000), LIMIT, true), "restart");
  assert.equal(V.stepOf(long(3020, "an agent of 0009/A runs"), asked(3000), LIMIT, true), null);
  assert.equal(V.stepOf(long(3020), asked(3000), LIMIT, false), null, "signed out: no restart, and no second ask yet");
  assert.equal(V.stepOf(long(6000), asked(3000), LIMIT, false), "ask", "signed out: asked again after another limit");
  assert.equal(V.stepOf(long(5999), fresh(3020), LIMIT, true), null);
  assert.equal(V.stepOf(long(6020), fresh(3020), LIMIT, true), "ask", "a new cycle a limit after the restart");
  assert.equal(V.stepOf(long(3100), fresh(9000), LIMIT, true), "ask", "a count that went down starts from zero");
});

/** A repository the board step can keep `.braid/threads.json` in. */
function repo(): string {
  const root = mkdtempSync(join(scratch, "r-"));
  const r = spawnSync("git", ["init", "-q", "-b", "main", root], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  writeFileSync(join(root, "BRAID.md"), "---\nmain: main\n---\n");
  return root;
}

test("the board step: asks at a safe moment, records it, then restarts in a fresh context over MCP once the handover turn ran", async () => {
  const root = repo();
  const sends: string[][] = [];
  const tools: { name: string; args: any }[] = [];
  let signedIn = true;
  const step = V.valve({
    t3: async (_root: string, args: string[]) => (sends.push(args), { status: 0, stdout: "", stderr: "" }),
    mcp: () => (signedIn ? { call: async () => ({}), callTool: async (name: string, args: any) => (tools.push({ name, args }), {}) } : null),
    limit: () => LIMIT,
  });
  const warnings: string[] = [];
  const good = (o: Parameters<typeof t3>[0], s: any = sig()) => ({ root, good: { board: board(), t3: t3(o), sig: s } });
  const run = (o: Parameters<typeof t3>[0], s?: any, at = T0) => step(good(o, s), at, (line: string) => warnings.push(line));

  await run({ co: 2999 });
  assert.equal(sends.length, 0, "under the limit: nothing");
  await run({ co: 3200, coState: "running" });
  assert.equal(sends.length, 0, "working: not a safe moment");
  await run({ co: 3200 }, sig([req({})]));
  assert.equal(sends.length, 0, "an open request: not a safe moment");

  await run({ co: 3200 });
  assert.equal(sends.length, 1);
  assert.deepEqual(sends[0]?.slice(0, 3), ["thread", "send", CO]);
  assert.match(sends[0]?.[3] ?? "", /^From the board: your thread is long \(3,200 items, limit 3,000\).*Write your handover now: a checkpoint log entry on braid 0009.*The board then starts you again in a fresh context/);
  assert.doesNotMatch(sends[0]?.[3] ?? "", /["'`&|<>^%]/, "no quote or shell character reaches cmd.exe");
  const rec = JSON.parse(readFileSync(join(root, ".braid", "threads.json"), "utf8"));
  assert.deepEqual(rec[CO], { kind: "coordinator", who: "0009", asked: T0.toISOString(), items: 3200, fresh: null });

  await run({ co: 3200 });
  assert.equal(sends.length + tools.length, 1, "asked: nothing more until it ran");
  await run({ co: 3260, coState: "running" });
  assert.equal(tools.length, 0, "the handover turn runs: not yet");
  const later = new Date(T0.getTime() + 600_000);
  await run({ co: 3260 }, undefined, later);
  assert.equal(tools.length, 1);
  assert.equal(tools[0]?.name, "t3_thread_send");
  assert.equal(tools[0]?.args.threadId, CO);
  assert.equal(tools[0]?.args.freshContext, true);
  assert.match(tools[0]?.args.message, /^From the board: you start in a fresh context\. You are the coordinator of braid 0009/);
  const after = JSON.parse(readFileSync(join(root, ".braid", "threads.json"), "utf8"))[CO];
  assert.deepEqual(after, { kind: "coordinator", who: "0009", asked: T0.toISOString(), items: 3260, fresh: later.toISOString() });
  await run({ co: 3300 }, undefined, later);
  assert.equal(sends.length + tools.length, 2, "restarted: quiet until it grows another limit");

  // Signed out: the ask says the board can't restart, and nothing restarts.
  signedIn = false;
  const other = repo();
  const out = step({ root: other, good: { board: board(), t3: t3({ co: 4000 }), sig: sig() } }, T0, () => {});
  await out;
  assert.match(sends.at(-1)?.[3] ?? "", /The board cannot restart you here/);
  await step({ root: other, good: { board: board(), t3: t3({ co: 4100 }), sig: sig() } }, T0, () => {});
  assert.equal(tools.length, 1, "no MCP: no restart");
  assert.deepEqual(warnings, []);
});

test("the board step: a failed send records nothing and is retried; a PM gets the plan-file handover", async () => {
  const root = repo();
  let fail = true;
  const sends: string[][] = [];
  const warnings: string[] = [];
  const step = V.valve({
    t3: async (_root: string, args: string[]) => (fail ? { status: 1, stdout: "", stderr: "T3 is not running\n" } : (sends.push(args), { status: 0, stdout: "", stderr: "" })),
    mcp: () => null,
    limit: () => LIMIT,
  });
  const good = { root, good: { board: board([], [programme()]), t3: t3({ pm: 3001 }), sig: sig() } };
  await step(good, T0, (line: string) => warnings.push(line));
  assert.match(warnings[0] ?? "", /the handover ask to the PM of fast failed \(T3 is not running\); retrying at each refresh/);
  assert.throws(() => readFileSync(join(root, ".braid", "threads.json"), "utf8"));
  fail = false;
  await step(good, T0, (line: string) => warnings.push(line));
  assert.equal(sends.length, 1);
  assert.match(sends[0]?.[3] ?? "", /Write your handover now: the plan file pm\/fast\.md true and pushed, with a Resuming note/);
});
