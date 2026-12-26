// 0135/C: the pace on the board. The page's numbers are `braid pace`'s, the demo shows the five approved states, and every project
// of the combined board shows the machine's thresholds. Every file goes to a temporary home: never the real ~/.braid.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const fixtures = fileURLToPath(new URL("./fixtures/limits", import.meta.url));
const { readLimitsView, mergeLimits } = await load("../dist/board/limits.js");
const V = await load("../dist/board/pace-view.js");
const { DEFAULT_SETTINGS } = await load("../dist/pace/state.js");
const { demoLimits, demoT3, demoPauses } = await load("../dist/board/demo.js");
const { openTrace } = await load("../dist/trace/db.js");
const { paceCommand } = await load("../dist/commands/pace.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-board-pace-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));
let n = 0;
const fresh = (name: string): string => {
  const d = join(scratch, `${name}-${++n}`);
  mkdirSync(d, { recursive: true });
  return d;
};

// The fixtures were checked at 18:00Z.
const NOW = new Date("2026-11-21T18:05:00.000Z");
const HOUR = 3_600_000;
const NO_THREADS = { status: { state: "ok" }, threads: new Map() };
const FOUR = ["claude_ok", "codex_ok", "claude_session_over", "claude_weekly_over"];
const MODELS = ["models:", `  coordinator: ${FOUR[0]} / claude-opus-5-5 / effort=medium`, "  worker:", `    story: ${FOUR[1]} / gpt-5 / effort=high`, `    task: ${FOUR[2]} / claude-sonnet-5-5 / effort=medium`, `  reviewer: ${FOUR[3]} / claude-sonnet-5-5 / effort=medium`].join("\n");

function project(front: string): string {
  const root = fresh("p");
  writeFileSync(join(root, "BRAID.md"), `---\n${front}\n---\n\n# project\n`);
  return root;
}
function home(mode: string, providers: Record<string, unknown> = {}): string {
  const h = fresh("home");
  writeFileSync(join(h, "pace.json"), JSON.stringify({ version: 1, mode, providers }));
  writeFileSync(join(h, "limits.json"), JSON.stringify({ version: 1, sessionLeft: 2, weeklyLeft: 2 }));
  return h;
}

test("the page's numbers are braid pace's at the same refresh, for every provider it knows", () => {
  const root = project(MODELS);
  const h = home("on", Object.fromEntries(FOUR.map((id, i) => [id, { places: i + 1, taken: [{ project: "p", id: "0001" }], takenAt: NOW.toISOString() }])));
  const page = readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, h).pace;
  const cli = JSON.parse(paceCommand(root, ["--json"], { home: h, caches: fixtures, now: NOW, alive: () => true }).stdout);
  assert.equal(page.mode, cli.mode);
  assert.deepEqual(page.settings, cli.settings);
  assert.deepEqual(page.thresholds, { sessionLeft: cli.thresholds.sessionLeft, weeklyLeft: cli.thresholds.weeklyLeft });
  assert.equal(page.providers.length, 4);
  const shown = page.providers.map(({ changes: _c, windows, ...p }: any) => ({ ...p, windows: windows.map(({ line: _l, ...w }: any) => w) }));
  assert.deepEqual(JSON.parse(JSON.stringify(shown)), cli.providers);
  const by = Object.fromEntries(page.providers.map((p: any) => [p.instanceId, p]));
  assert.deepEqual([by.codex_ok.places, by.claude_session_over.places], [2, 3], "the workers' providers have places");
  assert.deepEqual([by.claude_weekly_over.places, by.claude_ok.places], [null, null], "the reviewers' and the coordinators' have none");
});

