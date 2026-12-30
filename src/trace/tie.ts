// Gives the trace's threads and events their project and programme (0201/A). A programme comes only from the thread's own project:
// two projects have the same braid numbers, and a wrong programme is worse than none. `planTies` decides without writing anything,
// `writeTies` writes what it decided; the collector fills what is empty, and `braid trace repair` also takes back a programme that
// belongs to another project.
import type { DatabaseSync } from "node:sqlite";
import { braidHome } from "../notify/config.js";
import { claudeConfigDir } from "../usage/transcripts.js";
import { readT3Folders, stable, t3DbPath } from "../usage/t3db.js";
import { noteFailure } from "./config.js";
import { inTransaction } from "./db.js";
import { projectOfFolder, projectOfHash, projectRoots, readProjectPlans, type Plans, type ProjectPlans } from "./plans.js";
import { isProjectHash } from "./threads.js";

export interface TieRow {
  readonly thread: string;
  readonly sessions: string | null;
  readonly project: string | null;
  readonly programme: string | null;
  readonly braid: string | null;
  readonly role: string;
  readonly title: string | null;
}

interface EventRow {
  readonly id: number;
  readonly project: string | null;
  readonly programme: string | null;
  readonly braid: string | null;
  readonly actor_thread: string | null;
  readonly kind: string;
}

/** A row with the project and programme it should have. */
export interface Tied<R> {
  readonly row: R;
  readonly project: string | null;
  readonly programme: string | null;
}

export interface Ties {
  /** Every thread, changed or not. */
  readonly threads: readonly Tied<TieRow>[];
  /** Every event, changed or not. */
  readonly events: readonly Tied<EventRow>[];
}

export const changed = <R extends { readonly project: string | null; readonly programme: string | null }>(t: Tied<R>): boolean => t.project !== t.row.project || t.programme !== t.row.programme;

/** Tells the project of a thread that has none or only a hash: its T3 project's folder, else its transcript folder's hash. */
export type ProjectOf = (hash: string | null, ids: readonly string[]) => string | null;

const words = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** A thread id in one form: T3's encoding undone, without the `t3:` or `claude:` the collector puts in front. */
export const idOfThread = (thread: string): string => stable(thread.replace(/^(?:t3|claude|codex):/, "")).toLowerCase();
/** The provider sessions of a thread row, in the same form. */
export const sessionsOf = (sessions: string | null): string[] => (sessions ?? "").split(",").filter((s) => s !== "").map((s) => s.toLowerCase());
export const idsOfRow = (r: Pick<TieRow, "thread" | "sessions">): string[] => [idOfThread(r.thread), ...sessionsOf(r.sessions)];

/**
 * What each thread and event should carry. A thread's programme: the plan of its own project that lists its braid; for a PM thread
 * its thread id (the plan's `thread:`, hand-offs and change log), the sessions of a PM thread already tied (a resumed session is
 * its own row), and last a slug of its own project that its title names. A PM thread whose title names exactly one such slug takes
 * it where it would have taken the braid's: the collector may have taken that number from the session's text (0201/J). With `correct`, a programme that belongs to another project
 * is replaced, or cleared when its own project is known, was read whole and gives none; any other programme stays, that of a plan
 * that is gone too.
 */
