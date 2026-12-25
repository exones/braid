// One worker of the pool in worktree-checks.ts: runs `worktreeKept` for each path it is sent and answers with the result.
import { parentPort } from "node:worker_threads";
import { withGitLimit } from "./gitio.js";
import { publicWhy, worktreeKept } from "./remove-worktree.js";
import type { CheckAnswer, CheckJob } from "./worktree-checks.js";

parentPort?.on("message", (job: CheckJob) => {
  let answer: CheckAnswer;
  try {
    const why = job.limitMs === undefined ? worktreeKept(job.root, job.path) : withGitLimit(job.limitMs, () => worktreeKept(job.root, job.path));
    answer = { id: job.id, why, ...(why === null ? {} : { publicWhy: publicWhy(why) }) };
  } catch (e) {
    answer = { id: job.id, why: null, error: e instanceof Error ? e.message : String(e) };
  }
  parentPort?.postMessage(answer);
});
