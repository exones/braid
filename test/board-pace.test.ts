// 0135/B: the pace on the board. The page's numbers are `braid pace`'s, the demo shows the approved states, a launch waiting
// for a slot and a held braid never share a look, and every project of the combined board shows the machine's thresholds.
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
const fixtures = fileURLToPath(new URL("./fixtures/limits", import.meta.url));
const { readLimitsView, mergeLimits } = await load("../dist/board/limits.js");
const V = await load("../dist/board/pace-view.js");
const { demoLimits, demoT3, demoPauses, demoBraids, demoGithub, demoShown, demoPlans } = await load("../dist/board/demo.js");
const { openTrace } = await load("../dist/trace/db.js");
const { deriveBoard } = await load("../dist/board/model.js");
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

test("the page's numbers are braid pace's at the same refresh, for four providers", () => {
  const root = project(MODELS);
  const h = home("on", Object.fromEntries(FOUR.map((id, i) => [id, { slots: i + 1, inUse: 1, inUseAt: NOW.toISOString(), reservations: [] }])));
  const page = readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, h).pace;
  const cli = JSON.parse(paceCommand(root, ["--json"], { home: h, caches: fixtures, now: NOW, alive: () => true }).stdout);
  assert.equal(page.mode, cli.mode);
  assert.deepEqual(page.thresholds, { sessionLeft: cli.thresholds.sessionLeft, weeklyLeft: cli.thresholds.weeklyLeft });
  assert.deepEqual(page.providers.map((p: any) => p.instanceId), cli.providers.map((p: any) => p.instanceId));
  assert.equal(page.providers.length, 4);
  for (const [i, p] of page.providers.entries()) {
    const c = cli.providers[i];
    for (const key of ["slots", "inUse", "reserved", "free", "frozen", "ageMinutes", "paused", "unslottedShare"] as const) {
      assert.deepEqual(p[key], c[key], `${p.instanceId} ${key}`);
    }
    assert.deepEqual(p.pace, c.pace, `${p.instanceId} pace`);
    assert.ok(p.windows.length > 0, `${p.instanceId} has windows`);
    for (const w of p.windows) {
      const same = c.pace.windows.find((x: any) => x.id === w.id);
      assert.deepEqual([w.budgetUsed, w.elapsed, w.gap, w.band, w.aim], [same.budgetUsed, same.elapsed, same.gap, same.band, same.aim], `${p.instanceId} ${w.id}`);
      // What is printed adds up: the gap is the difference of the two printed numbers.
      const shown = V.printed(w);
      assert.equal(shown.gap, shown.gone - shown.spent);
    }
  }
});

test("a frozen reading shows as it stood when read; off shows no pace; an unreadable pace.json says so", () => {
  const root = project(MODELS);
  const later = new Date(NOW.getTime() + 2 * 3_600_000);
  const h = home("shadow", { claude_ok: { slots: 3, inUse: 1, inUseAt: later.toISOString(), reservations: [] } });
  const frozen = readLimitsView(root, NO_THREADS, new Map(), later, fixtures, h).pace.providers[0];
  const read = readLimitsView(root, NO_THREADS, new Map(), new Date("2026-11-21T18:00:00.000Z"), fixtures, h).pace.providers[0];
  assert.equal(frozen.frozen, true);
  assert.deepEqual(frozen.windows, read.windows, "the last reading, not one aged by the clock");
  assert.equal(V.chipPace(frozen, "shadow", { state: "unknown", note: "no reading for 2 h" }, later).note, "frozen · reading 125 min old", "minutes, as the panel says");
  const lines = V.decisionLines(frozen, { ...readLimitsView(root, NO_THREADS, new Map(), later, fixtures, h).pace });
  assert.equal(lines[0].pill, "no move");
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
  assert.deepEqual(all.thresholds, { sessionLeft: 2, weeklyLeft: 2 });
  assert.equal(all.providers.length, 3, "the providers of the slotted roles: the coordinator's is not paced");
  assert.deepEqual([...new Set(all.providers.flatMap((p: any) => p.windows.map((w: any) => w.thresholdLeft)))], [2]);
  assert.deepEqual([...new Set(all.providers.flatMap((p: any) => p.windows.map((w: any) => w.aim)))], [93]);
});

const demo = (mode: string) => {
  const t3 = demoT3();
  const pauses = new Map(demoPauses(new Date()).map((p: any) => [p.braid, p]));
  return demoLimits(t3, pauses, new Date(), mode);
};
const demoNow = new Date();
const paceOf = (mode: string, id: string) => demo(mode).pace.providers.find((p: any) => p.instanceId === id);
const state = (mode: string, id: string) => {
  const p = paceOf(mode, id);
  const paused = demo(mode).providers.find((v: any) => v.instanceId === id).state === "paused";
  const limits = { state: paused ? "paused" : "ok", note: paused ? "weekly · resumes Thu 07:05" : "" };
  return { p, paused, chip: V.chipPace(p, mode, limits, demoNow), slots: V.chipSlots(p, paused, demoNow), words: V.slotWords(p, mode, paused, demoNow) };
};

