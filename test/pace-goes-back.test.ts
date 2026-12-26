// 0135/K: too many at work: who goes back first, the mark, the refused launch and the kept place. Temporary homes only.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string): Promise<any> => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const O = await load("../dist/pace/order.js");
const G = await load("../dist/pace/gate.js");
const S = await load("../dist/pace/state.js");
const T = await load("../dist/pace/tick.js");
const { paceCommand } = await load("../dist/commands/pace.js");
const Log = await load("../dist/pace/log.js");
const V = await load("../dist/board/pace-view.js");
const Life = await load("../dist/braids/lifecycle.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-back-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
let n = 0;
const fresh = (name: string): string => {
  const d = join(scratch, `${name}-${++n}`);
  mkdirSync(d, { recursive: true });
  return d;
};
const P = "Claude_Everix";
const T0 = Date.parse("2026-12-26T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0 + minutes * 60_000);
const iso = (minutes: number): string => at(minutes).toISOString();
const root = fresh("shop");
writeFileSync(join(root, "BRAID.md"), `---\nmodels:\n  worker: ${P} / claude-sonnet-5-5 / effort=medium\n---\n`);

function lease(home: string, when: Date, provider = P): void {
  mkdirSync(join(home, "acting"), { recursive: true });
  writeFileSync(join(home, "acting", `provider-${provider}.json`), JSON.stringify({ key: `provider-${provider}`, label: provider, board: "b", pid: process.pid, port: 1, started: when.toISOString(), heartbeat: when.toISOString() }));
}
/** A home with `places` places that stays at that number (`min` and `max`). */
function homeWith(places: number, { mode = "on", settings = {} }: { mode?: string; settings?: object } = {}): string {
  const home = fresh("home");
  writeFileSync(join(home, "limits.json"), JSON.stringify({ version: 1, sessionLeft: 2, weeklyLeft: 2 }));
  writeFileSync(join(home, "pace.json"), JSON.stringify({ version: 1, mode, settings: { min: places, max: places, ...settings }, providers: { [P]: { places, takenAt: iso(0) } } }));
  lease(home, at(0));
  return home;
}
const stateOf = (home: string): any => S.readPace(home).providers[P];
const taken = (home: string): string[] => stateOf(home).taken.map((t: any) => t.id);
const back = (home: string): string[] => stateOf(home).taken.filter((t: any) => t.goesBack === true).map((t: any) => t.id).sort();

interface Braid {
  readonly id: string;
  /** Minutes before now it was started. */
  readonly age: number;
  /** Strand statuses by letter; absent: a story. */
  readonly strands?: Record<string, string>;
  readonly programme?: string;
  /** The minute its done strands were merged. */
  readonly merged?: number;
  readonly held?: boolean;
}
/** A project's snapshot at `minute`, a worker on each Working item. */
function snapshot(minute: number, braids: readonly Braid[]): any {
  const items = braids.flatMap((b) => (b.strands === undefined ? [[b.id, "Working"]] : Object.entries(b.strands).map(([l, s]) => [`${b.id}/${l}`, s])));
  const card = (id: string, status: string, b: Braid) => ({
    id,
    status,
    lane: status === "Done" ? "Done" : status === "Working" ? "In Progress" : "To Do",
    pr: status === "Done" ? { state: "merged", mergedAt: iso(b.merged ?? -600) } : null,
    running: status === "Working",
    activity: status === "Working" ? "agent" : null,
    need: null,
    pause: null,
    heldFrom: null,
    queue: null,
    strands: [] as unknown[],
  });
  const programmes = [...new Set(braids.flatMap((b) => b.programme ?? []))];
  return {
    braids: braids.map((b) => ({ number: b.id, brief: { status: "Working", labels: [], dependencies: [] }, source: null, logs: [], strands: Object.entries(b.strands ?? {}).map(([letter, status]) => ({ letter, brief: { status, labels: [], dependencies: [] }, source: null, logs: [] })) })),
    github: { status: { state: "ok" }, prs: new Map() },
    t3: { status: { state: "ok" }, threads: new Map(items.filter(([, s]) => s === "Working").map(([id]) => [id, [{ id: `w-${id}`, role: "worker", provider: P, pending: 0, link: null }]])), states: new Map() },
    sig: {
      now: at(minute),
      lifecycle: new Map(braids.map((b) => [b.id, { id: b.id, events: [{ kind: "started", at: iso(-b.age) }] }])),
      plans: programmes.map((slug) => ({ slug, branch: `pm/${slug}`, plan: { state: "running", queue: [], rows: braids.filter((b) => b.programme === slug).map((b) => ({ braid: b.id })) } })),
    },
    board: {
      braids: braids.map((b) => ({ ...card(b.id, "Working", b), ...(b.held === true ? { heldWith: { programme: b.programme } } : {}), strands: Object.entries(b.strands ?? {}).map(([letter, status]) => card(`${b.id}/${letter}`, status, b)) })),
      limits: null,
    },
  };
}
function tick(home: string, minute: number, braids: readonly Braid[], waiters: readonly object[] = [], served = [{ name: "shop" }]): void {
  T.paceTick([{ name: "shop", root, good: snapshot(minute, braids) }], at(minute), () => true, { home, caches: join(home, "caches"), served, waiters: () => waiters });
  lease(home, at(minute));
}
const two = { A: "Working", B: "Planned" };
/** Every braid here has strand A at work or done, and B and C not started. */
const ask = (item: string, finished: readonly string[] = [], unstarted = [1, 2, 3, 4, 5].flatMap((i) => [`000${i}/B`, `000${i}/C`])) => ({ provider: P, project: "shop", item, programme: "one", started: true, finished: new Set(finished), unstarted: new Set(unstarted) });
const launch = (home: string, minute: number, item: string, finished: readonly string[] = [], goes: string | null = null): any => G.claimPlace(ask(item, finished), goes, { home, now: at(minute) });

/** Five braids of two strands at work: 0001 started first, 0005 last. */
const FIVE: readonly Braid[] = [1, 2, 3, 4, 5].map((i) => ({ id: `000${i}`, age: 600 - i * 60, strands: two, programme: "one" }));
const merged = (braids: readonly Braid[], id: string, minute: number): Braid[] => braids.map((b) => (b.id === id ? { ...b, strands: { A: "Done", B: "Planned" }, merged: minute } : b));

test("the order: started first or closest to done; equals and an unknown start; the same braids marked differently", () => {
  const rank = (braid: string, startedAt: number | undefined, left: number) => ({ project: "shop", braid, programme: "one", ...(startedAt === undefined ? {} : { startedAt }), left });
  const ranks = [rank("0001", 10, 3), rank("0002", 20, 1), rank("0003", 30, 1), rank("0004", undefined, 1)];
  const order = (rule: string) => [...ranks].sort(O.higher(rule)).map((r: any) => r.braid);
  assert.deepEqual(order("started"), ["0001", "0002", "0003", "0004"]);
  assert.deepEqual(order("done"), ["0002", "0003", "0004", "0001"]);
  const places = ranks.map((r) => ({ project: "shop", id: r.braid }));
  const goes = (rule: string) => O.goingBack(places, 2, ranks, rule).map((t: any) => t.id);
  assert.deepEqual([goes("started"), goes("done")], [["0004", "0003"], ["0001", "0004"]]);
  assert.deepEqual(O.goingBack(places, 0, ranks, "started"), []);
});

test("the programme with most places in use gives one each time; of equals the one whose lowest braid started last; braids without one are a group", () => {
  const rank = (braid: string, programme: string | null, startedAt: number) => ({ project: "shop", braid, programme, startedAt, left: 1 });
  const goes = (ranks: any[], excess: number) => O.goingBack(ranks.map((r) => ({ project: "shop", id: r.braid })), excess, ranks, "started").map((t: any) => t.id);
  const many = [rank("0001", "one", 1), rank("0002", "one", 2), rank("0003", "one", 3), rank("0004", "two", 4), rank("0005", "two", 5)];
  assert.deepEqual(goes(many, 3), ["0003", "0005", "0002"]);
  assert.deepEqual(goes([rank("0001", null, 9), rank("0002", null, 1), rank("0003", "one", 5)], 1), ["0001"]);
});

test("a sent-back braid stands behind the started braids of its line that are higher, else first", () => {
  const rank = (startedAt: number) => ({ project: "shop", braid: "0009", programme: null, startedAt, left: 1 });
  assert.equal(O.placeInLine([null, null], rank(5), "started"), 1);
  assert.equal(O.placeInLine([rank(1), rank(9), null], rank(5), "started"), 2);
  assert.equal(O.placeInLine([null, rank(1)], rank(5), "started"), 3);
});

test("5 at work and 3 places: the two lowest are marked, and by the other rule two others", () => {
  const home = homeWith(3);
  tick(home, 0, FIVE);
  assert.deepEqual(back(home), ["0004/A", "0005/A"]);
  const done = homeWith(3, { settings: { goesBack: "done" } });
  tick(done, 0, FIVE.map((b) => (b.id === "0001" ? { ...b, strands: { A: "Working", B: "Planned", C: "Planned" } } : b)));
  assert.deepEqual(back(done), ["0001/A", "0005/A"]);
  assert.match(paceCommand(root, [], { home: done, now: at(0) }).stdout, /goes back: closest to done[\s\S]*shop 0001\/A, shop 0005\/A go back to the queue after this step/);
});

for (const order of [["0005", "0001", "0004"], ["0001", "0005", "0002", "0004"]]) {
  test(`strands end in the order ${order.join(", ")}: the marked braids go back, the others go on, and the number comes down to the places`, () => {
    const home = homeWith(3);
    let braids: readonly Braid[] = FIVE;
    let minute = 0;
    tick(home, minute, braids);
    const atWork: number[] = [];
    for (const id of order) {
      braids = merged(braids, id, ++minute);
      const marked = ["0004", "0005"].includes(id);
      // Before the next count, which still shows the finished strand, and the same after it.
      if (minute % 2 === 0) {
        tick(home, minute, braids);
      }
      const answer = launch(home, minute, `${id}/B`, [`${id}/A`]);
      assert.deepEqual([answer.kind, answer.sentBack === true], marked ? ["none", true] : ["has", false], id);
      // A refused braid is back in the line and holds nothing; one that goes on has a worker on its next strand.
      braids = marked ? braids.filter((b) => b.id !== id) : braids.map((b) => (b.id === id ? { ...b, strands: { A: "Done", B: "Working" } } : b));
      tick(home, ++minute, braids);
      atWork.push(taken(home).length);
    }
    assert.equal(atWork.at(-1), 3);
    assert.ok(atWork.every((v, i) => v <= (atWork[i - 1] ?? 5)), atWork.join(" "));
    assert.deepEqual(back(home), []);
    const line = G.askPlace({ ...ask("0009"), started: false }, { home, now: at(minute) });
    assert.equal(line.kind, "none");
  });
}

test("a braid in the line gets nothing while a lower one is still at work, and a second strand beside a running one needs a free place", () => {
  const home = homeWith(3);
  tick(home, 0, FIVE);
  assert.equal(G.askPlace(ask("0009/A"), { home, now: at(0) }).kind, "none");
  assert.equal(launch(home, 0, "0001/B").kind, "none");
  assert.equal(launch(home, 0, "0001/B").sentBack, undefined);
});

test("the kept place is the braid's, whichever strand it starts next, and a second launch beside it needs a free place", () => {
  const home = homeWith(2);
  tick(home, 0, FIVE.slice(0, 2));
  tick(home, 1, merged(FIVE.slice(0, 2), "0001", 1));
  assert.equal(launch(home, 1, "0001/C", ["0001/A"]).kind, "has");
  assert.deepEqual([taken(home), stateOf(home).claims.map((c: any) => c.id)], [["0002/A"], ["0001/C"]]);
  assert.equal(launch(home, 1, "0001/B", ["0001/A"]).kind, "none");
});

test("with the pace only measuring, a merged strand changes the count and the log as before: no place is kept", () => {
  const home = homeWith(2, { mode: "shadow" });
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: join(home, "trace.sqlite"), keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  tick(home, 0, FIVE.slice(0, 2));
  const rows = Log.readPaceLog(0, home).length;
  tick(home, 1, merged(FIVE.slice(0, 2), "0001", 1));
  assert.deepEqual([stateOf(home).taken, stateOf(home).places], [[{ project: "shop", id: "0002/A" }], 2]);
  assert.equal(Log.readPaceLog(0, home).length, rows);
});

test("a lowest braid the count doesn't show yet counts towards the excess, and the lowest counted one is marked", () => {
  const home = homeWith(2);
  tick(home, 0, FIVE.slice(0, 2));
  launch(home, 0, "0005/A", [], "over-places");
  tick(home, 1, FIVE.slice(0, 2));
  assert.deepEqual(back(home), ["0002/A"]);
});

test("another strand than the kept one takes the kept place, also with a place free; a launch that fails gives it back", () => {
  const home = homeWith(3);
  tick(home, 0, FIVE.slice(0, 2));
  tick(home, 1, merged(FIVE.slice(0, 2), "0001", 1));
  const answer = launch(home, 1, "0001/C", ["0001/A"]);
  assert.deepEqual([answer.kind, taken(home), stateOf(home).claims.map((c: any) => c.id)], ["free", ["0002/A"], ["0001/C"]]);
  G.releaseClaim(ask("0001/C", ["0001/A"]), { home, now: at(1) }, answer.released);
  assert.deepEqual([taken(home).sort(), stateOf(home).claims], [["0001/B", "0002/A"], []]);
  tick(home, 2, merged(FIVE.slice(0, 2), "0001", 1));
  assert.deepEqual(taken(home).sort(), ["0001/B", "0002/A"]);
});

test("a strand that goes on in its braid's place is logged as a launch, not a relaunch", () => {
  const home = homeWith(2);
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: join(home, "trace.sqlite"), keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  tick(home, 0, FIVE.slice(0, 2));
  tick(home, 1, merged(FIVE.slice(0, 2), "0001", 1));
  launch(home, 1, "0001/B", ["0001/A"]);
  const row = Log.readPaceLog(0, home).at(-1);
  assert.deepEqual([row.event, row.why, row.strand, row.taken], ["launched", null, "B", 1]);
});

test("a marked braid's next strand on another provider isn't refused: it takes no place of this one", () => {
  const home = homeWith(3);
  tick(home, 0, FIVE);
  lease(home, at(0), "Other");
  S.updatePace((pace: any) => ({ pace: { ...pace, providers: { ...pace.providers, Other: { ...S.NEW_PROVIDER, places: 1, takenAt: iso(0) } } }, result: undefined }), home);
  assert.equal(G.claimPlace({ ...ask("0005/B", ["0005/A"]), provider: "Other" }, null, { home, now: at(0) }).kind, "free");
});

test("the panel's and braid pace's words name a kept place and don't say someone works on it", () => {
  const p = { instanceId: P, runsWorkers: true, places: 1, acting: true, takenAt: iso(0), unread: [], quiet: [], taken: [{ project: "shop", id: "0001/B" }, { project: "shop", id: "0002/A" }], kept: [{ project: "shop", id: "0001/B" }] };
  assert.deepEqual(V.placesNotes(p, at(0), "shop"), ["2 places taken, 1 allowed: nobody is stopped.", "Kept for the next strand, not launched yet: 0001/B."]);
  assert.equal(V.chipPlaces(p), "2 places taken, 1 allowed");
  assert.match(V.queuedNotes({ mode: "on", readAt: iso(0), providers: [{ ...p, next: { project: "shop", id: "0009" } }] }, false)[0], /^Nothing new starts: 2 places taken, 1 allowed\./);
});

test("braid pace says which place is kept, from the records alone", () => {
  const home = homeWith(2);
  tick(home, 0, FIVE.slice(0, 2));
  tick(home, 1, merged(FIVE.slice(0, 2), "0001", 1));
  const shop = join(fresh("records"), "shop");
  mkdirSync(shop);
  writeFileSync(join(shop, "BRAID.md"), readFileSync(join(root, "BRAID.md")));
  const git = (...args: string[]) => assert.equal(spawnSync("git", args, { cwd: shop }).status, 0, args.join(" "));
  git("init", "-q");
  Life.recordEvent(shop, "0001/A", { kind: "done", at: iso(1), pr: 1, merge: null, thread: null });
  const said = () => paceCommand(shop, [], { home, now: at(2) }).stdout;
  assert.match(said(), /Kept for the next strand, not launched yet: (shop )?0001\/B\./);
});

test("a marked braid's strand at work is no next strand", () => {
  const home = homeWith(3);
  tick(home, 0, FIVE);
  assert.equal(launch(home, 0, "0005/A").kind, "has");
});

test("a marked braid's relaunch and a launch over the places go ahead", () => {
  const home = homeWith(3);
  tick(home, 0, FIVE);
  assert.equal(launch(home, 0, "0005/B", [], "over-places").sentBack, true);
  assert.deepEqual(stateOf(home).claims.map((c: any) => c.id), ["0005/B"]);
  assert.deepEqual(back(home), ["0004/A", "0005/A"]);
});

test("a braid stopping for a hold holds no place, so it is among those that go", () => {
  const home = homeWith(3);
  tick(home, 0, FIVE.map((b) => (b.id === "0001" ? { ...b, held: true } : b)));
  assert.deepEqual(back(home), ["0005/A"]);
});

test("nothing is marked, refused or sent back with the mode shadow or off, and nothing marked while a project can't be read", () => {
  for (const mode of ["shadow", "off"]) {
    const home = homeWith(3, { mode });
    tick(home, 0, FIVE);
    assert.deepEqual(stateOf(home).taken?.filter((t: any) => t.goesBack === true) ?? [], [], mode);
    assert.equal(launch(home, 0, "0005/B", ["0005/A"]).kind, "off", mode);
  }
  const home = homeWith(3);
  tick(home, 0, FIVE, [], [{ name: "shop" }, { name: "gone" }]);
  assert.deepEqual(back(home), []);
});

test("a braid keeps its place for 20 minutes between two strands: a waiting braid is offered nothing before", () => {
  const home = homeWith(2);
  const waiting = [{ project: "shop", programme: "two", braid: "0009", started: true, since: iso(-60), provider: P, braids: ["0009"] }];
  const braids = FIVE.slice(0, 2);
  tick(home, 0, braids, waiting);
  const between = merged(braids, "0001", 1);
  for (const minute of [1, 10, 20]) {
    tick(home, minute, between, waiting);
    assert.deepEqual([taken(home).sort(), stateOf(home).turns], [["0001/B", "0002/A"], []], `minute ${minute}`);
  }
  assert.equal(launch(home, 20, "0001/B", ["0001/A"]).kind, "has");
  const idle = homeWith(2);
  tick(idle, 0, braids, waiting);
  tick(idle, 22, between, waiting);
  assert.deepEqual([taken(idle), stateOf(idle).turns.map((t: any) => t.braid)], [["0002/A"], ["0009"]]);
});

test("a merge long after the braid let its place go keeps none, and a story keeps none", () => {
  const home = homeWith(2);
  tick(home, 0, FIVE.slice(1, 2));
  tick(home, 1, merged(FIVE.slice(0, 2), "0001", 1));
  assert.deepEqual(taken(home), ["0002/A"]);
});

test("a marked braid keeps its mark on the place it keeps", () => {
  const home = homeWith(3);
  tick(home, 0, FIVE);
  tick(home, 1, merged(FIVE, "0005", 1));
  assert.deepEqual(back(home), ["0004/A", "0005/B"]);
});

test("a pace.json from before loads unchanged; a rule this version doesn't know reads as started first", () => {
  const home = fresh("home");
  writeFileSync(join(home, "pace.json"), JSON.stringify({ version: 1, mode: "on", settings: {}, providers: { [P]: { places: 1, taken: [{ project: "shop", id: "0001" }] } } }));
  assert.equal(S.readPace(home).settings.goesBack, "started");
  assert.deepEqual(stateOf(home).taken, [{ project: "shop", id: "0001" }]);
  writeFileSync(join(home, "pace.json"), JSON.stringify({ version: 1, mode: "on", settings: { goesBack: "mine" }, providers: {} }));
  assert.equal(S.readPace(home).settings.goesBack, "started");
});

test("braid pace set goes-back takes the two words, names them for another, and braid pace prints the rule", () => {
  const home = fresh("home");
  assert.match(paceCommand(root, [], { home, now: at(0) }).stdout, /^settings: .*goes back: started first$/m);
  assert.match(paceCommand(root, ["set", "goes-back", "done"], { home }).stdout, /goes back: closest to done/);
  assert.equal(JSON.parse(readFileSync(join(home, "pace.json"), "utf8")).settings.goesBack, "done");
  assert.throws(() => paceCommand(root, ["set", "goes-back", "mine"], { home }), /goes-back started\|done.*got: mine/);
  assert.equal(S.readPace(home).settings.goesBack, "done");
});