test("a stale reading shows its last line but no speed; off shows no pace; an unreadable pace.json says so", () => {
  const root = project(MODELS);
  const read = Date.parse("2026-11-21T18:00:00.000Z");
  const resetsAt = Date.parse("2026-11-26T06:00:00.000Z");
  const h = home("shadow", { claude_ok: { windows: { seven_day: { resetsAt, runs: [[25, read - 10 * HOUR, read - 8 * HOUR], [27, read - 6 * HOUR, read - 4 * HOUR], [29, read - 2 * HOUR, read]] } } } });
  const providerAt = (at: Date) => readLimitsView(root, NO_THREADS, new Map(), at, fixtures, h).pace.providers.find((p: any) => p.instanceId === "claude_ok");
  const live = V.mainWindow(providerAt(NOW));
  assert.ok(live.speed !== null && live.forecast !== null);
  const later = new Date(NOW.getTime() + 2 * HOUR);
  const old = providerAt(later);
  const w = V.mainWindow(old);
  assert.deepEqual([old.fresh, w.used, w.line, w.speed, w.forecast, w.lasts], [false, 29, live.line, null, null, null]);
  assert.equal(V.headline(old, w, 5, later), "No usage reading for 125 minutes");
  assert.equal(readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, home("off")).pace.providers.length, 0);
  const broken = home("on");
  writeFileSync(join(broken, "pace.json"), "{not json");
  const bad = readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, broken).pace;
  assert.equal(bad.mode, null);
  assert.match(bad.error, /pace\.json/);
});

test("every project of the combined board shows the machine's thresholds, not its BRAID.md's", () => {
  const h = home("shadow");
  const a = project(`${MODELS}\nlimits:\n  session: 40% left\n  weekly: 30% left`);
  const b = project(`${MODELS}\nlimits:\n  session: 10% left`);
  const views = [a, b].map((root, i) => ({ project: `p${i}`, view: readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, h) }));
  for (const { view } of views) {
    assert.deepEqual(view.pace.thresholds, { sessionLeft: 2, weeklyLeft: 2 });
  }
  const all = mergeLimits(views).pace;
  assert.equal(all.providers.length, 3, "the providers of workers and reviewers: the coordinator's is not measured");
  assert.deepEqual([...new Set(all.providers.flatMap((p: any) => p.windows.map((w: any) => w.thresholdLeft)))], [2]);
  assert.deepEqual([...new Set(all.providers.flatMap((p: any) => p.windows.map((w: any) => w.aim)))], [95]);
});

const now = new Date();
const demo = (mode = "on") => demoLimits(demoT3(), new Map(demoPauses(now).map((p: any) => [p.braid, p])), now, mode);
const said = (id: string) => {
  const board = demo().pace;
  const p = board.providers.find((x: any) => x.instanceId === id);
  const w = V.mainWindow(p);
  return { p, w, head: V.headline(p, w, 5, now), pill: V.placesPill(p, w, board.settings, now), facts: [V.speedWords(w, now), V.lastsWords(w), V.forecastWords(w, now)], chip: V.chipPace(p, board, { state: "ok", note: "" }), places: V.chipPlaces(p), notes: V.placesNotes(p, now), asked: V.askedWords(p, board.settings, now), changes: p.changes.map((r: any) => V.changeWords(r, w.aim, 5)) };
};

