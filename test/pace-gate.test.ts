// 0135/J: the gate itself: who gets a free place, when a place is let go, and two launches at once. Temporary homes only.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string): Promise<any> => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const G = await load("../dist/pace/gate.js");
const S = await load("../dist/pace/state.js");
const T = await load("../dist/pace/tick.js");
const Log = await load("../dist/pace/log.js");
const V = await load("../dist/board/pace-view.js");
const Taken = await load("../dist/pace/taken.js");
const { paceCommand } = await load("../dist/commands/pace.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-gate-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
let n = 0;
const fresh = (name: string): string => {
  const d = join(scratch, `${name}-${++n}`);
  mkdirSync(d, { recursive: true });
  return d;
};
const P = "Claude_Everix";
const T0 = Date.parse("2026-12-25T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0 + minutes * 60_000);
const iso = (minutes: number): string => at(minutes).toISOString();
const place = (id: string, project = "shop") => ({ project, id });

function lease(home: string, when: Date): void {
  mkdirSync(join(home, "acting"), { recursive: true });
  writeFileSync(join(home, "acting", `provider-${P}.json`), JSON.stringify({ key: `provider-${P}`, label: P, board: "b", pid: process.pid, port: 1, started: when.toISOString(), heartbeat: when.toISOString() }));
}
function homeWith(state: object, mode = "on"): string {
  const home = fresh("home");
  writeFileSync(join(home, "limits.json"), JSON.stringify({ version: 1, sessionLeft: 2, weeklyLeft: 2 }));
  writeFileSync(join(home, "pace.json"), JSON.stringify({ version: 1, mode, settings: {}, providers: { [P]: { takenAt: iso(0), ...state } } }));
  lease(home, at(0));
  return home;
}
const stateOf = (home: string) => S.readPace(home).providers[P];
const ask = (item: string, more: object = {}) => ({ provider: P, project: "shop", item, programme: "one", started: false, ...more });

const root = fresh("shop");
writeFileSync(join(root, "BRAID.md"), `---\nmodels:\n  worker: ${P} / claude-sonnet-5-5 / effort=medium\n---\n`);
/** A tick of the acting board at this minute, with a worker on each of `items` and these braids waiting. */
function tick(home: string, minute: number, items: readonly string[], waiters: readonly object[] = [], served = [{ name: "shop" }]): void {
  const good: any = {
    braids: items.map((id) => ({ number: id, brief: { labels: [] }, strands: [] })),
    github: { status: { state: "ok" }, prs: new Map() },
    t3: { status: { state: "ok" }, threads: new Map(items.map((id) => [id, [{ id: `w-${id}`, role: "worker", provider: P, pending: 0, link: null }]])), states: new Map() },
    sig: { now: at(minute) },
    board: { braids: items.map((id) => ({ id, status: "Working", lane: "In Progress", pr: null, running: true, activity: "agent", need: null, pause: null, heldFrom: null, strands: [] })), limits: null },
  };
  T.paceTick([{ name: "shop", root, good }], at(minute), () => true, { home, caches: join(home, "caches"), served, waiters: () => waiters });
  lease(home, at(minute));
}
const waiter = (programme: string, braid: string, more: object = {}) => ({ project: "shop", programme, braid, started: false, since: iso(-60), provider: P, braids: [braid], ...more });
const turns = (home: string) => stateOf(home).turns.map((t: any) => [t.programme, t.braid, t.state]);
/** What the board's queue wake does for the turns of the project; the programmes whose PM was told. */
const tell = (home: string, minute: number): string[] =>
  G.untold("shop", { home, now: at(minute) }).map((t: any) => {
    G.markTold(t, { home, now: at(minute) });
    return t.programme;
  });

test("two processes that launch at the same moment take one last place once", async () => {
  const home = homeWith({ places: 1, taken: [] });
  const script = `import { existsSync, writeFileSync } from "node:fs";
const [, , gate, home, item, now] = process.argv;
const { claimPlace } = await import(gate);
writeFileSync(home + "/ready-" + item, "");
const until = Date.now() + 30000;
while (!existsSync(home + "/go") && Date.now() < until);
process.stdout.write(claimPlace({ provider: "${P}", project: "shop", item, programme: null, started: false }, null, { home, now: new Date(now) }).kind);`;
  const file = join(home, "launch.mjs");
  writeFileSync(file, script);
  const gate = new URL("../dist/pace/gate.js", import.meta.url).href;
  const one = (item: string): Promise<string> =>
    new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [file, gate, home, item, iso(0)], { stdio: ["ignore", "pipe", "inherit"] });
      let out = "";
      child.stdout.on("data", (d) => (out += String(d)));
      child.on("error", reject);
      child.on("close", () => resolve(out));
    });
  const both = Promise.all([one("0001"), one("0002")]);
  const until = Date.now() + 25_000;
  while (!["0001", "0002"].every((i) => existsSync(join(home, `ready-${i}`))) && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 20));
  }
  writeFileSync(join(home, "go"), "");
  assert.deepEqual((await both).sort(), ["free", "none"]);
  assert.equal(stateOf(home).claims.length, 1);
});

