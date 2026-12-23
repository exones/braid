// 0173/B: the programme card's autonomy. The board's `autonomy` action writes the plan's line as the user's; the board's waker tells the
// PM of a change (not its own) and of a passed until-time, once, and never at its first sight; the card's words for both.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { git, load, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Prog: any = await load("../../dist/commands/programme.js");
const Plans: any = await load("../../dist/board/plans.js");
const Auto: any = await load("../../dist/board/autonomy.js");
const Words: any = await load("../../dist/board/autonomy-words.js");
const Wake: any = await load("../../dist/board/autonomywake.js");

const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const NOW = new Date("2026-12-17T10:00:00.000Z");
const LATER = new Date("2026-12-17T19:00:00.000Z");
const UNTIL = "2026-12-17T18:00:00.000Z";

const PLAN = ["---", "programme: demo", "title: Demo", "goal: A demo programme", `thread: ${PM}`, "state: running", "rows:", "  - P1 | 0001 | Alpha | running", "---", "", "# Demo", ""].join("\n");

function programme() {
  const w = world();
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-B", "pm/demo", "origin/main");
  const file = join(w.worker, "pm/demo.md");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, PLAN);
  git(w.worker, "add", "-A");
  git(w.worker, "commit", "-q", "-m", "docs(pm): demo plan");
  git(w.worker, "push", "-q", "origin", "pm/demo");
  git(w.root, "fetch", "-q", "origin");
  const action = Prog.autonomyAction(w.root, () => NOW);
  const tip = () => git(w.root, "--git-dir", w.remote, "log", "-1", "--format=%s", "pm/demo").trim();
  const file_ = () => w.show("pm/demo", "pm/demo.md");
  return { w, action, tip, plan: file_ };
}

function runner() {
  const sent: string[][] = [];
  let fail = false;
  const run = async (_root: string, args: string[]) => {
    if (fail) {
      return { status: 1, stdout: "", stderr: "t3 down" };
    }
    sent.push(args);
    return { status: 0, stdout: "", stderr: "" };
  };
  return { run, sent, failing: (v: boolean) => (fail = v) };
}

async function refresh(p: ReturnType<typeof programme>, wake: any, at = NOW, card: object = {}) {
  const good = { board: { programmes: [{ slug: "demo", held: null, paused: false, ...card }] }, sig: { plans: Auto.withAutonomy(p.w.root, await Plans.readPlans(p.w.root)) }, t3: { states: new Map() } };
  await wake({ root: p.w.root, good }, at, () => undefined);
}

