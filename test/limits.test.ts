import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const fixtures = fileURLToPath(new URL("./fixtures/limits", import.meta.url));
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { DEFAULT_LIMITS, readLimits, readModelLines, readProvider, readProviders, roleLines } = await load("../dist/braids/limits.js");
const { limitsCommand } = await load("../dist/commands/limits.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-limits-"));
after(() => rmSync(scratch, { recursive: true, force: true }));
// An empty braid home (no projects list): the machine thresholds are seeded from the project read (0135); never the real ~/.braid.
const HOME = mkdtempSync(join(scratch, "home-"));

// Fixtures were checked at 18:00Z; their windows reset between 19:22Z and 26 Nov.
const NOW = new Date("2026-11-21T18:05:00.000Z");

function project(name: string, front: string): string {
  const root = join(scratch, name);
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "BRAID.md"), `---\n${front}\n---\n\n# project\n`);
  return root;
}

const MODELS = [
  "models:",
  "  coordinator: claude_ok / claude-opus-5-5 / effort=medium",
  "  worker:",
  "    story: claude_ok / claude-sonnet-5-5 / effort=medium",
  "    spike: claude_ok / claude-fable-5-2 / effort=medium (follows a method)",
  "    L: codex_ok / gpt-5 / effort=high",
  "  reviewer: cursor_unsupported / grok-4.6 / effort=high, fastMode=false; skill braid-reviewer",
].join("\n");

const lines = (model: string | null, instanceId: string) => [{ role: "worker", instanceId, model }];
const read = (instanceId: string, model: string | null = "claude-opus-5-5", limits = DEFAULT_LIMITS) => readProvider(fixtures, instanceId, lines(model, instanceId), limits, NOW);

test("ok: a Claude and a Codex provider under their thresholds list every window", () => {
  const claude = read("claude_ok");
  assert.equal(claude.verdict, "ok");
  assert.equal(claude.reason, null);
  assert.deepEqual(claude.windows.map((w: { id: string }) => w.id), ["five_hour", "seven_day"]);
  assert.equal(claude.windows[0].usedPercent, 22);
  assert.equal(claude.windows[0].threshold, 90);
  assert.equal(claude.windows[1].threshold, 90);
  const codex = read("codex_ok", "gpt-5");
  assert.equal(codex.verdict, "ok");
  assert.deepEqual(codex.windows.map((w: { id: string }) => w.id), ["primary", "secondary"]);
});

test("pause on the session window, resume at resetsAt plus the buffer", () => {
  const r = read("claude_session_over");
  assert.equal(r.verdict, "pause");
  assert.equal(r.pauseWindow, "five_hour");
  assert.equal(r.resumeAt, "2026-11-21T21:55:00.000Z");
  assert.match(r.reason, /five_hour/);
});

test("pause is at or over the threshold: exactly 95% on a weekly window pauses, and the latest reset wins", () => {
  const r = read("claude_weekly_over");
  assert.equal(r.verdict, "pause");
  assert.equal(r.pauseWindow, "seven_day");
  assert.equal(r.resumeAt, "2026-11-26T06:05:00.000Z");
  const both = read("claude_session_over", "claude-opus-5-5", { ...DEFAULT_LIMITS, weeklyLeft: 71, buffer: 0 });
  assert.equal(both.pauseWindow, "seven_day", "the weekly window resets later than the session one");
  assert.equal(both.resumeAt, "2026-11-26T06:00:00.000Z");
});

test("a model-scoped weekly window pauses only a line whose model it belongs to", () => {
  const fable = read("claude_scoped_over", "claude-fable-5-2");
  assert.equal(fable.verdict, "pause");
  assert.equal(fable.pauseWindow, "seven_day_fable");
  const opus = read("claude_scoped_over", "claude-opus-5-5");
  assert.equal(opus.verdict, "ok", "an Opus line ignores the Fable window");
  assert.ok(!opus.windows.some((w: { id: string }) => w.id === "seven_day_fable"));
  const none = read("claude_scoped_over", null);
  assert.equal(none.verdict, "ok", "a line without a model gets only the unscoped windows");
});

