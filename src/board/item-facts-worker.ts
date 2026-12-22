// Runs `loadItemFacts` (the checkout's briefs, lifecycle and GitHub's PR list, all synchronous reads and child processes) off the board's
// event loop: the board starts this in a worker thread and takes the result as a message (src/board/item-facts.ts).
import { parentPort, workerData } from "node:worker_threads";
import { loadItemFacts } from "../commands/stats-metrics.js";

parentPort?.postMessage(loadItemFacts((workerData as { cwd: string }).cwd));
