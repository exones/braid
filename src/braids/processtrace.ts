// Counting the processes a command starts: with `BRAID_TRACE_PROCESSES=<file>` set, every `git` and `gh`
// process the CLI starts appends one line to that file (`git <first arguments>` or `gh <first arguments>`).
// Unset (the default), nothing happens and nothing is read from or written to disk. `scripts/Measure-Braid.mjs`
// and the process-budget test read the file back; see docs/development.md.
import { appendFileSync } from "node:fs";

/** The first arguments of a process worth telling apart in the trace (`cat-file --batch`, `log -1`, `pr list`). */
const TRACE_ARGS = 3;

/** Appends one line for a process of `tool` started with `args`, when `BRAID_TRACE_PROCESSES` names a file; never throws. */
export function traceProcess(tool: "git" | "gh", args: readonly string[]): void {
  const file = process.env["BRAID_TRACE_PROCESSES"];
  if (file === undefined || file === "") {
    return;
  }
  try {
    appendFileSync(file, `${tool} ${args.slice(0, TRACE_ARGS).join(" ").replace(/[\r\n]+/g, " ")}\n`);
  } catch {
    // A trace that can't be written must never change a command.
  }
}