test("cursor: a model is judged only on the windows that bill it", () => {
  const grok = read("cursor_other_over", "grok-4.6");
  assert.equal(grok.verdict, "ok", "Other Models at 100% does not stop grok-4.6");
  assert.deepEqual(grok.windows.map((w: { id: string }) => w.id), ["autoPercentUsed", "totalPercentUsed"]);
  const other = read("cursor_other_over", "claude-opus-5-5");
  assert.equal(other.verdict, "pause", "a model billed under Other Models still pauses on it");
  assert.equal(other.pauseWindow, "apiPercentUsed");
  assert.deepEqual(other.windows.map((w: { id: string }) => w.id), ["apiPercentUsed", "totalPercentUsed"]);
  const total = read("cursor_total_over", "grok-4.6");
  assert.equal(total.verdict, "pause", "Overall over its threshold still pauses grok-4.6");
  assert.equal(total.pauseWindow, "totalPercentUsed");
  assert.equal(read("claude_ok").windows.length, 2, "a provider without per-model windows is unchanged");
});

test("a past resetsAt counts as 0%", () => {
  const r = read("claude_past_reset");
  assert.equal(r.verdict, "ok");
  assert.equal(r.windows[0].usedPercent, 0);
  assert.equal(r.windows[0].reset, true);
});

test("unknown, never pause: stale, disabled, unsupported and a missing cache say why", () => {
  const stale = read("claude_stale");
  assert.equal(stale.verdict, "unknown");
  assert.match(stale.reason, /stale after 10 min/);
  assert.equal(read("claude_stale", "claude-opus-5-5", { ...DEFAULT_LIMITS, stale: 30 }).verdict, "ok");
  const disabled = read("disabled");
  assert.equal(disabled.verdict, "unknown");
  assert.match(disabled.reason, /no usageLimits/);
  const unsupported = read("cursor_unsupported", "grok-4.6");
  assert.equal(unsupported.verdict, "unknown");
  assert.match(unsupported.reason, /unsupported/);
  const missing = read("not_there");
  assert.equal(missing.verdict, "unknown");
  assert.match(missing.reason, /no cache file/);
});

test("limits: in BRAID.md overrides the defaults, absent keys keep them, a bad value names its key", () => {
  assert.deepEqual(readLimits(project("none", MODELS)), DEFAULT_LIMITS);
  assert.deepEqual(readLimits(project("partial", `${MODELS}\nlimits:\n  session: 3% left\n  buffer: 2`)), { ...DEFAULT_LIMITS, sessionLeft: 3, session: 97, buffer: 2 });
  assert.deepEqual(readLimits(project("full", `limits:\n  session: 3.5 left\n  weekly: "5%left" # lower\n  buffer: 0\n  stale: 3\n${MODELS}`)), { ...DEFAULT_LIMITS, sessionLeft: 3.5, weeklyLeft: 5, session: 96.5, weekly: 95, buffer: 0, stale: 3, oldForm: [] });
  // The old form, a bare number, keeps its meaning (percent used) and is read as what is left of it.
  assert.deepEqual(readLimits(project("old", "limits:\n  session: 97\n  weekly: 60")), { ...DEFAULT_LIMITS, sessionLeft: 3, weeklyLeft: 40, session: 97, weekly: 60, oldForm: ["session", "weekly"] });
  assert.throws(() => readLimits(project("bad-left", "limits:\n  session: 100% left")), /limits\.session must be the percent left.*100% left/);
  assert.throws(() => readLimits(project("bad-percent", "limits:\n  weekly: 5%")), /limits\.weekly must be the percent left.*5%/);
  assert.throws(() => readLimits(project("bad-buffer-left", "limits:\n  buffer: 5 left")), /limits\.buffer/);
  assert.throws(() => readLimits(project("bad-weekly", "limits:\n  weekly: lots")), /limits\.weekly must be the percent left.*lots/);
  assert.throws(() => readLimits(project("bad-session", "limits:\n  session: 101")), /limits\.session/);
  assert.throws(() => readLimits(project("bad-buffer", "limits:\n  buffer: -1")), /limits\.buffer/);
  assert.throws(() => readLimits(project("bad-stale", "limits:\n  stale: 0")), /limits\.stale/);
  assert.throws(() => readLimits(project("bad-key", "limits:\n  daily: 80")), /limits\.daily is not a limits key/);
});

