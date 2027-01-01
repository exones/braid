// 0173/A: a programme's autonomy is one line in its plan's front matter (`autonomy: free until <time> then steady`), set by
// `braid programme autonomy` as one commit on pm/<slug>, read as the preset in force at a moment, shown by `braid autonomy` for a
// programme's braid, and checked by `braid accept --merge --programme`. `ci: []` reads as the PR's reported checks.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { acceptCommand, git, load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Plan: any = await load("../../dist/braids/plan.js");
const Prog: any = await load("../../dist/commands/programme.js");
const Auto: any = await load("../../dist/commands/autonomy.js");
const Check: any = await load("../../dist/braids/check.js");
const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

const NOW = new Date("2026-12-17T10:00:00.000Z");
const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";

const plan = (extra: string[] = [], rows = ["  - P1 | 0002 | Story | running", "  - P2 | 0001 | Alpha | running"], state = "running") =>
  ["---", "programme: demo", "title: Demo", "goal: A demo programme", `thread: ${PM}`, "limit: 2", `state: ${state}`, "rows:", ...rows, ...extra, "---", "", "# Demo", "", "## Change log", "", "- 2026-12-16: planned", ""].join("\n");

const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};

/** Pushes `text` as pm/<slug>'s plan from the workers' clone (replacing the branch), as the PM's push would; its `programme:` becomes `slug`. */
function pushPlan(w: ReturnType<typeof world>, text: string, slug = "demo"): void {
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-B", `pm/${slug}`, "origin/main");
  put(w.worker, `pm/${slug}.md`, text.replace("programme: demo", `programme: ${slug}`));
  git(w.worker, "add", "-A");
  git(w.worker, "commit", "-q", "-m", `docs(pm): ${slug} plan`);
  git(w.worker, "push", "-q", "-f", "origin", `pm/${slug}`);
}