test("the demo shows the five approved states in their words", () => {
  const lasts = said("codex");
  assert.equal(lasts.head, "It lasts until the reset");
  assert.deepEqual([lasts.pill, lasts.chip, lasts.places], [{ tone: "ok", text: "no change" }, { tone: "ok", note: "lasts" }, "3 of 3 places"]);
  assert.match(lasts.facts[0], /^0\.\d\d to 0\.\d\d% an hour$/);
  assert.equal(lasts.facts[1], "0.55% an hour");
  assert.match(lasts.facts[2], /^\d\d to \d\d% at the reset$/);
  const fast = said("Claude_Backup");
  assert.match(fast.head, /^95% reached \d+ to \d+ hours before the reset$/);
  assert.deepEqual([fast.pill, fast.places], [{ tone: "warn", text: "3 → 2 places" }, "3 at work, 2 places"]);
  assert.deepEqual(fast.notes, ["3 at work, 2 places: overbooked by 1, because demo 0009/A came back. Nobody is stopped."]);
  assert.match(fast.facts[2], /^95% on \w{3} \d\d:\d\d to \w{3} \d\d:\d\d$/);
  assert.deepEqual(fast.changes, ["3 → 2 places: at this speed 95% is reached before the reset"]);
  const room = said("Claude_Fresh");
  assert.match(room.head, /^\d\d to \d\d% would be left at the reset$/);
  assert.deepEqual([room.pill, room.places, room.chip.note], [{ tone: "ok", text: "2 → 3 places" }, "2 of 3 places", "room left"]);
  const reset = said("Claude_Side");
  assert.equal(reset.head, "Speed not known yet: 2 of 4 hours measured");
  assert.match(reset.facts[0], /^known at /);
  assert.deepEqual(reset.changes, ["new week: the number of places stays as it was"]);
  const stale = said("Claude_Work");
  assert.equal(stale.head, "No usage reading for 95 minutes");
  assert.deepEqual(stale.facts, ["not known", "not known", "not known"]);
  assert.match(stale.asked, /^braid asked T3 for a new reading at .* and got no answer; it asks again at .*\.$/);
  assert.deepEqual(stale.changes, ["no fresh reading: 3 places stay"]);
  assert.equal(demo("off").pace.providers.length, 0);
});

test("the headline at the edges: the aim passed, over 100%, not certain, a reset passed", () => {
  const { p, w } = said("codex");
  const head = (more: object) => V.headline(p, { ...w, ...more }, 5, now);
  const f = (low: number, high: number) => ({ forecast: { low, high, reachedFrom: null, reachedTo: null } });
  assert.equal(head({ ...f(95, 99), used: 50 }), "It may not last until the reset", "a middle over the aim");
  assert.equal(head(f(85, 101)), "It may not last until the reset");
  assert.equal(head(f(90, 100)), "It lasts until the reset");
  assert.equal(V.forecastWords({ ...w, ...f(97, 130) }, now), "97 to over 100% at the reset");
  assert.match(head({ used: 96, ...f(97, 99) }), /^95% is already used, \d+ hours before the reset$/);
  assert.match(head({ resetsAt: new Date(now.getTime() - 1000).toISOString() }), /^A new week began; no usage reading since$/);
  assert.match(head({ resetsAt: null }), /no reset/);
});

test("the count's notes: a project that can't be read, an old count, no board acting", () => {
  const { p } = said("codex");
  assert.match(V.placesNotes({ ...p, unread: ["api"] }, now)[0], /^The count may be low: api can’t be read\. The places stay\.$/);
  assert.match(V.placesNotes({ ...p, takenAt: new Date(now.getTime() - 10 * 60_000).toISOString() }, now)[0], /^Counted /);
  assert.match(V.placesNotes({ ...p, acting: false }, now)[0], /^No board acts for it/);
  assert.match(V.placesNotes({ ...p, places: null, unread: ["api"] }, now)[0], /^No number of places yet: api can’t be read\.$/);
  const items = [{ project: "demo", id: "0001/C" }, { project: "api", id: "0002" }];
  assert.deepEqual(V.placesNotes({ ...p, quiet: items }, now, "demo"), ["Paused, holds no place: 0001/C nobody has worked on it; api 0002 nobody has worked on it."]);
  assert.deepEqual(V.placesNotes({ ...p, taken: [{ ...items[0], unchecked: true }, items[1]] }, now), ["Counted, but the last work on it couldn’t be checked: demo 0001/C."]);
});

test("what came of asking T3: in progress, each failure in plain words, nothing once a reading came", () => {
  const { p } = said("Claude_Work");
  const asked = (more: object) => V.askedWords({ ...p, asked: { ...p.asked, ...more } }, DEFAULT_SETTINGS, now);
  assert.match(asked({ at: now.toISOString(), done: null, why: null }), /^braid asked T3 for a new reading at \d\d:\d\d\.$/);
  assert.match(asked({ done: null, why: null }), /and got no answer/, "the board stopped meanwhile");
  for (const why of ["no-t3", "not-this-machine", "no-sign-in", "refused", "no-new-reading"]) {
    assert.match(asked({ why }), /^braid asked T3 .* but .*; it asks again at /, why);
  }
  assert.equal(asked({ why: null }), null);
  assert.equal(V.askedWords({ ...p, checkedAt: now.toISOString() }, DEFAULT_SETTINGS, now), null);
  assert.match(V.askedWords({ ...p, asked: null }, { ...DEFAULT_SETTINGS, refresh: false }, now), /is off/);
});