test("the size valve's limits: thread-items, handoff-context and handoff-idle default, take BRAID.md values and refuse a bad one by name", () => {
  const none = readLimits(project("valve-none", MODELS));
  assert.equal(none.threadItems, 3000);
  assert.equal(none.handoffContext, 300000);
  assert.equal(none.handoffIdle, 45);
  const set = readLimits(project("valve-set", `limits:\n  thread-items: 2500\n  handoff-context: 400000\n  handoff-idle: 30\n${MODELS}`));
  assert.deepEqual([set.threadItems, set.handoffContext, set.handoffIdle], [2500, 400000, 30]);
  assert.throws(() => readLimits(project("bad-items", "limits:\n  thread-items: lots")), /limits\.thread-items must be a whole number of T3 items.*lots/);
  assert.throws(() => readLimits(project("small-items", "limits:\n  thread-items: 50")), /limits\.thread-items/);
  assert.throws(() => readLimits(project("frac-items", "limits:\n  thread-items: 2500.5")), /limits\.thread-items/);
  assert.throws(() => readLimits(project("bad-context", "limits:\n  handoff-context: big")), /limits\.handoff-context must be a whole number of tokens.*big/);
  assert.throws(() => readLimits(project("bad-idle", "limits:\n  handoff-idle: 60")), /limits\.handoff-idle must be minutes from 1 to 59.*60/);
  assert.throws(() => readLimits(project("zero-idle", "limits:\n  handoff-idle: 0")), /limits\.handoff-idle/);
});

test("border-reset-context: default 140000, a BRAID.md value, a bad one refused by name", () => {
  assert.equal(readLimits(project("border-none", MODELS)).borderResetContext, 140000);
  assert.equal(readLimits(project("border-set", `limits:\n  border-reset-context: 120000\n${MODELS}`)).borderResetContext, 120000);
  assert.throws(() => readLimits(project("border-bad", "limits:\n  border-reset-context: lots")), /limits\.border-reset-context must be a whole number of tokens.*lots/);
  assert.throws(() => readLimits(project("border-small", "limits:\n  border-reset-context: 500")), /limits\.border-reset-context/);
});

test("models lines map to roles; tier, then kind, then the plain role", () => {
  const all = readModelLines(project("models", MODELS));
  assert.deepEqual(
    all.map((l: { role: string; instanceId: string; model: string }) => `${l.role}=${l.instanceId}/${l.model}`),
    ["coordinator=claude_ok/claude-opus-5-5", "worker.story=claude_ok/claude-sonnet-5-5", "worker.spike=claude_ok/claude-fable-5-2", "worker.L=codex_ok/gpt-5", "reviewer=cursor_unsupported/grok-4.6"],
  );
  assert.deepEqual(roleLines(all, "worker", "L", "story").map((l: { instanceId: string }) => l.instanceId), ["codex_ok"], "the tier wins over the kind");
  assert.deepEqual(roleLines(all, "worker", "M", "story").map((l: { role: string }) => l.role), ["worker.story"]);
  assert.equal(roleLines(all, "worker", null, null).length, 3);
  assert.deepEqual(roleLines(all, "reviewer", "M", null).map((l: { role: string }) => l.role), ["reviewer"]);
  assert.throws(() => roleLines(all, "worker", "M", "task"), /no models.worker.M or models.worker.task, and models.worker is a map of story, spike, L; name one with --kind/);
  assert.throws(() => roleLines(all, "judge", null, null), /no role judge/);
});

