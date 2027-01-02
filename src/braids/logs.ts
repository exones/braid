// Per-thread log files and report.md. A log file is
// `log-<YYYY-MM-DD>-<thread>.md`; each entry is a `## <time>` heading plus its text.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LOG_FILE } from "./store.js";

/**
 * The name a thread's log files carry. Where the part after the id's last `:` is a full UUID (`mcp:launch:5d80964a-…`), its first 8
 * characters (`5d80964a`). Any other id (a client request id such as `20261222-a`, or `reviewer` under some parent) gets an 8-character
 * hash of the whole id, so two threads never share a file for a shared start or tail (0187/C, 01r8). `user` when there is no thread; null
 * when the tail has fewer than 8 letters or digits. A delegated task's id holds URL-encoded ids (`…:command%3Amcp%3A…`), so it is decoded
 * first. Log files already written under other names stay as they are and are still read.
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
  const tail = tailOf(decoded);
  if (UUID.test(tail)) {
    return tail.slice(0, 8);
  }
  // An id whose decoded tail is too short is still accepted when its tail as written is long enough, so no id stops being accepted.
  const long = (t: string): boolean => t.replace(/[^A-Za-z0-9]/g, "").length >= 8;
  return long(tail) || long(tailOf(thread)) ? createHash("sha1").update(decoded).digest("hex").slice(0, 8) : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const tailOf = (id: string): string => id.slice(id.lastIndexOf(":") + 1);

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

/** Whether two thread ids name the same thread, also when one has lost its prefix. */
export const sameThread = (a: string | null | undefined, b: string | null | undefined): boolean =>
  a != null && b != null && a !== "" && (a === b || (threadShort(a) !== null && threadShort(a) === threadShort(b)));