test("the demo shows on pace, over pace with a waiting launch, far over at one slot, paused and under pace after a reset", () => {
  const on = state("on", "codex");
  assert.equal(on.chip.note, "on pace");
  assert.equal(on.slots, "2 of 2 slots");
  const over = state("on", "Claude_Backup");
  assert.equal(over.chip.note, "over pace");
  assert.equal(over.slots, "4 running · 3 slots · 2 waiting");
  assert.match(over.words, /^3 slots, 4 running: nobody is stopped\. The next one starts when 2 of them have finished\.$/);
  assert.deepEqual(V.slotSquares(over.p, demoNow), ["used", "used", "used", "extra"]);
  const far = state("on", "Claude_Work");
  assert.equal(far.chip.note, "far over pace");
  assert.equal(far.slots, "1 of 1 slot");
  const paused = state("on", "Claude_Everix");
  assert.equal(paused.chip.tone, "pause");
  assert.equal(paused.chip.note, "paused · resumes Thu 07:05", "a weekly pause reads paused, as drawn");
  assert.equal(paused.slots, "0 running");
  assert.match(paused.words, /^Paused: the slots don't move/);
  const reset = state("on", "Claude_Side");
  assert.equal(reset.chip.note, "under pace");
  assert.match(reset.words, /^3 of 4 in use · one spare/);
  for (const w of reset.p.windows) {
    assert.match(V.windowWords(w).lead, /of the (session|week)'s budget \(up to 93%\)/);
  }
  const resumed = state("on", "Claude_Fresh");
  assert.equal(resumed.chip.note, "resumed");
  assert.equal(resumed.slots, "3 of 3 slots");
  assert.equal(resumed.words, "3 of 3 in use: the slots restart from the agents that resumed");
  assert.equal(demo("on").pace.providers.find((p: any) => p.instanceId === "cursor"), undefined, "not measured: no pace");
});

test("shadow says what it would do and off draws no pace", () => {
  const over = state("shadow", "Claude_Backup");
  assert.equal(over.chip.note, "over pace · shadow");
  assert.equal(over.words, "Would allow 3; 4 are running. Nothing waits.");
  assert.equal(over.slots, "4 running · 3 slots");
  assert.ok(over.p.waiting.every((w: any) => w.shadow));
  assert.deepEqual(demo("off").pace.providers, []);
  assert.equal(V.chipPace(null, "off", { state: "ok", note: "" }, demoNow), null);
});

test("the recent decisions are newest first, and in shadow labelled as would-be", () => {
  const lines = (mode: string) => V.decisionLines(paceOf(mode, "Claude_Backup"), demo(mode).pace);
  const on = lines("on");
  assert.deepEqual(on.map((l: any) => l.pill), ["waiting for a slot", "4 → 3 slots", "granted", "3 → 4 slots", "reading drop"]);
  assert.deepEqual(on.map((l: any) => l.at), [...on.map((l: any) => l.at)].sort((a, b) => b - a));
  assert.equal(on[1].text, "week: used 58% of its budget, 48% gone · 10 points over");
  assert.equal(on[4].text, "usage fell 71% → 0% with no reset; slots unchanged until the next reading");
  assert.deepEqual(lines("shadow").map((l: any) => l.pill), ["would wait", "would go 4 → 3 slots", "granted", "would go 3 → 4 slots", "reading drop"]);
});

test("a launch waiting for a slot puts a braid in Queued; a held braid with one shows held only; shadow moves nothing", () => {
  const board = (mode: string, extra: readonly string[] = []) => {
    const limits = demo(mode);
    const providers = limits.pace.providers.map((p: any) =>
      p.instanceId === "Claude_Backup" ? { ...p, waiting: [...p.waiting, ...extra.map((braid) => ({ ...p.waiting[0], braid, strand: `${braid}/A`, place: 3 }))] } : p,
    );
    const cards = deriveBoard("demo", demoBraids(), demoGithub(), demoT3(), demoShown(), undefined, undefined, undefined, { ...limits, pace: { ...limits.pace, providers } }).board.braids;
    return (id: string) => cards.find((c: any) => c.id === id);
  };
  // 0038 is held by the PM in the demo; give it a waiting launch too.
  const on = board("on", ["0038"]);
  assert.equal(on("0041").lane, "Queued");
  assert.equal(on("0041").slotWait.place, 1);
  assert.equal(on("0038").lane, "Held");
  assert.equal(on("0038").slotWait, undefined, "held shows only as held");
  assert.notEqual(on("0006").lane, "Queued", "a braid with nothing waiting keeps its lane");
  const shadow = board("shadow");
  assert.notEqual(shadow("0041").lane, "Queued");
  assert.equal(shadow("0041").slotWait.shadow, true);
});

test("the limits state stays on the paced chip: unknown, over and pausing, and near win over the band", () => {
  const p = paceOf("on", "codex");
  const chip = (state: string, note: string) => V.chipPace(p, "shadow", { state, note }, demoNow);
  assert.deepEqual(chip("unknown", "no reading for 40 min"), { tone: "frozen", note: "no reading for 40 min" });
  assert.deepEqual(chip("over", "over"), { tone: "far", note: "over" });
  assert.deepEqual(chip("over", "pausing…"), { tone: "far", note: "pausing…" });
  assert.deepEqual(chip("near", ""), { tone: "over", note: "near" });
  assert.deepEqual(chip("ok", ""), { tone: "on", note: "on pace · shadow" });
});

test("an old count reads as unknown with its age, and a provider no board acts for says so", () => {
  const p = { ...paceOf("on", "Claude_Side"), inUseAt: new Date(demoNow.getTime() - 3 * 3_600_000).toISOString(), acting: false };
  assert.equal(V.chipSlots(p, false, demoNow), "4 slots, running unknown (counted 3 h ago) · no board");
  assert.equal(V.slotWords(p, "on", false, demoNow), "4 slots; the agents running are unknown (counted 3 h ago). No board acts for it: a launch grants.");
  assert.deepEqual(V.slotSquares(p, demoNow), ["unknown", "unknown", "unknown", "unknown"]);
  assert.equal(V.chipSlots({ ...p, inUseAt: demoNow.toISOString(), acting: true }, false, demoNow), "3 of 4 slots");
});

test("a shadow wait leaves a queued braid where it stands: its lane, place and programme count", () => {
  const board = (mode: string) => {
    const limits = demo(mode);
    const providers = limits.pace.providers.map((p: any) => (p.instanceId === "Claude_Backup" ? { ...p, waiting: p.waiting.filter((w: any) => w.braid === "0041") } : p));
    const plans = demoPlans();
    const plan = plans.find((x: any) => x.slug === "release-notes").plan;
    plan.queue = [{ braid: "0041", since: null }];
    const data = deriveBoard("demo", demoBraids(), demoGithub(), demoT3(), { ...demoShown(), plans }, undefined, undefined, undefined, { ...limits, pace: { ...limits.pace, providers } }).board;
    return { card: data.braids.find((c: any) => c.id === "0041"), programme: data.programmes.find((x: any) => x.slug === "release-notes") };
  };
  const none = board("off");
  const shadow = board("shadow");
  assert.equal(none.card.lane, "Queued");
  assert.deepEqual([shadow.card.lane, shadow.card.queue, shadow.programme.queued, shadow.programme.slotWaiting], [none.card.lane, none.card.queue, none.programme.queued, undefined]);
  assert.equal(shadow.card.slotWait.shadow, true);
  const on = board("on");
  assert.deepEqual([on.card.lane, on.programme.queued, on.programme.slotWaiting], ["Queued", 0, 1], "a real wait counts apart from the line");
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
  for (const column of ["budget_used", "elapsed", "used_before", "used_after"]) raw.exec(`ALTER TABLE pace_decisions DROP COLUMN ${column}`);
  raw.exec("UPDATE meta SET value = '2' WHERE key = 'schema_version'");
  raw.close();
  const before = readFileSync(db);
  const view = readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, h).pace;
  assert.ok(view.providers.every((p: any) => p.decisions.length === 0));
  assert.ok(readFileSync(db).equals(before), "an older schema is left as it is");
});

test("the projects of one refresh share one pace computation", () => {
  const h = home("shadow");
  const shared = new Map();
  const views = [project(MODELS), project(MODELS)].map((root) => readLimitsView(root, NO_THREADS, new Map(), NOW, fixtures, h, shared));
  assert.equal(views[0].pace, views[1].pace);
});

test("in shadow the panel's mode line says no launch waits, and doesn't say that `on` makes it real", () => {
  assert.equal(V.modeWords("shadow"), "braid shows what it would do. No launch waits.");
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

// 0135/H: three texts that have to be true.
test("at the limit with no agents no launch is promised; a monthly window is a month; the gap's words follow the band", () => {
  const p = paceOf("on", "codex");
  const free = { ...p, slots: 2, inUse: 0, inUseAt: demoNow.toISOString(), reserved: 0, frozen: false, resumedAt: null, waiting: [], acting: true };
  assert.match(V.slotWords(free, "on", false, demoNow), /a new launch starts at once$/);
  const spent = { ...free, windows: free.windows.map((w: any) => ({ ...w, left: w.thresholdLeft })) };
  assert.equal(V.slotWords(spent, "on", false, demoNow), "0 of 2 in use: the limit is reached and no launch starts until the reset");
  const w = p.windows[0];
  const month = { ...w, kind: "session", monthly: true };
  assert.match(V.windowWords(month).lead, /of the month's budget.*of the month gone$/);
  const edge = { ...w, budgetUsed: 53.3, elapsed: 48, gap: -5.3, band: "over" };
  assert.equal(V.windowWords(edge).gap, "5 points over");
});