test("a provider with several lines reads the union of their windows", () => {
  const all = readModelLines(project("union", MODELS));
  const [claude, codex, cursor] = readProviders(fixtures, all, DEFAULT_LIMITS, NOW);
  assert.deepEqual([claude.instanceId, codex.instanceId, cursor.instanceId], ["claude_ok", "codex_ok", "cursor_unsupported"]);
  assert.deepEqual(claude.roles, ["coordinator", "worker.story", "worker.spike"]);
  assert.ok(claude.windows.some((w: { id: string }) => w.id === "seven_day_fable"), "the Fable spike line brings its window in");
});

test("braid limits: human output, narrowing, and exit 3 only on pause", () => {
  const root = project("cmd", MODELS);
  const ok = limitsCommand(root, [], { caches: fixtures, now: NOW, home: HOME });
  assert.equal(ok.code, 0);
  assert.match(ok.stdout, /^claude_ok {2}roles: coordinator, worker\.story, worker\.spike/m);
  assert.match(ok.stdout, /five_hour\)\s+78% left\s+holds at 10% left\s+resets /);
  assert.doesNotMatch(ok.stdout, /note:/);
  assert.match(ok.stdout, /verdict: ok/);
  assert.match(ok.stdout, /verdict: unknown \(launch as usual\): T3 cannot measure this provider \(unsupported\)/);
  const one = limitsCommand(root, ["codex_ok"], { caches: fixtures, now: NOW, home: HOME });
  assert.doesNotMatch(one.stdout, /claude_ok/);
  const role = limitsCommand(root, ["--role", "worker", "--tier", "L"], { caches: fixtures, now: NOW, home: HOME });
  assert.match(role.stdout, /^codex_ok/);
  assert.doesNotMatch(role.stdout, /claude_ok/);
  assert.throws(() => limitsCommand(root, ["nobody"], { caches: fixtures, now: NOW, home: HOME }), /names no provider nobody/);
  assert.throws(() => limitsCommand(root, ["--tier", "M"], { caches: fixtures, now: NOW, home: HOME }), /usage: braid limits/);

  const paused = project("cmd-pause", MODELS.replace("claude_ok / claude-opus-5-5", "claude_session_over / claude-opus-5-5"));
  const p = limitsCommand(paused, ["claude_session_over"], { caches: fixtures, now: NOW, home: HOME });
  assert.equal(p.code, 3);
  assert.match(p.stdout, /verdict: pause: Session \(five_hour\) has 2% left, holds at 10% left; resume at \d{4}-\d\d-\d\d \d\d:\d\d/);
  assert.match(p.stdout, /HOLDS/);
});

test("the verdict is pause at or below the percent left, decided on the unrounded value", () => {
  const caches = join(scratch, "edge");
  mkdirSync(caches, { recursive: true });
  const verdict = (used: number, front: string): string => {
    writeFileSync(join(caches, "edge.json"), JSON.stringify({ usageLimits: { checkedAt: NOW.toISOString(), windows: [{ id: "five_hour", kind: "session", label: "Session", usedPercent: used, resetsAt: "2026-11-21T21:50:00.000Z" }] } }));
    return readProvider(caches, "edge", lines(null, "edge"), readLimits(project("edge-limits", front)), NOW).verdict;
  };
  // 3% left in both forms: just above, at, just below.
  for (const front of ["limits:\n  session: 3% left", "limits:\n  session: 97"]) {
    assert.deepEqual([96.99, 97, 97.01].map((used) => verdict(used, front)), ["ok", "pause", "pause"], front);
  }
  assert.deepEqual([99.79, 99.8].map((used) => verdict(used, "limits:\n  session: 0.2% left")), ["ok", "pause"], "float noise does not move the threshold");
  assert.deepEqual([99.9, 100, 104].map((used) => verdict(used, "limits:\n  session: 0% left")), ["ok", "pause", "pause"]);
});

