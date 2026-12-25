// How long each step of a board action took, one line per step in the board's log, only with BRAID_BOARD_TIMINGS=1 (as the
// refresh's `board read:` lines). The load run of 0097/E reads them.
export async function step<T>(action: string, name: string, run: () => T | Promise<T>): Promise<T> {
  const began = performance.now();
  try {
    return await run();
  } finally {
    if (process.env["BRAID_BOARD_TIMINGS"] === "1") {
      process.stderr.write(`braid board: action step ${action} ${name}: ${Math.round(performance.now() - began)} ms\n`);
    }
  }
}
