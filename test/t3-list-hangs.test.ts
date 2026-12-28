// 0097/K: with no sign-in and a `t3 thread list` that never finishes, `status` and `accept` ask T3 by id about the item's own recorded threads.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { join } from "node:path";
import { after, test } from "node:test";
import { acceptCommand, load, ok, world } from "./support/done-fixtures.ts";

const { recordReview } = (await load("../../dist/braids/reviews.js")) as { recordReview: (root: string, id: string, thread: string, at?: string, where?: null, role?: string) => boolean };
const { statusCommand } = (await load("../../dist/commands/coordinate.js")) as { statusCommand: (root: string, args: string[], src: object) => Promise<string> };

/** Keeps the process alive while a list hangs, as the real `t3` process does; cleared when the file's tests are done. */
const hung: NodeJS.Timeout[] = [];
after(() => hung.forEach((t) => clearTimeout(t)));

/** A `t3` whose thread list never finishes and whose `thread show` answers `status` for every thread. */
function hanging(status: string) {
  const shows: string[] = [];
  const t3 = (_root: string, args: readonly string[]) => {
    if (args[1] === "list") {
      return new Promise<never>(() => void hung.push(setTimeout(() => undefined, 600_000)));
    }
    shows.push(args[2] ?? "");
    return Promise.resolve(ok({ thread: { status, worktreePath: join(process.env.BRAID_WORKTREES_DIR as string, "proj", "elsewhere"), pendingRequestCount: 0 } }));
  };
  return { shows, t3 };
}

function recorded() {
  const w = world();
  recordReview(w.root, "0002", "own-review", undefined, null, "review");
  return w;
}

test("status shows the item's recorded thread as T3 answers by id, running or idle, and says the list is unread", async () => {
  for (const [status, column] of [["running", "review running"], ["completed", "\\?"]] as const) {
    const w = recorded();
    const { shows, t3 } = hanging(status);
    const out = await statusCommand(w.root, ["0002"], { ...w.opts, t3, signIn: null, t3Limit: 3000 });
    assert.deepEqual(shows, ["own-review"], out);
    assert.match(out, new RegExp(`^0002 .*thread ${column}  `, "m"));
    assert.match(out, new RegExp(`^ +own-review  reviewer thread, asked by id: ${status}$`, "m"));
    assert.match(out, /note: T3 could not be read \(.*\); its thread list is unread/);
  }
});

test("accept refuses a recorded thread that runs at once, naming it, without waiting for the list", async () => {
  const w = recorded();
  const { shows, t3 } = hanging("running");
  const began = Date.now();
  // The limit is far off: waiting for the list twice would take 80 s.
  await assert.rejects(
    acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story")], { ...w.opts, t3, signIn: null, t3Limit: 40_000 }),
    /a review thread for 0002 is still running \(own-review\)/,
  );
  assert.ok(Date.now() - began < 40_000, "before the list's limit");
  assert.deepEqual(shows, ["own-review"]);
});

test("accept with only an idle recorded thread still refuses: a running worker can't be ruled out without the list", async () => {
  const w = recorded();
  const { shows, t3 } = hanging("completed");
  await assert.rejects(
    acceptCommand(w.root, ["0002", "--head", w.headOf("braid/0002-story")], { ...w.opts, t3, signIn: null, t3Limit: 3000 }),
    /T3 could not be read \(.*the thread list didn't finish\), so a running worker can't be ruled out/,
  );
  assert.ok(shows.includes("own-review"), shows.join());
});
