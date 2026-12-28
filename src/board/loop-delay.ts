// How long the board's event loop was held up, written to its log once a minute (0097/D): while it is, no page is answered. Node samples
// it with a timer of `RESOLUTION_MS`; what a sample is later than that is the delay.
import { monitorEventLoopDelay } from "node:perf_hooks";

export const LOOP_LOG_MS = 60_000;
const RESOLUTION_MS = 20;

/** Writes `event loop delay: p99 <n> ms, max <n> ms` of each minute through `write`; returns how to stop. */
export function logLoopDelay(write: (line: string) => void, now: () => Date = () => new Date()): () => void {
  const seen = monitorEventLoopDelay({ resolution: RESOLUTION_MS });
  seen.enable();
  const late = (ns: number): number => Math.max(0, Math.round(ns / 1e6) - RESOLUTION_MS);
  const timer = setInterval(() => {
    write(`braid board: ${now().toISOString()} event loop delay: p99 ${late(seen.percentile(99))} ms, max ${late(seen.max)} ms\n`);
    seen.reset();
  }, LOOP_LOG_MS);
  timer.unref();
  return () => {
    clearInterval(timer);
    seen.disable();
  };
}
