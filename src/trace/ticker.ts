// The board's trace collector (0132/A): on a refresh, when tracing is on, at most every 5 minutes and never two at once, it
// starts `braid trace collect --quiet` as a child process and returns at once, so a refresh never waits on it. With tracing
// off it reads only `trace.json` and starts nothing.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { braidHome } from "../notify/config.js";
import { noteFailure, traceOn } from "./config.js";

export const COLLECT_EVERY_MS = 5 * 60_000;

export type Starter = (done: () => void) => void;

/** Starts `node dist/cli.js trace collect --quiet`, detached from the board's output; `done` runs when it exits. */
const startCollect = (home: string): Starter => (done) => {
  const cli = fileURLToPath(new URL("../cli.js", import.meta.url));
  const child = spawn(process.execPath, [cli, "trace", "collect", "--quiet"], { stdio: "ignore", windowsHide: true });
  child.on("error", (error) => {
    noteFailure(error, home);
    done();
  });
  child.on("exit", () => done());
};

/** A tick for the board's refresh. */
export function traceTicker(opts: { readonly home?: string; readonly start?: Starter; readonly now?: () => number } = {}): () => void {
  const home = opts.home ?? braidHome();
  const start = opts.start ?? startCollect(home);
  const now = opts.now ?? Date.now;
  let running = false;
  let last = Number.NEGATIVE_INFINITY;
  return () => {
    try {
      if (running || now() - last < COLLECT_EVERY_MS || traceOn(home) === null) {
        return;
      }
      running = true;
      last = now();
      start(() => {
        running = false;
      });
    } catch (error) {
      running = false;
      noteFailure(error, home);
    }
  };
}
