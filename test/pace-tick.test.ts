// 0135/C: the pace on the acting board: the tick, pace.json, `braid pace` and the decision log.
// Every file goes to a temporary home: never the real ~/.braid.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const S = await load("../dist/pace/state.js");
const T = await load("../dist/pace/tick.js");
const Log = await load("../dist/pace/log.js");
const { paceCommand } = await load("../dist/commands/pace.js");
const { paceHook, keyedWarn } = await load("../dist/commands/board.js");
const { readT3 } = await load("../dist/board/t3.js");
const { openTrace, ALLOWED_COLUMNS, SCHEMA_VERSION } = await load("../dist/trace/db.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-pace-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
let n = 0;
const fresh = (name: string): string => {
  const d = join(scratch, `${name}-${++n}`);
  mkdirSync(d, { recursive: true });
  return d;
};
const MIN = 60_000;
const T0 = Date.parse("2026-12-22T00:00:00.000Z");
const at = (hours: number): number => T0 + hours * 60 * MIN;
const iso = (hours: number): string => new Date(at(hours)).toISOString();

const MODELS = "models:\n  coordinator: Claude_Everix / claude-opus-5-5 / effort=medium\n  worker: Claude_Everix / claude-sonnet-5-5 / effort=medium\n  reviewer: Claude_Everix / claude-sonnet-5-5 / effort=medium";
function project(name: string, front = MODELS): string {
  const root = fresh(name);
  writeFileSync(join(root, "BRAID.md"), `---\n${front}\n---\n`);
  return root;
}
/** T3's cache: the week's percent used, read at `hour`, with its reset at hour `resets`. */
function cacheAt(caches: string, hour: number, used: number, resets = 109): void {
  writeFileSync(join(caches, "Claude_Everix.json"), JSON.stringify({ usageLimits: { checkedAt: iso(hour), windows: [{ id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: used, resetsAt: iso(resets), windowDurationMins: 10080 }] } }));
}
/** A project's snapshot read at `hour`, with a worker on each of these stories. */
function busy(hour: number, ...items: string[]): any {
  return {
    braids: items.map((id) => ({ number: id, brief: { labels: [] }, source: null, logs: [], strands: [] })),
    github: { status: { state: "ok" }, prs: new Map() },
    t3: { status: { state: "ok" }, threads: new Map(items.map((id) => [id, [{ id: `w-${id}`, role: "worker", provider: "Claude_Everix", pending: 0, link: null }]])), states: new Map() },
    sig: { now: new Date(at(hour)) },
    board: { braids: items.map((id) => ({ id, status: "Working", lane: "In Progress", pr: null, running: true, activity: "agent", need: null, pause: null, heldFrom: null, strands: [] })), limits: null },
  };
}
const everix = (home: string): any => S.readPace(home).providers.Claude_Everix;
function traced(home: string): string {
  const path = join(home, "trace.sqlite");
  writeFileSync(join(home, "trace.json"), JSON.stringify({ enabled: true, path, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  return path;
}
const events = (home: string): string[] => Log.readPaceLog(0, home).map((r: any) => r.event);
const thresholds = (home: string, left = 2): void => writeFileSync(join(home, "limits.json"), JSON.stringify({ version: 1, sessionLeft: left, weeklyLeft: left }));
const setup = (left = 2): [home: string, caches: string, root: string] => {
  const home = fresh("home");
  thresholds(home, left);
  return [home, fresh("caches"), project("shop")];
};

/** A tick every 4 minutes from hour `from` to `to`, with this usage and these stories at work. */
function runFor(dirs: readonly [string, string, string], from: number, to: number, usedAt: (hour: number) => number, items: readonly string[]): void {
  const [home, caches, root] = dirs;
  for (let i = 0; from + i / 15 <= to + 1e-9; i++) {
    const h = from + i / 15;
    cacheAt(caches, h, Math.floor(usedAt(h) + 1e-6));
    T.paceTick([{ name: "shop", root, good: busy(h, ...items) }], new Date(at(h)), () => true, { home, caches });
  }
}

test("too fast takes one place away every four hours at most, and the log tells the change with its numbers", () => {
  const dirs = setup();
  const [home] = dirs;
  traced(home);
  const fast = (h: number): number => 10 + 2 * h;
  const items = ["0001", "0002", "0003"];
  runFor(dirs, 0, 3.8, fast, items);
  assert.deepEqual([everix(home).places, everix(home).change.why], [3, "start"]);
  runFor(dirs, 4, 7.8, fast, items);
  const p = everix(home);
  assert.deepEqual([p.places, p.change.from, p.change.to, p.change.why, p.change.at], [2, 3, 2, "fewer", iso(4)]);
  assert.deepEqual(p.taken.map((t: any) => t.id), items, "nobody is stopped");
  const rows = Log.readPaceLog(0, home);
  assert.deepEqual(rows.map((r: any) => [r.event, r.why, r.placesBefore, r.placesAfter, r.taken]), [["start", "start", null, 3, 3], ["places", "fewer", 3, 2, 3]]);
  assert.ok(rows[1].forecastLow > 95 && rows[1].speedLow > 1.5, JSON.stringify(rows[1]));
  runFor(dirs, 8, 8.2, fast, items);
  assert.equal(everix(home).places, 1);
});

test("room left gives a place only when every place was taken", () => {
  for (const [items, places, told] of [[["0001", "0002"], 3, "places"], [["0001"], 2, "room-free"]] as const) {
    const dirs = setup();
    const [home] = dirs;
    traced(home);
    S.updatePace((pace: any) => ({ pace: { ...pace, providers: { Claude_Everix: { ...S.NEW_PROVIDER, places: 2 } } }, result: undefined }), home);
    runFor(dirs, 0, 4.2, (h) => 10 + 0.5 * h, items);
    assert.equal(everix(home).places, places);
    assert.deepEqual(events(home), [told], "told once");
  }
});

test("a restarted board, a project that can't be read, a limit pause, a stale reading and a reset keep the places", () => {
  const dirs = setup();
  const [home, caches, root] = dirs;
  traced(home);
  runFor(dirs, 0, 3.8, (h) => 10 + 2 * h, ["0001", "0002", "0003"]);
  assert.equal(everix(home).places, 3);
  cacheAt(caches, 5, 20);
  const tick = (good: any, hour = 5, served = [{ name: "shop" }]): void => T.paceTick(good === null ? [] : [{ name: "shop", root, good }], new Date(at(hour)), () => true, { home, caches, served });
  // Too fast since four hours, so a count would take a place away. A board just started has no snapshot yet; then T3 is down; then the snapshot is old.
  tick(null);
  assert.equal(everix(home).places, 3);
  for (const good of [{ ...busy(5, "0001"), t3: { status: { state: "unavailable", reason: "down" }, threads: new Map() } }, busy(4.5, "0001")]) {
    tick(good);
    assert.deepEqual([everix(home).places, everix(home).unread], [3, ["shop"]]);
  }
  // Another project of the board isn't on the disk any more.
  tick(busy(5), 5, [{ name: "shop" }, { name: "gone" }]);
  assert.deepEqual([everix(home).places, everix(home).unread], [3, ["gone"]]);
  const paused = busy(5, "0001");
  tick({ ...paused, board: { ...paused.board, limits: { providers: [{ instanceId: "Claude_Everix", state: "paused" }] } } });
  assert.equal(everix(home).places, 3, "paused for its limit");
  tick(busy(6.2, "0001"), 6.2);
  assert.equal(everix(home).places, 3, "the reading is over an hour old");
  cacheAt(caches, 6.3, 1, 6.2 + 168);
  tick(busy(6.3), 6.3);
  assert.deepEqual([everix(home).places, everix(home).windows.seven_day.runs.length], [3, 1], "a new week");
  assert.deepEqual(events(home), ["start", "no-reading", "new-window"]);
});

test("the first number waits until every served project was read", () => {
  const [home, caches, root] = setup();
  cacheAt(caches, 0, 10);
  T.paceTick([{ name: "shop", root, good: busy(0, "0001") }], new Date(at(0)), () => true, { home, caches, served: [{ name: "shop" }, { name: "api" }] });
  assert.equal(everix(home).places, null);
  T.paceTick([{ name: "shop", root, good: busy(0, "0001", "0002") }], new Date(at(0.05)), () => true, { home, caches });
  assert.equal(everix(home).places, 2);
});

test("a late first number waits its hours too, though the readings already cover them, and the speed is measured from it", () => {
  const dirs = setup();
  const [home, caches, root] = dirs;
  traced(home);
  const fast = (h: number): number => 10 + 2 * h;
  const items = ["0001", "0002", "0003"];
  // Six hours of readings while another project of the board can't be read: no number yet.
  for (let i = 0; i <= 90; i++) {
    const h = i / 15;
    cacheAt(caches, h, Math.floor(fast(h) + 1e-6));
    T.paceTick([{ name: "shop", root, good: busy(h, ...items) }], new Date(at(h)), () => true, { home, caches, served: [{ name: "shop" }, { name: "api" }] });
  }
  assert.equal(everix(home).places, null);
  assert.ok(everix(home).windows.seven_day.runs.length > 10, "the readings are kept meanwhile");
  runFor(dirs, 6.1, 10, fast, items);
  assert.deepEqual([everix(home).places, everix(home).change.why, everix(home).change.at], [3, "start", iso(6.1)]);
  assert.deepEqual(events(home), ["start"]);
  // Ten hours of readings are kept, but the speed counts from the first number: under four hours, so it isn't known yet.
  const [seen] = JSON.parse(paceCommand(root, ["--json"], { home, caches, now: new Date(at(10)) }).stdout).providers;
  assert.deepEqual([seen.windows[0].speed, seen.windows[0].forecast], [null, null]);
  assert.ok(seen.windows[0].hours > 3.8 && seen.windows[0].hours < 3.95, `${seen.windows[0].hours} hours measured`);
  runFor(dirs, 10.1, 10.4, fast, items);
  const p = everix(home);
  assert.deepEqual([p.places, p.change.from, p.change.why], [2, 3, "fewer"]);
  assert.ok(Date.parse(p.change.at) >= at(10), p.change.at);
});

test("the same number in two projects takes two places, one project listed twice takes one", () => {
  const [one, two] = [project("one"), project("two")];
  const list = [{ name: "one", root: one, good: busy(0, "0001") }, { name: "two", root: two, good: busy(0, "0001") }, { name: "again", root: one, good: busy(0, "0001") }];
  const { taken, unread } = T.countPlaces(list, [], at(0));
  assert.deepEqual(taken.map((t: any) => `${t.project} ${t.id}`), ["one 0001", "two 0001"]);
  assert.deepEqual(unread, []);
});

// What counts as work (0135/L): signs of the item's own under a day old.
const TWO_AGO = 100 - 2;
/** A git project (its launch records are in the main checkout's .braid/) with these records. */
function launchedIn(records: object[]): string {
  const root = project("signs");
  assert.equal(spawnSync("git", ["init", "-q", root]).status, 0);
  launch(root, records);
  return root;
}
function launch(root: string, records: object[]): void {
  mkdirSync(join(root, ".braid"), { recursive: true });
  writeFileSync(join(root, ".braid", "reviews.json"), JSON.stringify(records));
}
const record = (id: string, hour: number, role = "worker") => ({ id, thread: `${role}-${id}`, at: iso(hour), role });
/** Items launched ten days ago, nothing running, read at hour 100. */
function still(...items: string[]): any {
  const good = busy(100, ...items);
  return {
    ...good,
    t3: { status: { state: "ok" }, threads: new Map(), idle: new Map(), lastRuns: new Map() },
    sig: { ...good.sig, lifecycle: new Map() },
    board: { ...good.board, braids: good.board.braids.map((b: any) => ({ ...b, running: false, activity: null })) },
  };
}
const countOf = (root: string, good: any): any => T.countPlaces([{ name: "shop", root, good }], [], at(100));
const idsOf = (list: any[]): string[] => list.map((t) => t.id);

/** Each sign, put on item 0001 of `good` or into its project at an hour. */
const SIGNS: Record<string, (good: any, root: string, hour: number) => void> = {
  "a worker's launch": (_good, root, hour) => launch(root, [record("0001", hour)]),
  "a reviewer's launch": (_good, root, hour) => launch(root, [record("0001", -200), record("0001", hour, "review")]),
  "a run of its worker": (good, _root, hour) => good.t3.lastRuns.set("worker-0001", at(hour)),
  "a run of its reviewer": (good, root, hour) => {
    launch(root, [record("0001", -200), record("0001", -199, "review")]);
    good.t3.lastRuns.set("review-0001", at(hour));
  },
  "a run of its titled worker thread": (good, _root, hour) => {
    good.t3.idle.set("0001", [{ id: "titled", role: "worker", provider: "Claude_Everix", pending: 0, link: null }]);
    good.t3.lastRuns.set("titled", at(hour));
  },
  "a commit on its branch": (good, _root, hour) => void (good.braids[0].committed = at(hour) / 1000),
  "an event on the record": (good, _root, hour) => good.sig.lifecycle.set("0001", { id: "0001", events: [{ kind: "started", at: iso(hour), thread: null, branch: "b" }] }),
  "a log entry": (good, root, hour) => {
    Object.assign(good.braids[0], { folder: "braids/0001-x", logs: ["log-2026-12-01-abcdefgh.md"] });
    mkdirSync(join(root, "braids", "0001-x"), { recursive: true });
    writeFileSync(join(root, "braids", "0001-x", "log-2026-12-01-abcdefgh.md"), `## 2026-12-01 08:00Z\n\nold\n\n## ${iso(hour).slice(0, 16).replace("T", " ")}Z checkpoint\n\nx\n`);
  },
};
for (const [name, put] of Object.entries(SIGNS)) {
  test(`${name} keeps the place for 2 hours, no longer`, () => {
    for (const [hour, taken, quiet] of [[TWO_AGO + 2 / 60, ["0001"], []], [TWO_AGO, [], ["0001"]]] as const) {
      const root = launchedIn([record("0001", -200)]);
      const good = still("0001");
      put(good, root, hour);
      const count = countOf(root, good);
      assert.deepEqual([idsOf(count.taken), idsOf(count.quiet)], [taken, quiet], `at hour ${hour}`);
    }
  });
}

test("an agent at work or a check running keeps the place, however long ago it was launched", () => {
  const root = launchedIn([record("0001", -200)]);
  const card = (more: object): any => {
    const good = still("0001");
    Object.assign(good.board.braids[0], more);
    return countOf(root, good);
  };
  assert.deepEqual(idsOf(card({ running: true, activity: "agent" }).taken), ["0001"], "a run of more than a day");
  assert.deepEqual(idsOf(card({ activity: "checks", pr: { number: 7, state: "open", checks: "pending" } }).taken), ["0001"]);
  assert.deepEqual(idsOf(card({ pr: { number: 7, state: "open", checks: "passing" } }).quiet), ["0001"]);
});

test("a strand's work doesn't keep its sibling's place", () => {
  const root = launchedIn([record("0001/A", -200), record("0001/B", -200)]);
  const good = still("0001");
  const strand = (letter: string, committed: number) => ({ letter, brief: { labels: [] }, source: null, logs: [], committed: at(committed) / 1000 });
  Object.assign(good.braids[0], { committed: at(99) / 1000, strands: [strand("A", 99), strand("B", -150)] });
  good.board.braids[0].strands = ["0001/A", "0001/B"].map((id) => ({ ...good.board.braids[0], id, strands: undefined }));
  const count = countOf(root, good);
  assert.deepEqual([idsOf(count.taken), idsOf(count.quiet)], [["0001/A"], ["0001/B"]]);
});

test("a queued, held, done or dropped item and one that waits only for the user are neither counted nor quiet", () => {
  const root = launchedIn([record("0001", 99)]);
  for (const more of [{ lane: "Queued" }, { lane: "Held", pause: { hold: {}, record: { at: iso(99) } } }, { lane: "Done", status: "Done" }, { lane: "Done", status: "Dropped" }, { lane: "Waiting", pr: { number: 7, state: "open" }, need: { kind: "review", verb: "asked" } }]) {
    const good = still("0001");
    Object.assign(good.board.braids[0], more);
    const count = countOf(root, good);
    assert.deepEqual([count.taken, count.quiet], [[], []], JSON.stringify(more));
  }
});

test("a sign that can't be read counts as taken and is marked; a time in the future counts too", () => {
  const unread: Record<string, (good: any, root: string) => void> = {
    "T3 gave no answer about its worker": (good) => void (good.t3.unanswered = ["worker-0001"]),
    "GitHub gave no answer about its PR": (good) => void (good.github.unread = { ids: ["0001"], reason: "x" }),
    "its launch record has no time": (_good, root) => launch(root, [{ ...record("0001", 0), at: "soon" }]),
    "its log can't be read": (good) => void Object.assign(good.braids[0], { folder: "braids/gone", logs: ["log-2026-12-01-abcdefgh.md"] }),
  };
  for (const [name, put] of Object.entries(unread)) {
    const root = launchedIn([record("0001", -200)]);
    const good = still("0001");
    put(good, root);
    const count = countOf(root, good);
    assert.deepEqual(count.taken.map((t: any) => [t.id, t.unchecked]), [["0001", true]], name);
    assert.deepEqual(count.quiet, [], name);
  }
  const { taken } = countOf(launchedIn([record("0001", 130)]), still("0001"));
  assert.deepEqual(taken.map((t: any) => [t.id, t.unchecked]), [["0001", undefined]], "the clock was set back");
});

test("the time under a limit pause doesn't make an item quiet", () => {
  const root = launchedIn([record("0001", 49), record("0002", 10)]);
  const good = still("0001", "0002");
  for (const b of good.board.braids) {
    Object.assign(b, { lane: "Held", heldFrom: "In Progress", pause: { state: "paused", record: { at: iso(50) } } });
  }
  const count = countOf(root, good);
  assert.deepEqual([idsOf(count.taken), idsOf(count.quiet)], [["0001"], ["0002"]], "0002 was quiet before the pause");
});

test("a quiet item is named apart by the tick and braid pace, and takes a place again once launched", () => {
  const [home, caches] = setup();
  const root = launchedIn([record("0001", 99), record("0002", 10)]);
  cacheAt(caches, 100, 10, 160);
  const tick = (good: any, hour = 100): void => T.paceTick([{ name: "shop", root, good: { ...good, sig: { ...good.sig, now: new Date(at(hour)) } } }], new Date(at(hour)), () => true, { home, caches });
  const now = new Date(at(100.02));
  tick(still("0001", "0002"));
  const since = iso(10);
  assert.deepEqual([everix(home).places, everix(home).taken, everix(home).quiet], [1, [{ project: "shop", id: "0001" }], [{ project: "shop", id: "0002", since }]], "the first number leaves it out");
  const said = paceCommand(root, [], { home, caches, now }).stdout;
  assert.match(said, /1 taken: shop 0001\n/);
  assert.match(said, /Paused, holds no place: shop 0002 nobody has worked on it for 3 d\./);
  assert.deepEqual(JSON.parse(paceCommand(root, ["--json"], { home, caches, now }).stdout).providers[0].quiet, [{ project: "shop", id: "0002", since }]);
  launch(root, [record("0001", 99), record("0002", 100)]);
  tick(still("0001", "0002"), 100.05);
  assert.deepEqual([idsOf(everix(home).taken), everix(home).quiet], [["0001", "0002"], []]);
  const unsure = still("0001", "0002");
  unsure.t3.unanswered = ["worker-0002"];
  launch(root, [record("0001", 99), record("0002", 10)]);
  tick(unsure, 100.1);
  assert.deepEqual(everix(home).taken, [{ project: "shop", id: "0001" }, { project: "shop", id: "0002", unchecked: true, back: true }]);
  assert.match(paceCommand(root, [], { home, caches, now: new Date(at(100.1)) }).stdout, /Counted, but the last work on it couldn’t be checked: shop 0002\./);
});

test("while T3 hasn't been asked about every thread of a project, no first number is set", () => {
  const [home, caches, root] = setup();
  cacheAt(caches, 0, 10);
  const good = busy(0, "0001");
  const tick = (t3: object): void => T.paceTick([{ name: "shop", root, good: { ...good, t3: { ...good.t3, ...t3 } } }], new Date(at(0)), () => true, { home, caches });
  tick({ unasked: new Set(["0002"]) });
  assert.deepEqual([everix(home).places, everix(home).unread], [null, ["shop"]]);
  tick({});
  assert.deepEqual([everix(home).places, everix(home).unread], [1, []]);
});

test("an item that goes quiet and comes back between refreshes changes no place, and the log doesn't tell each time", () => {
  const [home, caches] = setup();
  traced(home);
  const root = launchedIn([record("0001", 99), record("0002", 10)]);
  for (let i = 0; i <= 75; i++) {
    const h = 100 + i / 15;
    cacheAt(caches, h, 10 + Math.floor((h - 100) * 0.5 + 1e-6), 200);
    const good = still("0001", "0002");
    good.sig.now = new Date(at(h));
    if (i % 3 === 0) {
      good.t3.unanswered = ["worker-0002"];
    }
    T.paceTick([{ name: "shop", root, good }], new Date(at(h)), () => true, { home, caches });
  }
  assert.equal(everix(home).places, 2);
  const told = events(home);
  assert.ok(!told.includes("places") && told.length <= 2, told.join(", "));
});

test("a pace.json without the quiet items loads with none, and one with them keeps version 1 and every older key's shape", () => {
  const home = fresh("home");
  const older = { places: 2, change: null, taken: [{ project: "shop", id: "0001" }], takenAt: iso(0), unread: [], full: [], windows: {}, asked: null, noted: null };
  writeFileSync(join(home, "pace.json"), JSON.stringify({ version: 1, mode: "shadow", providers: { Claude_Everix: older } }));
  assert.deepEqual([everix(home).places, everix(home).taken, everix(home).quiet], [2, older.taken, []]);
  S.updatePace((pace: any) => ({ pace: { ...pace, providers: { Claude_Everix: { ...pace.providers.Claude_Everix, quiet: [{ project: "shop", id: "0002" }] } } }, result: undefined }), home);
  const file = JSON.parse(readFileSync(join(home, "pace.json"), "utf8"));
  // The keys added since, 0135/L's and 0135/J's; without them the provider is as it was written before.
  const { quiet, claims, turns, next, ...rest } = file.providers.Claude_Everix;
  assert.deepEqual([file.version, rest], [1, older]);
  assert.deepEqual({ quiet, claims, turns, next }, { quiet: [{ project: "shop", id: "0002" }], claims: [], turns: [], next: null });
});

test("a finished child's last run stays known in the reads that don't ask T3 about it again; an archived one's isn't", async () => {
  const root = launchedIn([]);
  const asked: string[] = [];
  const thread = (id: string, more: object = {}) => ({ threadId: id, status: "completed", updatedAt: iso(7), pendingRequestCount: 0, ...more });
  const run = (_root: string, args: readonly string[]) => {
    asked.push(args.slice(0, 3).join(" "));
    const out = args[1] === "list" ? { threads: [thread("listed", { updatedAt: iso(5) })] } : { thread: thread(args[2] ?? "", args[2] === "archived-1" ? { archived: true } : {}) };
    return Promise.resolve({ status: 0, stdout: JSON.stringify(out), stderr: "" });
  };
  const reviews = ["child-1", "archived-1"].map((id) => ({ id: "0001", thread: id, at: iso(0), role: "worker" }));
  const read = async (): Promise<unknown> => [...(await readT3(root, { run, reviews, project: root, agents: join(root, "agents"), now: new Date(at(8)) })).lastRuns].sort();
  const want = [["child-1", at(7)], ["listed", at(5)]];
  assert.deepEqual(await read(), want);
  assert.deepEqual(await read(), want);
  assert.equal(asked.filter((a) => a === "thread show child-1").length, 1, asked.join("; "));
});

test("only the board that holds the provider's lease measures; a provider without workers has no places", () => {
  const [home, caches, root] = setup();
  cacheAt(caches, 0, 10);
  const tick = (acts: boolean, where = root): void => T.paceTick([{ name: "shop", root: where, good: busy(0, "0001") }], new Date(at(0)), () => acts, { home, caches });
  tick(false);
  assert.equal(existsSync(join(home, "pace.json")), false);
  tick(true, project("reviews", "models:\n  worker: codex / gpt-5 / effort=high\n  reviewer: Claude_Everix / claude-sonnet-5-5 / effort=medium"));
  assert.equal(everix(home).places, null);
  assert.equal(everix(home).windows.seven_day.runs.length, 1, "its speed is still measured");
});

test("only a board that holds a provider's lease, and serves a project, writes the machine thresholds' seed", () => {
  const caches = fresh("caches");
  const root = project("proj", `${MODELS}\nlimits:\n  weekly: 3% left`);
  const served = [{ name: "proj", root, good: busy(0) }];
  const now = new Date(at(0));
  const noLease = fresh("home");
  T.paceTick(served, now, () => false, { home: noLease, caches });
  assert.equal(existsSync(join(noLease, "limits.json")), false, "no lease");
  const noProjects = fresh("home");
  T.paceTick([], now, () => true, { home: noProjects, caches });
  assert.equal(existsSync(join(noProjects, "limits.json")), false, "no projects");
  const acting = fresh("home");
  T.paceTick(served, now, (id: string | null) => id === "Claude_Everix", { home: acting, caches });
  const seeded = readFileSync(join(acting, "limits.json"), "utf8");
  assert.equal(JSON.parse(seeded).weeklyLeft, 3);
  T.paceTick(served, new Date(at(0.05)), () => true, { home: acting, caches });
  assert.equal(readFileSync(join(acting, "limits.json"), "utf8"), seeded, "seeded once");
});

test("the board's hook gives the tick its warning and its served projects, and leaves out one it dropped", () => {
  const [home, caches, root] = setup();
  cacheAt(caches, 0, 10);
  const written: string[] = [];
  const hook = paceHook({ served: () => [{ name: "shop" }, { name: "api" }], warn: keyedWarn((l: string) => written.push(l)), home, caches });
  const list = [{ name: "shop", root, good: busy(0, "0001") }, { name: "removed", root: project("removed"), good: busy(0, "0009") }];
  hook(list, new Date(at(0)), () => true);
  assert.deepEqual([everix(home).taken, everix(home).unread], [[{ project: "shop", id: "0001" }], ["api"]]);
  assert.deepEqual(written, []);
  writeFileSync(join(home, "pace.json"), "{half a file");
  hook(list, new Date(at(0)), () => true);
  hook(list, new Date(at(0)), () => true);
  assert.equal(written.length, 1, written.join(""));
  assert.match(written[0] ?? "", /^braid board: the pace is off this refresh: .*pace\.json is not valid JSON/);
  assert.equal(readFileSync(join(home, "pace.json"), "utf8"), "{half a file", "never rewritten");
});

test("runBoard hands the steerer that hook with the board's own warning", () => {
  // The hook runs only on a real board (it asks the real T3), so the wiring itself is read from the source.
  const source = readFileSync(new URL("../src/commands/board.ts", import.meta.url), "utf8");
  assert.match(source, /const paceWarn = keyedWarn\(\);/);
  assert.match(source, /pace: paceHook\(\{ served: \(\) => servedNow\(\), warn: paceWarn, refresh: asking \}\)/);
});

// pace.json as the slots' time (0135/A) left it. fixtures/pace/slots-time.json is a real one, written by the braid installed on
// 2026-12-25; its mode and its age limit are the defaults, so a hand-written one has others, and an open reservation.
const REAL_OLD = readFileSync(new URL("./fixtures/pace/slots-time.json", import.meta.url), "utf8");
const HAND_WRITTEN = (() => {
  const real = JSON.parse(REAL_OLD);
  const reservations = [{ item: "0001/A", role: "worker", thread: null, at: "2026-12-25T10:29:00.000Z", child: null, childAt: null }];
  return JSON.stringify({ ...real, mode: "on", settings: { ...real.settings, staleMs: 5400000 }, providers: { ...real.providers, Claude_Everix: { ...real.providers.Claude_Everix, reservations } } });
})();

for (const [name, text, mode, staleMs] of [["a real", REAL_OLD, "shadow", 3600000], ["a hand-written", HAND_WRITTEN, "on", 5400000]] as const) {
  test(`${name} pace.json of the slots' time loads with its mode; its aim of 5 points is not read as 5%`, () => {
    const home = fresh("home");
    writeFileSync(join(home, "pace.json"), text);
    assert.equal(JSON.parse(text).settings.aim, 5);
    const pace = S.readPace(home);
    assert.equal(pace.mode, mode);
    assert.deepEqual(pace.settings, { ...S.DEFAULT_SETTINGS, staleMs });
    assert.equal(pace.settings.aim, 95);
    assert.deepEqual(pace.providers, { Claude_Everix: S.NEW_PROVIDER, cursor: S.NEW_PROVIDER });
    assert.equal(readFileSync(join(home, "pace.json"), "utf8"), text, "reading writes nothing");
    paceCommand(home, ["set", "aim", "90"], { home });
    const file = JSON.parse(readFileSync(join(home, "pace.json"), "utf8"));
    assert.deepEqual([file.mode, file.settings.aimUsed, file.settings.aim], [mode, 90, undefined]);
    assert.equal(S.readPace(home).settings.aim, 90);
  });
}

test("an unreadable or newer pace.json is reported and never rewritten; odd parts read as unset", () => {
  for (const text of ["{not json", JSON.stringify({ version: 9, mode: "on" }), "[]"]) {
    const home = fresh("home");
    writeFileSync(join(home, "pace.json"), text);
    const said = paceCommand(home, [], { home });
    assert.deepEqual([said.code, said.stdout], [1, ""]);
    assert.throws(() => paceCommand(home, ["on"], { home }), /nothing was written/);
    assert.equal(readFileSync(join(home, "pace.json"), "utf8"), text);
  }
  const home = fresh("home");
  writeFileSync(join(home, "pace.json"), JSON.stringify({ version: 1, mode: "shadow", settings: { aimUsed: 900, hours: "x", min: 3, max: 2 }, providers: { p: { places: 2.5, taken: [{ id: 1 }], windows: { w: { resetsAt: 1, runs: [[5, 2, 1]] } }, asked: { at: "never" }, change: 4 } } }));
  const pace = S.readPace(home);
  assert.deepEqual([pace.settings.aim, pace.settings.hours, pace.settings.min, pace.settings.max], [95, 4, 3, 3]);
  assert.deepEqual(pace.providers.p, S.NEW_PROVIDER);
});

test("braid pace set checks each value", () => {
  const home = fresh("home");
  const set = (key: string, value: string) => paceCommand(home, ["set", key, value], { home });
  assert.match(set("aim", "87.5").stdout, /aim 87\.5% used at the reset/);
  set("max", "6");
  set("min", "2");
  set("refresh", "off");
  set("pace-stale", "30");
  const s = S.readPace(home).settings;
  assert.deepEqual([s.aim, s.max, s.min, s.refresh, s.staleMs], [87.5, 6, 2, false, 30 * MIN]);
  for (const [key, value] of [["aim", "0"], ["aim", "101"], ["min", "7"], ["max", "1"], ["max", "2.5"], ["hours", "0"], ["refresh", "maybe"], ["floor", "1"], ["period", "15"]] as const) {
    assert.throws(() => set(key, value), /give aim </, `${key} ${value}`);
  }
});

test("braid pace says the speed, the forecast and the places; --json has them as fields", () => {
  const dirs = setup(10);
  const [home, caches, root] = dirs;
  runFor(dirs, 0, 6, (h) => 10 + 0.5 * h, ["0001", "0002"]);
  const now = new Date(at(6.05));
  const out = paceCommand(root, [], { home, caches, now }).stdout;
  assert.match(out, /^pace: Only measuring: nothing waits today\./);
  assert.match(out, /Claude_Everix, week \(Weekly\): 13% used, resets .* \(reading 3 min old\)/);
  assert.match(out, /aim +The aim is 87% used at the reset, not 95%: agents are paused at 90%/);
  assert.match(out, /places +3 \(was 2 until .*\), 2 taken: shop 0001, shop 0002/);
  assert.match(out, /forecast +Speed not known yet: (1\.9|2) of 4 hours measured/);
  assert.doesNotMatch(out, /\bslots?\b|\bgap\b|\bband\b|shadow|reserv|would (wait|queue|grant)/i);
  const json = JSON.parse(paceCommand(root, ["--json"], { home, caches, now }).stdout);
  assert.deepEqual(json.settings, S.DEFAULT_SETTINGS);
  const [p] = json.providers;
  assert.deepEqual([p.instanceId, p.places, p.taken.length, p.windows[0].aim, p.windows[0].speed, p.changes, p.windows[0].line], ["Claude_Everix", 3, 2, 87, null, undefined, undefined]);
  assert.match(paceCommand(root, ["off"], { home }).stdout, /^pace: Off/);
  assert.deepEqual(JSON.parse(paceCommand(root, ["--json"], { home, caches, now }).stdout), { mode: "off" });
  assert.equal(paceCommand(root, ["log"], { home }).code, 1, "tracing off: the log says so");
});

// The decision log.
test("the log's table: only allowed columns, labels and numbers; a row of the slots' time stays readable", () => {
  const home = fresh("home");
  const db = traced(home);
  openTrace(db).close();
  const d = new DatabaseSync(db);
  assert.deepEqual((d.prepare("PRAGMA table_info(pace_decisions)").all() as { name: string }[]).map((c) => c.name), ALLOWED_COLUMNS.pace_decisions);
  assert.throws(() => d.prepare("INSERT INTO pace_decisions (at, provider, kind) VALUES (1, 'x', 'because the coordinator said so')").run(), /CHECK constraint/);
  d.prepare("INSERT INTO pace_decisions (at, provider, kind, braid, strand, role, slots_before, slots_after, in_use) VALUES (?, 'Claude_Everix', 'would-queue', '0135', 'B', 'worker', 1, 1, 2)").run(at(0));
  d.close();
  Log.logPace([{ at: at(1), provider: "Claude_Everix", event: "asked", why: "no-answer", waitMs: 45000 }], home);
  const out = paceCommand(home, ["log", "--since", "1d"], { home, now: new Date(at(2)) }).stdout;
  assert.match(out, /Claude_Everix {2}\(before the places\) would-queue 0135\/B worker 1→1 slots, 2 running\n/);
  assert.match(out, /Claude_Everix {2}asked T3 for a new reading and got no answer\n/);
});

test("a version 1 trace database is migrated to the current schema by adding the table; v1's tables are unchanged", () => {
  const path = join(fresh("db"), "t.sqlite");
  // Version 1 as 0132 created it: open with this braid, then take the new table away to stand for an old file.
  openTrace(path).close();
  const raw = new DatabaseSync(path);
  const v1 = raw.prepare("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'pace_%' ORDER BY name").all();
  raw.exec("DROP TABLE pace_decisions; UPDATE meta SET value = '1' WHERE key = 'schema_version'");
  raw.close();
  const again = openTrace(path);
  assert.equal((again.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string }).value, String(SCHEMA_VERSION));
  assert.deepEqual(again.prepare("SELECT name, sql FROM sqlite_master WHERE name NOT LIKE 'pace_%' ORDER BY name").all(), v1);
  assert.equal(again.prepare("SELECT COUNT(*) AS n FROM pace_decisions").get().n, 0);
  again.close();
});

const V4 = ["event", "why", "speed_low", "speed_high", "forecast_low", "forecast_high"];
for (const [version, missing] of [["2", ["budget_used", "elapsed", "used_before", "used_after", ...V4]], ["3", V4]] as const) {
  test(`a version ${version} trace database gains the later columns and keeps its rows`, () => {
    const path = join(fresh("db"), "t.sqlite");
    openTrace(path).close();
    const raw = new DatabaseSync(path);
    raw.exec("INSERT INTO pace_decisions (at, provider, kind) VALUES (1, 'p', 'granted')");
    for (const column of missing) raw.exec(`ALTER TABLE pace_decisions DROP COLUMN ${column}`);
    raw.exec(`UPDATE meta SET value = '${version}' WHERE key = 'schema_version'`);
    raw.close();
    const again = openTrace(path);
    assert.deepEqual((again.prepare("PRAGMA table_info(pace_decisions)").all() as { name: string }[]).map((c) => c.name), ALLOWED_COLUMNS.pace_decisions);
    assert.deepEqual({ ...again.prepare("SELECT at, provider, kind, event FROM pace_decisions").get() }, { at: 1, provider: "p", kind: "granted", event: null });
    again.close();
  });
}

test("returning items over the number are noted until none is over, a new item never counts, and braid pace sums up", () => {
  const [home, caches] = setup();
  const db = traced(home);
  const root = launchedIn([record("0001", 99), record("0002", 99), record("0003", 10)]);
  S.updatePace((pace: any) => ({ pace: { ...pace, providers: { Claude_Everix: { ...S.NEW_PROVIDER, places: 2 } } }, result: undefined }), home);
  const tick = (hour: number, on: readonly string[], quiet: readonly string[] = []): void => {
    cacheAt(caches, hour, 10, 160);
    const good = busy(hour, ...on, ...quiet);
    for (const card of good.board.braids.filter((b: any) => quiet.includes(b.id))) {
      Object.assign(card, { running: false, activity: null });
      good.t3.threads.delete(card.id);
    }
    T.paceTick([{ name: "shop", root, good }], new Date(at(hour)), () => true, { home, caches });
  };
  const rows = (): any[] => Log.readPaceLog(0, home).filter((r: any) => r.event.startsWith("overbooked")).map((r: any) => [r.event, r.braid, r.taken - r.placesAfter]);
  const back = (): string[] => everix(home).taken.filter((t: any) => t.back === true).map((t: any) => t.id);
  tick(100, ["0001", "0002"], ["0003"]);
  assert.deepEqual([everix(home).quiet.map((t: any) => t.id), rows()], [["0003"], []], "paused: it holds no place");
  // 0003 comes back over the two places; then a new item starts, which is not overbooking.
  tick(100 + 1 / 15, ["0001", "0002", "0003"]);
  assert.deepEqual([rows(), back()], [[["overbooked", "0003", 1]], ["0003"]]);
  launch(root, [record("0001", 99), record("0002", 99), record("0003", 10), record("0004", 100 + 1.5 / 15)]);
  tick(100 + 2 / 15, ["0001", "0002", "0003", "0004"]);
  assert.deepEqual([rows().length, back()], [1, ["0003"]]);
  tick(100 + 3 / 15, ["0002", "0003", "0004"]);
  assert.deepEqual(rows().length, 1, "still over by the one that came back");
  tick(100 + 4 / 15, ["0003", "0004"]);
  assert.deepEqual([rows().slice(1), back()], [[["overbooked-end", null, 0]], []]);
  // A new item past the number, and nothing that came back: not overbooking.
  launch(root, [record("0003", 10), record("0004", 100), record("0005", 100 + 4.5 / 15)]);
  tick(100 + 5 / 15, ["0003", "0004", "0005"]);
  assert.equal(rows().length, 2);
  const now = new Date(at(100 + 5 / 15));
  assert.match(paceCommand(root, [], { home, caches, now }).stdout, /Overbooked by returning items: once in the last 7 days, by up to 1, 12 min in all\./);
  const base = new DatabaseSync(db);
  assert.equal((base.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string }).value, String(SCHEMA_VERSION), "no migration");
  base.close();
});

test("a pace.json without the new fields loads as before, and a missing or odd value reads as not known", () => {
  const [home] = setup();
  const item = (more: object) => ({ project: "shop", id: "0001", ...more });
  const load = (taken: object, quiet: object) => {
    writeFileSync(join(home, "pace.json"), JSON.stringify({ version: 1, mode: "shadow", settings: {}, providers: { Claude_Everix: { places: 2, taken: [taken], quiet: [quiet] } } }));
    const p = everix(home);
    return [p.taken[0], p.quiet[0]];
  };
  assert.deepEqual(load(item({}), item({})), [item({}), item({})]);
  assert.deepEqual(load(item({ back: "yes" }), item({ since: "yesterday", why: "please answer this soon" })), [item({}), item({})]);
  assert.deepEqual(load(item({ back: true }), item({ since: iso(1), why: "0002" })), [item({ back: true }), item({ since: iso(1), why: "0002" })]);
  for (const why of ["user", "pm", `time:${iso(2)}`]) {
    assert.equal(load(item({}), item({ why }))[1].why, why);
  }
  assert.equal(load(item({}), item({ why: "time:soon" }))[1].why, undefined);
});
