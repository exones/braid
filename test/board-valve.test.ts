// 0104/C: the size valve. A coordinator or PM thread past `limits.thread-items`, or with a large idle context and a warm prompt cache,
// is marked on its card; at a safe moment the board asks it once per crossing for its hand-off, and starts it fresh only once a
// newer hand-off is on record. Fake T3 runner, fake MCP client, fake usage source and hand-offs, a temporary repository's `.braid/`.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { load } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const V: any = await load("../../dist/board/valve.js");
const H: any = await load("../../dist/braids/handoffs.js");

const CO = "c0007777-aaaa-4bbb-8ccc-333333333333";
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const T0 = new Date("2026-12-04T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);
const LIM = { items: 3000, context: 300_000, idleMs: 45 * 60_000 };

const scratch = mkdtempSync(join(tmpdir(), "braid-valve-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

function repo(braidMd?: string): string {
  const root = mkdtempSync(join(scratch, "r-"));
  execFileSync("git", ["init", "-q", root]);
  if (braidMd !== undefined) {
    writeFileSync(join(root, "BRAID.md"), braidMd);
  }
  return root;
}

interface World {
  coordinator?: "idle" | "running" | "none";
  state?: string;
  items?: number | null;
  child?: boolean;
  pause?: boolean;
  failure?: "limit";
  request?: boolean;
  programme?: string | null;
  pm?: { state?: string; hold?: boolean; asks?: boolean; items?: number | null } | null;
}

function board(w: World = {}): any {
  const co = w.coordinator ?? "idle";
  const c = { id: CO, link: null, provider: null, model: null };
  const sizes = new Map<string, number>();
  if (w.items !== null) {
    sizes.set(CO, w.items ?? 2000);
  }
  if (w.pm != null && w.pm.items != null) {
    sizes.set(PM, w.pm.items);
  }
  const t3 = {
    status: { state: "ok" },
    threads: new Map(w.child === true ? [["0007/A", [{ id: "w1" }]]] : []),
    coordinators: new Map(co === "running" ? [["0007", c]] : []),
    idleCoordinators: new Map(co === "idle" ? [["0007", c]] : []),
    states: new Map<string, string>([[CO, w.state ?? co], [PM, w.pm?.state ?? "idle"]]),
    sizes,
    pmChecks: [],
  };
  const card = { id: "0007", lane: "In Progress", pause: w.pause === true ? { reason: "hold" } : null, programme: w.programme ?? null };
  const programmes = w.pm == null ? [] : [{ slug: "p", branch: "pm/p", section: "Running", thread: PM, pmState: w.pm.state ?? "idle", hold: w.pm.hold === true ? { by: "user" } : null, braids: ["0007"], asks: w.pm.asks === true ? [{ id: "x" }] : [], forwards: [], handling: [] }];
  const request = { id: "0007", by: "coordinator", code: "q-7f3k", words: "yellow-bear", text: "pick one", state: "open" };
  const sig = { now: T0, requests: new Map(), open: w.request === true ? [request] : [], waits: [], failures: new Map(w.failure === "limit" ? [[CO, { kind: "limit" }]] : []) };
  return { board: { braids: [card], programmes }, t3, sig };
}

/** A usage source: the context, warm or cold or unknown, and the newest turn `idle` minutes before `now`. */
const usage = (context: number, warm: boolean | null, idleMin: number, now = T0, thread = CO) => (id: string) => (id === thread ? { context, warm, lastAt: now.getTime() - idleMin * 60_000 } : null);

function sender() {
  const sent: { thread: string; text: string }[] = [];
  let fail = 0;
  const t3 = (_root: string, args: readonly string[]) => {
    assert.deepEqual(args.slice(0, 2), ["thread", "send"]);
    if (fail > 0) {
      fail--;
      return Promise.resolve({ status: 1, stdout: "", stderr: "t3 is not running" });
    }
    sent.push({ thread: args[2] as string, text: args[3] as string });
    return Promise.resolve({ status: 0, stdout: "", stderr: "" });
  };
  return { t3, sent, failNext: (n: number) => (fail = n) };
}

function mcp() {
  const calls: { name: string; args: any }[] = [];
  let fail = 0;
  return {
    calls,
    failNext: (n: number) => (fail = n),
    client: {
      call: () => Promise.resolve({}),
      callTool: (name: string, args: any) => {
        if (fail > 0) {
          fail--;
          return Promise.reject(new Error("T3 unreachable"));
        }
        calls.push({ name, args });
        return Promise.resolve({});
      },
    },
  };
}

interface Rig {
  root: string;
  s: ReturnType<typeof sender>;
  m: ReturnType<typeof mcp>;
  handoff: { coordinator: string | null; pm: string | null };
  /** Runs inside each send of the ask (a thread writing its hand-off while the message is delivered). */
  duringSend: (() => void) | null;
  /** False: the valve gets no clock and uses the wall clock for `asked`. */
  useClock: boolean;
  warnings: string[];
  /** `use`: the usage the cached source gives; `fresh`: what a read past the cache gives (the same unless given). */
  run(w: World, when: Date, use?: any, signedIn?: boolean, fresh?: any): Promise<void>;
  /** How many reads past the cache the valve made. */
  freshReads: number;
  rec(thread?: string): any;
}

function rig(root = repo(), handoffs?: any): Rig {
  const s = sender();
  const m = mcp();
  const handoff = { coordinator: null as string | null, pm: null as string | null };
  const warnings: string[] = [];
  const r: Rig = {
    root,
    s,
    m,
    handoff,
    duringSend: null,
    useClock: true,
    warnings,
    freshReads: 0,
    async run(w, when, use = null, signedIn = true, fresh = use) {
      const source = (now?: boolean) => {
        if (now === true) {
          r.freshReads++;
          return fresh;
        }
        return use;
      };
      const step = V.valve({ t3: (...a: Parameters<typeof s.t3>) => { r.duringSend?.(); return s.t3(...a); }, ...(r.useClock ? { clock: () => when } : {}), mcp: () => (signedIn ? m.client : null), limits: () => LIM, usage: source, handoffs: handoffs ?? { coordinator: () => Promise.resolve(handoff.coordinator), pm: () => Promise.resolve(handoff.pm) } });
      const { board: b, t3, sig } = board(w);
      await step({ root, good: { board: b, t3, sig } }, when, (line: string) => void warnings.push(line));
    },
    rec: (thread = CO) => V.readValve(root)[thread],
  };
  return r;
}

test("the mark: below the limit none, at and past it the count and the limit; the default and a BRAID.md value; a bad value names its key", () => {
  const mark = (items: number, lim = LIM) => {
    const { board: b, t3, sig } = board({ items });
    return V.markLong(b, t3, sig, null, lim, {}, T0).braids[0].valve ?? null;
  };
  assert.equal(mark(2999), null);
  assert.equal(mark(3000), "Long thread: 3,000 items (hand-off due past 3,000)");
  assert.equal(mark(3214), "Long thread: 3,214 items (hand-off due past 3,000)");
  const defaults = V.valveLimits(repo("---\nmain: main\n---\n"));
  assert.deepEqual(defaults, { items: 3000, context: 300000, idleMs: 45 * 60_000 });
  const set = V.valveLimits(repo("---\nlimits:\n  thread-items: 2500\n  handoff-context: 200000\n  handoff-idle: 30\n---\n"));
  assert.deepEqual(set, { items: 2500, context: 200000, idleMs: 30 * 60_000 });
  assert.equal(mark(2600, set), "Long thread: 2,600 items (hand-off due past 2,500)");
  assert.throws(() => V.valveLimits(repo("---\nlimits:\n  thread-items: many\n---\n")), /limits\.thread-items/);
  assert.throws(() => V.valveLimits(repo("---\nlimits:\n  handoff-context: -5\n---\n")), /limits\.handoff-context/);
  assert.throws(() => V.valveLimits(repo("---\nlimits:\n  handoff-idle: 90\n---\n")), /limits\.handoff-idle/);
});

test("a PM thread past the limit marks its programme; an unknown count or a Done card marks nothing", () => {
  const { board: b, t3, sig } = board({ pm: { items: 4000 } });
  assert.equal(V.markLong(b, t3, sig, null, LIM, {}, T0).programmes[0].valve, "Long thread: 4,000 items (hand-off due past 3,000)");
  const unknown = board({ items: null });
  assert.equal(V.markLong(unknown.board, unknown.t3, unknown.sig, null, LIM, {}, T0).braids[0].valve ?? null, null);
  const done = board({ items: 5000 });
  done.board.braids[0].lane = "Done";
  assert.equal(V.markLong(done.board, done.t3, done.sig, null, LIM, {}, T0).braids[0].valve ?? null, null);
});

test("a coordinator isn't watched while one of its braid's threads isn't asked about yet", () => {
  const { board: b, t3, sig } = board();
  const who = (unasked?: string[]) => V.watched(b, { ...t3, ...(unasked === undefined ? {} : { unasked: new Set(unasked) }) }, sig, null).map((x: any) => x.who);
  assert.deepEqual(who(), ["0007"]);
  assert.deepEqual(who(["0008"]), ["0007"], "another braid's threads don't matter");
  assert.deepEqual(who(["0007"]), []);
});

test("the cache trigger: over the context, idle long enough and warm; not under it, not idle long enough, not cold, not unknown", () => {
  const on = (u: any) => V.cacheOn(u, undefined, LIM, T0);
  const warmAt = (context: number, idleMin: number, warm: boolean | null = true) => ({ context, warm, lastAt: T0.getTime() - idleMin * 60_000 });
  assert.equal(on(warmAt(300_000, 45)), true);
  assert.equal(on(warmAt(840_000, 50)), true);
  assert.equal(on(warmAt(299_999, 50)), false, "under the context limit");
  assert.equal(on(warmAt(400_000, 44)), false, "not idle long enough");
  assert.equal(on(warmAt(400_000, 50, false)), false, "a cold cache: the ask would re-read uncached");
  assert.equal(on(warmAt(400_000, 50, null)), false, "no expiry known");
  assert.equal(on({ context: 400_000, warm: true, lastAt: null }), false, "no last activity known");
  assert.equal(on(null), false, "usage not known");
  const { board: b, t3, sig } = board();
  assert.equal(V.markLong(b, t3, sig, usage(412_000, true, 47), LIM, {}, T0).braids[0].valve, "Large context: 412k tokens (hand-off due past 300k), idle 47 min, cache warm");
});

test("the cache trigger sends the hand-off message once; a smaller context, a short idle or a cold cache sends nothing", async () => {
  for (const [name, use] of [
    ["smaller", usage(200_000, true, 50)],
    ["short idle", usage(400_000, true, 20)],
    ["cold", usage(400_000, false, 50)],
    ["unknown", usage(400_000, null, 50)],
    ["no usage", null],
  ] as const) {
    const r = rig();
    await r.run({}, T0, use);
    assert.equal(r.s.sent.length, 0, name);
    assert.equal(r.rec(), undefined, name);
  }
  const r = rig();
  await r.run({}, T0, usage(400_000, true, 50));
  assert.equal(r.s.sent.length, 1);
  assert.equal(r.s.sent[0]?.thread, CO);
  assert.match(r.s.sent[0]?.text ?? "", /^From the board: your context is over 300k tokens and idle for 45 minutes; .*Write your hand-off now, as the hand-off reference of the braid skill says/);
  assert.equal(r.rec().trigger, "cache");
  assert.equal(r.rec().context, 400_000);
  await r.run({}, at(1), usage(400_000, true, 51, at(1)));
  assert.equal(r.s.sent.length, 1, "once per crossing");
});

test("the ask has no quote or shell character, and says whether the board will start the fresh session", () => {
  const w = { kind: "coordinator", who: "0007", thread: CO, programme: "p", ref: null, items: 3500, usage: null, unsafe: {} };
  for (const trigger of ["size", "cache"]) {
    for (const can of [true, false]) {
      const text = V.handoffMessage(w, trigger, LIM, can);
      assert.doesNotMatch(text, /["'%^&|<>!`\r\n]/, text);
      assert.match(text, can ? /The board starts your fresh session/ : /cannot start a fresh session here/);
    }
  }
  const pm = V.handoffMessage({ ...w, kind: "pm", who: "p" }, "size", LIM, true);
  assert.match(pm, /pm\/p\/handoffs\/ on the branch pm\/p/);
});

test("the safe moment: each condition alone withholds the size trigger's send", async () => {
  const cases: [string, World][] = [
    ["the thread runs", { items: 3500, state: "running" }],
    ["the thread is listed running", { items: 3500, coordinator: "running" }],
    ["a child runs", { items: 3500, child: true }],
    ["the braid is held or paused", { items: 3500, pause: true }],
    ["its last run stopped on a usage limit", { items: 3500, failure: "limit" }],
    ["its own request is open", { items: 3500, request: true }],
  ];
  for (const [name, w] of cases) {
    const r = rig();
    await r.run(w, T0);
    assert.equal(r.s.sent.length, 0, name);
    assert.equal(r.rec(), undefined, name);
  }
  const r = rig();
  await r.run({ items: 3500 }, T0);
  assert.equal(r.s.sent.length, 1, "safe: sent");
  assert.match(r.s.sent[0]?.text ?? "", /^From the board: your thread is past 3,000 items/);
  assert.equal(r.rec().trigger, "size");
  assert.equal(r.rec().items, 3500);
});

test("the safe moment for the cache trigger: an open request doesn't withhold it, the other conditions do", async () => {
  const use = usage(400_000, true, 50);
  const open = rig();
  await open.run({ request: true }, T0, use);
  assert.equal(open.s.sent.length, 1, "an open request it asked: the case to hand off");
  for (const [name, w] of [
    ["running", { state: "running" }],
    ["a child runs", { child: true }],
    ["paused", { pause: true }],
    ["limit failure", { failure: "limit" }],
  ] as [string, World][]) {
    const r = rig();
    await r.run(w, T0, use);
    assert.equal(r.s.sent.length, 0, name);
  }
});

test("a PM: running, held or a live checker withhold; its open request withholds the size trigger only", async () => {
  for (const [name, pm, use, sends] of [
    ["running", { state: "running", items: 3500 }, null, 0],
    ["held", { hold: true, items: 3500 }, null, 0],
    ["open request, size", { asks: true, items: 3500 }, null, 0],
    ["open request, cache", { asks: true, items: 10 }, usage(400_000, true, 50, T0, PM), 1],
    ["safe, size", { items: 3500 }, null, 1],
  ] as [string, NonNullable<World["pm"]>, any, number][]) {
    const r = rig();
    await r.run({ coordinator: "none", pm }, T0, use);
    assert.equal(r.s.sent.filter((x) => x.thread === PM).length, sends, name);
  }
});

test("a failed send records nothing and is tried again at the next refresh", async () => {
  const r = rig();
  r.s.failNext(1);
  await r.run({ items: 3500 }, T0);
  assert.equal(r.s.sent.length, 0);
  assert.equal(r.rec(), undefined);
  assert.match(r.warnings[0] ?? "", /the hand-off ask to the 0007 coordinator failed \(t3 is not running\); retrying/);
  await r.run({ items: 3500 }, at(1));
  assert.equal(r.s.sent.length, 1);
  assert.notEqual(r.rec(), undefined);
});

test("a second board of the project skips what the first recorded", async () => {
  const first = rig();
  await first.run({ items: 3500 }, T0);
  const second = rig(first.root);
  await second.run({ items: 3500 }, at(1));
  assert.equal(first.s.sent.length, 1);
  assert.equal(second.s.sent.length, 0);
});

test("no restart without a newer hand-off: the mark stays and says the hand-off is missing", async () => {
  const r = rig();
  r.handoff.coordinator = "2026-12-01T0900Z-after-A.md";
  await r.run({ items: 3500 }, T0);
  assert.equal(r.rec().handoff, "2026-12-01T0900Z-after-A.md");
  // The thread ran its turn and is idle again, and wrote nothing new.
  await r.run({ items: 3520 }, at(5));
  assert.equal(r.m.calls.length, 0, "no restart");
  assert.notEqual(r.rec().missing, null);
  const { board: b, t3, sig } = board({ items: 3520 });
  assert.equal(V.markLong(b, t3, sig, null, LIM, V.readValve(r.root), at(5)).braids[0].valve, "Long thread: 3,520 items (hand-off due past 3,000) · hand-off missing (asked 10:00 UTC)");
  // A hand-off dated before the ask is no newer one either.
  r.handoff.coordinator = "2026-12-04T0930Z-daily.md";
  await r.run({ items: 3520 }, at(6));
  assert.equal(r.m.calls.length, 0);
  assert.equal(r.s.sent.length, 1, "asked once");
});

/** A repository with braid 0007 and one hand-off in its own folder, older than the ask, read as the running board reads it (0193/A). */
function onRecord() {
  const root = repo();
  const old = join(root, "braids", "0007-long", "handoffs");
  mkdirSync(old, { recursive: true });
  writeFileSync(join(root, "braids", "0007-long", "brief.md"), "---\nid: '0007'\ntitle: \"Long\"\nstatus: Working\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n");
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: root });
  git("config", "user.name", "t");
  git("config", "user.email", "t@example.com");
  const put = (name: string) => {
    writeFileSync(join(old, name), "State: x.\n");
    git("add", "-A", "braids");
    git("commit", "-q", "-m", name);
  };
  put("2026-12-01T0900Z-after-A.md");
  const record = (minutes: number, more: object = {}) => H.sendHandoff(root, { number: "0007", moment: "limit", thread: CO, text: "State: x.", at: at(minutes), ...more });
  return { r: rig(root, V.repoHandoffs), put, record };
}

test("the only newer hand-off is on the record branch: the fresh session starts from it; an older one on the braid branch or a worker's checkpoint is no newer one", async () => {
  const { r, put, record } = onRecord();
  await r.run({ items: 3500 }, T0);
  assert.equal(r.s.sent.length, 1);
  assert.match(r.s.sent[0]?.text ?? "", /braid handoff 0007 --moment limit --file - .*commit no file/);
  assert.equal(r.rec().handoff, "2026-12-01T0900Z-after-A.md");
  // One written before the ask reaches the braid branch after it.
  put("2026-12-04T0930Z-daily.md");
  await r.run({ items: 3520 }, at(3));
  assert.equal(r.m.calls.length, 0, "older than the ask");
  assert.notEqual(r.rec().missing, null);
  record(4, { item: "0007/A", moment: "checkpoint" });
  await r.run({ items: 3520 }, at(5));
  assert.equal(r.m.calls.length, 0, "a checkpoint is not the coordinator's hand-off");
  record(6);
  await r.run({ items: 3520 }, at(7));
  assert.equal(r.m.calls.length, 1, "restarted");
  assert.match(r.m.calls[0]?.args.message, /2026-12-04T100600Z-limit\.md/);
  assert.equal(r.s.sent.length, 1, "asked once");
});

test("a newer hand-off in the braid's own folder, as written before, still starts the fresh session", async () => {
  const { r, put } = onRecord();
  await r.run({ items: 3500 }, T0);
  put("2026-12-04T1002Z-limit.md");
  await r.run({ items: 3520 }, at(3));
  assert.equal(r.m.calls.length, 1);
  assert.match(r.m.calls[0]?.args.message, /2026-12-04T1002Z-limit\.md/);
});

test("a hand-off written during the send is newer than the baseline read before it: the thread is restarted, not marked missing", async () => {
  const r = rig();
  r.handoff.coordinator = "2026-12-01T0900Z-after-A.md";
  r.duringSend = () => {
    r.handoff.coordinator = "2026-12-04T1000Z-limit.md";
  };
  await r.run({ items: 3500 }, T0);
  r.duringSend = null;
  assert.equal(r.rec().handoff, "2026-12-01T0900Z-after-A.md", "the baseline is the file before the send");
  assert.equal(r.rec().asked, T0.toISOString());
  await r.run({ items: 3520 }, at(3));
  assert.equal(r.m.calls.length, 1, "restarted");
  assert.equal(r.rec().missing, null);
  assert.equal(r.rec().fresh, at(3).toISOString());
});

test("without a clock, asked is the wall clock at the send, not the refresh time", async () => {
  const r = rig();
  r.useClock = false;
  const before = Date.now();
  await r.run({ items: 3500 }, T0);
  const asked = Date.parse(r.rec().asked);
  assert.ok(asked >= before && asked <= Date.now(), "taken at the send");
  assert.notEqual(asked, T0.getTime());
});

test("the restart with a newer hand-off: t3_thread_send with freshContext and the resume text, once; a new crossing counts from it", async () => {
  const r = rig();
  await r.run({ items: 3500, programme: "p" }, T0);
  r.handoff.coordinator = "2026-12-04T1003Z-limit.md";
  // Not while it runs or a child runs.
  await r.run({ items: 3510, programme: "p", state: "running" }, at(2));
  await r.run({ items: 3510, programme: "p", child: true }, at(2));
  // Nor while the braid is paused or held.
  await r.run({ items: 3510, programme: "p", pause: true }, at(3));
  assert.equal(r.m.calls.length, 0);
  // Its own open hand-off request doesn't hold the restart back.
  await r.run({ items: 3520, programme: "p", request: true }, at(4));
  assert.equal(r.m.calls.length, 1);
  const call = r.m.calls[0];
  assert.equal(call?.name, "t3_thread_send");
  assert.equal(call?.args.threadId, CO);
  assert.equal(call?.args.freshContext, true);
  assert.equal(call?.args.mode, "queue");
  assert.equal(call?.args.message, "Fresh session for braid 0007. Reread your skills (braid), run braid view 0007 and braid handoff 0007 (prints the newest hand-off, 2026-12-04T1003Z-limit.md, from wherever the braid lives, so it works on the main checkout; only that one, not the older ones); continue from its next step; don't redo finished work; ask the PM if anything is unclear.");
  assert.equal(r.rec().fresh, at(4).toISOString());
  assert.equal(r.rec().items, 3520);
  await r.run({ items: 3600 }, at(10));
  assert.equal(r.m.calls.length, 1, "restarted once");
  assert.equal(r.s.sent.length, 1, "no new ask: counted from the restart");
  await r.run({ items: 6520 }, at(600));
  assert.equal(r.s.sent.length, 2, "a new crossing: asked again");
});

test("no restart while the PM is held or runs", async () => {
  const r = rig();
  await r.run({ coordinator: "none", pm: { items: 3500 } }, T0);
  r.handoff.pm = "2026-12-04T1002Z-daily.md";
  await r.run({ coordinator: "none", pm: { items: 3510, hold: true } }, at(3));
  await r.run({ coordinator: "none", pm: { items: 3510, state: "running" } }, at(3));
  assert.equal(r.m.calls.length, 0);
  assert.equal(r.rec(PM).fresh, null);
  await r.run({ coordinator: "none", pm: { items: 3510 } }, at(4));
  assert.equal(r.m.calls.length, 1, "restarted once safe");
});

test("right before the restart the usage is read past its cache: a thread started fresh elsewhere within the cached minute is not started again", async () => {
  const r = rig();
  await r.run({}, T0, usage(400_000, true, 50));
  r.handoff.coordinator = "2026-12-04T1001Z-limit.md";
  // The cached read still shows the old, large context; the read now shows the PM's fresh session.
  await r.run({}, at(3), usage(400_000, true, 53, at(3)), true, usage(20_000, true, 0, at(3)));
  assert.equal(r.freshReads, 1);
  assert.equal(r.m.calls.length, 0, "not started a second time");
  assert.equal(r.rec().fresh, at(3).toISOString());
  // Without such a session, the read now shows the same and the restart goes.
  const other = rig();
  await other.run({}, T0, usage(400_000, true, 50));
  other.handoff.coordinator = "2026-12-04T1001Z-limit.md";
  await other.run({}, at(3), usage(400_000, true, 53, at(3)));
  assert.equal(other.freshReads, 1);
  assert.equal(other.m.calls.length, 1);
});

test("a PM's restart reads its plan branch's hand-off and sends the PM's resume text", async () => {
  const r = rig();
  await r.run({ coordinator: "none", pm: { items: 3500 } }, T0);
  r.handoff.pm = "2026-12-04T1002Z-daily.md";
  await r.run({ coordinator: "none", pm: { items: 3510 } }, at(3));
  assert.equal(r.m.calls[0]?.args.threadId, PM);
  assert.equal(r.m.calls[0]?.args.message, 'Fresh session for programme p. Reread your skills (braid-pm), check out the branch pm/p in a worktree and do "Resuming" from its plan file and pm/p/handoffs/2026-12-04T1002Z-daily.md (only that one); continue from its Next; don\'t redo finished work.');
});

test("a failed restart records nothing and is tried again; signed out, there is no restart and the mark says to start it by hand", async () => {
  const r = rig();
  await r.run({ items: 3500 }, T0);
  r.handoff.coordinator = "2026-12-04T1001Z-limit.md";
  r.m.failNext(1);
  await r.run({ items: 3510 }, at(2));
  assert.equal(r.rec().fresh, null);
  assert.match(r.warnings.at(-1) ?? "", /fresh-session start of the 0007 coordinator failed \(T3 unreachable\)/);
  await r.run({ items: 3510 }, at(3));
  assert.equal(r.m.calls.length, 1);
  assert.notEqual(r.rec().fresh, null);

  const out = rig();
  await out.run({ items: 3500 }, T0, null, false);
  assert.match(out.s.sent[0]?.text ?? "", /cannot start a fresh session here/);
  out.handoff.coordinator = "2026-12-04T1001Z-limit.md";
  await out.run({ items: 3510 }, at(3), null, false);
  assert.equal(out.m.calls.length, 0);
  assert.equal(out.rec().manual, true);
  const { board: b, t3, sig } = board({ items: 3510 });
  assert.match(V.markLong(b, t3, sig, null, LIM, V.readValve(out.root), at(3)).braids[0].valve, /start it fresh by hand \(the board isn't signed in to T3\)$/);
});

test("a thread started fresh elsewhere (its context dropped) is not restarted again; a cache crossing needs a turn after the fresh session", async () => {
  const r = rig();
  await r.run({}, T0, usage(400_000, true, 50));
  r.handoff.coordinator = "2026-12-04T1001Z-limit.md";
  // The PM started it fresh: the newest turn is small.
  await r.run({}, at(5), usage(30_000, true, 1, at(5)));
  assert.equal(r.m.calls.length, 0);
  assert.notEqual(r.rec().fresh, null);
  // Usage still read from before the fresh session never triggers.
  const rec = r.rec();
  assert.equal(V.cacheOn({ context: 400_000, warm: true, lastAt: Date.parse(rec.fresh) - 1 }, rec, LIM, at(120)), false);
  assert.equal(V.cacheOn({ context: 400_000, warm: true, lastAt: Date.parse(rec.fresh) + 60_000 }, rec, LIM, at(120)), true);
});

test("hand-off names: dated by their UTC time; newer means another name not dated before the ask's minute", () => {
  assert.equal(V.handoffTime("2026-12-03T1015Z-after-A.md"), Date.parse("2026-12-03T10:15:00Z"));
  assert.equal(V.handoffTime("2026-12-03T10:15:30Z-daily.md"), Date.parse("2026-12-03T10:15:30Z"));
  assert.equal(V.handoffTime("notes.md"), null);
  const rec = { asked: "2026-12-03T10:15:40.000Z", handoff: "2026-12-01T0900Z-daily.md" };
  assert.equal(V.isNewer("2026-12-03T1015Z-limit.md", rec), true);
  assert.equal(V.isNewer("2026-12-03T1014Z-limit.md", rec), false);
  assert.equal(V.isNewer("2026-12-01T0900Z-daily.md", rec), false);
  assert.equal(V.isNewer(null, rec), false);
});

test("the usage index finds a thread by its app id, takes the provider thread with the newest turn, and the source reads at most once a minute", () => {
  const row = (id: string, context: number, lastAt: number) => ({ id, appIds: [CO, "other"], contextNow: context, cacheWarm: true, lastAt });
  const of = V.usageIndex([row("old", 800_000, 1000), row("new", 20_000, 2000)]);
  assert.deepEqual(of(CO), { context: 20_000, warm: true, lastAt: 2000 });
  assert.equal(of("nobody"), null);
  let reads = 0;
  const source = V.t3dbUsage(() => {
    reads++;
    return { threads: [row("a", 1, 1)], capped: false };
  });
  source();
  source();
  assert.equal(reads, 1);
  source(true);
  assert.equal(reads, 2, "a read asked fresh passes the cache");
  assert.equal(V.t3dbUsage(() => ({ unavailable: "database file not found" }))(), null);
});

test("the valve's records live in the alarm clock under valve <thread>; a broken one is read as none", () => {
  const root = repo();
  const rec = { kind: "coordinator", who: "0007", trigger: "size", asked: T0.toISOString(), items: 3500, context: null, handoff: null, fresh: null, missing: null, manual: false };
  mkdirSync(join(root, ".braid"));
  writeFileSync(join(root, ".braid", "broke.json"), JSON.stringify({ [V.valveKey(CO)]: JSON.stringify(rec), "0007 stalled": T0.toISOString(), "valve bad": "{" }));
  const read = V.readValve(root);
  assert.deepEqual(Object.keys(read), [CO]);
  assert.deepEqual(read[CO], rec);
  assert.equal(JSON.parse(readFileSync(join(root, ".braid", "broke.json"), "utf8"))["0007 stalled"], T0.toISOString());
});

/**
 * The real board's path: the ask is `queued` and delivered at the end of refresh 1; the thread then writes its hand-off while the
 * valve sees it working (or otherwise not at a safe moment, or without a usage read); the ask is answered "sent" from the gate's
 * memory only at a later refresh. The record must hold the baseline and time of the first reading.
 */
type Phase = { w: World; use?: (when: Date) => any };
const hot = (idleMin: number) => (when: Date) => usage(400_000, true, idleMin, when);
const GATE_CASES: [string, { first: Phase; between: Phase[] }][] = [
  ["size, idle between delivery and sent", { first: { w: { items: 3500 } }, between: [{ w: { items: 3500 } }] }],
  ["size, the thread is running", { first: { w: { items: 3500 } }, between: [{ w: { items: 3500, coordinator: "running" } }, { w: { items: 3500, coordinator: "running" } }, { w: { items: 3500 } }] }],
  ["size, an open request", { first: { w: { items: 3500 } }, between: [{ w: { items: 3500, request: true } }, { w: { items: 3500 } }] }],
  ["size, an agent runs", { first: { w: { items: 3500 } }, between: [{ w: { items: 3500, child: true } }, { w: { items: 3500 } }] }],
  ["cache, the thread runs, then is idle with recent activity (the trigger is off)", { first: { w: { items: 2000 }, use: hot(50) }, between: [{ w: { items: 2000, coordinator: "running" }, use: hot(0) }, { w: { items: 2000 }, use: hot(1) }] }],
  ["cache, idle with recent activity right after the delivery", { first: { w: { items: 2000 }, use: hot(50) }, between: [{ w: { items: 2000 }, use: hot(1) }] }],
  ["cache, no usage read for a refresh", { first: { w: { items: 2000 }, use: hot(50) }, between: [{ w: { items: 2000 }, use: () => null }, { w: { items: 2000 }, use: hot(2) }] }],
];
for (const [name, c] of GATE_CASES) {
  test(`through the real notice gate, ${name}: the record keeps the baseline and time of the first reading and the thread restarts`, async () => {
    const { noticeGate } = await load("../../dist/board/notices.js");
    const root = repo();
    const sent: string[] = [];
    const gate = noticeGate((_r: string, args: readonly string[]) => {
      sent.push(args[2] as string);
      return Promise.resolve({ status: 0, stdout: "", stderr: "" });
    }, { flushAfterMs: 0 });
    let newest: string | null = "2026-12-01T0900Z-after-A.md";
    let clock = T0;
    let use: any = null;
    const step = V.valve({ t3: gate.run, clock: () => clock, mcp: () => mcp().client, limits: () => LIM, usage: () => use, handoffs: { coordinator: () => Promise.resolve(newest), pm: () => Promise.resolve(null) } });
    const refresh = async (when: Date, p: Phase): Promise<void> => {
      clock = when;
      use = p.use?.(when) ?? null;
      const { board: b, t3, sig } = board(p.w);
      await step({ root, good: { board: b, t3, sig } }, when, () => undefined);
      await gate.flush(when);
    };
    await refresh(T0, c.first);
    assert.equal(sent.length, 1, "the ask was delivered at the end of the first refresh");
    assert.equal(V.readValve(root)[CO], undefined, "the queued answer records nothing");
    newest = "2026-12-04T1000Z-limit.md"; // the thread writes its hand-off after the ask
    let n = 1;
    for (const p of c.between) {
      await refresh(at(n++ * 0.5), p);
    }
    assert.equal(sent.length, 1, "one ask only");
    const rec = V.readValve(root)[CO];
    assert.ok(rec !== undefined, "the ask is recorded once the gate answers sent");
    assert.equal(rec.handoff, "2026-12-01T0900Z-after-A.md", "the baseline is the file before the ask, not the hand-off written after it");
    assert.equal(rec.asked, T0.toISOString());
    const last = c.between.at(-1) as Phase;
    await refresh(at(n + 2), last);
    assert.equal(V.readValve(root)[CO].missing, null, "the new hand-off counts as newer");
    assert.notEqual(V.readValve(root)[CO].fresh, null, "restarted");
  });
}