test("an old-form BRAID.md still seeds the machine thresholds (0135: no old-form note, the keys are only the seed); --json keeps its fields and adds the left values", () => {
  const front = `${MODELS.replace("claude_ok / claude-opus-5-5", "claude_session_over / claude-opus-5-5")}\nlimits:\n  session: 97\n  weekly: 95`;
  const root = project("old-cmd", front);
  const text = limitsCommand(root, ["claude_session_over"], { caches: fixtures, now: NOW, home: HOME }).stdout;
  assert.equal(text.split("\n").filter((l: string) => l.startsWith("note:")).join(), "");
  assert.match(text, /thresholds \(this machine\): session holds at 3% left \(seeded from this project/);
  const json = JSON.parse(limitsCommand(root, ["claude_session_over", "--json"], { caches: fixtures, now: NOW, home: HOME }).stdout);
  assert.deepEqual([json.thresholds.sessionLeft, json.thresholds.weeklyLeft], [3, 5]);
  assert.deepEqual([json.limits.session, json.limits.weekly, json.limits.sessionLeft, json.limits.weeklyLeft], [97, 95, 3, 5]);
  const w = json.providers[0].windows[0];
  assert.deepEqual([w.usedPercent, w.threshold, w.leftPercent, w.thresholdLeft, w.over], [98, 97, 2, 3, true]);
});

test("braid limits --json gives the same data with ISO times; the CLI reads $T3CODE_HOME/caches and exits 3 on pause", () => {
  const home = join(scratch, "t3home");
  mkdirSync(join(home, "caches"), { recursive: true });
  // The real clock is used here, so the cache is the fixture with times relative to now.
  const cache = JSON.parse(readFileSync(join(fixtures, "claude_session_over.json"), "utf8"));
  const reset = new Date(Date.now() + 3 * 3600_000);
  cache.usageLimits.checkedAt = new Date().toISOString();
  cache.usageLimits.windows[0].resetsAt = reset.toISOString();
  writeFileSync(join(home, "caches", "claude_session_over.json"), JSON.stringify(cache));
  const root = project("cli", "models:\n  coordinator: claude_session_over / claude-opus-5-5 / effort=medium");
  const r = spawnSync(process.execPath, [cli, "limits", "--json"], { encoding: "utf8", cwd: root, env: { ...process.env, T3CODE_HOME: home, HOME: HOME, USERPROFILE: HOME } });
  assert.equal(r.stderr, "");
  assert.equal(r.status, 3);
  const json = JSON.parse(r.stdout);
  assert.equal(json.limits.stale, 10);
  assert.equal(json.providers.length, 1);
  assert.equal(json.providers[0].verdict, "pause");
  assert.equal(json.providers[0].resumeAt, new Date(reset.getTime() + 5 * 60000).toISOString());
  assert.equal(json.providers[0].windows[0].resetsAt, reset.toISOString());
  const bad = spawnSync(process.execPath, [cli, "limits"], { encoding: "utf8", cwd: project("cli-bad", "models:\n  coordinator: a / b\nlimits:\n  weekly: x"), env: { ...process.env, T3CODE_HOME: home, HOME: HOME, USERPROFILE: HOME } });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /limits\.weekly/);
});

test("a window without resetsAt is kept with no reset; the real cache shape reads ok", () => {
  for (const id of ["claude_no_reset", "claude_keyed"]) {
    const r = read(id);
    assert.equal(r.verdict, "ok", id);
    assert.deepEqual(r.windows.map((w: { id: string }) => w.id), ["five_hour", "seven_day"]);
    assert.equal(r.windows[0].resetsAt, null);
    assert.equal(r.windows[0].reset, false);
    assert.equal(r.windows[1].resetsAt, "2026-11-26T06:00:00.000Z");
  }
});

test("a window at 98% without resetsAt pauses, resuming a window length after the check plus the buffer", () => {
  const r = read("claude_no_reset_over");
  assert.equal(r.verdict, "pause");
  assert.equal(r.pauseWindow, "five_hour");
  assert.equal(r.resumeAt, "2026-11-21T23:05:00.000Z");
});
