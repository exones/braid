// 0086/C: one hold record. A hold lives in `.braid/pauses.json` with its words, who held it, since when, what it waits for and an
// optional programme; a programme's hold is one record per open braid; `holdsOf` reads every hold, an older plan's too; and an
// older `braid` (its `valid()` copied below) still reads a record of the new shape as a hold.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

/* eslint-disable @typescript-eslint/no-explicit-any */
const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { loadPauses, pausesFile, setPause, readPausesFile }: any = await load("../dist/braids/pauses.js");
const { holdsOf, withHolds, holdProgramme, goProgramme, holdBraid, goBraid }: any = await load("../dist/braids/holds.js");
const { pauseCommand, resumeCommand }: any = await load("../dist/commands/pauses.js");
const { planOf }: any = await load("../dist/board/plans.js");

const scratch = mkdtempSync(join(tmpdir(), "braid-holds-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

const NOW = new Date("2026-11-29T12:00:00.000Z");
const PM = "pm000000-aaaa-4bbb-8ccc-333333333333";
const CO = "c0000000-aaaa-4bbb-8ccc-444444444444";

function git(cwd: string, ...args: string[]): void {
  const r = spawnSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=t", ...args], { cwd, encoding: "utf8" });
  assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
}
const brief = (id: string, status = "In Progress") => `---\nid: '${id}'\ntitle: "T ${id}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`;
const planText = (extra: string[] = []) =>
  ["---", "programme: p", "title: P", "goal: G", `thread: ${PM}`, "state: running", ...extra, "rows:", "  - P1 | 0061 | One | running", "  - P2 | 0062 | Two | running", "  - P3 | 0063 | Three | done", "  - P4 | - | Later | planned", "---", ""].join("\n");

/** A repository with braids 0061 to 0063 on main and the programme p's plan on its branch pm/p. */
function project(plan = planText()): string {
  const root = mkdtempSync(join(scratch, "p-"));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  git(root, "init", "-q", "-b", "main");
  put("BRAID.md", "---\nmain: main\n---\n");
  for (const n of ["0061", "0062", "0063"]) {
    put(`braids/${n}-x/brief.md`, brief(n, n === "0063" ? "Done" : "In Progress"));
  }
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "init");
  git(root, "switch", "-q", "-c", "pm/p");
  put("pm/p.md", plan);
  git(root, "add", "-A");
  git(root, "commit", "-q", "-m", "plan");
  git(root, "switch", "-q", "main");
  return root;
}

const stored = (root: string): any[] => JSON.parse(readFileSync(pausesFile(root), "utf8"));
const byBraid = (root: string) => new Map(loadPauses(root).pauses.map((p: any) => [p.braid, p]));

// ---- The older reader: `valid()` and `PAUSERS` as braid shipped them before 0086/C (src/braids/pauses.ts at 29a07573), verbatim but for types.
const OLD_PAUSERS = ["coordinator", "pm", "board"];
const OLD_REASONS = ["limit", "hold"];
const isIso = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v));
const strOrNull = (v: unknown) => v === null || typeof v === "string";
function oldValid(v: unknown): boolean {
  if (typeof v !== "object" || v === null) {
    return false;
  }
  const p = v as Record<string, any>;
  return (
    typeof p.braid === "string" &&
    /^\d{4}$/.test(p.braid) &&
    (p.reason === undefined || OLD_REASONS.includes(p.reason)) &&
    (p.reason === "hold" ? p.provider === null && p.resumeAt === null && typeof p.words === "string" && p.words !== "" : typeof p.provider === "string" && p.provider !== "" && isIso(p.resumeAt)) &&
    strOrNull(p.window) &&
    strOrNull(p.label) &&
    (p.usedPercent === null || typeof p.usedPercent === "number") &&
    (p.resetsAt === null || isIso(p.resetsAt)) &&
    strOrNull(p.task) &&
    typeof p.thread === "string" &&
    OLD_PAUSERS.includes(p.by) &&
    isIso(p.at) &&
    (p.targets === undefined || (Array.isArray(p.targets) && p.targets.every((t: any) => typeof t === "object" && t !== null && typeof t.thread === "string" && typeof t.item === "string"))) &&
    (p.steering === undefined || (typeof p.steering === "object" && p.steering !== null && typeof p.steering.outcome === "string" && isIso(p.steering.started))) &&
    (p.replies === undefined || (typeof p.replies === "object" && p.replies !== null && typeof p.replies.outcome === "string" && isIso(p.replies.sent)))
  );
}

