// One snooze write for the board, in a thread of its own (`snoozeOffThread`, src/braids/snoozes.ts): the write and its wait for the
// record's lock block this thread, never the board's.
import { parentPort, workerData } from "node:worker_threads";
import { writeSnooze, writeTold, type SnoozeWrite, type Written } from "./snoozes.js";

const { told, args } = workerData as SnoozeWrite;
const say = (w: Written): void => parentPort?.postMessage(w);
try {
  say({ done: told ? writeTold(...args) : writeSnooze(...args) });
} catch (error) {
  say({ failed: error instanceof Error ? error.message : String(error) });
}
