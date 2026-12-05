// Writes a launched or titled thread's row when tracing is on (0132/A). With tracing off it returns before reading anything
// else, so `braid launch` and `braid title` behave and print as before; any failure is counted, never thrown.
import type { DatabaseSync } from "node:sqlite";
import { gitSync } from "../braids/gitio.js";
import { parsePlan, planPath } from "../braids/plan.js";
import { braidHome } from "../notify/config.js";
import { noteFailure, traceOn } from "./config.js";
import { openTrace } from "./db.js";
import { upsertThread, type ThreadRow } from "./threads.js";

/** Each braid number in a `pm/*` plan, with the plan's programme slug, read from Git; empty when none or unreadable. */
export function programmeMap(root: string): Map<string, string> {
  const map = new Map<string, string>();
  const refs = gitSync(root, ["for-each-ref", "--format=%(refname:short)", "refs/heads/pm/", "refs/remotes/origin/pm/"]);
  if (refs.status !== 0) {
    return map;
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
      for (const row of parsePlan(text.stdout, planPath(slug)).rows) {
        if (row.braid !== null && !map.has(row.braid)) {
          map.set(row.braid, slug);
        }
      }
    } catch {
      // an unreadable plan names no braid
    }
  }
  return map;
}

/** The programme slug of the `pm/*` plan that lists braid `number`, read from Git; null when none or unreadable. */
export const programmeOf = (root: string, number: string): string | null => programmeMap(root).get(number) ?? null;

/**
 * Fills `threads.programme` where a thread has none: from the plan that lists its braid, and for a PM thread from the
 * programme slug its title names. Run by `braid trace collect` in a checkout, so the sessions the collector only inferred
 * (older ones, or any not launched through braid) still count toward their programme. Returns the threads updated.
 */
export function tieProgrammes(db: DatabaseSync, root: string): number {
  const map = programmeMap(root);
  if (map.size === 0) {
    return 0;
  }
  const slugs = [...new Set(map.values())];
  const rows = db.prepare("SELECT thread, braid, role, title FROM threads WHERE programme IS NULL").all() as { thread: string; braid: string | null; role: string; title: string | null }[];
  const set = db.prepare("UPDATE threads SET programme = ? WHERE thread = ?");
  let n = 0;
  for (const r of rows) {
    const number = r.braid === null ? undefined : /^\d{4}/.exec(r.braid)?.[0];
    const slug = (number === undefined ? undefined : map.get(number)) ?? (r.role === "pm" ? slugs.find((s) => (r.title ?? "").includes(s)) : undefined);
    if (slug !== undefined) {
      set.run(slug, r.thread);
      n += 1;
    }
  }
  return n;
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
