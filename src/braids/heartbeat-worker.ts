// The worker of heartbeat.ts: a line on stderr every time 4 s passed without the main thread saying anything.
import { writeSync } from "node:fs";
import { workerData } from "node:worker_threads";

const { shared, began, label } = workerData as { shared: Int32Array; began: number; label: string };

const timer = setInterval(() => {
  if (Atomics.load(shared, 1) === 1) {
    clearInterval(timer);
    return;
  }
  const now = Date.now() - began;
  if (now - Atomics.load(shared, 0) >= 4000) {
    try {
      writeSync(2, `${label}, ${Math.round(now / 1000)} s\n`);
    } catch {
      // a closed stderr is no reason to stop the run
    }
    Atomics.store(shared, 0, now);
  }
}, 1000);