test("a take judges under the lock: two that both saw the last place free don't both keep it, and one that fails gives it back", () => {
  const home = homeWith({ places: 1, taken: [] });
  const o = { home, now: at(0) };
  tick(home, 0, [], [waiter("one", "0001")]);
  const [one, two] = [ask("0001", { started: true }), ask("0002", { programme: "two", started: true })];
  assert.deepEqual([G.askPlace(one, o).kind, G.askPlace(two, o).kind], ["free", "free"]);
  const first = G.reserveTurn(one, o);
  assert.deepEqual([first.answer.kind, G.reserveTurn(two, o).answer.kind, turns(home)], ["free", "none", [["one", "0001", "taken"]]]);
  assert.equal(G.reserveTurn(one, o).undo, null, "kept already: not the second take's to give back");
  first.undo();
  assert.deepEqual(turns(home), [["one", "0001", "new"]], "as it was before the take");
  assert.equal(G.reserveTurn(two, o).answer.kind, "free");
});

test("a launched place is counted until the worker is, and let go after 20 minutes without one", () => {
  const home = homeWith({ places: 2, taken: [place("0001")] });
  assert.equal(G.claimPlace(ask("0002"), null, { home, now: at(0) }).kind, "free");
  tick(home, 1, ["0001"]);
  assert.equal(G.askPlace(ask("0003"), { home, now: at(1) }).kind, "none", "not counted yet, still taken");
  assert.equal(G.askPlace(ask("0002"), { home, now: at(1) }).kind, "has");
  tick(home, 2, ["0001", "0002"]);
  assert.deepEqual(stateOf(home).claims, [], "the count has it");
  // Its PR is merged or closed, or the item is dropped: the count drops it, and the place is free at once.
  tick(home, 3, ["0001"]);
  assert.equal(G.claimPlace(ask("0003"), null, { home, now: at(3) }).kind, "free");
  tick(home, 22, ["0001"]);
  assert.equal(G.askPlace(ask("0004"), { home, now: at(22) }).kind, "none");
  tick(home, 24, ["0001"]);
  assert.equal(G.askPlace(ask("0004"), { home, now: at(24) }).kind, "free", "no worker came");
});

test("a refused strand holds no place, so a braid whose strand just finished can always go on", () => {
  // Both places are taken by strands of two braids; each next strand is refused while they run, and starts once one is done.
  const home = homeWith({ places: 2, taken: [place("0001/A"), place("0002/A")] });
  const before = stateOf(home);
  for (const item of ["0001/B", "0002/B"]) {
    assert.equal(G.claimPlace(ask(item, { started: true }), null, { home, now: at(0) }).kind, "none");
  }
  assert.deepEqual(stateOf(home), before);
  assert.equal(G.claimPlace(ask("0001/B", { started: true, finished: new Set(["0001/A"]) }), null, { home, now: at(0) }).kind, "free");
});

test("a free place goes to a started braid, then to the programme with fewer places in use, then to the one that waited longest", () => {
  const pick = (waiters: readonly object[], taken: readonly object[] = []) => G.turnsAfter([], { places: taken.length + 1, taken, waiters, stay: false }, at(0)).turns.map((t: any) => t.programme);
  assert.deepEqual(pick([waiter("one", "0001", { since: iso(-90) }), waiter("two", "0002", { started: true })]), ["two"]);
  assert.deepEqual(pick([waiter("one", "0001", { since: iso(-90), braids: ["0001", "0007"] }), waiter("two", "0002")], [place("0007/A")]), ["two"]);
  assert.deepEqual(pick([waiter("one", "0001"), waiter("two", "0002", { since: iso(-90) })]), ["two"]);
  const full = G.turnsAfter([], { places: 1, taken: [place("0009")], waiters: [waiter("one", "0001"), waiter("two", "0002", { started: true })], stay: false }, at(0));
  assert.deepEqual([full.turns, full.next], [[], place("0002")], "every place taken: only who comes next");
});

