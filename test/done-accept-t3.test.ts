import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { acceptCommand, load, world } from "./support/done-fixtures.ts";

const { recordReview } = (await load("../../dist/braids/reviews.js")) as { recordReview: (root: string, id: string, thread: string, at?: string, where?: null, role?: string) => boolean };

// `braid accept`'s read of T3: only the item's threads and records, tried twice, and a refusal that names what didn't finish.

type World = ReturnType<typeof world>;
const wait = (ms: number) => new Promise<void>((done) => void setTimeout(done, ms));
const ok = (v: unknown) => ({ status: 0, stdout: JSON.stringify(v), stderr: "" });
const stopped = { status: null, stdout: "", stderr: "", error: Object.assign(new Error("killed"), { killed: true }) };
const accept = (w: World, opts: object) => acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story")], { ...w.opts, ...opts });

/** A T3 with many threads: the list takes `listMs`; a `show` of another item's thread takes `otherMs`, of the item's own `status`. */
function bigT3(rows: readonly object[], status: Record<string, string>, listMs: number, otherMs: number) {
  const shows: string[] = [];
  const t3 = async (_root: string, args: readonly string[]) => {
    if (args[1] === "list") {
      await wait(listMs);
      return ok(rows);
    }
    const id = args[2] ?? "";
    shows.push(id);
    const own = status[id];
    if (own === undefined) {
      await wait(otherMs);
    }
    return ok({ thread: { status: own ?? "completed", worktreePath: join(process.env.BRAID_WORKTREES_DIR as string, "proj", "elsewhere"), pendingRequestCount: 0 } });
  };
  return { shows, t3 };
}

function busyProject(w: World): object[] {
  for (let i = 0; i < 30; i += 1) {
    recordReview(w.root, "0001/A", `other-record-${i}`, undefined, null, "worker");
  }
  return [
    ...Array.from({ length: 12 }, (_, i) => ({ threadId: `other-run-${i}`, title: `🔨 proj 0001/A worker: x${i}`, status: "running" })),
    { threadId: "other-coordinator", title: "🧵 proj 0001 coordinator: x", status: "running" },
  ];
}

test("accept reads only the item's threads and records, so a project full of others is read within the limit", async () => {
  const w = world();
  const rows = [...busyProject(w), { threadId: "untitled", status: "running" }];
  recordReview(w.root, "0002", "own-record", undefined, null, "review");
  const big = bigT3(rows, { "own-record": "completed", untitled: "running" }, 200, 4000);
  const out = await accept(w, { t3: big.t3, t3Limit: 2000 });
  assert.match(out, /^0002 accepted at /);
  // The untitled running thread has no checkout in its list row, so it is asked about; no other item's thread is.
  assert.deepEqual([...big.shows].sort(), ["own-record", "untitled"]);
});

test("a running worker of the item is still found in such a project", async () => {
  const w = world();
  const rows = [...busyProject(w), { threadId: "mine", title: "🔨 proj 0002 worker: story", status: "running" }];
  const big = bigT3(rows, { mine: "running" }, 0, 4000);
  await assert.rejects(accept(w, { t3: big.t3, t3Limit: 2000 }), /a worker thread for 0002 is still running \(mine, /);
  assert.deepEqual(big.shows, ["mine"]);
});

test("a thread list that doesn't answer twice refuses, naming the time and the part", async () => {
  const w = world();
  let lists = 0;
  const t3 = async () => {
    lists += 1;
    await wait(10_000);
    return ok([]);
  };
  await assert.rejects(accept(w, { t3, t3Limit: 200 }), /T3 could not be read \(T3 didn't answer within 0\.2 s; 2 tries took \d+ s, the thread list didn't finish\), so a running worker can't be ruled out; nothing changed/);
  assert.equal(lists, 2);
});

test("a thread show that doesn't answer twice refuses, saying how many of the shows", async () => {
  const w = world();
  recordReview(w.root, "0002", "shown-record", undefined, null, "review");
  recordReview(w.root, "0002", "stopped-worker", undefined, null, "worker");
  const t3 = async (_root: string, args: readonly string[]) => (args[1] === "list" ? ok([]) : args[2] === "stopped-worker" ? stopped : ok({ thread: { status: "idle" } }));
  await assert.rejects(accept(w, { t3 }), /T3 didn't answer a thread show; 2 tries took \d+ s, 1 of 2 thread shows didn't finish\)/);
});

test("a read that times out once and then answers is accepted", async () => {
  const w = world();
  let lists = 0;
  const t3 = async () => {
    lists += 1;
    if (lists === 1) {
      await wait(10_000);
    }
    return ok([]);
  };
  assert.match(await accept(w, { t3, t3Limit: 200 }), /^0002 accepted at /);
  assert.equal(lists, 2);
});

const { t3Reach, T3_LIMIT_MS, T3_SLOW_LIMIT_MS } = (await load("../../dist/commands/coordinate.js")) as {
  t3Reach: (command: string, src: object) => { run: unknown; limit: number; callMs?: number };
  T3_LIMIT_MS: number;
  T3_SLOW_LIMIT_MS: number;
};

test("accept, next, start and launch give a slow thread list up to 2 minutes a call; the other reads keep the board's limits", () => {
  for (const command of ["accept", "next", "start", "launch"]) {
    const reach = t3Reach(command, {});
    assert.equal(reach.callMs, 120_000, command);
    assert.ok(reach.limit > 120_000 && reach.limit === T3_SLOW_LIMIT_MS, command);
  }
  for (const command of ["status", "list", "clean"]) {
    const reach = t3Reach(command, {});
    assert.equal(reach.callMs, undefined, command);
    assert.equal(reach.limit, T3_LIMIT_MS, command);
  }
  const fake = async () => ok([]);
  assert.deepEqual({ ...t3Reach("accept", { t3: fake, t3Limit: 5 }) }, { run: fake, limit: 5 });
});

test("accept reads with the slow runner and limit: a list that answers after the ordinary limit still lets it go on", async () => {
  const w = world();
  const slow = async (_root: string, args: readonly string[]) => {
    if (args[1] === "list") {
      await wait(500);
    }
    return ok([]);
  };
  // The ordinary runner and limit, which the board's and the other commands' reads use, give up: `accept` must take neither.
  const ordinary = async () => stopped;
  assert.match(await accept(w, { t3: ordinary, t3Limit: 100, slowT3: { run: slow, limit: 5000 } }), /^0002 accepted at /);
});
