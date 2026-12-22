// Per-thread log files and report.md. A log file is
// `log-<YYYY-MM-DD>-<thread>.md`; each entry is a `## <time>` heading plus its text.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LOG_FILE } from "./store.js";

/**
 * The first 8 letters or digits of the identifying part of a thread id: what follows
 * the last `:` (`mcp:launch:5d80964a…` gives `5d80964a`). `user` when there is no thread.
 * A delegated task's id holds URL-encoded ids (`…:command%3Amcp%3A…`), so it is decoded first;
 * without that every one of them would give `command3`.
 */
export function threadShort(thread: string | undefined): string | null {
  if (thread === undefined) {
    return "user";
  }
  let decoded = thread;
  try {
    decoded = decodeURIComponent(thread);
  } catch {
    // Not URL-encoded (a stray `%`): the id as it is.
  }
  // An id whose decoded tail is too short keeps the name its tail as written gives, so no id stops being accepted.
  return cut(decoded) ?? cut(thread);
}

/** A UUID, or other hex id, as the tail of a thread id (`5d80964a-…`): its first 8 characters tell it apart. */
const UUID_TAIL = /^[0-9a-f]{8}[0-9a-f-]*$/i;

/** The first 8 letters or digits after the last `:` of `id` when that tail is a UUID or exactly 8 characters; else a hash of `id`; null with fewer than 8. */
function cut(id: string): string | null {
  const tail = id.slice(id.lastIndexOf(":") + 1);
  const short = tail.replace(/[^A-Za-z0-9]/g, "").slice(0, 8);
  if (short.length < 8) {
    return null;
  }
  // A tail that isn't a UUID (a client request id such as `command3`, `command31`) would share its first 8 characters with others: the name
  // is a hash of the whole id instead (0187/C, 01r8). Log files already written under the old names stay as they are.
  return UUID_TAIL.test(tail) || short.length === tail.length && tail.length === 8 ? short : createHash("sha1").update(id).digest("hex").slice(0, 8);
}

/** BRAID_NOW (an ISO time) fixes the clock for tests. */
export function now(): Date {
  const fixed = process.env["BRAID_NOW"];
  const date = fixed === undefined ? new Date() : new Date(fixed);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

export function logHeading(at: Date, checkpoint: boolean): string {
  const stamp = at.toISOString().slice(0, 16).replace("T", " ");
  return `## ${stamp}Z${checkpoint ? " checkpoint" : ""}`;
}

/** Appends an entry to the thread's log in `dir`, creating it on first use; returns the file name. */
export function appendLog(dir: string, short: string, text: string, checkpoint: boolean, at: Date): string {
  const existing = readdirSync(dir)
    .filter((name) => LOG_FILE.exec(name)?.[2] === short)
    .sort()
    .at(-1); // several files of one thread: the newest
  const name = existing ?? `log-${at.toISOString().slice(0, 10)}-${short}.md`;
  const path = join(dir, name);
  const entry = `${logHeading(at, checkpoint)}\n\n${text}\n`;
  if (existing === undefined && !existsSync(path)) {
    writeFileSync(path, entry);
  } else {
    appendFileSync(path, `\n${entry}`);
  }
  return name;
}

/** Writes report.md, or appends `text` after a blank line; returns what was done. */
export function writeReport(dir: string, text: string, append: boolean): "wrote" | "appended" {
  const path = join(dir, "report.md");
  if (append && existsSync(path)) {
    appendFileSync(path, `\n${text}\n`);
    return "appended";
  }
  writeFileSync(path, `${text}\n`);
  return "wrote";
}
