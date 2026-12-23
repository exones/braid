// 0135/B: the pace on the board. The page's numbers are `braid pace`'s, the demo shows the approved states, a launch waiting
// for a slot and a held braid never share a look, and every project of the combined board shows the machine's thresholds.
// Every file goes to a temporary home: never the real ~/.braid.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const fixtures = fileURLToPath(new URL("./fixtures/limits", import.meta.url));
const { readLimitsView, mergeLimits } = await load("../dist/board/limits.js");
const V = await load("../dist/board/pace-view.js");
const { demoLimits, demoT3, demoPauses, demoBraids, demoGithub, demoShown } = await load("../dist/board/demo.js");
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
  assert.match(V.chipPace(frozen, "shadow", false, later).note, /^frozen · reading 2 h old$/);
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
  return { p, paused, chip: V.chipPace(p, mode, paused, demoNow), slots: V.chipSlots(p, paused), words: V.slotWords(p, mode, paused, demoNow) };
};

test("the demo shows on pace, over pace with a waiting launch, far over at one slot, paused and under pace after a reset", () => {
  const on = state("on", "codex");
  assert.equal(on.chip.note, "on pace");
  assert.equal(on.slots, "2 of 2 slots");
  const over = state("on", "Claude_Backup");
  assert.equal(over.chip.note, "over pace");
  assert.equal(over.slots, "4 running · 3 slots · 2 waiting");
  assert.match(over.words, /^3 slots, 4 running: nobody is stopped\. The next one starts when 2 of them have finished\.$/);
  assert.deepEqual(V.slotSquares(over.p), ["used", "used", "used", "extra"]);
  const far = state("on", "Claude_Work");
  assert.equal(far.chip.note, "far over pace");
  assert.equal(far.slots, "1 of 1 slot");
  const paused = state("on", "Claude_Everix");
  assert.equal(paused.chip.tone, "pause");
  assert.equal(paused.slots, "0 running");
  assert.match(paused.words, /^Paused: the slots don't move/);
  const reset = state("on", "Claude_Side");
  assert.equal(reset.chip.note, "under pace");
  assert.match(reset.words, /^3 of 4 in use · one spare/);
  for (const w of reset.p.windows) {
    assert.match(V.windowWords(w).lead, /of the (session|week)'s budget \(up to 93%\)/);
  }
  assert.equal(demo("on").pace.providers.find((p: any) => p.instanceId === "cursor"), undefined, "not measured: no pace");
});

test("right after a resume the chip says resumed and the slots restart from the agents that resumed", () => {
  const p = { ...paceOf("on", "Claude_Side"), resumedAt: demoNow.toISOString(), inUse: 4 };
  assert.equal(V.chipPace(p, "on", false, demoNow).note, "resumed");
  assert.equal(V.slotWords(p, "on", false, demoNow), "4 of 4 in use: the slots restart from the agents that resumed");
});

test("shadow says what it would do and off draws no pace", () => {
  const over = state("shadow", "Claude_Backup");
  assert.equal(over.chip.note, "over pace · shadow");
  assert.equal(over.words, "Would allow 3; 4 are running. Nothing waits.");
  assert.equal(over.slots, "4 running · 3 slots");
  assert.ok(over.p.waiting.every((w: any) => w.shadow));
  assert.deepEqual(demo("off").pace.providers, []);
  assert.equal(V.chipPace(null, "off", false, demoNow), null);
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