test("the plan parser reads the autonomy value; a plan without it reads as before", () => {
  const without = Plan.parsePlan(plan(), "pm/demo.md");
  assert.equal(without.autonomy, null);
  assert.equal(without.rows.length, 2);
  assert.deepEqual(without.queue, []);
  assert.deepEqual(Plan.parsePlan(plan(["autonomy: free"]), "pm/demo.md").autonomy, { preset: "free", until: null, then: null });
  assert.deepEqual(Plan.parsePlan(plan(["autonomy: free until 2026-12-19T18:00:00+01:00 then steady"]), "pm/demo.md").autonomy, { preset: "free", until: "2026-12-19T18:00:00+01:00", then: "steady" });
  assert.deepEqual(Plan.parsePlan(plan(["autonomy: free until 2026-12-19T17:00Z"]), "pm/demo.md").autonomy, { preset: "free", until: "2026-12-19T17:00Z", then: null });
  assert.equal(Plan.parsePlan(plan(["autonomy:"]), "pm/demo.md").autonomy, null);
  const bad = (value: string, why: RegExp) => assert.throws(() => Plan.parsePlan(plan([`autonomy: ${value}`]), "pm/demo.md"), why);
  bad("free then steady", /line 11: autonomy: then goes only after until/);
  bad("free until tomorrow", /autonomy: until is an ISO time with its offset/);
  bad("free until 2026-12-19T18:00:00", /until is an ISO time with its offset/);
  bad("free until 2026-13-45T18:00:00Z", /until is an ISO time with its offset/);
  bad("Free", /Free is no preset name/);
  bad("free until 2026-12-19T18:00:00Z then", /autonomy is "<preset> \[until/);
});

test("setAutonomy changes only the autonomy line; addChangeLog appends to the change log", () => {
  const crlf = plan().replace(/\n/g, "\r\n");
  const set = Plan.setAutonomy(crlf, { preset: "free", until: "2026-12-19T18:00:00+01:00", then: "steady" });
  assert.equal(set.replace("autonomy: free until 2026-12-19T18:00:00+01:00 then steady\r\n", ""), crlf);
  assert.match(set, /\r\nautonomy: free until 2026-12-19T18:00:00\+01:00 then steady\r\n---\r\n/);
  const changed = Plan.setAutonomy(set, { preset: "careful", until: null, then: null });
  assert.equal(changed, set.replace("free until 2026-12-19T18:00:00+01:00 then steady", "careful"));
  assert.equal(Plan.setAutonomy(changed, null), crlf);
  const logged = Plan.addChangeLog(plan(), "2026-12-17", "autonomy: none → free, by the user");
  assert.equal(logged, plan().replace("- 2026-12-16: planned\n", "- 2026-12-16: planned\n- 2026-12-17: autonomy: none → free, by the user\n"));
  const bare = ["---", "programme: demo", "title: D", "goal: G", "state: running", "---", "", "# Demo", "", ""].join("\n");
  assert.equal(Plan.addChangeLog(bare, "2026-12-17", "x"), ["---", "programme: demo", "title: D", "goal: G", "state: running", "---", "", "# Demo", "", "## Change log", "", "- 2026-12-17: x", ""].join("\n"));
  // A section after the change log stays after it.
  const between = Plan.addChangeLog(plan().replace("- 2026-12-16: planned\n", "- 2026-12-16: planned\n\n## Notes\n\nn\n"), "2026-12-17", "x");
  assert.match(between, /- 2026-12-16: planned\n- 2026-12-17: x\n\n## Notes/);
});

test("the effective preset follows the until-time: the set preset before it, the then-preset or the project default after it", () => {
  const at = (iso: string) => new Date(iso);
  const a = { preset: "free", until: "2026-12-19T18:00:00+01:00", then: "steady" };
  const before = Plan.effectiveAutonomy(a, at("2026-12-19T16:59:59Z"), "careful");
  assert.deepEqual(before, { name: "free", from: "plan", changesAt: "2026-12-19T18:00:00+01:00", next: "steady", passed: null });
  assert.equal(Plan.effectiveText(before), "free until 2026-12-19T18:00:00+01:00, then steady");
  const after = Plan.effectiveAutonomy(a, at("2026-12-19T17:00:00Z"), "careful");
  assert.deepEqual(after, { name: "steady", from: "then", changesAt: null, next: null, passed: "2026-12-19T18:00:00+01:00" });
  assert.equal(Plan.effectiveText(after), "steady since 2026-12-19T18:00:00+01:00 (the then-preset)");
  const noThen = { ...a, then: null };
  assert.equal(Plan.effectiveAutonomy(noThen, at("2026-12-19T16:00:00Z"), "careful").next, "careful");
  assert.deepEqual(Plan.effectiveAutonomy(noThen, at("2026-12-20T00:00:00Z"), "careful"), { name: "careful", from: "default", changesAt: null, next: null, passed: "2026-12-19T18:00:00+01:00" });
  assert.deepEqual(Plan.effectiveAutonomy(null, NOW, "steady"), { name: "steady", from: "default", changesAt: null, next: null, passed: null });
  assert.equal(Plan.effectiveText(Plan.effectiveAutonomy(null, NOW, "steady")), "steady (the project default)");
  assert.equal(Plan.effectiveAutonomy({ preset: "free", until: null, then: null }, NOW, "steady").name, "free");
});

test("braid programme autonomy sets and prints the autonomy with one commit on pm/<slug>, the PM's worktree left alone, a concurrent queue write kept", () => {
  const w = world("steady");
  pushPlan(w, plan());
  git(w.root, "fetch", "-q", "origin");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/pm/demo");
  const pmTip = git(pm, "rev-parse", "HEAD");
  // 0173/C: the two lines, then the text of the preset in force now, so the PM reads its table.
  const shown = Prog.programmeCommand(w.root, ["autonomy", "demo"], NOW);
  assert.ok(shown.startsWith("pm/demo autonomy: none (the project default, steady)\nNow: steady (the project default)\nText from: shipped with braid\nBase: origin/main\n\n---\nname: steady\n"), shown);
  assert.match(shown, /\n\| Case \| Decide yourself when \| Ask me when \|\n[\s\S]*\n\| security, data, outward \| never \| always \|\n/);

  // Meanwhile the queue changed on origin (another checkout's write): the autonomy write is made on that tip.
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-B", "pm/demo", "origin/pm/demo");
  put(w.worker, "pm/demo.md", Plan.setQueue(plan(), [{ braid: "0002", since: null }]));
  git(w.worker, "commit", "-q", "-am", "docs(pm): demo queue 0002 at 1");
  git(w.worker, "push", "-q", "origin", "pm/demo");

  const out = Prog.programmeCommand(w.root, ["autonomy", "pm/demo", "free", "--until", "2026-12-19T18:00+01:00", "--then", "steady"], NOW);
  assert.match(out, /^pm\/demo autonomy: none → free until 2026-12-19T\d\d:00:00[+-]\d\d:\d\d then steady, by the user \([0-9a-f]{7}\)\nNow: free until .*, then steady\n/);
  assert.match(out, /pm\/demo is checked out in .*pm-demo; the change is on origin\/pm\/demo/);
  const remote = (args: string[]) => git(w.root, "--git-dir", w.remote, ...args);
  assert.equal(remote(["log", "-1", "--format=%s", "pm/demo"]), `docs(pm): demo autonomy free until ${Plan.parsePlan(w.show("pm/demo", "pm/demo.md"), "x").autonomy.until} then steady`);
  const changed = remote(["diff", "-U0", "pm/demo~1", "pm/demo"]).split("\n").filter((l) => /^[-+](?![-+]{2})/.test(l));
  assert.equal(changed.length, 2, changed.join("\n"));
  assert.match(changed[0] ?? "", /^\+autonomy: free until \S+ then steady$/);
  assert.match(changed[1] ?? "", /^\+- 2026-12-17: autonomy: none → free until \S+ then steady, by the user$/);
  const stored = Plan.parsePlan(w.show("pm/demo", "pm/demo.md"), "pm/demo.md");
  assert.equal(Date.parse(stored.autonomy.until), Date.parse("2026-12-19T17:00:00Z"));
  assert.deepEqual(stored.queue.map((e: any) => e.braid), ["0002"], "the queue write is kept");
  assert.equal(git(pm, "rev-parse", "HEAD"), pmTip, "the PM's worktree is left alone");
  assert.equal(git(pm, "status", "--porcelain"), "");

  // Printing reads the stored value; the same value again writes nothing; none removes it, by the PM.
  assert.match(Prog.programmeCommand(w.root, ["autonomy", "demo"], NOW), /^pm\/demo autonomy: free until \S+ then steady\nNow: free until \S+, then steady\nText from: shipped with braid\nBase: origin\/main\n\n---\nname: free\n/);
  const tip = remote(["rev-parse", "pm/demo"]);
  assert.match(Prog.programmeCommand(w.root, ["autonomy", "demo", "free", "--until", "2026-12-19T18:00+01:00", "--then", "steady"], NOW), /already free until .*; nothing changed/);
  assert.equal(remote(["rev-parse", "pm/demo"]), tip);
  assert.match(Prog.programmeCommand(w.root, ["autonomy", "demo", "none", "--by", "pm"], NOW), /→ none, by the PM/);
  assert.equal(remote(["log", "-1", "--format=%s", "pm/demo"]), "docs(pm): demo autonomy none (by the PM)");
  assert.equal(Plan.parsePlan(w.show("pm/demo", "pm/demo.md"), "x").autonomy, null);
  assert.match(w.show("pm/demo", "pm/demo.md"), /- 2026-12-17: autonomy: free until \S+ then steady → none, by the PM$/);
});

test("braid programme autonomy refuses unknown presets, --then without --until, a past time and an unknown programme, changing nothing", () => {
  const w = world("steady");
  pushPlan(w, plan());
  const tip = () => git(w.root, "--git-dir", w.remote, "rev-parse", "pm/demo");
  const before = tip();
  const refuse = (args: string[], why: RegExp) => assert.throws(() => Prog.programmeCommand(w.root, ["autonomy", ...args], NOW), why);
  refuse(["demo", "wild"], /autonomy preset wild does not exist; available: careful, steady, free/);
  refuse(["demo", "free", "--until", "2h", "--then", "wild"], /preset wild does not exist/);
  refuse(["demo", "free", "--then", "steady"], /--then goes with --until/);
  refuse(["demo", "free", "--until", "2026-12-01T10:00Z"], /--until is a time still to come/);
  refuse(["demo", "none", "--until", "2h"], /none removes the programme's autonomy/);
  refuse(["demo", "--until", "2h"], /--until, --then and --by go with a preset/);
  refuse(["nope", "free"], /no programme nope/);
  refuse(["demo", "free", "extra"], /usage: braid programme close/);
  assert.equal(tip(), before);
  // A duration from now: 2h after NOW.
  Prog.programmeCommand(w.root, ["autonomy", "demo", "free", "--until", "2h"], NOW);
  assert.equal(Date.parse(Plan.parsePlan(w.show("pm/demo", "pm/demo.md"), "x").autonomy.until), NOW.getTime() + 2 * 3_600_000);
});

test("braid programme autonomy prints the preset in force as origin/main has it: a project file replaces the shipped one, the then-preset after the until-time", () => {
  const w = world("steady");
  pushPlan(w, plan(["autonomy: free until 2026-12-19T18:00:00+01:00 then steady"]));
  // A project preset file on origin/main replaces the shipped steady; the checkout alone doesn't count until it is there.
  const steady = (Auto.autonomyCommand(w.root, ["0002"], NOW) as string).split("\n\n---\n")[1] ?? "";
  const house = `---\n${steady.split("\nProgramme:")[0]?.split("\n\nThis braid:")[0] ?? ""}\n\nHouse rule: ask before any release.\n`;
  put(w.root, "autonomy/steady.md", house);
  const after = new Date("2026-12-20T00:00:00Z");
  assert.match(Prog.programmeCommand(w.root, ["autonomy", "demo"], after), /^pm\/demo autonomy: free until \S+ then steady\nNow: steady since \S+ \(the then-preset\)\nText from: shipped with braid\n/);
  git(w.worker, "fetch", "-q", "origin");
  git(w.worker, "checkout", "-q", "-B", "main", "origin/main");
  put(w.worker, "autonomy/steady.md", house);
  git(w.worker, "add", "-A");
  git(w.worker, "commit", "-q", "-m", "chore: house steady");
  git(w.worker, "push", "-q", "origin", "main");
  git(w.root, "fetch", "-q", "origin");
  const out = Prog.programmeCommand(w.root, ["autonomy", "demo"], after);
  assert.match(out, /\nText from: autonomy\/steady\.md \(replaces the shipped one\)\nBase: origin\/main\n\n---\nname: steady\n/);
  assert.match(out, /House rule: ask before any release\.\n$/);
  // Before the until-time the set preset's text is printed.
  assert.match(Prog.programmeCommand(w.root, ["autonomy", "demo"], NOW), /\nText from: shipped with braid\nBase: origin\/main\n\n---\nname: free\n/);
});

test("under a PM, accept --merge --preset into main is refused naming --programme; a strand still merges by the braid's own preset", async () => {
  const w = world("free");
  pushPlan(w, plan(["autonomy: steady"]));
  await assert.rejects(
    acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--preset", "--review", "https://x/pr/6#r"], w.opts),
    /0002 not merged: 0002 is a row of the running programme pm\/demo, so its merge into main is the PM's under the programme's autonomy: braid accept 0002 --head <sha> --review <link> --merge --programme, on the PM's go, or the user's merge; nothing changed/,
  );
  // A plan with the older `state: held` is still the PM's.
  pushPlan(w, plan(["autonomy: steady"], undefined, "held"));
  await assert.rejects(acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--preset", "--review", "https://x/pr/6#r"], w.opts), /0002 is a row of the running programme pm\/demo/);
  assert.equal(w.merges.length, 0);
  assert.match(await acceptCommand(w.root, ["0001/A", "--head", w.headOf("braid/0001/A-first"), "--merge", "--preset", "--review", "https://x/pr/5#r"], w.opts), /merged PR #5/);
  // Dropped from the plan, the braid is no programme's: its own free preset merges it into main again.
  pushPlan(w, plan(["autonomy: steady"], ["  - P1 | 0002 | Story | dropped"]));
  assert.match(await acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--preset", "--review", "https://x/pr/6#r"], w.opts), /merged PR #6/);
});
test("braid autonomy of a programme's braid adds the programme's preset now", () => {
  const w = world("steady");
  pushPlan(w, plan(["autonomy: free until 2026-12-19T18:00:00+01:00 then steady"]));
  git(w.root, "fetch", "-q", "origin");
  const out = Auto.autonomyCommand(w.root, ["0002"], NOW);
  assert.match(out, /^Preset: steady\n/);
  assert.match(out, /\nProgramme: pm\/demo runs on free until 2026-12-19T18:00:00\+01:00, then steady\n/);
  assert.match(Auto.autonomyCommand(w.root, ["0002"], new Date("2026-12-20T00:00:00Z")), /\nProgramme: pm\/demo runs on steady since 2026-12-19T18:00:00\+01:00 \(the then-preset\)\n/);
  pushPlan(w, plan([], ["  - P2 | 0001 | Alpha | running"]));
  git(w.root, "fetch", "-q", "origin");
  assert.doesNotMatch(Auto.autonomyCommand(w.root, ["0002"], NOW), /Programme:/);
});

test("accept --merge --programme merges a story only while the programme's preset now has merge: all, and records it", async () => {
  const until = "2026-12-17T12:00:00+00:00";
  const at = (iso: string) => ({ now: () => new Date(iso) });
  const refuse = async (w: ReturnType<typeof world>, opts: object, why: RegExp) =>
    assert.rejects(acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--programme", "--review", "https://x/pr/6#r"], { ...w.opts, ...opts }), why);

  const w = world();
  for (const [value, why] of [
    ["steady", /0002 not merged: programme pm\/demo runs on steady, and steady on origin\/main has merge: strands; only merge: all lets the PM merge into main/],
    ["careful", /runs on careful, and careful on origin\/main has merge: none/],
    [`free until ${until} then steady`, /runs on steady since 2026-12-17T12:00:00\+00:00 \(the then-preset\), and steady on origin\/main has merge: strands/],
  ] as const) {
    pushPlan(w, plan([`autonomy: ${value}`]));
    await refuse(w, at("2026-12-17T12:00:00Z"), why);
  }
  // No value: the project default (careful in this world).
  pushPlan(w, plan());
  await refuse(w, at("2026-12-17T10:00:00Z"), /runs on careful \(the project default\), and careful on origin\/main has merge: none/);
  pushPlan(w, plan(["autonomy: free"], ["  - P2 | 0001 | Alpha | running"]));
  await refuse(w, {}, /0002 is a row of no programme on origin\/pm\/\*/);
  pushPlan(w, plan(["autonomy: free"], undefined, "stopped"));
  await refuse(w, {}, /programme pm\/demo is stopped, not running/);
  pushPlan(w, plan(["autonomy: free"]));
  await assert.rejects(acceptCommand(w.root, ["0001/A", "--head", w.headOf("braid/0001/A-first"), "--merge", "--programme"], w.opts), /--programme is for a story's or a braid's final PR into main; a strand merges under the braid's own preset/);
  await assert.rejects(acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--programme"], w.opts), /--programme goes with --merge/);
  await assert.rejects(acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--programme", "--preset"], w.opts), /--preset and --programme don't combine/);
  assert.equal(w.merges.length, 0);

  // free until a time still to come: merged, and the acceptance names the programme, its preset and its until-time.
  pushPlan(w, plan([`autonomy: free until ${until} then steady`]));
  const out = await acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--programme", "--review", "https://x/pr/6#r", "--thread", "mcp:launch:abcdef0123"], { ...w.opts, ...at("2026-12-17T11:59:00Z") });
  assert.match(out, /merged PR #6 at /);
  assert.equal(w.merges.length, 1);
  assert.match(w.comments[0] ?? "", /; merged under programme pm\/demo on free until 2026-12-17T12:00:00\+00:00\.$/);
  const life = JSON.parse(git(w.root, "--git-dir", w.remote, "show", "braid-records:lifecycle/0002.json"));
  // 0174/A: the merge adds a `done` event after the acceptance.
  assert.equal(life.events.findLast((e: { kind: string }) => e.kind === "accepted").programme, "pm/demo on free until 2026-12-17T12:00:00+00:00");
});

test("accept --programme: the same CI evidence as --preset, and the refusal for no CI names the fix", async () => {
  const w = world("", "none");
  pushPlan(w, plan(["autonomy: free"]));
  await assert.rejects(
    acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--programme"], w.opts),
    /programme pm\/demo's preset free allows this merge only with CI to wait for, and ci in BRAID\.md is none; name the checks in BRAID\.md \(ci: checks: \[<names>\]\), or ci: all/,
  );
  const r = world("", "[verify]");
  pushPlan(r, plan(["autonomy: free"]));
  r.prs[1]!.checks = "FAILURE";
  await assert.rejects(acceptCommand(r.root, ["0002", "--head", r.headOf("braid/0002-story"), "--merge", "--programme"], r.opts), /ci checks not green on [0-9a-f]{7}: verify failing/);
  assert.equal(w.merges.length + r.merges.length, 0);
});

test("ci: [] means the PR's reported checks: a preset merge waits for them, and braid check warns on it", async () => {
  const w = world("free", "[]");
  w.prs[1]!.checks = "NONE";
  await assert.rejects(acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--preset"], w.opts), /no check is reported on [0-9a-f]{7}/);
  w.prs[1]!.checks = "FAILURE";
  await assert.rejects(acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--preset"], w.opts), /checks not green: verify failing/);
  w.prs[1]!.checks = "SUCCESS";
  assert.match(await acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--preset"], w.opts), /merged PR #6/);

  const dir = mkdtempSync(join(scratch, "ci-"));
  const warns = () => Check.checkBraids(dir, { related: false }).warnings.filter((x: string) => x.includes("ci: []")) as string[];
  writeFileSync(join(dir, "BRAID.md"), "---\nci: []\n---\n");
  assert.deepEqual(warns(), ["BRAID.md: ci: [] names no check, so the PR's reported checks count, as with ci: all (braid accept, braid ci, braid pr wait); name them (ci: checks: [<names>]) or write ci: all to say so"]);
  writeFileSync(join(dir, "BRAID.md"), "---\nci:\n  checks: []\n  braids-only: x\n---\n");
  assert.equal(warns().length, 1);
  writeFileSync(join(dir, "BRAID.md"), "---\nci: [verify]\n---\n");
  assert.equal(warns().length, 0);
});

test("braid check --plan checks the presets autonomy: names exist", () => {
  const dir = mkdtempSync(join(scratch, "plan-"));
  writeFileSync(join(dir, "BRAID.md"), "---\nautonomy: steady\n---\n");
  const check = (value: string) => {
    writeFileSync(join(dir, "plan.md"), plan([`autonomy: ${value}`]));
    return spawnSync(process.execPath, [CLI, "check", "--plan", "plan.md"], { cwd: dir, encoding: "utf8" });
  };
  const good = check("free until 2026-12-19T18:00:00+01:00 then steady");
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stdout, /^plan OK: pm\/demo/);
  const unknown = check("free until 2026-12-19T18:00:00+01:00 then wild");
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /plan\.md: autonomy: preset wild does not exist; available: careful, steady, free/);
  const badTime = check("free until soon");
  assert.equal(badTime.status, 2);
  assert.match(badTime.stderr, /line 11: autonomy: until is an ISO time with its offset/);
  const thenAlone = check("free then steady");
  assert.equal(thenAlone.status, 2);
  assert.match(thenAlone.stderr, /then goes only after until/);
});

test("accept --programme: only a running programme's row that is not dropped counts, a pm/ branch deleted on origin counts no more, and a head accepted before is recorded with its programme", async () => {
  const head = (w: ReturnType<typeof world>) => w.headOf("braid/0002-story");
  const merge = (w: ReturnType<typeof world>) => acceptCommand(w.root, ["0002", "--head", head(w), "--merge", "--programme", "--review", "https://x/pr/6#r"], w.opts);

  // A dropped row in a free programme grants nothing; the running programme that holds 0002 runs on careful.
  const d = world();
  pushPlan(d, plan(["autonomy: free"], ["  - P1 | 0002 | Story | dropped"]), "aaa");
  pushPlan(d, plan(["autonomy: careful"]), "zzz");
  await assert.rejects(merge(d), /programme pm\/zzz runs on careful/);
  assert.equal(d.merges.length, 0);

  // A stopped programme that sorts first doesn't hide the running free one.
  const s = world();
  pushPlan(s, plan(["autonomy: careful"], undefined, "stopped"), "aaa");
  pushPlan(s, plan(["autonomy: free"]), "zzz");
  assert.match(await merge(s), /merged PR #6/);
  assert.match(s.comments.at(-1) ?? "", /merged under programme pm\/zzz on free\.$/);

  // pm/demo deleted on origin after this checkout fetched it: its stale copy allows nothing.
  const g = world();
  pushPlan(g, plan(["autonomy: free"]));
  git(g.root, "fetch", "-q", "origin");
  git(g.worker, "push", "-q", "origin", "--delete", "pm/demo");
  await assert.rejects(merge(g), /0002 is a row of no programme on origin\/pm\/\*/);
  assert.equal(g.merges.length, 0);

  // Accepted at this head before (no merge); the --programme merge records the programme on that path too.
  const a = world();
  pushPlan(a, plan(["autonomy: free"]));
  await acceptCommand(a.root, ["0002", "--head", head(a), "--review", "https://x/pr/6#r"], a.opts);
  assert.match(await merge(a), /merged PR #6/);
  assert.match(a.comments.at(-1) ?? "", /merged under programme pm\/demo on free\.$/);
  const life = JSON.parse(git(a.root, "--git-dir", a.remote, "show", "braid-records:lifecycle/0002.json"));
  // 0174/A: the merge adds a `done` event after the acceptance.
  assert.equal(life.events.findLast((e: { kind: string }) => e.kind === "accepted").programme, "pm/demo on free");
});

test("ci: [] with no check reported refuses naming the fix", async () => {
  const w = world("free", "[]");
  w.prs[1]!.checks = "NONE";
  await assert.rejects(acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story"), "--merge", "--preset"], w.opts), /no check is reported on [0-9a-f]{7} \(ci: \[\] reads as all\); if this PR gets no CI, name the checks to wait for in BRAID\.md \(ci: checks: \[<names>\]\)/);
});

test("braid autonomy uses accept's programme lookup: a dropped row in a free programme doesn't count, the running programme that holds the braid does", () => {
  const w = world("steady");
  pushPlan(w, plan(["autonomy: free"], ["  - P1 | 0002 | Story | dropped"]), "aaa");
  pushPlan(w, plan(["autonomy: careful"]), "zzz");
  git(w.root, "fetch", "-q", "origin");
  const out = Auto.autonomyCommand(w.root, ["0002"], NOW);
  assert.match(out, /\nProgramme: pm\/zzz runs on careful\n/);
  assert.doesNotMatch(out, /pm\/aaa/);
  const lookup = Plan.programmeOf([{ slug: "aaa", plan: Plan.parsePlan(plan([], ["  - P1 | 0002 | S | dropped"]), "x") }, { slug: "bbb", plan: Plan.parsePlan(plan([], undefined, "stopped"), "x") }], "0002");
  assert.deepEqual(lookup.running, []);
  assert.equal(lookup.idle.slug, "bbb");
});

test("the user's word that the PM's own thread records wakes that PM no more than its own change", () => {
  const w = world("steady");
  pushPlan(w, plan());
  git(w.root, "fetch", "-q", "origin");
  const subject = () => git(w.root, "--git-dir", w.remote, "log", "-1", "--format=%s", "pm/demo");
  assert.match(Prog.programmeCommand(w.root, ["autonomy", "demo", "free", "--by", "user"], NOW, { T3CODE_THREAD_ID: PM }), /→ free, by the user/);
  assert.equal(subject(), "docs(pm): demo autonomy free, the user's word (by the PM)");
  Prog.programmeCommand(w.root, ["autonomy", "demo", "steady", "--by", "user"], NOW, { T3CODE_THREAD_ID: "mcp:another-thread-9999" });
  assert.equal(subject(), "docs(pm): demo autonomy steady", "another thread's: the PM is told");
});

test("the refusal for ci: all or [] with no check reported names the fix, for accept and handover alike", async () => {
  const Done: any = await load("../../dist/commands/done.js");
  assert.equal(Done.checksRefusal("ci: all, but no check is reported on abc1234"), "ci: all, but no check is reported on abc1234 (ci: [] reads as all); if this PR gets no CI, name the checks to wait for in BRAID.md (ci: checks: [<names>])");
  assert.equal(Done.checksRefusal("checks not green: verify failing"), "checks not green: verify failing");
});