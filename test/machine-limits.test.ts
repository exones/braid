// 0135/A: the machine-wide thresholds (the user's point 1, 2026-12-22): one `session` and one `weekly` threshold per machine in
// ~/.braid/limits.json, seeded once from the lowest among the machine's projects, read by `braid limits`, the board's pause and
// the pace. Every file goes to a temporary home.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const M = await load("../dist/braids/machine-limits.js");
const { limitsCommand } = await load("../dist/commands/limits.js");
const { readLimitsView } = await load("../dist/board/limits.js");
const { paceTick } = await load("../dist/pace/tick.js");
const { keyedWarn } = await load("../dist/commands/board.js");
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

const scratch = mkdtempSync(join(tmpdir(), "braid-machine-limits-"));
after(() => rmSync(scratch, { recursive: true, force: true }));
let n = 0;
const fresh = (name: string): string => {
  const d = join(scratch, `${name}-${++n}`);
  mkdirSync(d, { recursive: true });
  return d;
};

const MODELS = "models:\n  coordinator: claude / claude-opus-5-5 / effort=medium";
function project(name: string, limits: string): string {
  const root = fresh(name);
  writeFileSync(join(root, "BRAID.md"), `---\n${MODELS}\n${limits}\n---\n`);
  return root;
}
/** A home whose projects.json lists `roots`. */
function home(roots: Record<string, string>): string {
  const h = fresh("home");
  writeFileSync(join(h, "projects.json"), JSON.stringify({ version: 1, projects: Object.entries(roots).map(([name, path]) => ({ name, path })) }));
  return h;
}
const NOW = new Date("2026-12-22T12:00:00.000Z");
function caches(used: number): string {
  const c = fresh("caches");
  writeFileSync(join(c, "claude.json"), JSON.stringify({ usageLimits: { checkedAt: NOW.toISOString(), windows: [{ id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: used, resetsAt: "2026-12-25T12:00:00.000Z", windowDurationMins: 10080 }] } }));
  return c;
}

