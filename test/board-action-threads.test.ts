// 0097/E: the board's actions that write run in a thread of their own. Each one of 0097/D's lock waiters finishes while an
// asynchronous write of the board's own process holds the record's and the plan's lock, and the event loop keeps running; and no
// action leaves a synchronous `git` or `gh` call on the board's thread.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { delimiter, dirname, join } from "node:path";
import { mock, test } from "node:test";
import { Worker } from "node:worker_threads";
import { git, load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Board: any = await load("../../dist/commands/board.js");
const Holds: any = await load("../../dist/braids/holds.js");
const Branch: any = await load("../../dist/braids/gitbranch.js");
const Queue: any = await load("../../dist/braids/planqueue.js");
const Rec: any = await load("../../dist/braids/requests.js");
const Gitio: any = await load("../../dist/braids/gitio.js");
const Feed: any = await load("../../dist/board/feed.js");
const Records: any = await load("../../dist/braids/holdrecord.js");
const Tmp: any = await load("../../dist/braids/tmp.js");

// The action's thread runs `gh`: a stand-in of this file's own, never the machine's. It answers at once, as `gh` does in a
// project without GitHub; with `FAKE_GH_DOWN` set, as GitHub does when it is down, so a Hold ends with a note.
const bin = mkdtempSync(join(scratch, "gh-"));
const [NO_GITHUB, DOWN] = ["no git remotes found", "HTTP 502: Bad Gateway"];
if (process.platform === "win32") {
  // Only an .exe is found without a shell: `node` under the name `gh`, answering before it looks for its script.
  copyFileSync(process.execPath, join(bin, "gh.exe"));
  const fake = join(bin, "gh.cjs");
  writeFileSync(fake, `if (require("node:path").basename(process.execPath).toLowerCase() === "gh.exe") {\n  require("node:fs").writeSync(2, process.env.FAKE_GH_DOWN ? "${DOWN}" : "${NO_GITHUB}");\n  process.exit(1);\n}\n`);
  process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --require "${fake.replaceAll("\\", "/")}"`;
} else {
  writeFileSync(join(bin, "gh"), `#!/bin/sh\nif [ -n "$FAKE_GH_DOWN" ]; then echo "${DOWN}" >&2; else echo "${NO_GITHUB}" >&2; fi\nexit 1\n`);
  chmodSync(join(bin, "gh"), 0o755);
}
process.env.PATH = `${bin}${delimiter}${process.env.PATH ?? ""}`;

const PM = "9b3a8157-f696-4f45-8e45-f35a4a90cf9b";
const AT = "2026-12-20T10:00:00.000Z";
const put = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const BRAIDS: Record<string, string> = { "0010": "In Progress", "0011": "In Progress", "0012": "Planned", "0013": "Planned", "0015": "Planned", "0016": "In Progress" };
const OPEN = Object.keys(BRAIDS);
const ok = (stdout: unknown) => ({ status: 0, stdout: JSON.stringify(stdout), stderr: "" });

/** The fixture world with these braids and their programme on pm/demo, 0012 and 0013 in its line, served as the board serves a project. */
async function demo() {
  const w = world();
  for (const [n, status] of Object.entries(BRAIDS)) {
    put(w.root, `braids/${n}-b/brief.md`, `---\nid: '${n}'\ntitle: "T ${n}"\nstatus: ${status}\nlabels: []\ndependencies: []\n---\n\n## Goal\n\nx\n`);
  }
  git(w.root, "add", "-A");
  git(w.root, "commit", "-q", "-m", "more braids");
  git(w.root, "push", "-q", "origin", "HEAD:main");
  const pm = join(dirname(w.root), "pm-demo");
  git(w.root, "worktree", "add", "-q", "-b", "pm/demo", pm, "origin/main");
  put(pm, "pm/demo.md", ["---", "programme: demo", "title: Demo", "goal: G", `thread: ${PM}`, "limit: 2", "state: running", "rows:", ...OPEN.map((n, i) => `  - P${i + 1} | ${n} | T ${n} | ${BRAIDS[n] === "Planned" ? "planned" : "running"}`), "queue:", "  - 0012", "  - 0013", "---", "", "# Demo", ""].join("\n"));
  git(pm, "add", "-A");
  git(pm, "commit", "-q", "-m", "docs(pm): demo plan");
  git(pm, "push", "-q", "-u", "origin", "pm/demo");
  const t3 = async (_root: string, args: readonly string[]) => ok(args[1] === "list" ? [] : args[1] === "start" ? { threadId: "new-thread" } : {});
  const gh = async (root: string, args: readonly string[]) => w.opts.gh(root, args);
  const src = Board.repoSources(w.root, gh, t3);
  const read = async () => {
    const good = await Feed.readSnapshot(src, true);
    assert.equal(good.ok, true, String(good.error));
    return good;
  };
  const lists = new Set(["queue", "unqueue", "requeue", "order", "backlog", "undrop", "hold", "go", "merge", "start"]);
  let good: any;
  let clicks = 0;
  const stop = async (): Promise<void> => src.outgoing.stop();
  /** The action as the page asks for it. A click of the outgoing list (0204/C) is saved first: this ends when it is out, or fails with what refused it. */
  const run = async (name: string, body: object, asRead?: any): Promise<unknown> => {
    if (!lists.has(name)) {
      return src.action(name)(body, async () => (await read()).board);
    }
    good = asRead ?? (await read());
    if (clicks === 0) {
      src.outgoing.start({ changed: () => {}, refresh: () => {}, good: () => good });
    }
    clicks += 1;
    const id = `c-${String(clicks).padStart(12, "0")}`;
    const out = await src.action(name)({ ...body, click: id });
    const until = Date.now() + 60_000;
    for (;;) {
      const row = src.outgoing.rows(good).find((r: any) => r.id === id);
      // A Start or a Merge stays on the list until the board's read shows it happened: asked is as far as it goes here.
      // A `noted` one is out too: it only stays until somebody reads what its action said.
      if (row === undefined || row.state === "noted" || row.ask?.sent === true) {
        good = await read();
        return out;
      }
      if (row.state === "refused") {
        throw Object.assign(new Error(row.error), { name: "UsageError" });
      }
      if (Date.now() > until) {
        throw new Error(`the ${name} click is still ${row.state} after 60 s: ${row.error}`);
      }
      await new Promise((next) => setTimeout(next, 20));
    }
  };
  return { w, src, read, run, stop };
}
type Demo = Awaited<ReturnType<typeof demo>>;
const HOLD = { words: "pause", who: "user", waitsFor: null, thread: "", at: new Date(AT) };

/** `run` while the board's own process holds both locks asynchronously for 2 s; a waiter that blocks the loop never lets them go. */
async function underLocks(d: Demo, run: () => Promise<unknown>): Promise<unknown> {
  let release = (): void => {};
  const gate = new Promise<void>((done) => (release = done));
  let holding = 0;
  const holders = [Rec.REQUESTS, Queue.planBranch("demo")].map((spec) => Branch.lockedBranchAsync(d.w.root, spec, () => ((holding += 1), gate)));
  assert.equal(holding, 2, "the board holds both locks");
  let ticks = 0;
  const ticking = setInterval(() => (ticks += 1), 50);
  const timer = setTimeout(release, 2_000);
  try {
    const out = await run();
    assert.ok(ticks >= 10, `the event loop kept running (${ticks} ticks)`);
    return out;
  } finally {
    clearInterval(ticking);
    clearTimeout(timer);
    release();
    await Promise.all(holders);
  }
}

const cases: { name: string; action: string; body: object; before?: (d: Demo) => unknown }[] = [
  { name: "Hold of a braid", action: "hold", body: { braid: "0011", words: "pause" } },
  { name: "Hold of a programme", action: "hold", body: { programme: "demo", words: "pause" } },
  { name: "Hold all", action: "hold", body: { all: true, words: "pause" } },
  { name: "Go of a braid", action: "go", body: { braid: "0016" }, before: (d) => Holds.holdBraid(d.w.root, "0016", HOLD) },
  { name: "Only one braid", action: "go", body: { braid: "0011", only: true }, before: (d) => d.run("hold", { programme: "demo", words: "pause" }) },
  { name: "Go all", action: "go", body: { all: true }, before: (d) => Holds.holdAll(d.w.root, OPEN, HOLD) },
  { name: "Queue", action: "queue", body: { id: "0015" } },
  { name: "Unqueue", action: "unqueue", body: { id: "0012" } },
  { name: "Requeue", action: "requeue", body: { id: "0011" } },
  { name: "the line's order", action: "order", body: { order: ["0013", "0012"] } },
  { name: "To backlog", action: "backlog", body: { id: "0015" } },
  { name: "Drop", action: "drop", body: { id: "0015", why: "not needed", force: true } },
  { name: "Undo drop", action: "undrop", body: { id: "0015" }, before: (d) => d.run("drop", { id: "0015", why: "not needed", force: true }) },
];
for (const c of cases) {
  test(`${c.name} finishes while the board's own process holds the record's and the plan's lock, and the loop keeps running`, async () => {
    const d = await demo();
    await c.before?.(d);
    try {
      await underLocks(d, () => d.run(c.action, c.body));
    } finally {
      await d.stop();
    }
  });
}

test("a Hold that ends with a note ends the wait for its click", async (t) => {
  process.env.FAKE_GH_DOWN = "1";
  t.after(() => delete process.env.FAKE_GH_DOWN);
  const d = await demo();
  try {
    await d.run("hold", { programme: "demo", words: "pause" });
    const rows = d.src.outgoing.rows(await d.read());
    assert.deepEqual(rows.map((r: any) => r.state), ["noted"]);
    assert.match(rows[0].note, /GitHub didn't answer/);
  } finally {
    await d.stop();
  }
});

test("an action gets through while the board's own writes take the locks again and again", async () => {
  const d = await demo();
  let waiting = true;
  let writes = 0;
  const writers = [Rec.REQUESTS, Queue.planBranch("demo")].map(async (spec) => {
    while (waiting && writes < 40) {
      writes += 1;
      await Branch.lockedBranchAsync(d.w.root, spec, () => new Promise<void>((done) => setTimeout(done, 100)));
    }
  });
  try {
    await d.run("queue", { id: "0015" });
  } finally {
    waiting = false;
    await Promise.all(writers);
    await d.stop();
  }
  assert.ok(writes >= 2, `the board wrote while the action ran (${writes} writes)`);
});

test("a hold written in the thread is in the holds the board keeps, at once", async () => {
  const d = await demo();
  await d.read();
  await Records.primeHolds(d.w.root);
  assert.equal(Records.loadPublicHolds(d.w.root).holds.has("0011"), false);
  await d.run("hold", { braid: "0011", words: "pause" });
  assert.equal(Records.loadPublicHolds(d.w.root).holds.has("0011"), true);
  await d.stop();
});

test("two threads of one process don't share a temporary file's name", async () => {
  const file = join(scratch, "x.json");
  const inThread = await new Promise<string>((done, fail) => {
    const url = new URL("../dist/braids/tmp.js", import.meta.url).href;
    const worker = new Worker(`import(${JSON.stringify(url)}).then((m) => require("node:worker_threads").parentPort.postMessage(m.tmpOf(${JSON.stringify(file)})))`, { eval: true });
    worker.once("message", done);
    worker.once("error", fail);
  });
  assert.equal(Tmp.tmpOf(file), `${file}.${process.pid}.tmp`);
  assert.notEqual(inThread, Tmp.tmpOf(file));
});

test("a refusal made in the thread reaches the page as a refusal, in the action's words", async () => {
  const d = await demo();
  await assert.rejects(async () => d.run("go", { braid: "0010" }), { name: "UsageError", message: /^Go: 0010 is not held/ });
  // What the board's last read can't know is refused in the thread, by the command.
  const before = await d.read();
  Queue.editQueue(d.w.root, "demo", (p: any) => ({ queue: p.queue.filter((e: any) => e.braid !== "0012"), message: "the PM's line" }));
  await assert.rejects(async () => d.run("unqueue", { id: "0012" }, before), { name: "UsageError", message: /0012/ });
  await d.stop();
});

test("no action leaves a synchronous git or gh call on the board's thread", async () => {
  const d = await demo();
  const head = d.w.headOf("braid/0001/A-first");
  Rec.openRequest(d.w.root, { id: "0001/A", kind: "review", text: "review PR #5", context: "c", pr: 5, head, at: AT, thread: "co-0001" });
  const asked = Rec.openRequest(d.w.root, { id: "0010", kind: "question", text: "When?", context: "Why.", at: AT, thread: "co-0010" });
  await d.read();
  const blocking: string[] = [];
  for (const name of ["spawnSync", "execFileSync", "execSync"] as const) {
    const original = (childProcess as any)[name];
    mock.method(childProcess as any, name, (...args: any[]) => {
      blocking.push(`${name} ${String(args[0])}`);
      return original(...args);
    });
  }
  syncBuiltinESMExports();
  Gitio.spyOnGit((args: readonly string[], sync?: boolean) => {
    if (sync === true) {
      blocking.push(`git ${args.join(" ")}`);
    }
  });
  try {
    for (const [name, body] of [
      ["answer", { handle: asked.code, text: "Now" }],
      ["merge", { id: "0001/A", head }],
      ["order", { order: ["0013", "0012"] }],
      ["queue", { id: "0015" }],
      ["start", { id: "0015" }],
      ["hold", { braid: "0011", words: "pause" }],
      ["go", { braid: "0011" }],
      ["hold", { all: true, words: "pause" }],
    ] as const) {
      // A refusal blocks nothing either; what counts here is what ran on this thread.
      await d.run(name, body).catch((error: Error) => assert.equal(error.name, "UsageError", `${name}: ${error.message}`));
    }
  } finally {
    await d.stop();
    Gitio.spyOnGit(undefined);
    mock.restoreAll();
    syncBuiltinESMExports();
  }
  assert.deepEqual(blocking, [], "nothing blocked");
});
