// Writes a launched or titled thread's row when tracing is on (0132/A). With tracing off it returns before reading anything
// else, so `braid launch` and `braid title` behave and print as before; any failure is counted, never thrown.
import { gitSync } from "../braids/gitio.js";
import { parsePlan, planPath } from "../braids/plan.js";
import { braidHome } from "../notify/config.js";
import { noteFailure, traceOn } from "./config.js";
import { openTrace } from "./db.js";
import { upsertThread, type ThreadRow } from "./threads.js";

/** The programme slug of the `pm/*` plan that lists braid `number`, read from Git; null when none or unreadable. */
export function programmeOf(root: string, number: string): string | null {
  const refs = gitSync(root, ["for-each-ref", "--format=%(refname:short)", "refs/heads/pm/", "refs/remotes/origin/pm/"]);
  if (refs.status !== 0) {
    return null;
  }
  const seen = new Set<string>();
  for (const ref of refs.stdout.split("\n").map((l) => l.trim()).filter((l) => l !== "")) {
    const slug = /^(?:origin\/)?pm\/(.+)$/.exec(ref)?.[1];
    if (slug === undefined || seen.has(slug)) {
      continue;
    }
    seen.add(slug);
    const text = gitSync(root, ["show", `${ref}:${planPath(slug)}`]);
    if (text.status !== 0) {
      continue;
    }
    try {
      if (parsePlan(text.stdout, planPath(slug)).rows.some((r) => r.braid === number)) {
        return slug;
      }
    } catch {
      // an unreadable plan names no braid
    }
  }
  return null;
}

/** Writes the row built by `row()` when tracing is on; `row` runs only then. Never throws. */
export function recordThread(row: () => ThreadRow, home: string = braidHome()): void {
  let config;
  try {
    config = traceOn(home);
  } catch {
    return;
  }
  if (config === null) {
    return;
  }
  try {
    const db = openTrace(config.path);
    try {
      upsertThread(db, row());
    } finally {
      db.close();
    }
  } catch (error) {
    noteFailure(error, home);
  }
}