test("the limits state goes before the forecast on the chip", () => {
  const board = demo().pace;
  const p = said("Claude_Backup").p;
  const chip = (state: string, note = "") => V.chipPace(p, board, { state, note });
  assert.deepEqual(chip("ok"), { tone: "warn", note: "95% before the reset" });
  assert.deepEqual(chip("paused", "weekly · resumes Thu 07:05"), { tone: "pause", note: "paused · resumes Thu 07:05" });
  assert.deepEqual(chip("over", "pausing…"), { tone: "over", note: "pausing…" });
  assert.deepEqual(chip("near"), { tone: "warn", note: "near" });
  assert.equal(V.chipPace(said("Claude_Work").p, board, { state: "unknown", note: "" }).note, "no reading for 95 min");
  assert.equal(V.chipPace(p, { ...board, mode: "off" }, { state: "ok", note: "" }), null);
  assert.equal(V.chipPace(null, board, { state: "ok", note: "" }), null);
});

test("reading the board neither creates nor migrates the trace database", () => {
  const root = project(MODELS);
  const h = home("shadow");
  const db = join(h, "trace.sqlite");
  writeFileSync(join(h, "trace.json"), JSON.stringify({ enabled: true, path: db, keepDays: 180, since: "2026-01-01T00:00:00.000Z" }));
  assert.equal(readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, h).pace.traced, true);
  assert.equal(existsSync(db), false, "not created");
  openTrace(db).close();
  const raw = new DatabaseSync(db);
  raw.exec("PRAGMA journal_mode = DELETE");
  for (const column of ["event", "why", "speed_low", "speed_high", "forecast_low", "forecast_high"]) raw.exec(`ALTER TABLE pace_decisions DROP COLUMN ${column}`);
  raw.exec("UPDATE meta SET value = '3' WHERE key = 'schema_version'");
  raw.close();
  const before = readFileSync(db);
  const view = readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, h).pace;
  assert.ok(view.providers.every((p: any) => p.changes.length === 0));
  assert.ok(readFileSync(db).equals(before), "an older schema is left as it is");
});

test("the projects of one refresh share one pace computation", () => {
  const h = home("shadow");
  const shared = new Map();
  const views = [project(MODELS), project(MODELS)].map((root) => readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, h, shared));
  assert.equal(views[0].pace, views[1].pace);
});

test("another listed project's unreadable BRAID.md leaves the view and its pace working, with no warning", () => {
  for (const seeded of [true, false]) {
    const root = project(`${MODELS}\nlimits:\n  session: 3% left\n  weekly: 3% left`);
    const broken = fresh("broken");
    mkdirSync(join(broken, "BRAID.md"));
    const h = home("shadow");
    if (!seeded) {
      rmSync(join(h, "limits.json"));
    }
    writeFileSync(join(h, "projects.json"), JSON.stringify({ version: 1, projects: [{ name: "own", path: root }, { name: "broken", path: broken }] }));
    const told: string[] = [];
    const write = process.stderr.write;
    process.stderr.write = ((line: unknown) => (told.push(String(line)), true)) as typeof process.stderr.write;
    let view: any;
    try {
      readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, h);
      view = readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, h);
    } finally {
      process.stderr.write = write;
    }
    assert.equal(view.pace?.mode, "shadow", `seeded ${seeded}`);
    assert.equal(view.providers.length, 4);
    assert.deepEqual([view.limits.sessionLeft, view.limits.weeklyLeft], seeded ? [2, 2] : [3, 3], "without limits.json, this project's own thresholds");
    assert.deepEqual(told.filter((l) => l.startsWith("braid board: the pace is not shown")), []);
  }
});
