import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { cleanCommand, git, load, ok, repo, src } from "./support/start-fixtures.ts";

// 0097/D: `braid clean` never goes by a "no such thread" that the board's reads of the same process remember. As its own process (the
// command, and the board's clean sweep, which starts one) it has no such memory at all. Fixture repositories and a fake T3 only.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { readT3 }: any = await load("../../dist/board/t3.js");
const { recordReview }: any = await load("../../dist/braids/reviews.js");

test("clean keeps the checkout of a recorded thread that runs again, though the board's last read had T3's 'no such thread' for it", async () => {
  const { root, env, wt } = repo();
  const folder = join(wt, "proj", "t3-again");
  git(root, "worktree", "add", "-q", "--detach", folder, "origin/main");
  recordReview(root, "0001/B", "again", new Date(Date.now() - 60_000).toISOString(), null, "review");
  let says: object = { status: 1, stdout: "", stderr: "Thread again is no longer available. Refresh the thread list." };
  const t3 = (_root: string, args: readonly string[]) => Promise.resolve(args[1] === "list" ? ok([]) : says);
  const board = () => readT3(root, { run: t3, firstShows: 12 });
  await board();
  assert.deepEqual([...(await board()).remembered], ["0001"], "the board remembers");
  says = ok({ thread: { status: "running", worktreePath: folder, branch: null, pendingRequestCount: 0 } });
  for (const args of [[], ["--yes"]]) {
    const out = await cleanCommand(root, args, { ...src(), t3 }, env);
    assert.ok(existsSync(folder), out);
    assert.doesNotMatch(out, /remove(d)? .*t3-again/, out);
  }
  says = { status: 1, stdout: "", stderr: "Thread again is no longer available. Refresh the thread list." };
  const out = await cleanCommand(root, ["--yes"], { ...src(), t3 }, env);
  assert.equal(existsSync(folder), false, out);
});