test("a braid's hold records its words, who, since and what it waits for; --by user keeps by in today's values", () => {
  const root = project();
  const out = pauseCommand(root, ["0062", "--hold", "  my own   hold ", "--thread", CO, "--by", "user", "--waits-for", "the user's go"], { now: NOW });
  assert.match(out, /^0062 held: Held/);
  const [r] = stored(root);
  assert.deepEqual(
    { words: r.words, who: r.who, by: r.by, waitsFor: r.waitsFor, at: r.at, reason: r.reason, programme: r.programme },
    { words: "my own hold", who: "user", by: "coordinator", waitsFor: "the user's go", at: NOW.toISOString(), reason: "hold", programme: undefined },
  );
  assert.throws(() => pauseCommand(root, ["0062", "--hold", "x", "--thread", CO, "--by", "board"]), /--by is user, pm, coordinator; got: board/);
  assert.throws(() => pauseCommand(root, ["0062", "--provider", "claude", "--thread", CO, "--waits-for", "x"]), /--waits-for goes with --hold/);
  // The board's actions (0086/E) call the same pair.
  const { record, done } = holdBraid(root, "0061", { words: "card hold", who: "user", waitsFor: null, thread: CO, at: NOW });
  assert.deepEqual([done, record.who, record.by, "waitsFor" in record], ["recorded", "user", "coordinator", false]);
  assert.equal(goBraid(root, "0061")?.words, "card hold");
  assert.equal(goBraid(root, "0061"), null, "gone");
});

