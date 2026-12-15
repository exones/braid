// One worker of the pool in worktree-checks.ts: runs `worktreeKept` for each path it is sent and answers with the result.
import { parentPort } from "node:worker_threads";
import { worktreeKept } from "./remove-worktree.js";
import type { CheckAnswer, CheckJob } from "./worktree-checks.js";

parentPort?.on("message", (job: CheckJob) => {
  let answer: CheckAnswer;
  try {
    answer = { id: job.id, why: worktreeKept(job.root, job.path) };
  } catch (e) {
    answer = { id: job.id, why: null, error: e instanceof Error ? e.message : String(e) };
  }
  parentPort?.postMessage(answer);
});
