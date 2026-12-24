// 0088/G: the acting board sweeps leftover checkouts by itself. With a fake clock, a fake MCP client and a fake sweep: signed out it starts
// nothing and says so once; signed in it starts a project's sweep at most once an hour (also across a restart, by `.braid/clean-sweep.json`),
// never two at once, never waits for one, and logs `<project>: cleaned: removed <n>, kept <m>` when it ends.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after, test } from "node:test";
import { load } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const S: any = await load("../../dist/board/sweep.js");

const T0 = new Date("2026-12-22T10:00:00.000Z");
const at = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);

const scratch = mkdtempSync(join(tmpdir(), "braid-sweep-"));
after(() => rmSync(scratch, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }));

function repo(): string {
  const root = mkdtempSync(join(scratch, "r-"));
  execFileSync("git", ["init", "-q", root]);
  // Without a BRAID.md that turns it on nothing is swept (0088/O, 0088/S).
  writeFileSync(join(root, "BRAID.md"), "---\nmain: main\nclean-sweep: on\n---\n");
  return root;
}

/** A sweep the test ends by hand: `starts` counts the sweeps started, `end(i, result)` ends the i-th. */
function fakeRun() {
  const ends: ((r: unknown) => void)[] = [];
  const roots: string[] = [];
  const run = (root: string) => {
    roots.push(root);
    return new Promise((resolve) => ends.push(resolve));
  };
  return { run, roots, end: (i: number, r: unknown) => ends[i]?.(r) };
}

const settle = () => new Promise((r) => setImmediate(r));
const project = (root: string) => ({ root, good: { start: { main: "main" }, board: { braids: [], programmes: [] } } });