test("a programme's hold is one record per open braid, tagged; a braid's own hold stays; its go clears only the programme's", () => {
  const root = project();
  pauseCommand(root, ["0062", "--hold", "own", "--thread", CO], { now: NOW });
  const out = pauseCommand(root, ["--programme", "p", "--hold", "freeze for now", "--waits-for", "the T3 restart", "--by", "user"], { now: NOW });
  assert.equal(out, "p held: 0061 (“freeze for now”; waits for the T3 restart)\n0062: keeps its own hold (“own”)\n");
  const held = byBraid(root);
  assert.deepEqual([...held.keys()].sort(), ["0061", "0062"], "0063 is done: not held");
  const p61: any = held.get("0061");
  assert.deepEqual({ programme: p61.programme, who: p61.who, by: p61.by, thread: p61.thread, waitsFor: p61.waitsFor }, { programme: "p", who: "user", by: "pm", thread: PM, waitsFor: "the T3 restart" });
  assert.equal((held.get("0062") as any).programme, undefined);
  assert.match(pauseCommand(root, ["--programme", "p", "--hold", "freeze for now", "--waits-for", "the T3 restart", "--by", "user"], { now: NOW }), /^0061 already held for p, unchanged/);
  assert.throws(() => pauseCommand(root, ["0061", "--programme", "p", "--hold", "x"]), /--programme takes --hold and no braid number/);
  assert.throws(() => pauseCommand(root, ["--programme", "nope", "--hold", "x"]), /no programme nope/);

  assert.match(resumeCommand(root, ["--programme", "p"]), /^p resumed: cleared the holds of 0061; a braid's own hold stays\.\n$/);
  assert.deepEqual([...byBraid(root).keys()], ["0062"], "the braid's own hold survives the programme's go");
  assert.match(resumeCommand(root, ["--programme", "p"]), /^p: no hold made for it; nothing changed/);
  // A limit record is replaced by the programme's hold: a hold outlives a limit pause.
  setPause(root, { braid: "0061", provider: "claude", window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: NOW.toISOString(), task: null, thread: CO, by: "board", at: NOW.toISOString() });
  const again = holdProgramme(root, "p", ["0061", "0062"], { words: "again", who: "pm", waitsFor: null, thread: PM, at: NOW });
  assert.deepEqual([again.held, again.kept.map((k: any) => k.braid)], [["0061"], ["0062"]]);
  assert.equal((byBraid(root).get("0061") as any).reason, "hold");
  assert.deepEqual(goProgramme(root, "p").map((p: any) => p.braid), ["0061"]);
});

test("holdsOf: every hold of a project, an older plan's as a fallback only while no record is tagged with its programme", () => {
  const older = { braid: "0062", reason: "hold", words: "older shape", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: CO, by: "coordinator", at: NOW.toISOString() };
  const limit = { braid: "0061", provider: "claude", window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: NOW.toISOString(), task: null, thread: "", by: "board", at: NOW.toISOString() };
  const held = [planOf("p", "pm/p", planText(["hold: 2026-11-29T11:00:00Z wait for the account"]).replace("state: running", "state: held"))];
  const all = holdsOf([older, limit], held, NOW);
  assert.deepEqual([...all.keys()].sort(), ["0061", "0062"], "0063 is done; 0061 is held by the plan over its limit record");
  assert.deepEqual({ by: all.get("0061").by, who: all.get("0061").who, programme: all.get("0061").programme, words: all.get("0061").words, at: all.get("0061").at }, { by: "pm", who: "pm", programme: "p", words: "wait for the account", at: "2026-11-29T11:00:00.000Z" });
  assert.equal(all.get("0062").words, "older shape", "a braid's own (older-shape) hold wins over the plan's");
  // The display: a hold wins over a limit record.
  assert.equal(withHolds(held, new Map([["0061", limit]]), NOW).get("0061").reason, "hold");
  // Once the PM records the programme's hold, the plan's own hold is no longer read.
  const tagged = { ...older, braid: "0061", words: "recorded", programme: "p", by: "pm" };
  assert.deepEqual([...holdsOf([tagged], held, NOW).keys()], ["0061"]);
  assert.deepEqual([...holdsOf([], [planOf("p", "pm/p", planText())], NOW).keys()], [], "a running plan holds nothing");
});

test("a plain braid resume names a hold that only the plan sets", () => {
  const root = project(planText(["hold: 2026-11-29T11:00:00Z wait"]).replace("state: running", "state: held"));
  assert.match(resumeCommand(root, ["0061"]), /^0061 is held by the plan of pm\/p, not by a record; nothing changed/);
  assert.match(resumeCommand(root, ["0063"]), /^0063 was not paused/, "a done row isn't held");
  pauseCommand(root, ["--programme", "p", "--hold", "recorded"], { now: NOW });
  assert.match(resumeCommand(root, ["--programme", "p"]), /cleared the holds of 0061, 0062; a braid's own hold stays\. Its plan still says held/);
});

test("older readers: today's records and the new shape read as holds by the new reader and by the old valid()", () => {
  const root = project();
  pauseCommand(root, ["--programme", "p", "--hold", "freeze", "--waits-for", "the T3 restart", "--by", "user"], { now: NOW });
  pauseCommand(root, ["0062", "--hold", "own", "--thread", CO, "--by", "user", "--waits-for", "x"], { now: NOW });
  const older = { braid: "0063", reason: "hold", words: "older", provider: null, window: null, label: null, usedPercent: null, resetsAt: null, resumeAt: null, task: null, thread: CO, by: "pm", at: NOW.toISOString() };
  writeFileSync(pausesFile(root), JSON.stringify([...stored(root), older]));
  const records = stored(root);
  assert.equal(records.length, 3);
  for (const r of records) {
    assert.ok(oldValid(r), `the old valid() keeps ${r.braid}: unknown keys are ignored and by is ${r.by}`);
    assert.equal(r.reason, "hold");
  }
  const read = readPausesFile(pausesFile(root));
  assert.equal(read.note, null, "the new reader leaves none out");
  assert.deepEqual(read.pauses.map((p: any) => p.who ?? null), ["user", "user", null]);
  // A record with a who the new reader doesn't know is left out, with a note; the old reader would still keep it.
  writeFileSync(pausesFile(root), JSON.stringify([{ ...older, who: "robot" }]));
  assert.match(readPausesFile(pausesFile(root)).note, /1 record not readable/);
});