test("one PM is told per free place, once, over a restart too; if it takes nothing for 30 minutes the next one is", () => {
  const home = homeWith({ places: 1, taken: [place("0009")] });
  const waiting = [waiter("one", "0001"), waiter("two", "0002", { started: true })];
  tick(home, 0, ["0009"], waiting);
  assert.deepEqual([tell(home, 0), stateOf(home).next], [[], place("0002")]);
  tick(home, 1, [], waiting);
  assert.deepEqual(tell(home, 1), ["two"]);
  // Every tick reads pace.json anew, as a restarted board does.
  for (const m of [2, 10, 29]) {
    tick(home, m, [], waiting);
    assert.deepEqual(tell(home, m), [], `minute ${m}`);
  }
  const other = G.askPlace(ask("0001"), { home, now: at(29) });
  assert.deepEqual([other.kind, other.kept.length], ["none", 1], "kept for the programme that was told");
  assert.match(G.noPlaceWords(ask("0001"), other), /1 allowed, 0 taken, and what is free is kept for 0002 of pm\/two until 10:31Z/);
  tick(home, 32, [], waiting);
  assert.deepEqual(tell(home, 32), ["one"]);
  tick(home, 63, [], waiting);
  tick(home, 120, [], waiting);
  assert.deepEqual(tell(home, 120), [], "nobody is told again and again");
  // The places fill up and one frees: told anew.
  tick(home, 121, ["0009"], waiting);
  tick(home, 122, [], waiting);
  assert.deepEqual(tell(home, 122), ["two"]);
});

test("a launch uses its programme's turn; a started braid goes before a new one that was offered the place", () => {
  const home = homeWith({ places: 1, taken: [] });
  tick(home, 0, [], [waiter("one", "0001")]);
  assert.deepEqual(turns(home), [["one", "0001", "new"]]);
  assert.equal(G.askPlace(ask("0002", { programme: "two" }), { home, now: at(0) }).kind, "none");
  assert.equal(G.askPlace(ask("0002", { programme: "two", started: true }), { home, now: at(0) }).kind, "free");
  assert.equal(G.claimPlace(ask("0001"), null, { home, now: at(0) }).kind, "free");
  assert.deepEqual(turns(home), []);
  tick(home, 1, [], [waiter("two", "0002")]);
  assert.deepEqual(turns(home), [], "the launched place is taken");
});

test("a project that can't be read gives nobody a turn; another mode forgets the turns", () => {
  const home = homeWith({ places: 1, taken: [] });
  tick(home, 0, [], [waiter("one", "0001")], [{ name: "shop" }, { name: "gone" }]);
  assert.deepEqual(turns(home), []);
  tick(home, 1, [], [waiter("one", "0001")]);
  assert.equal(turns(home).length, 1);
  paceCommand(root, ["on"], { home });
  assert.equal(turns(home).length, 1, "on again changes nothing");
  paceCommand(root, ["shadow"], { home });
  assert.deepEqual([turns(home), stateOf(home).next], [[], null]);
  tick(home, 2, ["0009"], [waiter("one", "0001")]);
  assert.deepEqual([turns(home), G.claimPlace(ask("0001"), null, { home, now: at(2) }).kind], [[], "off"]);
});

test("what a braid starts next: nothing with a worker on it, or with only the final PR left", () => {
  const strand = (letter: string, status: string, dependencies: string[] = []) => ({ letter, brief: { status, labels: [], dependencies } });
  const braid = (...strands: object[]) => ({ number: "0001", brief: { status: "Working", labels: [], dependencies: [] }, strands });
  const lines = [{ role: "worker", instanceId: P, model: "m", options: {} }];
  const next = (b: object, ...launched: string[]) => Taken.nextStart(b, (id: string) => launched.includes(id), lines)?.id ?? null;
  assert.equal(next(braid(strand("A", "Done"), strand("B", "Planned"))), "0001/B");
  assert.equal(next(braid(strand("A", "Planned", ["0001/B"]), strand("B", "Planned"))), "0001/B");
  assert.equal(next(braid(strand("A", "Working"), strand("B", "Planned", ["0001/A"])), "0001/A"), null, "only finishing A");
  assert.equal(next(braid(strand("A", "Working"), strand("B", "Backlog")), "0001/A"), null);
  assert.equal(next(braid(strand("A", "Working"), strand("B", "Planned")), "0001/A"), "0001/B", "B would be refused without a place (0135/P)");
  assert.equal(next(braid(strand("A", "Working"), strand("B", "Working")), "0001/A", "0001/B"), null);
  assert.equal(next(braid(strand("A", "Working"), strand("B", "Working")), "0001/A"), "0001/B", "a quiet one beside one at work waits");
  assert.equal(next(braid(strand("A", "Done"), strand("B", "Dropped"))), null);
  assert.equal(next({ number: "0002", brief: { status: "Planned", labels: [], dependencies: [] }, strands: [] }), "0002");
});

