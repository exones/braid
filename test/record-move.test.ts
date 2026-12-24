// 0191/B: the record branch `braid-requests` became `braid-records`. A project moves with its first write, and what a braid from before the
// move still writes on the old branch is read at once and taken in by the next write. `asBefore` is that older braid: the same code with
// the old name and no knowledge of the new one.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL, fileURLToPath } from "node:url";
import { configureRepo } from "./support/git-setup.ts";
import { cleanCommand, git, load, repo, scratch, src, startCommand } from "./support/start-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const R: any = await load("../../dist/braids/requests.js");
const B: any = await load("../../dist/braids/gitbranch.js");
const G: any = await load("../../dist/braids/gitio.js");
const Life: any = await load("../../dist/braids/lifecycle.js");
const Holds: any = await load("../../dist/braids/holdrecord.js");
const Snoozes: any = await load("../../dist/braids/snoozes.js");
const Pauses: any = await load("../../dist/commands/pauses.js");
const Private: any = await load("../../dist/braids/private-text.js");
const { handoffCommand }: any = await load("../../dist/commands/handoff.js");
const { newBraid }: any = await load("../../dist/commands/edit.js");

const NEW = "braid-records";
const OLD = "braid-requests";
const LATE = /^commits made on braid-requests after the move to braid-records were taken in: another machine still writes braid-requests; update braid there$/;
const GONE = join(scratch, "gone.git");

/** Runs `fn` as a braid from before the move: it knows only `braid-requests`. */
async function asBefore<T>(fn: () => T | Promise<T>): Promise<T> {
  Object.assign(R.REQUESTS, { branch: OLD, old: undefined });
  try {
    return await fn();
  } finally {
    Object.assign(R.REQUESTS, { branch: NEW, old: OLD });
  }
}
/** The spec of a braid from before the move, for a write in the middle of another one. */
const BEFORE = { ...R.REQUESTS, branch: OLD, old: undefined };

let worlds = 0;
/** The start fixture's repository and bare origin (braid 0001 with strands), and `n` further clones. */
function world(n: number): { root: string; env: Record<string, string>; origin: string; clones: string[] } {
  const { root, env } = repo();
  const origin = git(root, "remote", "get-url", "origin");
  const base = join(scratch, `clones-${++worlds}`);
  const clones = Array.from({ length: n }, (_, i) => {
    const dir = join(base, `c${i}`);
    git(root, "clone", "-q", "-b", "main", origin, dir);
    configureRepo(dir, { user: [`c${i}`, `c${i}@example.com`] });
    return dir;
  });
  return { root, env, origin, clones };
}
const setOrigin = (root: string, url: string): void => void git(root, "remote", "set-url", "origin", url);
const tip = (dir: string, ref: string): string => spawnSync("git", ["rev-parse", "--verify", "-q", ref], { cwd: dir, encoding: "utf8" }).stdout.trim();

let minute = 0;
/** An event of its own: its time tells it from every other. */
const event = (): { kind: string; at: string; thread: null } => ({ kind: "planned", at: new Date(Date.UTC(2026, 11, 24, 0, ++minute)).toISOString(), thread: null });
/** The change that appends an event to an item's lifecycle file, as `recordEvent` makes it. */
const append = (id: string, e: object) => (view: any) => {
  const path = Life.lifecyclePath(id);
  const text = view.read(path);
  const events = text === null ? [] : Life.parseLifecycle(path, text).events;
  return { files: new Map([[path, Life.serialiseLifecycle({ id, events: [...events, e] })]]), message: `docs(record): ${id} planned` };
};
const writeOld = (root: string, id: string, e: object): any => B.writeBranch(root, BEFORE, append(id, e));
const write = (root: string, id: string): any => Life.recordEvent(root, id, event());
/** Every lifecycle event a checkout reads, as `<item> <time>`. */
const events = (root: string): string[] => [...Life.loadLifecycle(root).values()].flatMap((l: any) => l.events.map((e: any) => `${l.id} ${e.at}`)).sort();
const fetchRecord = (root: string): void => void B.fetchBranch(root, R.REQUESTS);

// Made-up names, so no hand-off here is refused for the name of the machine the test runs on.
before(() => Private.namesForTest(["robinvale", "MARLOW-PC7"]));
after(() => Private.namesForTest(undefined));

