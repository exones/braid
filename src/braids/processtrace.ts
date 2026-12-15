// Counting the processes a command starts: with `BRAID_TRACE_PROCESSES=<file>` set, every `git` and `gh`
// process the CLI starts appends one line to that file (`git <first arguments>` or `gh <first arguments>`).
// Unset (the default), nothing happens and nothing is read from or written to disk. `scripts/Measure-Braid.mjs`
// and the process-budget test read the file back; see docs/development.md.
import { appendFileSync } from "node:fs";

/** The first arguments of a process worth telling apart in the trace (`cat-file --batch`, `log -1`, `pr list`). */
const TRACE_ARGS = 3;

/**
 * With `BRAID_TRACE_TIMES=1`, a line `end <tool> <first arguments>` and the milliseconds since the program started, when a process that waits on a network
 * (`fetch`, `ls-remote`, `push`, any `gh`) has finished: how long it took is what a command's read part leaves out (0152/F). Otherwise nothing.
 */
/** The git subcommand: the first argument after any leading `-c name=value` pairs. */
function subcommand(args: readonly string[]): string {
  let i = 0;
  while (args[i] === "-c") {
    i += 2;
  }
  return args[i] ?? "";
}

export function traceEnd(tool: "git" | "gh", args: readonly string[]): void {
  const file = process.env["BRAID_TRACE_PROCESSES"];
  if (file === undefined || file === "" || process.env["BRAID_TRACE_TIMES"] !== "1" || (tool === "git" && !["fetch", "ls-remote", "push"].includes(subcommand(args)))) {
    return;
  }
  try {
    appendFileSync(file, `end ${tool} ${args.slice(0, 2).join(" ")}\t${Math.round(process.uptime() * 1000)}\n`);
  } catch {
    // never changes a command
  }
}

/** Appends one line for a process of `tool` started with `args`, when `BRAID_TRACE_PROCESSES` names a file; never throws. */
export function traceProcess(tool: "git" | "gh", args: readonly string[]): void {
  const file = process.env["BRAID_TRACE_PROCESSES"];
  if (file === undefined || file === "") {
    return;
  }
  try {
    // `BRAID_TRACE_TIMES=1` adds a tab and the milliseconds since this program started: when a command's first write begins is its read part's length (0152/F).
    const at = process.env["BRAID_TRACE_TIMES"] === "1" ? `\t${Math.round(process.uptime() * 1000)}` : "";
    appendFileSync(file, `${tool} ${args.slice(0, TRACE_ARGS).join(" ").replace(/[\r\n]+/g, " ")}${at}\n`);
  } catch {
    // A trace that can't be written must never change a command.
  }
}
