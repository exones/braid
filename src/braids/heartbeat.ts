// A heartbeat that speaks while the main thread is blocked (0159/F). `braid clean` waits in synchronous git calls (a second or two each, dozens in a row);
// a timer on the main thread can't fire then, so a run looked hung. A worker thread has its own event loop: it writes a line to stderr itself
// (`fs.writeSync`, no help from the main thread) whenever 4 s passed since the main thread last said something.
import { Worker } from "node:worker_threads";

export interface Beat {
  /** The main thread has just said something: the next heartbeat is 4 s from now. */
  touch(): void;
  /** Names the step under way: the heartbeat says `still <step>, 12 s`. */
  step(step: string): void;
  stop(): void;
}

/** Starts the heartbeat worker; `label` is what the line says it is doing ("still reading, 12 s") until `step` names another. */
export function startThreadBeat(label = "still reading"): Beat {
  const shared = new Int32Array(new SharedArrayBuffer(8));
  const began = Date.now();
  const worker = new Worker(new URL("./heartbeat-worker.js", import.meta.url), { workerData: { shared, began, label } });
  worker.on("error", () => undefined);
  worker.unref();
  return {
    touch: () => {
      Atomics.store(shared, 0, Date.now() - began);
    },
    // A message reaches the worker also while this thread blocks right after.
    step: (step) => worker.postMessage(step),
    stop: () => {
      Atomics.store(shared, 1, 1);
      void worker.terminate();
    },
  };
}