let texts = 0;
/** `braid handoff 0001 --file`, at `10:<minute>` on the test's day; returns what it prints. */
function handoff(root: string, text: string, minute: string): string {
  const file = join(scratch, `handoff-${++texts}.md`);
  writeFileSync(file, `${text}\n`);
  process.env["BRAID_NOW"] = `2026-12-24T10:${minute}:00.000Z`;
  try {
    return handoffCommand(root, ["0001", "--file", file, "--moment", "limit"], root, {});
  } finally {
    delete process.env["BRAID_NOW"];
  }
}
/** `braid handoff 0001`: it fetches, then prints the newest one. */
const printed = (root: string): string => handoffCommand(root, ["0001"]);
/** The path of the hand-off `handoff` writes at that minute. */
const handoffPath = (minute: string): string => `handoffs/0001/2026-12-24T10${minute}00Z-limit.md`;
/** The hand-offs on origin's new branch: their paths. */
const handoffsOnOrigin = (origin: string): string[] => git(origin, "ls-tree", "-r", "--name-only", NEW, "--", "handoffs").split("\n").filter((l) => l !== "");

/** Everything the record says: requests, lifecycles, holds, snoozes and the newest hand-off. */
const everything = (root: string): string => {
  const holds = Holds.loadPublicHolds(root);
  const snoozes = Snoozes.loadSnoozes(root);
  return JSON.stringify({ record: R.loadRecord(root), life: [...Life.loadLifecycle(root)].sort(), holds: [...holds.holds], note: holds.note, snoozes: [...snoozes.files], handoff: printed(root) });
};

test("a project with braid-requests moves with its first write: every kind of file reads the same before and after, and the old branch stays", async () => {
  const { root, origin } = world(0);
  const before = await asBefore(async () => {
    const { code } = R.openRequest(root, { id: "0001", kind: "question", text: "Which first?", at: "2026-12-23T10:00:00.000Z", thread: null });
    R.openRequest(root, { id: "0001/B", kind: "decision", text: "Go on?", at: "2026-12-23T10:01:00.000Z", thread: null });
    R.closeRequest(root, "0001/B", "coordinator", { state: "answered", who: "user", text: "Yes", at: "2026-12-23T10:02:00.000Z" });
    write(root, "0001/B");
    await Pauses.holdCommand(root, ["1", "wait for the restart", "--thread", "c0001111-aaaa-4bbb-8ccc-333333333333"], { t3: src().t3, now: new Date("2026-12-23T10:03:00.000Z") });
    Snoozes.writeSnooze(root, code, "2026-12-30T10:00:00.000Z", "2026-12-23T10:04:00.000Z", "cli");
    handoff(root, "State: before the move.", "00");
    return everything(root);
  });
  for (const part of ["Which first?", "Yes", "planned", "wait for the restart", "2026-12-30T10:00:00.000Z", "State: before the move."]) {
    assert.ok(before.includes(part), `the record holds no ${part}: the test would compare too little`);
  }
  const old = tip(origin, OLD);
  assert.equal(everything(root), before, "before the first write the old branch is read");
  assert.equal(tip(origin, NEW), "", "a read moves nothing");
  // A write that changes nothing in what is compared.
  const moved = B.writeBranch(root, R.REQUESTS, () => ({ files: new Map([["requests/note.txt", "x\n"]]), message: "the first write" }));
  assert.deepEqual([moved.pushed, moved.warning], [true, null], "the move itself warns of nothing");
  assert.equal(tip(origin, `${NEW}^`), old, "the first write stands on the old branch's tip");
  const after = JSON.parse(everything(root));
  after.record.problems = [];
  assert.equal(JSON.stringify(after), before);
  assert.deepEqual([tip(origin, OLD), tip(root, OLD)], [old, old], "the old branch is where it was, on origin and here");
});

