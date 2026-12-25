// 0135/C: the pace on the acting board: the tick, pace.json, `braid pace` and the decision log.
// Every file goes to a temporary home: never the real ~/.braid.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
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
    braids: items.map((id) => ({ number: id, brief: { labels: [] }, strands: [] })),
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