test("seeded once from the lowest of two projects (both forms), then the only value every reader uses; a later BRAID.md edit is ignored with a note", () => {
  const a = project("a", "limits:\n  weekly: 3% left");
  const b = project("b", "limits:\n  weekly: 90\n  session: 80");
  const h = home({ a, b });
  const seed = M.readMachineLimits(h, b);
  assert.deepEqual([seed.weeklyLeft, seed.sessionLeft, seed.source.weekly.kind, seed.source.weekly.from, seed.source.session.from], [3, 20, "seed", "a", "b"]);
  assert.equal(existsSync(join(h, "limits.json")), false, "a read never writes");
  M.ensureMachineLimits(h, b, NOW);
  assert.deepEqual(JSON.parse(readFileSync(join(h, "limits.json"), "utf8")).weeklyLeft, 3);
  // b's own board: its BRAID.md says 10% left weekly, the machine 3% left. At 92% used b would have paused before; not now.
  const at92 = readLimitsView(b, { status: { state: "ok" }, threads: new Map() }, new Map(), NOW, caches(92), h);
  assert.notEqual(at92.providers[0].state, "over");
  assert.equal(at92.limits.weeklyLeft, 3);
  const at975 = readLimitsView(b, { status: { state: "ok" }, threads: new Map() }, new Map(), NOW, caches(97.5), h);
  assert.equal(at975.providers[0].state, "over", "the board pauses at the machine's 3% left");
  assert.equal(limitsCommand(b, [], { caches: caches(97.5), now: NOW, home: h }).code, 3, "and braid limits says pause (exit 3)");
  // Editing a project's key afterwards changes nothing and is noted once per differing project and key.
  writeFileSync(join(a, "BRAID.md"), `---\n${MODELS}\nlimits:\n  weekly: 1% left\n---\n`);
  const out = limitsCommand(b, [], { caches: caches(50), now: NOW, home: h }).stdout;
  assert.match(out, /weekly at 3% left \(seeded from a, in limits\.json\)/);
  assert.match(out, /note: a's BRAID\.md limits\.weekly \(1% left\) is ignored: the machine's weekly threshold is 3% left/);
  assert.match(out, /note: b's BRAID\.md limits\.weekly \(10% left\) is ignored/);
  assert.equal(out.split("\n").filter((l: string) => l.startsWith("note:")).length, 2, "a's weekly and b's weekly; b's session seeded the machine's, so it matches");
  // braid limits in either project shows the same thresholds.
  const json = (root: string) => JSON.parse(limitsCommand(root, ["--json"], { caches: caches(50), now: NOW, home: h }).stdout).thresholds;
  assert.deepEqual([json(a).weeklyLeft, json(a).sessionLeft], [json(b).weeklyLeft, json(b).sessionLeft]);
});

test("a project that sets no key doesn't pull the seed to the default: two at 2% left and one silent seed 2% left", () => {
  const a = project("a", "limits:\n  weekly: 2% left");
  const b = project("b", "limits:\n  weekly: 2% left");
  const silent = project("silent", "");
  // The silent project first and last: the order of projects.json doesn't matter.
  for (const roots of [{ silent, a, b }, { a, b, silent }]) {
    const seed = M.readMachineLimits(home(roots), silent);
    assert.deepEqual([seed.weeklyLeft, seed.source.weekly.from], [2, "a"]);
    assert.deepEqual([seed.sessionLeft, seed.source.session.from], [10, null], "a key no project sets is the default");
  }
  // Above the default too: the seed is what the projects set, not the lower of that and 10% left.
  assert.equal(M.readMachineLimits(home({ silent, c: project("c", "limits:\n  weekly: 20% left") }), silent).weeklyLeft, 20);
});
test("braid limits set writes one key; a project with neither key and no list seeds the default 10% left", () => {
  const a = project("a", "");
  const h = fresh("home");
  assert.deepEqual([M.readMachineLimits(h, a).weeklyLeft, M.readMachineLimits(h, a).source.weekly.from], [10, null]);
  const own = project("own", "limits:\n  weekly: 4% left");
  assert.equal(M.readMachineLimits(h, own).weeklyLeft, 4, "with no projects list, the current project seeds it");
  assert.match(limitsCommand(a, ["set", "weekly", "5% left"], { home: h, now: NOW }).stdout, /weekly at 5% left \(braid limits set, in limits\.json\)/);
  assert.deepEqual([M.readMachineLimits(h, a).weeklyLeft, M.readMachineLimits(h, a).sessionLeft], [5, 10]);
  assert.throws(() => limitsCommand(a, ["set", "weekly", "95"], { home: h }), /percent left from 0 to 99/);
  assert.throws(() => limitsCommand(a, ["set", "monthly", "5% left"], { home: h }), /session or weekly/);
});

test("a corrupt or newer limits.json is reported, never rewritten, and the thresholds fall back to the defaults", () => {
  const a = project("a", "limits:\n  weekly: 3% left");
  for (const text of ["{oops", JSON.stringify({ version: 2, sessionLeft: 1, weeklyLeft: 1 })]) {
    const h = home({ a });
    writeFileSync(join(h, "limits.json"), text);
    const m = M.readMachineLimits(h, a);
    assert.deepEqual([m.weeklyLeft, m.sessionLeft, m.source.weekly.kind], [10, 10, "default"]);
    assert.match(limitsCommand(a, [], { caches: caches(50), now: NOW, home: h }).stdout, /note: .*limits\.json.*the defaults are used and the file is left as it is/);
    M.ensureMachineLimits(h, a, NOW);
    assert.throws(() => limitsCommand(a, ["set", "weekly", "5% left"], { home: h }), /nothing was written/);
    assert.equal(readFileSync(join(h, "limits.json"), "utf8"), text);
  }
});

test("two commands seeding at once: one write wins, both read the same values", async () => {
  const a = project("a", "limits:\n  weekly: 3% left");
  const b = project("b", "limits:\n  weekly: 7% left");
  const h = home({ a, b });
  const url = pathToFileURL(fileURLToPath(new URL("../dist/braids/machine-limits.js", import.meta.url))).href;
  const script = `const M = await import(${JSON.stringify(url)}); const m = M.ensureMachineLimits(${JSON.stringify(h)}, null); process.stdout.write(JSON.stringify([m.weeklyLeft, m.sessionLeft]));`;
  // A script file, not `-e` with --input-type=module: the lock's refresher worker would inherit that flag and fail.
  const file = join(h, "seed.mjs");
  writeFileSync(file, script);
  const run = () => new Promise<string>((done) => {
    const p = spawn(process.execPath, [file], { stdio: ["ignore", "pipe", "inherit"] });
    let out = "";
    p.stdout.on("data", (d) => (out += String(d)));
    p.on("close", () => done(out));
  });
  const [x, y] = await Promise.all([run(), run()]);
  assert.equal(x, "[3,10]");
  assert.equal(y, x);
  assert.equal(JSON.parse(readFileSync(join(h, "limits.json"), "utf8")).weeklyLeft, 3);
});

test("a BRAID.md with either form still loads: braid check is clean, braid limits reads it", () => {
  for (const [name, limits] of [["new", "limits:\n  session: 5% left\n  weekly: 3% left"], ["old", "limits:\n  session: 95\n  weekly: 97"]] as const) {
    const root = project(name, limits);
    const h = fresh("home");
    const env = { ...process.env, HOME: h, USERPROFILE: h };
    mkdirSync(join(root, "braids"), { recursive: true });
    writeFileSync(join(root, "BRAID.md"), `---\ngate: x\nmain: main\nci: none\n${MODELS}\n${limits}\n---\n`);
    spawnSync("git", ["init", "-q", "-b", "main"], { cwd: root });
    const check = spawnSync(process.execPath, [cli, "check"], { cwd: root, encoding: "utf8", env });
    assert.equal(check.status, 0, `${name}: ${check.stdout}${check.stderr}`);
    const r = limitsCommand(root, ["--json"], { caches: caches(50), now: NOW, home: join(h, ".braid") });
    assert.equal(JSON.parse(r.stdout).thresholds.weeklyLeft, 3, `${name}: the project seeds it with no list`);
  }
});

// 0135/H: a project that can't be read is not one that sets nothing: no guess is saved, and the others go on.
const TWO = `---\n${MODELS}\nlimits:\n  weekly: 2% left\n---\n`;
const BROKEN: Record<string, (root: string) => void> = {
  "a typo in limits:": (root) => writeFileSync(join(root, "BRAID.md"), `---\n${MODELS}\nlimits:\n  weekyl: 2% left\n---\n`),
  "a missing folder": (root) => rmSync(root, { recursive: true, force: true }),
  "a missing BRAID.md": (root) => rmSync(join(root, "BRAID.md")),
  "a BRAID.md in a merge conflict": (root) => writeFileSync(join(root, "BRAID.md"), `---\n${MODELS}\n<<<<<<< HEAD\nlimits:\n  weekly: 2% left\n=======\nlimits:\n  weekly: 3% left\n>>>>>>> other\n---\n`),
  "a lost indent under limits:": (root) => writeFileSync(join(root, "BRAID.md"), `---\n${MODELS}\nlimits:\nweekly: 2% left\n---\n`),
  "an indented limits:": (root) => writeFileSync(join(root, "BRAID.md"), `---\n${MODELS}\n  limits:\n    weekly: 2% left\n---\n`),
  "a lost limits: line": (root) => writeFileSync(join(root, "BRAID.md"), `---\n${MODELS}\n  weekly: 2% left\n---\n`),
  "limits: misspelt as limit:": (root) => writeFileSync(join(root, "BRAID.md"), `---\n${MODELS}\nlimit:\n  weekly: 2% left\n---\n`),
  "an emptied limits: block": (root) => writeFileSync(join(root, "BRAID.md"), `---\n${MODELS}\nlimits:\n  # weekly: 2% left\n---\n`),
  "a front matter that no longer closes": (root) => writeFileSync(join(root, "BRAID.md"), `---\n${MODELS}\nlimits:\n  weekly: 2% left\n`),
  "a directory in BRAID.md's place": (root) => {
    rmSync(join(root, "BRAID.md"));
    mkdirSync(join(root, "BRAID.md"));
  },
};
/** A served project with nothing at work, as the board's tick gets it. */
const servedProject = (root: string) => ({ name: "silent", root, good: { braids: [], github: { status: { state: "ok" }, prs: new Map() }, t3: { status: { state: "ok" }, threads: new Map() }, sig: { now: NOW }, board: { braids: [], limits: null } } });
function broken(how: string): { two: string; silent: string; h: string } {
  const two = project("two", "limits:\n  weekly: 2% left");
  const silent = project("silent", "");
  const h = home({ two, silent });
  BROKEN[how]?.(two);
  return { two, silent, h };
}

for (const how of Object.keys(BROKEN)) {
  test(`the acting board saves no seed while the only project that says 2% has ${how}; after the repair it saves 2%`, () => {
    const { two, silent, h } = broken(how);
    const warnings: string[] = [];
    const served = [servedProject(silent)];
    const tick = () => paceTick(served, NOW, () => true, { home: h, caches: caches(50), warn: (l: string) => warnings.push(l) });
    tick();
    assert.equal(existsSync(join(h, "limits.json")), false);
    assert.equal(warnings.length, 1, warnings.join("\n"));
    assert.match(warnings[0] ?? "", /two's thresholds can't be read .*not saved until then.*braid projects remove two/);
    const meanwhile = M.readMachineLimits(h, silent);
    assert.deepEqual([meanwhile.weeklyLeft, meanwhile.sessionLeft], [10, 10]);
    rmSync(join(two, "BRAID.md"), { recursive: true, force: true });
    mkdirSync(two, { recursive: true });
    writeFileSync(join(two, "BRAID.md"), TWO);
    tick();
    assert.equal(JSON.parse(readFileSync(join(h, "limits.json"), "utf8")).weeklyLeft, 2);
    assert.equal(warnings.length, 1);
  });
}

test("an unreadable projects.json saves no seed and is named; repaired, the next tick saves 2%", () => {
  const two = project("two", "limits:\n  weekly: 2% left");
  const silent = project("silent", "");
  const h = home({ two, silent });
  const list = readFileSync(join(h, "projects.json"), "utf8");
  writeFileSync(join(h, "projects.json"), "{oops");
  const warnings: string[] = [];
  const served = [servedProject(silent)];
  const tick = () => paceTick(served, NOW, () => true, { home: h, caches: caches(50), warn: (l: string) => warnings.push(l) });
  tick();
  assert.equal(existsSync(join(h, "limits.json")), false);
  assert.equal(warnings.length, 1, warnings.join("\n"));
  assert.match(warnings[0] ?? "", /the project list can't be read \(.*projects\.json is not valid JSON.*not saved until then/);
  assert.match(limitsCommand(silent, [], { caches: caches(50), now: NOW, home: h }).stdout, /note: the project list can't be read/);
  assert.throws(() => limitsCommand(silent, ["set", "session", "5% left"], { home: h }), /nothing was written: repair or remove projects\.json/);
  writeFileSync(join(h, "projects.json"), list);
  tick();
  assert.equal(JSON.parse(readFileSync(join(h, "limits.json"), "utf8")).weeklyLeft, 2);
});

test("through the board's warn, ticks while a project stays broken say it once, and again when the reason changes", () => {
  const { two, silent, h } = broken("a missing folder");
  const written: string[] = [];
  const warn = keyedWarn((l: string) => written.push(l));
  const served = [servedProject(silent)];
  const tick = () => paceTick(served, NOW, () => true, { home: h, caches: caches(50), warn });
  tick();
  tick();
  tick();
  assert.equal(written.length, 1, written.join(""));
  mkdirSync(two, { recursive: true });
  tick();
  tick();
  assert.equal(written.length, 2, written.join(""));
  assert.match(written[1] ?? "", /^braid board: note: two's thresholds can't be read \(it has no BRAID\.md\)/);
});

test("braid limits names the project in the way and why; braid limits set writes nothing rather than guess the other key", () => {
  const { silent, h } = broken("a missing folder");
  const read = () => limitsCommand(silent, [], { caches: caches(50), now: NOW, home: h }).stdout;
  assert.match(read(), /note: two's thresholds can't be read \(its folder is missing\).*not saved until then.*braid projects remove two/);
  assert.match(read(), /not saved while a project can't be read/);
  const json = JSON.parse(limitsCommand(silent, ["--json"], { caches: caches(50), now: NOW, home: h }).stdout);
  assert.deepEqual(json.thresholds.unreadable, [{ name: "two", why: "its folder is missing", listed: true }]);
  assert.match(json.notes[0], /two's thresholds can't be read/);
  assert.throws(() => limitsCommand(silent, ["set", "session", "5% left"], { home: h, now: NOW }), /two \(its folder is missing\).*nothing was written.*braid projects remove two/);
  assert.equal(existsSync(join(h, "limits.json")), false);
  // With a file, set works as before and nothing is said.
  writeFileSync(join(h, "limits.json"), JSON.stringify({ version: 1, sessionLeft: 4, weeklyLeft: 4 }));
  assert.match(limitsCommand(silent, ["set", "session", "5% left"], { home: h, now: NOW }).stdout, /session holds at 5% left/);
  assert.doesNotMatch(read(), /can't be read/);
});