export function planTies(db: DatabaseSync, plans: Plans, projectOf: ProjectOf, correct: boolean): Ties {
  const named = (project: string | null): project is string => project !== null && !isProjectHash(project);
  const own = (project: string | null): ProjectPlans | undefined => (project === null ? undefined : plans.projects.get(project));
  const foreign = (programme: string, project: string | null): boolean => named(project) && own(project)?.slugs.has(programme) !== true && [...plans.projects.values()].some((p) => p.slugs.has(programme));
  // A project that isn't listed has no programme here, unless a listed one couldn't be read: it may be that one.
  const whole = (project: string | null): boolean => own(project)?.whole ?? plans.unread.length === 0;
  const listed = (project: string | null, braid: string | null): string | undefined => (braid === null ? undefined : own(project)?.braids.get(braid.slice(0, 4)));
  const pmOf = (project: string | null, id: string): string | undefined => {
    if (named(project)) {
      return own(project)?.pms.get(id);
    }
    const found = new Set([...plans.projects.values()].flatMap((p) => p.pms.get(id) ?? []));
    return found.size === 1 ? [...found][0] : undefined;
  };
  /** The programme to keep: a new one, else the stored one unless it is wrong. */
  const settle = (stored: string | null, wrong: boolean, given: string | undefined, project: string | null): string | null => (stored !== null && !wrong ? stored : (given ?? (whole(project) ? null : stored)));

  /** The programmes of its own project a title names, longest first; a name inside a longer one is not one of its own. */
  const namedIn = (project: string | null, title: string | null): string[] => {
    let rest = ` ${words(title ?? "")} `;
    return [...(own(project)?.slugs ?? [])]
      .sort((a, b) => b.length - a.length)
      .filter((slug) => {
        const name = new RegExp(`(?<= )${words(slug)}(?= )`, "g");
        const found = name.test(rest);
        rest = rest.replace(name, "|");
        return found;
      });
  };

  const rows = db.prepare("SELECT thread, sessions, project, programme, braid, role, title FROM threads ORDER BY rowid").all() as unknown as TieRow[];
  const project = new Map(rows.map((r) => [r.thread, named(r.project) ? r.project : (projectOf(r.project, idsOfRow(r)) ?? r.project)]));
  const wrong = new Set(correct ? rows.filter((r) => r.programme !== null && foreign(r.programme, project.get(r.thread) ?? null)).map((r) => r.thread) : []);
  const given = new Map<string, string>();
  const bySession = new Map<string, string>();
  const note = (r: TieRow, programme: string): void => idsOfRow(r).forEach((id) => bySession.set(id, programme));
  rows.filter((r) => r.programme !== null && !wrong.has(r.thread)).forEach((r) => note(r, r.programme as string));
  const open = rows.filter((r) => r.programme === null || wrong.has(r.thread));
  const pass = (which: readonly TieRow[], find: (r: TieRow, p: string | null) => string | undefined): void => {
    for (const r of which.filter((x) => !given.has(x.thread))) {
      const p = project.get(r.thread) ?? null;
      const programme = find(r, p);
      if (programme !== undefined) {
        given.set(r.thread, programme);
        note(r, programme);
      }
    }
  };
  const pms = open.filter((r) => r.role === "pm");
  // The title takes the braid number's place, not a later one, so what follows from a row's session is settled in one run.
  const byRow = (r: TieRow, p: string | null): string | undefined => {
    const programme = listed(p, r.braid);
    if (r.role !== "pm") {
      return programme;
    }
    const names = programme === undefined ? [] : namedIn(p, r.title);
    const byThread = pmOf(p, idOfThread(r.thread));
    return names.length === 1 ? (byThread ?? names[0]) : (programme ?? byThread);
  };
  pass(open, byRow);
  pass(pms, (r, p) => idsOfRow(r).map((id) => bySession.get(id)).find((s) => s !== undefined && !foreign(s, p)));
  pass(pms, (r, p) => namedIn(p, r.title)[0]);
  const threads = rows.map((row): Tied<TieRow> => {
    const p = project.get(row.thread) ?? null;
    return { row, project: p, programme: settle(row.programme, wrong.has(row.thread), given.get(row.thread), p) };
  });

  // An event: by its own project and braid, else its thread's programme when it names no other braid or project than the thread's.
  // A compaction's braid is a copy of its thread row's, so where the title outranks the thread's braid it follows the thread.
  const byId = new Map(threads.flatMap((t) => idsOfRow(t.row).map((id) => [id, t] as const)));
  const events = (db.prepare("SELECT id, project, programme, braid, actor_thread, kind FROM events").all() as unknown as EventRow[]).map((row): Tied<EventRow> => {
    const actor = row.actor_thread === null ? undefined : byId.get(idOfThread(row.actor_thread));
    const p = named(row.project) ? row.project : (projectOf(row.project, []) ?? actor?.project ?? row.project);
    const isWrong = correct && row.programme !== null && foreign(row.programme, p);
    const same = actor !== undefined && actor.project === p && (row.braid === null || row.braid === actor.row.braid);
    const copied = row.kind === "compaction" && actor?.row.role === "pm" && actor.project === p && row.braid === actor.row.braid && namedIn(actor.project, actor.row.title).length === 1;
    return { row, project: p, programme: settle(row.programme, isWrong, (copied ? undefined : listed(p, row.braid)) ?? (same && actor.programme !== null && !foreign(actor.programme, p) ? actor.programme : undefined), p) };
  });
  return { threads, events };
}

/** Writes the changes of `ties` (the caller holds the transaction); returns how many threads got another programme. */
export function writeTies(db: DatabaseSync, ties: Ties): number {
  const thread = db.prepare("UPDATE threads SET project = ?, programme = ? WHERE thread = ?");
  const calls = db.prepare("UPDATE calls SET project = ? WHERE thread = ? AND project IS NOT ?");
  const event = db.prepare("UPDATE events SET project = ?, programme = ? WHERE id = ?");
  let n = 0;
  for (const t of ties.threads.filter(changed)) {
    thread.run(t.project, t.programme, t.row.thread);
    n += t.programme === t.row.programme ? 0 : 1;
    if (t.project !== t.row.project) {
      calls.run(t.project, t.row.thread, t.project);
    }
  }
  for (const t of ties.events.filter(changed)) {
    event.run(t.project, t.programme, t.row.id);
  }
  return n;
}

/** The lookup of threads without a named project, from T3's own database (read-only) and the names of the transcript folders. */
export function projectFinder(plans: Plans, opts: { readonly t3Path?: string | undefined; readonly configDir?: string | undefined } = {}): ProjectOf {
  const folders = readT3Folders(opts.t3Path ?? t3DbPath());
  const ofFolder = projectOfFolder(plans);
  const ofRoot = new Map([...new Set(folders.values())].map((f) => [f, ofFolder(f)]));
  const ofHash = projectOfHash(plans, opts.configDir ?? claudeConfigDir());
  return (hash, ids) => {
    const folder = ids.map((id) => folders.get(id)).find((f) => f !== undefined);
    return folder !== undefined ? (ofRoot.get(folder) ?? null) : hash === null ? null : (ofHash.get(hash) ?? null);
  };
}

export interface TieOptions {
  readonly home?: string | undefined;
  readonly t3Path?: string | undefined;
  readonly configDir?: string | undefined;
}

/**
 * Fills the project and programme of the threads and events that have none, from the plans of every project in braid's list (without
 * a list, or with one that can't be read: of the checkout `cwd` is in). Run by every collect, so threads titled before their braid
 * stood in a plan, and rows of any project, get theirs later. Nothing stored is taken back. Returns the threads that got a programme.
 */
export function tieProgrammes(db: DatabaseSync, cwd: string, opts: TieOptions = {}): number {
  const home = opts.home ?? braidHome();
  let roots;
  try {
    roots = projectRoots(cwd, home);
  } catch (error) {
    noteFailure(error, home);
    roots = projectRoots(cwd, null);
  }
  const plans = readProjectPlans(roots, db);
  const find = projectFinder(plans, opts);
  return inTransaction(db, () => {
    for (const [key, value] of plans.keep) {
      db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
    }
    return writeTies(db, planTies(db, plans, find, false));
  });
}