test("whether an item was worked on in the last 24 hours: its own signs only, and one that can't be read counts", () => {
  const strand = (letter: string, more: object = {}) => ({ letter, brief: { labels: [] }, logs: [], ...more });
  const day = 24 * 60;
  const lately = (more: object = {}, records: object[] = [], source: object = {}, runs: number[] = []): boolean =>
    Taken.workedLately({ number: "0001", committed: at(0).getTime() / 1000, strands: [strand("A", more), strand("B")] }, "0001/A", { records, life: new Map(), answers: new Map(), now: at(0).getTime(), logged: () => [], ...source }, runs);
  const launched = (minute: number, role = "worker", id = "0001/A") => ({ id, thread: "t", role, at: iso(minute) });
  assert.equal(lately(), false, "a commit elsewhere in the braid isn't its own");
  assert.deepEqual([lately({}, [launched(1 - day)]), lately({}, [launched(-day)]), lately({}, [launched(-1, "worker", "0001/B")])], [true, false, false]);
  assert.deepEqual([lately({}, [launched(-1, "review")]), lately({}, [launched(-1, "research")])], [true, false]);
  assert.deepEqual([lately({ committed: at(1 - day).getTime() / 1000 }), lately({ committed: at(-day).getTime() / 1000 })], [true, false]);
  assert.equal(lately({}, [], { life: new Map([["0001/A", { id: "0001/A", events: [{ kind: "started", at: iso(-5) }] }]]) }), true);
  assert.deepEqual([lately({}, [], { logged: () => [at(-5).getTime()] }), lately({}, [], { logged: () => [Number.NaN] }), lately({}, [], {}, [at(-5).getTime()])], [true, true, true]);
});

test("the log has one row per refusal, start, take over the places and message, with the item in words", () => {
  const home = homeWith({ places: 1, taken: [place("0009")] });
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path: join(home, "trace.sqlite"), keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  const o = { home, now: at(0) };
  G.claimPlace(ask("0001/B"), null, o);
  G.logTake(ask("0002"), { places: 1, taken: [place("0009")], kept: [] }, true, o);
  G.claimPlace(ask("0002"), "over-places", o);
  G.markTold({ ...waiter("one", "0003"), state: "new", at: iso(0) }, o);
  const rows = Log.readPaceLog(0, home);
  assert.deepEqual(rows.map((r: any) => [r.event, r.why, r.project, r.braid, r.strand, r.role]), [
    ["refused", null, "shop", "0001", "B", "worker"],
    ["given", "over-places", "shop", "0002", null, "take"],
    ["launched", "over-places", "shop", "0002", null, "worker"],
    ["told", null, "shop", "0003", null, "pm"],
  ]);
  const said = paceCommand(root, ["log", "--since", "1d"], { home, now: at(5) }).stdout;
  assert.match(said, /shop 0001\/B waits: not launched, 1 of 1 place taken\n/);
  assert.match(said, /shop 0002 launched over the places, as the user asked/);
  assert.match(said, /the PM of shop 0003 was told that a place is free/);
});

test("the Queued lane says why nothing new starts only with the mode on, every place taken and a braid waiting", () => {
  const provider = { instanceId: P, acting: true, places: 2, taken: [place("0001"), place("0002")], takenAt: iso(0), next: place("0029") };
  const board = (more: object = {}, mode = "on") => ({ mode, readAt: iso(1), providers: [{ ...provider, ...more }] });
  assert.deepEqual(V.queuedNotes(board(), false), ["Nothing new starts: 2 of 2 places are taken. The next free place goes to 0029."]);
  assert.deepEqual(V.queuedNotes(board({ places: 1 }), true), ["Nothing new starts: 2 at work, 1 place. The next free place goes to shop 0029."]);
  for (const b of [board({ places: 3 }), board({ next: null }), board({ acting: false }), board({ takenAt: iso(-10) }), board({}, "shadow"), null]) {
    assert.deepEqual(V.queuedNotes(b, false), []);
  }
});
