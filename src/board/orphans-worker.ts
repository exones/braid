// Reads T3's database off the board's event loop (src/board/orphans-read.ts): a synchronous read of 0.1 to 0.4 s per project.
import { parentPort, workerData } from "node:worker_threads";
import { t3StorePath } from "../t3/store.js";
import { orphanSubagents } from "./orphans.js";

const { store, projectId } = workerData as { store: string | null; projectId: string };
parentPort?.postMessage(orphanSubagents(store ?? t3StorePath(), projectId));
