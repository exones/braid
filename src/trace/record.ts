// Writes a launched or titled thread's row when tracing is on (0132/A). With tracing off it returns before reading anything
// else, so `braid launch` and `braid title` behave and print as before; any failure is counted, never thrown, and the row is kept
// for the next collect (0201/A).
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import type { DatabaseSync } from "node:sqlite";
import { gitSync } from "../braids/gitio.js";
import { parsePlan, planPath } from "../braids/plan.js";
import { locked } from "../braids/requests.js";
import type { PlanSource } from "../braids/sprinters.js";
import { braidHome } from "../notify/config.js";
import { noteFailure, traceOn } from "./config.js";
import { inTransaction, openTrace } from "./db.js";
import { braidsOf, planRefs } from "./plans.js";
import { traceRole, upsertThread, type ThreadRow } from "./threads.js";

/**
 * Each braid number in a `pm/*` plan, with the plan's programme slug, read from Git; then each braid a sprinter of a running plan's
 * PM works on with no row in any plan (0134, `tieSprinters`). Empty when none or unreadable.
 */
export function programmeMap(root: string): Map<string, string> {
  const plans: PlanSource[] = [];
  for (const { slug, ref } of planRefs(root) ?? []) {
    const text = gitSync(root, ["show", `${ref}:${planPath(slug)}`]);
    if (text.status !== 0) {
      continue;
    }
    try {
      plans.push({ slug, plan: parsePlan(text.stdout, planPath(slug)) });
    } catch {
      // an unreadable plan names no braid
    }
  }
  return braidsOf(plans, root);
}

/** The programme slug of the `pm/*` plan that lists braid `number`, read from Git; null when none or unreadable. */
export const programmeOf = (root: string, number: string): string | null => programmeMap(root).get(number) ?? null;

/** Whether a write failed for the row itself (a value its table refuses), so writing it again can't help. */
const refused = (error: unknown): boolean => ((error as { errcode?: number }).errcode ?? 0) % 256 === 19;

/** The launch and title records that couldn't be written (the database was locked, the disk full), one JSON row per line, beside the database. */
export const keptFile = (path: string): string => `${path}.kept.jsonl`;

const TEXT = ["project", "programme", "braid", "strand", "provider", "model", "settings", "title"] as const;

/** A kept line as a row, only the columns `threads` has; null for anything else. */
function keptRow(line: string): ThreadRow | null {
  try {
    const r = JSON.parse(line) as Record<string, unknown>;
    if (typeof r["thread"] !== "string" || typeof r["at"] !== "number" || (r["tied"] !== "launch" && r["tied"] !== "title") || typeof r["role"] !== "string") {
      return null;
    }
    const text = Object.fromEntries(TEXT.flatMap((c) => (typeof r[c] === "string" ? [[c, r[c]]] : [])));
    const sessions = Array.isArray(r["sessions"]) ? { sessions: r["sessions"].filter((s): s is string => typeof s === "string") } : {};
    return { ...text, ...sessions, thread: r["thread"], role: traceRole(r["role"]), tied: r["tied"], at: r["at"] };
  } catch {
    return null;
  }
}

const inTurn = <T>(path: string, work: () => T): T => locked(keptFile(path), work, "the kept trace records", (dir) => mkdirSync(dir, { recursive: true }));

/**
 * Writes the records kept while the database couldn't be written, once each, and removes them. A line that is no record, or that
 * the table refuses, is counted as a failure and dropped, so it isn't tried for ever; when the database itself can't be written the
 * file stays and the error is thrown. A file that can't be read is counted and left. Writing a record twice (a collect killed
 * before it removed the file) gives the same row.
 */
export function writeKept(db: DatabaseSync, path: string, home: string = braidHome()): number {
  const file = keptFile(path);
  if (!existsSync(file)) {
    return 0;
  }
  return inTurn(path, () => {
    let lines: string[];
    try {
      lines = readFileSync(file, "utf8").split("\n").filter((l) => l.trim() !== "");
    } catch (error) {
      // Gone: another collect wrote them while this one waited for its turn.
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        noteFailure(error, home);
      }
      return 0;
    }
    const bad: unknown[] = [];
    const n = inTransaction(db, () => {
      let written = 0;
      for (const line of lines) {
        const row = keptRow(line);
        try {
          if (row === null) {
            throw Object.assign(new Error("a kept trace record can't be read; dropped"), { errcode: 19 });
          }
          upsertThread(db, row);
          written += 1;
        } catch (error) {
          if (!refused(error)) {
            throw error;
          }
          bad.push(error);
        }
      }
      return written;
    });
    rmSync(file, { force: true });
    bad.forEach((error) => noteFailure(error, home));
    return n;
  });
}

/**
 * Writes the row built by `row()` when tracing is on; `row` runs only then. Never throws. A row that can't be written now is counted
 * as a failure and kept (`writeKept`) for the next collect or the next record that can be written.
 */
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
  const { path } = config;
  let built: ThreadRow | null = null;
  try {
    built = row();
    const db = openTrace(path);
    try {
      // Older records first, as if none had waited: written later they would overwrite this one.
      writeKept(db, path, home);
      upsertThread(db, built);
    } finally {
      db.close();
    }
  } catch (error) {
    noteFailure(error, home);
    if (built !== null && !refused(error)) {
      try {
        inTurn(path, () => appendFileSync(keptFile(path), `${JSON.stringify(built)}\n`));
      } catch (lost) {
        noteFailure(lost, home);
      }
    }
  }
}