test("the board's autonomy action writes the plan's line and change-log line as the user's, and refuses bad input without writing", async () => {
  const p = programme();
  const done = await p.action({ programme: "demo", preset: "free", until: UNTIL, then: "steady" });
  assert.equal(done.ok, true);
  assert.match(p.plan(), /^autonomy: free until \S+ then steady$/m);
  assert.match(p.plan(), /- 2026-12-17: autonomy: none → free until \S+ then steady, by the user/);
  assert.match(p.tip(), /^docs\(pm\): demo autonomy free until \S+ then steady$/);
  const before = p.plan();
  await assert.rejects(p.action({ programme: "demo" }), /needs \{ programme, preset/);
  await assert.rejects(p.action({ programme: "demo", preset: "wild" }), /preset wild does not exist/);
  await assert.rejects(p.action({ programme: "demo", preset: "free", then: "steady" }), /--then goes with --until/);
  await assert.rejects(p.action({ programme: "demo", preset: "free", until: "2026-12-16T10:00:00Z" }), /time still to come/);
  await assert.rejects(p.action({ programme: "nope", preset: "free" }), /nope/);
  assert.equal(p.plan(), before);
  await p.action({ programme: "demo", preset: "none" });
  assert.doesNotMatch(p.plan(), /^autonomy:/m);
});

test("the waker tells the PM of a change once, of a passed until-time once, never at first sight or of the PM's own change", async () => {
  const p = programme();
  const t = runner();
  const wake = Wake.autonomyWaker(t.run);
  await refresh(p, wake);
  assert.equal(t.sent.length, 0, "first sight is the baseline");
  await p.action({ programme: "demo", preset: "free", until: UNTIL, then: "steady" });
  await refresh(p, wake);
  await refresh(p, wake);
  assert.equal(t.sent.length, 1);
  assert.deepEqual(t.sent[0]?.slice(0, 3), ["thread", "send", PM]);
  assert.match(t.sent[0]?.[3] ?? "", /^Autonomy: pm\/demo now free until \S+, then steady, set by the user\.$/);
  await refresh(p, wake, LATER);
  await refresh(p, wake, LATER);
  assert.equal(t.sent.length, 2, "the passed until-time, once");
  assert.match(t.sent[1]?.[3] ?? "", /^Autonomy: pm\/demo now steady since \S+ \(the then-preset\), the until-time passed\.$/);
  // A restarted board sees the passed time as its baseline.
  const restarted = runner();
  const again = Wake.autonomyWaker(restarted.run);
  await refresh(p, again, LATER);
  await refresh(p, again, LATER);
  assert.equal(restarted.sent.length, 0);
  Prog.programmeCommand(p.w.root, ["autonomy", "demo", "careful", "--by", "pm"], LATER);
  await refresh(p, wake, LATER);
  assert.equal(t.sent.length, 2, "the PM's own change");
});

test("a push origin declines fails the action, leaves the local branch as origin has it, and tells the PM nothing", async () => {
  const p = programme();
  const t = runner();
  const wake = Wake.autonomyWaker(t.run);
  await p.action({ programme: "demo", preset: "free" });
  await refresh(p, wake);
  const hook = join(p.w.remote, "hooks", "pre-receive");
  writeFileSync(hook, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  const local = () => git(p.w.root, "for-each-ref", "--format=%(objectname)", "refs/heads/pm/demo", "refs/remotes/origin/pm/demo");
  const before = local();
  await assert.rejects(p.action({ programme: "demo", preset: "steady" }), /written on origin only, and the push failed.*Nothing was changed/s);
  assert.match(p.plan(), /^autonomy: free$/m);
  assert.equal(local(), before);
  await refresh(p, wake);
  assert.equal(t.sent.length, 0);
  // The CLI keeps its local commit and warns; the board tells the PM only once origin has it.
  Prog.programmeCommand(p.w.root, ["autonomy", "demo", "careful"], NOW);
  await refresh(p, wake);
  assert.equal(t.sent.length, 0, "a local-only change");
  await assert.rejects(p.action({ programme: "demo", preset: "careful" }), /origin doesn't/);
  rmSync(hook);
  git(p.w.root, "push", "-q", "origin", "pm/demo");
  await refresh(p, wake);
  assert.equal(t.sent.length, 1);
});

test("a failed send is retried, and a held programme is told once its hold lifts", async () => {
  const p = programme();
  const t = runner();
  const wake = Wake.autonomyWaker(t.run);
  await refresh(p, wake);
  await p.action({ programme: "demo", preset: "free" });
  t.failing(true);
  await refresh(p, wake);
  t.failing(false);
  await refresh(p, wake, NOW, { held: { who: "you" } });
  assert.equal(t.sent.length, 0, "held: nothing sent");
  await refresh(p, wake);
  await refresh(p, wake);
  assert.equal(t.sent.length, 1);
});

test("the card's view and words: the preset now, a passed until-time and the change-log lines as what happened", () => {
  const read = Plans.planOf("demo", "pm/demo", PLAN.replace("state: running", `state: running\nautonomy: free until ${UNTIL} then steady`) + "\n## Change log\n\n- 2026-12-16: planned\n- 2026-12-17: autonomy: none → free, by the user\n");
  assert.deepEqual(read.autonomyLog, ["2026-12-17: autonomy: none → free, by the user"]);
  const [with_] = Auto.withAutonomy(world().root, [read]);
  const view = Auto.autonomyView(with_, NOW);
  assert.equal(view.effective.name, "free");
  assert.deepEqual(view.presets.map((x: any) => [x.name, x.mergesMain]), [["careful", false], ["steady", false], ["free", true]]);
  assert.match(Words.chipRest(view, NOW), /^until .+ · then steady$/);
  assert.match(Words.chipRest(Auto.autonomyView(with_, LATER), LATER), /^· free ended .+$/);
  assert.equal(Words.chipRest(Auto.autonomyView({ ...with_, plan: { ...with_.plan, autonomy: null } }, NOW), NOW), "· project default");
  const local = (h: number) => new Date(2026, 11, 15, h).toISOString();
  assert.equal(Words.changeWords(`2026-12-15: autonomy: free until ${local(12)} → none, by the PM`), "Dec 15: free until 12:00 ended, by the PM");
  assert.equal(Words.changeWords(`2026-12-15: autonomy: none → free until ${local(18)} then steady, by the user`), "Dec 15: set to free until 18:00, then steady, by you");
  assert.equal(Words.changeWords("2026-12-15: autonomy: steady → free, by the user"), "Dec 15: set to free (was steady), by you");
  assert.equal(Words.changeWords("2026-12-15: planned"), "2026-12-15: planned");
});
