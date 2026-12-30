// `braid trace repair [--write]` (0201/A): corrects the projects and programmes stored before a thread's programme came from its own
// project's plans. Without `--write` it reads only and prints what would change. With it, it first makes a consistent copy of the
// database beside it, then corrects everything in one transaction, so a run killed anywhere leaves either the old rows or the new ones.
import { closeSync, openSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { k, table } from "../commands/stats-format.js";
import { inTransaction, openTrace } from "./db.js";
import { projectRoots, readProjectPlans, type Plans } from "./plans.js";
import { openReadOnly, usageBy } from "./stats.js";
import { changed, planTies, projectFinder, writeTies, type TieOptions, type Ties } from "./tie.js";

export interface RepairOptions extends TieOptions {
  readonly cwd: string;
  readonly now: Date;
  /** A test hook, run once the backup is made and before anything is corrected. */
  readonly afterBackup?: ((file: string) => void) | undefined;
  /** A test hook, run after the corrections are written and before they are committed. */
  readonly beforeCommit?: (() => void) | undefined;
}

const NONE = "none";

/** The changes and what stays without a programme, per project, with their usage. */
function report(db: DatabaseSync, plans: Plans, ties: Ties): string {
  const usage = usageBy(db, "c.thread", { since: new Date(0), until: new Date(8.64e15) });
  const projectName = (p: string | null): string => (p !== null && plans.projects.has(p) ? p : "(not in braid's list)");
  const groups = (rows: readonly { readonly key: readonly string[]; readonly effective: number }[]): string[][] => {
    const by = new Map<string, { key: readonly string[]; n: number; effective: number }>();
    for (const r of rows) {
      const id = JSON.stringify(r.key);
      const had = by.get(id) ?? { key: r.key, n: 0, effective: 0 };
      by.set(id, { ...had, n: had.n + 1, effective: had.effective + r.effective });
    }
    return [...by.values()].sort((a, b) => (a.key[0] ?? "").localeCompare(b.key[0] ?? "") || b.effective - a.effective).map((g) => [...g.key, String(g.n), k(g.effective)]);
  };
  const of = (thread: string): number => usage.get(thread) ?? 0;
  const moved = ties.threads.filter((t) => t.programme !== t.row.programme).map((t) => ({ key: [projectName(t.project), t.row.programme ?? NONE, t.programme ?? NONE], effective: of(t.row.thread) }));
  const why = (t: Ties["threads"][number]): string => (t.project === null || !plans.projects.has(t.project) ? "its project is unknown or not listed" : t.row.braid !== null ? "no plan names its braid" : t.row.role === "pm" ? "no plan names this PM thread" : "it names no braid");
  const left = ties.threads.filter((t) => t.programme === null).map((t) => ({ key: [projectName(t.project), why(t)], effective: of(t.row.thread) }));
  const events = ties.events.filter((t) => t.programme !== t.row.programme);
  const named = (list: readonly { project: string | null; row: { project: string | null } }[]): number => list.filter((t) => t.project !== t.row.project).length;
  return [
    moved.length === 0 ? "Threads that change programme: none" : `Threads that change programme:\n${table(["project", "from", "to", "threads", "usage"], groups(moved))}`,
    `Events that change programme: ${events.length} (${events.filter((e) => e.row.programme !== null).length} of them had another project's)`,
    `Named by their project instead of a hash or nothing: ${named(ties.threads)} threads, ${named(ties.events)} events`,
    left.length === 0 ? "Threads without a programme after it: none" : `Threads without a programme after it:\n${table(["project", "why", "threads", "usage"], groups(left))}`,
    ...(plans.unread.length === 0 ? [] : [`Not read (folder missing or Git failed), so nothing of theirs is cleared: ${plans.unread.join(", ")}`]),
    "",
  ].join("\n");
}

const backupName = (path: string, now: Date): string => `${path.replace(/\.sqlite$/, "")}.before-repair-${now.toISOString().slice(0, 19).replace("T", "-").replaceAll(":", "")}.sqlite`;

/** Copies the database into a new file (never over one that exists) and checks that the copy opens; a copy that failed is removed. */
function backUp(db: DatabaseSync, file: string): void {
  // Made exclusively: a name already taken fails here. `VACUUM INTO` accepts an empty file.
  closeSync(openSync(file, "wx"));
  try {
    db.prepare("VACUUM INTO ?").run(file);
    const copy = new DatabaseSync(file, { readOnly: true });
    try {
      const said = Object.values(copy.prepare("PRAGMA quick_check(1)").get() ?? {})[0];
      if (said !== "ok") {
        throw new Error(`the copy is damaged: ${String(said)}`);
      }
    } finally {
      copy.close();
    }
  } catch (error) {
    rmSync(file, { force: true });
    throw error;
  }
}

export function repairTrace(path: string, write: boolean, opts: RepairOptions): { stdout: string; stderr: string; code: number } {
  const plans = readProjectPlans(projectRoots(opts.cwd, opts.home), null);
  const find = projectFinder(plans, opts);
  const plan = (db: DatabaseSync): Ties => planTies(db, plans, find, true);
  const some = (ties: Ties): boolean => ties.threads.some(changed) || ties.events.some(changed);
  const opened = openReadOnly(path);
  if ("unavailable" in opened) {
    return { stdout: "", stderr: `${opened.unavailable}\n`, code: 1 };
  }
  let text: string;
  try {
    const ties = plan(opened.db);
    text = report(opened.db, plans, ties);
    if (!some(ties)) {
      return { stdout: `Nothing to correct.\n${text}`, stderr: "", code: 0 };
    }
  } finally {
    opened.db.close();
  }
  if (!write) {
    return { stdout: `${text}Nothing was changed. braid trace repair --write makes a backup, then corrects this.\n`, stderr: "", code: 0 };
  }
  const backup = backupName(path, opts.now);
  const why = (error: unknown): string => (error instanceof Error ? error.message : String(error));
  const db = openTrace(path);
  try {
    try {
      backUp(db, backup);
    } catch (error) {
      return { stdout: "", stderr: `no backup could be made at ${backup} (${why(error)}): nothing was corrected\n`, code: 1 };
    }
    opts.afterBackup?.(backup);
    try {
      // Decided again inside the transaction: a collect may have written since the first look.
      text = inTransaction(db, () => {
        const ties = plan(db);
        const said = report(db, plans, ties);
        writeTies(db, ties);
        opts.beforeCommit?.();
        return said;
      });
    } catch (error) {
      return { stdout: "", stderr: `the correction failed (${why(error)}): nothing was corrected; the backup stays at ${backup}\n`, code: 1 };
    }
  } finally {
    db.close();
  }
  return {
    stdout: `${text}Corrected. The backup, made before the correction: ${backup}\nIt is at this build's schema, so an older braid can't read it.\nTo go back: stop the board, delete ${path}-wal and ${path}-shm, copy the backup over ${path}, start the board. The next collect reads the calls since then again; the events, the launches and titles, the limit snapshots and the pace's decision log recorded since then are lost.\n`,
    stderr: "",
    code: 0,
  };
}