test("signed out: no sweep starts, and the board says so once per warning key", async () => {
  const root = repo();
  const f = fakeRun();
  const warned: string[] = [];
  const step = S.sweeper({ mcp: () => null, run: f.run, log: () => undefined });
  await step(project(root), at(0), (line: string, key?: string) => warned.push(`${key}: ${line}`));
  await step(project(root), at(120), (line: string, key?: string) => warned.push(`${key}: ${line}`));
  assert.equal(f.roots.length, 0);
  assert.match(warned[0] ?? "", /^sweep signed out: signed out of T3: the board doesn't sweep leftover checkouts/);
});

test("signed in: a sweep at most once an hour, never two at once, the board not waiting, its count logged", async () => {
  const a = repo();
  const b = repo();
  const f = fakeRun();
  const logged: string[] = [];
  const step = S.sweeper({ mcp: () => ({}), run: f.run, log: (l: string) => logged.push(l) });
  const warn = () => undefined;
  // The step returns while the sweep still runs: the board doesn't wait for it.
  await step(project(a), at(0), warn);
  assert.deepEqual(f.roots, [a]);
  // Another project waits while one sweep runs.
  await step(project(b), at(1), warn);
  assert.deepEqual(f.roots, [a]);
  f.end(0, { removed: 3, kept: 2 });
  await settle();
  assert.deepEqual(logged, [`${basename(a)}: cleaned: removed 3, kept 2`]);
  await step(project(b), at(2), warn);
  assert.deepEqual(f.roots, [a, b]);
  f.end(1, { failed: "exit 2: GitHub could not be read" });
  await settle();
  assert.equal(logged[1], `${basename(b)}: clean sweep failed (exit 2: GitHub could not be read); trying again in an hour`);
  // Within the hour, nothing; at the hour, again.
  await step(project(a), at(59), warn);
  assert.equal(f.roots.length, 2);
  await step(project(a), at(60), warn);
  assert.deepEqual(f.roots, [a, b, a]);
  f.end(2, { removed: 0, kept: 0 });
  await settle();
  // A new board (a restart) reads when the last sweep started: not again before the hour.
  const again = fakeRun();
  const fresh = S.sweeper({ mcp: () => ({}), run: again.run, log: () => undefined });
  await fresh(project(a), at(90), warn);
  assert.equal(again.roots.length, 0);
  await fresh(project(a), at(121), warn);
  assert.deepEqual(again.roots, [a]);
  assert.equal(S.readLastSweep(a)?.toISOString(), at(121).toISOString());
});

test("a sweep that throws is logged and frees the slot", async () => {
  const root = repo();
  const logged: string[] = [];
  const step = S.sweeper({ mcp: () => ({}), run: () => Promise.reject(new Error("spawn failed")), log: (l: string) => logged.push(l) });
  await step(project(root), at(0), () => undefined);
  await settle();
  assert.match(logged[0] ?? "", /clean sweep failed \(spawn failed\)/);
  const other = repo();
  const f = fakeRun();
  const step2 = S.sweeper({ mcp: () => ({}), run: f.run, log: () => undefined });
  await step2(project(other), at(0), () => undefined);
  assert.equal(f.roots.length, 1);
});

const setting = (root: string, value: string | null) => writeFileSync(join(root, "BRAID.md"), `---\nmain: main\n${value === null ? "" : `clean-sweep: ${value}\n`}---\n`);
/** Puts BRAID.md with `value` on `origin/main` only: the checkout's copy goes again. */
function originSetting(root: string, value: string): void {
  originText(root, `---\nmain: main\nclean-sweep: ${value}\n---\n`);
}
/** Puts `text` as BRAID.md on `origin/main` only. */
function originText(root: string, text: string): void {
  writeFileSync(join(root, "BRAID.md"), text);
  const git = (...args: string[]) => execFileSync("git", ["-C", root, "-c", "user.email=t@example.com", "-c", "user.name=t", ...args]);
  git("add", "BRAID.md");
  git("commit", "-q", "-m", "braid");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  rmSync(join(root, "BRAID.md"));
}

/** A board that sweeps `root` when it is due; returns how many sweeps started and what was warned. */
function board() {
  const f = fakeRun();
  const warned: string[] = [];
  const step = S.sweeper({ mcp: () => ({}), run: f.run, log: () => undefined });
  const due = async (root: string, minutes: number) => {
    await step(project(root), at(minutes), (line: string) => warned.push(line));
    f.end(f.roots.length - 1, { removed: 0, kept: 0 });
    await settle();
  };
  return { due, roots: f.roots, warned };
}

test("the sweep is off by default, signed in and signed out, and that is no warning; clean-sweep: on in the checkout or on origin/main turns it on (0088/S)", async () => {
  const unset = repo();
  setting(unset, null);
  const here = repo();
  const there = repo();
  originSetting(there, "on");
  const b = board();
  for (const root of [unset, here, there]) {
    await b.due(root, 0);
  }
  assert.deepEqual(b.roots, [here, there]);
  assert.equal(b.warned.length, 0);
  assert.equal(S.readLastSweep(unset), null);
  const warned: string[] = [];
  const out = S.sweeper({ mcp: () => null, run: () => Promise.reject(new Error("no")), log: () => undefined });
  await out(project(unset), at(0), (line: string) => warned.push(line));
  assert.equal(warned.length, 0);
  await out(project(here), at(0), (line: string) => warned.push(line));
  assert.equal(warned.length, 1);
});

test("clean-sweep: off in the checkout or on origin/main starts no sweep for that project, and another one is still swept", async () => {
  const here = repo();
  setting(here, "off");
  const there = repo();
  originSetting(there, "off");
  const both = repo();
  originSetting(both, "off");
  setting(both, "on");
  const on = repo();
  setting(on, "on");
  const b = board();
  for (const root of [here, there, both, on]) {
    await b.due(root, 0);
  }
  assert.deepEqual(b.roots, [on]);
  assert.match(b.warned[0] ?? "", /no clean sweep: BRAID\.md has clean-sweep: off$/);
  assert.match(b.warned[1] ?? "", /no clean sweep: BRAID\.md on origin\/main has clean-sweep: off$/);
  assert.equal(S.readLastSweep(here), null, "no sweep started, so none is recorded");
});

test("an unknown value or an unreadable BRAID.md starts no sweep and says why; the line added or removed counts at the next due sweep", async () => {
  const root = repo();
  setting(root, "nope");
  const b = board();
  await b.due(root, 0);
  assert.equal(b.roots.length, 0);
  assert.match(b.warned[0] ?? "", /clean-sweep: "nope" is not on or off, so it counts as off/);
  const unreadable = repo();
  rmSync(join(unreadable, "BRAID.md"));
  mkdirSync(join(unreadable, "BRAID.md"));
  await b.due(unreadable, 0);
  assert.equal(b.roots.length, 0);
  assert.match(b.warned[1] ?? "", /no clean sweep: BRAID\.md can't be read/);
  setting(root, "on");
  await b.due(root, 30);
  assert.equal(b.roots.length, 0, "not due yet");
  await b.due(root, 60);
  assert.deepEqual(b.roots, [root]);
  setting(root, "off");
  await b.due(root, 120);
  assert.equal(b.roots.length, 1);
});

test("any clean-sweep line saying off or something unknown holds: the key twice, a merge conflict, any spelling of the key", async () => {
  const b = board();
  const texts = [
    "clean-sweep: on\nclean-sweep: off\n",
    "<<<<<<< HEAD\nclean-sweep: on\n=======\nclean-sweep: off\n>>>>>>> other\n",
    "other:\n  clean-sweep: on\nclean-sweep: off\n",
    "clean-sweep: on\r\nclean-sweep: maybe\r\n",
    "Clean-Sweep: off\n",
  ];
  for (const text of texts) {
    const root = repo();
    writeFileSync(join(root, "BRAID.md"), `---\n${text}---\n`);
    await b.due(root, 0);
    assert.equal(b.roots.length, 0, JSON.stringify(text));
  }
  assert.equal(b.warned.length, texts.length);
});

test("an off line counts wherever it is: a conflict over the closing ---, the body, a quoted key", async () => {
  const b = board();
  const texts = [
    // `git merge-file`, both sides adding the key and renaming the heading below the front matter: the first `---` is inside one side.
    "---\ngate: npm test\n<<<<<<< ours\nclean-sweep: on\n---\n\n# Project A\n=======\nclean-sweep: off\n---\n\n# Project B\n>>>>>>> theirs\n",
    "---\ngate: npm test\n---\n\n# Project\n\nclean-sweep: off\n",
    '---\n"clean-sweep": off\n---\n',
    "---\n'clean-sweep': off\n---\n",
  ];
  for (const text of texts) {
    const root = repo();
    writeFileSync(join(root, "BRAID.md"), text);
    await b.due(root, 0);
    assert.equal(b.roots.length, 0, JSON.stringify(text));
  }
  assert.equal(b.warned.length, texts.length);
});

test("a BRAID.md that isn't UTF-8 text is unreadable, so no sweep, in the checkout and on origin/main", async () => {
  const text = "---\nclean-sweep: off\n---\n";
  const b = board();
  const bom = repo();
  writeFileSync(join(bom, "BRAID.md"), Buffer.from(`\uFEFF${text}`, "utf16le"));
  const bare = repo();
  writeFileSync(join(bare, "BRAID.md"), Buffer.from(text, "utf16le"));
  const there = repo();
  writeFileSync(join(there, "BRAID.md"), Buffer.from(`\uFEFF${text}`, "utf16le"));
  const git = (...args: string[]) => execFileSync("git", ["-C", there, "-c", "user.email=t@example.com", "-c", "user.name=t", ...args]);
  git("add", "BRAID.md");
  git("commit", "-q", "-m", "braid");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  rmSync(join(there, "BRAID.md"));
  for (const root of [bom, bare, there]) {
    await b.due(root, 0);
  }
  assert.equal(b.roots.length, 0);
  assert.match(b.warned[0] ?? "", /no clean sweep: BRAID\.md can't be read$/);
  assert.match(b.warned[2] ?? "", /no clean sweep: BRAID\.md on origin\/main can't be read$/);
});

test("an origin/main that is broken starts no sweep; one without BRAID.md says nothing", async () => {
  const b = board();
  const ref = (text: string) => {
    const root = repo();
    mkdirSync(join(root, ".git", "refs", "remotes", "origin"), { recursive: true });
    writeFileSync(join(root, ".git", "refs", "remotes", "origin", "main"), text);
    return root;
  };
  for (const text of ["garbage\n", "", `${"1".repeat(40)}\n`, "ref: refs/remotes/origin/nope\n"]) {
    await b.due(ref(text), 0);
    assert.equal(b.roots.length, 0, JSON.stringify(text));
    assert.match(b.warned.at(-1) ?? "", /no clean sweep: BRAID\.md on origin\/main can't be read$/);
  }
  const without = repo();
  execFileSync("git", ["-C", without, "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "x"]);
  execFileSync("git", ["-C", without, "update-ref", "refs/remotes/origin/main", "HEAD"]);
  await b.due(without, 0);
  assert.deepEqual(b.roots, [without]);
});

// 0088/O: a BRAID.md that may have lost its `clean-sweep: off` starts no sweep, whichever copy it is.
const BROKEN: [name: string, text: string, why: RegExp][] = [
  ["empty", "", /is empty/],
  ["blank", "\uFEFF\r\n \n", /is empty/],
  ["no front matter", "# Project\n\nmain: main\n", /has no front matter/],
  ["cut off in a line", "---\nmain: main\nclean-sw", /isn't closed with ---/],
  ["cut off after a line", "---\r\nmain: main\r\n", /isn't closed with ---/],
  ["a lost closing line, with a rule further down", "---\nmain: main\n\n# Project\n\nSome words.\n\n---\n", /can't be parsed \(line 6\)/],
  ["no key", "---\n---\n", /without a key/],
  ["a quote that isn't closed", '---\nmain: "main\n---\n', /can't be parsed \(line 2\)/],
  ["a list that isn't closed", "---\nmain: main\nci: [a,\n---\n", /can't be parsed \(line 3\)/],
  ["a merge conflict", "---\nmain: main\n<<<<<<< ours\nrun: a\n=======\nrun: b\n>>>>>>> theirs\n---\n", /can't be parsed \(line 3\)/],
  ...["clean_sweep: off", "cleansweep: on", "clean-sweeps: off", "clean-swep: off", "claen-sweep: off", '"Clean_Sweep": off', "board:\n  clean_sweep: off"].map((l): [string, string, RegExp] => [`the key ${JSON.stringify(l)}`, `---\nmain: main\n${l}\n---\n`, /looks like a misspelt clean-sweep, so it counts as off/]),
  // A no-break space is no space to the reader of the key, so the line would be neither read nor named.
  ...["list:\n  - clean-sweep: off", "clean-sweep\u00A0: off", "\u00A0clean-sweep: off", "\u00A0\"clean-sweep\"\u00A0: off"].flatMap((l): [string, string, RegExp][] => [
    [`the line ${JSON.stringify(l).replaceAll("\u00A0", "<U+00A0>")}`, `---\nmain: main\n${l}\n---\n`, /has "clean-sweep", in a list or beside a space or quote that braid doesn't read, so it counts as off/],
    ...(l.startsWith("list") ? [] : [[`the line ${JSON.stringify(l).replaceAll("\u00A0", "<U+00A0>")} below the front matter`, `---\nmain: main\n---\n${l}\n`, /has "clean-sweep", in a list or beside/] as [string, string, RegExp]]),
  ]),
  ["a no-break space after the colon", "---\nmain: main\nclean-sweep:\u00A0off\n---\n", /has clean-sweep: off/],
  ["no-break spaces around the value", "---\nmain: main\nclean-sweep: \u00A0off\u00A0\n---\n", /has clean-sweep: off/],
  ["a misspelt key below the front matter", "---\nmain: main\n---\nclean_sweep: off\n", /looks like a misspelt/],
];
for (const [name, text, why] of BROKEN) {
  test(`no sweep starts on a BRAID.md in the checkout or on origin/main that is broken: ${name}`, async () => {
    const here = repo();
    writeFileSync(join(here, "BRAID.md"), text);
    const there = repo();
    originText(there, text);
    writeFileSync(join(there, "BRAID.md"), "---\nmain: main\nclean-sweep: on\n---\n");
    const b = board();
    await b.due(here, 0);
    await b.due(there, 0);
    assert.equal(b.roots.length, 0);
    assert.match(b.warned[0] ?? "", /no clean sweep: BRAID\.md (?:is|has) /);
    assert.match(b.warned[0] ?? "", why);
    assert.match(b.warned[1] ?? "", /no clean sweep: BRAID\.md on origin\/main (?:is|has) /);
    assert.match(b.warned[1] ?? "", why);
    assert.equal(S.readLastSweep(here), null);
  });
}

test("no BRAID.md in the checkout nor on origin/main starts no sweep; one of the two is enough", async () => {
  const none = repo();
  rmSync(join(none, "BRAID.md"));
  const there = repo();
  originText(there, "---\nmain: main\nclean-sweep: on\n---\n");
  const b = board();
  await b.due(none, 0);
  assert.equal(b.roots.length, 0);
  assert.match(b.warned[0] ?? "", /no clean sweep: there is no BRAID\.md, here or on origin\/main/);
  await b.due(there, 0);
  await b.due(repo(), 0);
  assert.equal(b.roots.length, 2);
});

test("the BRAID.md braid writes, this repository's own and common YAML are swept once they have clean-sweep: on, in LF and CRLF, with and without a byte order mark", async () => {
  const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const yaml = "---\n# a comment\nrun: |\n  any text\n  here\n'main': main # why\nci: [a, b] # both\ndocs:\n  - \"it's: quoted\"\n  - a long\n    one\ncleanup: later\n---\n\nClean sweep: prose about it.\n";
  const b = board();
  let n = 0;
  // A text's own `clean-sweep:` line goes first (the template holds a placeholder): a second one would be the value read.
  for (const text of [file("BRAID.md"), file(".agents/skills/braid/assets/braid-md.md"), yaml].map((t) => t.replace(/^clean-sweep:.*\n/m, "").replace("---\n", "---\nclean-sweep: on\n"))) {
    for (const t of [text, text.replaceAll("\n", "\r\n"), `\uFEFF${text}`, `\uFEFF${text.replaceAll("\n", "\r\n")}`]) {
      const root = repo();
      writeFileSync(join(root, "BRAID.md"), t);
      await b.due(root, 0);
      assert.equal(b.roots.length, ++n, b.warned.at(-1) ?? "");
    }
  }
});

test("the log line names what a sweep removed, a long list cut", async () => {
  const out = [
    "removed 0001/A: worktree C:\\w t\\proj\\0001-A and branch braid/0001/A-first (PR #5 merged)",
    "removed 0001/A: worker thread kid: checkout /w/t3-kid and branch t3/x (dropped); kept branch t3/x: not fully merged here (error)",
    "removed unrecorded T3 checkout /w/t3-a (pushed, merged, no running thread)",
    "removed /w/pm-old (its programme is finished, pushed, no thread holds it; the branch pm/ stays)",
    "removed 0001/A: research thread r: record only, kept checkout /w/x: it shares it (dropped)",
    "keep /w/y: why",
    "worktrees: 4 removed, 1 kept",
  ].join("\r\n");
  const names = S.sweepNames(out);
  assert.deepEqual(names, ["0001/A: worktree 0001-A and branch braid/0001/A-first", "0001/A: worker thread kid: checkout t3-kid and branch t3/x", "unrecorded T3 checkout t3-a", "pm-old"]);
  const logged: string[] = [];
  const f = fakeRun();
  const root = repo();
  const step = S.sweeper({ mcp: () => ({}), run: f.run, log: (l: string) => logged.push(l) });
  for (const [i, list] of [names, Array.from({ length: S.SWEEP_NAMES + 3 }, (_, k) => `n${k}`)].entries()) {
    await step(project(root), at(60 * i), () => undefined);
    f.end(i, { removed: list.length, kept: 1, names: list });
    await settle();
  }
  assert.equal(logged[0], `${basename(root)}: cleaned: removed 4, kept 1 (removed ${names.join("; ")})`);
  assert.match(logged[1] ?? "", /removed 13, kept 1 \(removed n0; .*; n9 and 3 more\)$/);
});

test("the log line says when T3's database decided without T3's command line (salty-lantern-h4ya)", async () => {
  const f = fakeRun();
  const logged: string[] = [];
  const root = repo();
  const step = S.sweeper({ mcp: () => ({}), run: f.run, log: (l: string) => logged.push(l) });
  for (const [i, byStore] of [true, false].entries()) {
    await step(project(root), at(60 * i), () => undefined);
    f.end(i, { removed: 1, kept: 0, names: ["x"], byStore });
    await settle();
  }
  assert.deepEqual(logged, [`${basename(root)}: cleaned: removed 1, kept 0 (removed x); T3 could not be read, T3's database alone decided`, `${basename(root)}: cleaned: removed 1, kept 0 (removed x)`]);
});

test("the counts of a clean run's output: worktrees, orphan folders and artifacts summed", () => {
  assert.deepEqual(S.sweepCounts("removed x\nworktrees: 4 removed, 6 kept\norphan folders: 1 removed, 2 kept\n"), { removed: 5, kept: 8 });
  assert.deepEqual(S.sweepCounts("worktrees: 1 removed, 1 kept\nartifacts: 3 removed (1.2 GB), 2 kept\n"), { removed: 4, kept: 3 });
  assert.deepEqual(S.sweepCounts("artifacts: nothing would be removed (x); without that, 3 (1 B) would be, 2 kept\n"), { removed: 0, kept: 0 });
  assert.deepEqual(S.sweepCounts("nothing to clean\n"), { removed: 0, kept: 0 });
  assert.deepEqual(S.sweepCounts("worktrees: 4 would be removed, 6 kept\n"), { removed: 0, kept: 0 }, "a dry run's count is not a sweep's");
});

// 0088/U: only the front matter turns the sweep on.
test("clean-sweep: on counts only as a top-level key of the front matter; an off anywhere still wins", async () => {
  const b = board();
  const not = [
    "---\nmain: main\n---\n\n```yaml\nclean-sweep: on\n```\n",
    "---\nmain: main\n---\n\nclean-sweep: on\n",
    "---\r\nmain: main\r\n---\r\nclean-sweep: on\r\n",
    "---\nmain: main\nboard:\n  clean-sweep: on\n---\n",
    "---\nmain: main\nrun: |\n  clean-sweep: on\n---\n",
    "---\nmain: main\n# clean-sweep: on\n---\n",
    "---\nmain: main\nclean-sweep: on\n---\n\nclean-sweep: off\n",
  ];
  for (const text of not) {
    const root = repo();
    writeFileSync(join(root, "BRAID.md"), text);
    await b.due(root, 0);
    assert.equal(b.roots.length, 0, JSON.stringify(text));
  }
  const on = ['\uFEFF---\r\nmain: main\r\n"clean-sweep": on\r\n---\r\n', "---\nmain: main\nClean-Sweep : 'on'\n---\n\nclean-sweep: on\n"];
  let n = 0;
  for (const text of on) {
    const root = repo();
    writeFileSync(join(root, "BRAID.md"), text);
    await b.due(root, 0);
    assert.equal(b.roots.length, ++n, JSON.stringify(text));
  }
});