/** Several `braid` processes at once in one clone, each recording one event; `off`: without taking in the old branch. */
async function together(root: string, runs: readonly (readonly [id: string, e: { at: string }])[], off: boolean): Promise<void> {
  const script = join(scratch, "record.mjs");
  const url = (path: string): string => JSON.stringify(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
  writeFileSync(script, `import { REQUESTS } from ${url("../dist/braids/requests.js")};\nimport { recordEvent } from ${url("../dist/braids/lifecycle.js")};\nconst [root, id, at, off] = process.argv.slice(2);\nif (off === "off") REQUESTS.old = undefined;\nrecordEvent(root, id, { kind: "planned", at, thread: null });\n`);
  const codes = await Promise.all(runs.map(([id, e]) => new Promise<number | null>((done) => spawn(process.execPath, [script, root, id, e.at, off ? "off" : "on"], { stdio: ["ignore", "ignore", "inherit"] }).on("close", done))));
  assert.deepEqual(codes, runs.map(() => 0));
}

/** Two updated clones and one from before the move write around the move; the events either updated clone doesn't read afterwards. */
async function around(off: boolean): Promise<{ missing: string[]; written: number; origin: string; ownOld: string }> {
  const { origin, clones } = world(3);
  const [board, cli, old] = clones as [string, string, string];
  const written: string[] = [];
  const made = (id: string): { kind: string; at: string; thread: null } => {
    const e = event();
    written.push(`${id} ${e.at}`);
    return e;
  };
  const boardWrites = (id: string, during?: () => void): Promise<any> => {
    const e = made(id);
    let first = true;
    return B.lockedBranchAsync(board, R.REQUESTS, () =>
      B.writeBranchUnlockedAsync(board, R.REQUESTS, (view: any) => {
        if (first) {
          first = false;
          during?.();
        }
        return append(id, e)(view);
      }),
    );
  };
  // Before: the old branch has a commit of the old clone, and the board's machine one it couldn't push.
  writeOld(old, "0001", made("0001"));
  B.fetchBranch(board, BEFORE);
  setOrigin(board, GONE);
  writeOld(board, "0001", made("0001"));
  const ownOld = tip(board, OLD);
  setOrigin(board, origin);
  if (off) {
    R.REQUESTS.old = undefined;
  }
  try {
    // During: between the board's fetch and its push the old clone writes, and the other updated clone creates the branch.
    await boardWrites("0001", () => {
      writeOld(old, "0001", made("0001"));
      Life.recordEvent(cli, "0002", made("0002"));
      writeOld(old, "0003", made("0003"));
    });
    // After: several processes at once, and the old clone in one of the same files.
    writeOld(old, "0001", made("0001"));
    await Promise.all([together(cli, ["0001", "0002", "0004"].map((id) => [id, made(id)] as const), off), boardWrites("0004")]);
    // Offline: a merge that takes in the old branch exists only in this clone, while origin gets both kinds of commits.
    writeOld(old, "0002", made("0002"));
    B.fetchBranch(cli, R.REQUESTS);
    setOrigin(cli, GONE);
    Life.recordEvent(cli, "0001", made("0001"));
    Life.recordEvent(cli, "0005", made("0005"));
    writeOld(old, "0001", made("0001"));
    await boardWrites("0001");
    setOrigin(cli, origin);
    Life.recordEvent(cli, "0002", made("0002"));
    // The old clone writes offline too, and pushes it later.
    setOrigin(old, GONE);
    writeOld(old, "0005", made("0005"));
    setOrigin(old, origin);
    writeOld(old, "0001", made("0001"));
    await boardWrites("0006");
    Life.recordEvent(cli, "0006", made("0006"));
    const missing = [board, cli].flatMap((root) => {
      fetchRecord(root);
      const seen = events(root);
      assert.equal(new Set(seen).size, seen.length, "an event is there twice");
      return written.filter((e) => !seen.includes(e));
    });
    return { missing, written: written.length, origin, ownOld };
  } finally {
    R.REQUESTS.old = OLD;
  }
}

test("nothing is lost when an older braid writes the old branch before, during and after the move, offline too", async () => {
  const { missing, written, origin, ownOld } = await around(false);
  assert.ok(written > 15, `only ${written} events were written`);
  assert.deepEqual(missing, []);
  assert.equal(git(origin, "rev-list", OLD, `^${NEW}`), "", "the old branch is an ancestor of the new one");
  assert.equal(git(origin, "rev-list", "--max-count=1", ownOld, `^${NEW}`), "", "so is the commit that was never pushed to the old branch");
  assert.doesNotMatch(git(origin, "log", "--format=%an", OLD), /c0|c1/, "an updated clone wrote the old branch");
});

test("the same writes without taking in the old branch lose events: the check above can fail", async () => {
  const { missing } = await around(true);
  assert.ok(missing.length > 0);
});

test("a late commit on the old branch is read after a fetch, taken in by the next write with one warning, and the record is read again when only the old branch moved", () => {
  const { origin, clones } = world(2);
  const [updated, old] = clones as [string, string];
  writeOld(old, "0001", event());
  assert.equal(write(updated, "0001").warning, null);
  const late = event();
  writeOld(old, "0001", late);
  const before = events(updated); // kept by this process, by the tips it was read at
  const own = [tip(updated, NEW), tip(updated, `origin/${NEW}`)];
  fetchRecord(updated);
  assert.deepEqual([tip(updated, NEW), tip(updated, `origin/${NEW}`)], own);
  assert.deepEqual(events(updated).filter((e) => !before.includes(e)), [`0001 ${late.at}`]);
  const read = events(updated);
  const second = event();
  const taking = Life.recordEvent(updated, "0002", second);
  assert.equal(taking.pushed, true);
  assert.match(taking.warning, LATE);
  assert.deepEqual(events(updated), [...read, `0002 ${second.at}`].sort());
  assert.equal(tip(origin, `${NEW}~1^2`), tip(origin, OLD), "a merge with the old tip as second parent");
  assert.equal(write(updated, "0002").warning, null, "said once");
});

test("what an offline merge took in is kept when it is redone on a new tip after the old branch is gone everywhere", () => {
  const { origin, clones } = world(3);
  const [a, b, old] = clones as [string, string, string];
  writeOld(old, "0001", event());
  write(a, "0001");
  const late = event();
  writeOld(old, "0001", late);
  fetchRecord(b);
  setOrigin(b, GONE);
  assert.match(write(b, "0001").warning, /^can't reach origin .*; commits made on braid-requests after the move/);
  git(origin, "update-ref", "-d", `refs/heads/${OLD}`);
  git(b, "update-ref", "-d", `refs/remotes/origin/${OLD}`);
  write(a, "0001"); // origin's new branch moves on; `a` never saw the late commit
  setOrigin(b, origin);
  assert.equal(write(b, "0002").warning, null);
  fetchRecord(a);
  assert.ok(events(a).includes(`0001 ${late.at}`));
  assert.equal(events(a).length, 6);
  assert.equal(tip(origin, OLD), "", "braid didn't bring the old branch back");
});

/** The change that appends an event to braid 0001's hold file. */
const appendHold = (e: object) => (view: any) => {
  const path = Holds.holdPath("0001");
  const text = view.read(path);
  const events = text === null ? [] : Holds.parseHoldFile(path, text).events;
  return { files: new Map([[path, Holds.serialiseHoldFile({ braid: "0001", events: [...events, e] })]]), message: "docs(record): 0001 hold" };
};
const held = (words: string) => {
  const { at } = event();
  return { at, hold: { words, by: "coordinator", thread: "t-1", at } };
};
const FILES = {
  lifecycle: { path: Life.lifecyclePath("0001"), add: (e: object) => append("0001", e), first: event, offline: event, late: event },
  hold: { path: Holds.holdPath("0001"), add: appendHold, first: () => held("freeze"), offline: () => held("freeze longer"), late: () => ({ at: event().at, hold: null }) },
};

// The review of #757: the commit both sides share can be the old branch's, which only a later local merge brought in. A replayed commit made
// before that merge doesn't have its events, so "the remote's file is the shared one's" doesn't mean the replayed file holds them.
for (const [kind, file] of Object.entries(FILES)) {
  for (const more of [false, true]) {
    test(`an offline write made before a late commit to the same ${kind} file keeps it, once another clone took it in${more ? ", with one more late commit" : ""}`, () => {
      const { origin, clones } = world(3);
      const [a, b, old] = clones as [string, string, string];
      const times: string[] = [];
      const put = (root: string, spec: object, e: { at: string }): void => {
        times.push(e.at);
        B.writeBranch(root, spec, file.add(e));
      };
      const read = (root: string): string[] => JSON.parse(git(root, "cat-file", "blob", B.currentFiles(root, R.REQUESTS).get(file.path))).events.map((e: any) => e.at);
      put(old, BEFORE, file.first());
      write(a, "0009"); // the move
      setOrigin(a, GONE);
      put(a, R.REQUESTS, file.offline());
      put(old, BEFORE, file.late());
      setOrigin(a, origin);
      fetchRecord(a);
      setOrigin(a, GONE);
      write(a, "0002"); // merges the late commit, only here
      write(b, "0003"); // takes it in on origin
      assert.equal(git(origin, "rev-parse", `${NEW}:${file.path}`), git(origin, "rev-parse", `${OLD}:${file.path}`), "origin has the old branch's file as it is");
      if (more) {
        put(old, BEFORE, file.late());
      }
      setOrigin(a, origin);
      fetchRecord(a);
      assert.equal(git(a, "merge-base", "--all", NEW, `origin/${NEW}`).split(/\s+/).length, 2, "two commits shared: the old branch's and the new one's");
      assert.deepEqual(read(a), times, "read before the write");
      write(a, "0004");
      fetchRecord(b);
      for (const root of [a, b]) {
        assert.deepEqual(read(root), times);
        assert.equal(Holds.loadPublicHolds(root).holds.has("0001"), false, "a lost release holds the braid");
      }
    });
  }
}

test("a hold an older braid writes after the move stops braid start after a fetch, before any write has taken it in", async () => {
  const { root, env, clones } = world(1);
  const [old] = clones as [string];
  await asBefore(() => write(old, "0002"));
  write(root, "0002");
  await asBefore(() => Pauses.holdCommand(old, ["1", "freeze for the restart", "--thread", "c0001111-aaaa-4bbb-8ccc-333333333333"], { t3: src().t3, now: new Date("2026-12-24T10:00:00.000Z") }));
  const own = tip(root, NEW);
  fetchRecord(root);
  await assert.rejects(startCommand(root, ["0001/B"], src(), env), /0001 is held \(freeze for the restart\); nothing was started/);
  assert.equal(tip(root, NEW), own, "no write took it in");
});

/** A moved project that went back to the old name as docs/getting-started.md says, then got two more events from the earlier braid. */
async function wentBack(): Promise<{ origin: string; a: string; all: string[] }> {
  const { origin, clones } = world(2);
  const [a, c] = clones as [string, string];
  writeOld(c, "0001", event());
  write(a, "0001");
  write(a, "0002");
  // The command in docs/getting-started.md; refused while a late commit isn't taken in.
  const back = (): number | null => {
    git(a, "fetch", "-q", "origin");
    return spawnSync("git", ["push", "-q", "origin", `origin/${NEW}:refs/heads/${OLD}`], { cwd: a }).status;
  };
  writeOld(c, "0003", event());
  assert.notEqual(back(), 0, "the push went over a late commit");
  assert.match(write(a, "0003").warning, LATE);
  assert.equal(back(), 0);
  const all = events(a);
  assert.equal(all.length, 5);
  await asBefore(() => {
    fetchRecord(c);
    assert.deepEqual(events(c), all, "the older braid reads all of it");
    write(c, "0001");
    write(c, "0004");
  });
  return { origin, a, all };
}

test("going back is one push: the older braid reads everything, and after a fetch the move forward again loses nothing and warns of nothing", async () => {
  const { origin, a } = await wentBack();
  // A write pushes before it fetches (0097/N), so what the earlier braid wrote has to be fetched first.
  fetchRecord(a);
  assert.equal(write(a, "0001").warning, null, "forward again is the same move");
  assert.equal(events(a).length, 8);
  assert.equal(git(origin, "rev-list", OLD, `^${NEW}`), "");
});

test("forward again without a fetch loses nothing: the earlier braid's writes come in with the next fetch, and the write that takes them in warns", async () => {
  const { origin, a, all } = await wentBack();
  assert.equal(write(a, "0001").warning, null);
  assert.equal(events(a).length, all.length + 1, "nothing was fetched, so the earlier braid's two events are unseen");
  fetchRecord(a);
  assert.equal(events(a).length, 8);
  // By now the new branch has a commit of its own, so this is a merge of late commits and no longer the move.
  assert.match(write(a, "0002").warning, LATE);
  assert.equal(events(a).length, 9);
  assert.equal(git(origin, "rev-list", OLD, `^${NEW}`), "");
});

test("braid never writes or deletes the old branch, also one a worktree has checked out, and a new project never gets it", async () => {
  const { root, env, origin, clones } = world(1);
  const [fresh] = clones as [string];
  const calls: string[] = [];
  G.spyOnGit((args: string[]) => calls.push(args.join(" ")));
  try {
    write(fresh, "0001");
    assert.equal(git(origin, "for-each-ref", "--format=%(refname:short)", `refs/heads/${OLD}`, `refs/heads/${NEW}`), NEW);
    git(origin, "update-ref", "-d", `refs/heads/${NEW}`);
    writeOld(root, "0001", event());
    calls.length = 0;
    const beside = join(scratch, "old-worktree");
    git(root, "worktree", "add", "-q", beside, OLD);
    const old = tip(origin, OLD);
    write(root, "0001");
    setOrigin(root, GONE);
    write(root, "0001");
    setOrigin(root, origin);
    write(root, "0002");
    assert.equal(git(beside, "status", "--porcelain"), "");
    await cleanCommand(root, ["--yes"], src(), env);
    assert.deepEqual([tip(origin, OLD), tip(root, OLD), tip(root, `origin/${OLD}`)], [old, old, old]);
  } finally {
    G.spyOnGit(undefined);
  }
  assert.ok(calls.some((c) => c.startsWith("push ")) && calls.some((c) => c.startsWith("update-ref ")), "no write was seen");
  assert.deepEqual(calls.filter((c) => c.includes(OLD) && /^(push|update-ref|branch) /.test(c)), []);
});

/** A project that moved, then got a hand-off from a braid from before the move: the old branch and its updated clone. */
async function lateHandoff(): Promise<{ origin: string; updated: string }> {
  const { origin, clones } = world(2);
  const [updated, old] = clones as [string, string];
  await asBefore(() => handoff(old, "State: before the move.", "01"));
  write(updated, "0001");
  await asBefore(() => handoff(old, "State: written late.", "02"));
  return { origin, updated };
}

test("a hand-off written on the old branch after the move is printed after the fetch, and the next write takes it in", async () => {
  const { origin, updated } = await lateHandoff();
  const own = tip(updated, NEW);
  const late = new RegExp(`^Read from: ${NEW} {2}${handoffPath("02")}\n[^]*State: written late\\.\n$`);
  assert.match(printed(updated), late);
  assert.equal(tip(updated, NEW), own, "a read wrote");
  assert.match(handoff(updated, "State: the next one.", "03"), /\nwarning: commits made on braid-requests after the move to braid-records were taken in/);
  assert.match(printed(updated), new RegExp(`- Previous hand-off: ${handoffPath("02").split("/").at(-1)}\n[^]*State: the next one\\.`));
  assert.deepEqual(handoffsOnOrigin(origin), ["01", "02", "03"].map(handoffPath));
  assert.match(git(origin, "show", `${NEW}:${handoffPath("02")}`), /State: written late\./);
  assert.equal(git(origin, "rev-list", OLD, `^${NEW}`), "");
});

test("the same late hand-off without taking in the old branch is lost: the check above can fail", async () => {
  const { origin, updated } = await lateHandoff();
  R.REQUESTS.old = undefined;
  try {
    assert.doesNotMatch(printed(updated), /written late/);
    write(updated, "0001");
    assert.deepEqual(handoffsOnOrigin(origin), [handoffPath("01")]);
  } finally {
    R.REQUESTS.old = OLD;
  }
});

test("one hand-off name written on both branches keeps both texts, read and then taken in by the asynchronous writer", async () => {
  const { origin, clones } = world(2);
  const [updated, old] = clones as [string, string];
  writeOld(old, "0001", event());
  write(updated, "0001");
  setOrigin(updated, GONE);
  handoff(updated, "State: from the new branch.", "05");
  await asBefore(() => handoff(old, "State: from the old branch.", "05"));
  setOrigin(updated, origin);
  const both = (text: string): void => {
    assert.match(text, /State: from the new branch\./);
    assert.match(text, /State: from the old branch\./);
  };
  both(printed(updated));
  const path = handoffPath("05");
  let seen: (string | null)[] = [];
  const written = await B.lockedBranchAsync(updated, R.REQUESTS, () =>
    B.writeBranchUnlockedAsync(updated, R.REQUESTS, (view: any) => {
      // Hand-offs aren't loaded before the change: it reads them when it asks.
      seen = [view.read(path), ...view.readMany([path])];
      return append("0001", event())(view);
    }),
  );
  assert.equal(written.pushed, true);
  assert.match(written.warning, LATE);
  assert.equal(seen.length, 2);
  seen.forEach((text) => both(text ?? ""));
  assert.deepEqual(handoffsOnOrigin(origin), [path]);
  both(git(origin, "show", `${NEW}:${path}`));
});

test("a hand-off an offline merge took in is kept when the write is redone on a new tip", async () => {
  const { origin, clones } = world(3);
  const [a, b, old] = clones as [string, string, string];
  writeOld(old, "0001", event());
  write(a, "0001");
  await asBefore(() => handoff(old, "State: written late.", "02"));
  fetchRecord(b);
  setOrigin(b, GONE);
  write(b, "0001");
  git(origin, "update-ref", "-d", `refs/heads/${OLD}`);
  git(b, "update-ref", "-d", `refs/remotes/origin/${OLD}`);
  write(a, "0001"); // origin's new branch moves on; `a` never saw the late hand-off
  assert.deepEqual(handoffsOnOrigin(origin), []);
  setOrigin(b, origin);
  write(b, "0002");
  assert.deepEqual(handoffsOnOrigin(origin), [handoffPath("02")]);
  assert.match(printed(a), /State: written late\./);
});

// 0097/R: the move under 0097/N's writer. A write pushes first and fetches when refused; a clone that doesn't know `braid-records` on
// `origin` yet fetches before its write, even when another clone has moved the record already (decided by the PM, rainy-lion-aztx).

/**
 * The same change in two clones, `a`'s made between `b`'s read and `b`'s push, under one identity in one second: without a line of its
 * own in each, the two commits would be one, and `b` would take `a`'s push for its own.
 */
async function atOnce(a: string, b: string, change: (view: any) => any): Promise<{ first: any; second: any }> {
  const date = "2026-12-24T09:00:00Z";
  const same = { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com", GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date };
  Object.assign(process.env, same);
  try {
    let first: any;
    const second = await B.lockedBranchAsync(b, R.REQUESTS, () =>
      B.writeBranchUnlockedAsync(b, R.REQUESTS, (view: any) => {
        first ??= B.writeBranch(a, R.REQUESTS, change);
        return change(view);
      }),
    );
    return { first, second };
  } finally {
    for (const key of Object.keys(same)) {
      delete process.env[key];
    }
  }
}

const SAME_SECOND: [name: string, ready: (a: string, b: string, old: string) => void][] = [
  [
    "after the move, with nothing left on the old branch",
    (a, b) => {
      write(a, "0009");
      fetchRecord(b);
    },
  ],
  [
    "after the move, with commits left on the old branch",
    (a, b, old) => {
      write(a, "0009");
      writeOld(old, "0003", event());
      fetchRecord(a);
      fetchRecord(b);
    },
  ],
  ["when both make their first write, the one that moves the record", () => undefined],
];
for (const [name, ready] of SAME_SECOND) {
  test(`two clones make the same change in the same second ${name}: both writes are there`, async () => {
    const { origin, clones } = world(3);
    const [a, b, old] = clones as [string, string, string];
    writeOld(old, "0002", event());
    ready(a, b, old);
    const e = event();
    const { first, second } = await atOnce(a, b, append("0001", e));
    assert.deepEqual([first.pushed, second.pushed], [true, true]);
    assert.notEqual(first.commit, second.commit);
    fetchRecord(a);
    assert.equal(events(a).filter((x) => x === `0001 ${e.at}`).length, 2, "one of the two writes is gone");
    assert.equal(git(origin, "rev-list", OLD, `^${NEW}`), "");
  });
}

test("an older braid reserves a number after the move, and braid new in an updated clone gets the next one", async () => {
  const { origin, clones } = world(2);
  const [updated, old] = clones as [string, string];
  write(updated, "0001"); // the move
  const number = (said: { stdout: string }): number => Number(/^Created (\d{4}) /.exec(said.stdout)?.[1]);
  const older = number(await asBefore(() => newBraid(old, ["Planned by the older braid"])));
  assert.match(git(origin, "ls-tree", "-r", "--name-only", OLD, "--", "lifecycle"), new RegExp(`lifecycle/${String(older).padStart(4, "0")}\\.json`), "the older braid reserved nothing: the test would compare too little");
  // `updated` hasn't seen that commit: the fetch `braid new` makes itself brings it.
  const said = newBraid(updated, ["Planned by the updated one"]);
  assert.equal(number(said), older + 1);
  // Its write took the older braid's commit in, and it says so.
  assert.match(said.stderr, /^warning: commits made on braid-requests after the move to braid-records were taken in: [^\n]*\n$/);
});

test("braid new stops, with nothing created, while only the old branch's tracking ref can't be updated", async () => {
  const { origin, clones } = world(2);
  const [updated, old] = clones as [string, string];
  write(updated, "0001"); // the move
  await asBefore(() => newBraid(old, ["Planned by the older braid"]));
  // What another Git process holding the ref leaves: the push to braid-records would still go through, past the number above.
  const lock = join(updated, ".git", "refs", "remotes", "origin", `${OLD}.lock`);
  writeFileSync(lock, "");
  const before = tip(origin, NEW);
  const folders = readdirSync(join(updated, "braids"));
  assert.throws(() => newBraid(updated, ["Planned by the updated one"]), /the requests record can't be brought up to date: git fetch failed 5 times, though origin answers: .*braid-requests/);
  assert.equal(tip(origin, NEW), before);
  assert.deepEqual(readdirSync(join(updated, "braids")), folders);
  rmSync(lock);
  assert.match(newBraid(updated, ["Planned by the updated one"]).stdout, /^Created \d{4} /);
});

for (const [which, oldAt, newAt] of [
  ["the old branch's", "2026-12-24T11:00:00.000Z", "2026-12-24T10:00:00.000Z"],
  ["the new branch's", "2026-12-24T10:00:00.000Z", "2026-12-24T11:00:00.000Z"],
] as const) {
  test(`a late answer to a request answered again meanwhile keeps both, and ${which}, the later one, counts`, async () => {
    const { clones } = world(2);
    const [updated, old] = clones as [string, string];
    await asBefore(() => R.openRequest(old, { id: "0001", kind: "question", text: "Which first?", at: "2026-12-24T09:00:00.000Z", thread: null }));
    write(updated, "0009"); // the move
    await asBefore(() => R.closeRequest(old, "0001", "coordinator", { state: "answered", who: "user", text: "old branch", at: oldAt }));
    R.closeRequest(updated, "0001", "coordinator", { state: "answered", who: "user", text: "new branch", at: newAt });
    fetchRecord(updated);
    assert.match(write(updated, "0009").warning, LATE);
    // Answered, so no longer among the open requests `loadRequests` gives.
    const [request] = R.loadRecord(updated).requests;
    const answers = request.events.filter((e: any) => e.event === "answered");
    assert.deepEqual(answers.map((e: any) => e.at), [oldAt, newAt].sort());
    assert.equal(R.closing(request).text, oldAt > newAt ? "old branch" : "new branch");
  });
}

/** The connections to origin `fn` makes. */
function connections(fn: () => unknown): string[] {
  const seen: string[] = [];
  G.spyOnGit((args: string[]) => {
    if (["fetch", "ls-remote", "push"].includes(args[0] ?? "")) {
      seen.push(args[0] as string);
    }
  });
  try {
    fn();
  } finally {
    G.spyOnGit(undefined);
  }
  return seen;
}

test("a later write talks to origin once, and a refused one loses nothing: the late commit comes in with the next fetch", () => {
  const { clones } = world(3);
  const [a, b, old] = clones as [string, string, string];
  writeOld(old, "0001", event());
  write(a, "0001"); // the move
  fetchRecord(b);
  const late = event();
  writeOld(old, "0001", late);
  let said: any;
  assert.deepEqual(connections(() => (said = write(a, "0002"))), ["push"]);
  assert.equal(said.warning, null, "nothing was fetched, so the late commit is unseen");
  const e = event();
  assert.deepEqual(connections(() => (said = Life.recordEvent(b, "0003", e))), ["push", "fetch", "push"]);
  assert.match(said.warning, LATE);
  fetchRecord(a);
  const seen = events(a);
  assert.equal(seen.length, 5);
  assert.ok(seen.includes(`0001 ${late.at}`) && seen.includes(`0003 ${e.at}`));
});
