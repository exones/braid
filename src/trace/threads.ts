// The `threads` rows (0132): a thread is tied to its project, programme, braid, strand and role at launch (`braid launch
// --child`) or when titled (`braid title --role`); any other session is inferred from its title and first message and
// marked so. A weaker tie never overwrites a stronger one: launch > title > inferred.
import type { DatabaseSync } from "node:sqlite";
import { parseThreadTitle } from "../braids/title.js";
import { threadOf } from "../usage/transcripts.js";

export const TRACE_ROLES = ["pm", "coordinator", "worker", "reviewer", "researcher", "checker", "sprinter", "unknown"] as const;
export type TraceRole = (typeof TRACE_ROLES)[number];
export type Tie = "launch" | "title" | "inferred";

const RANK: Record<Tie, number> = { inferred: 0, title: 1, launch: 2 };

/** A title role (`review`, `research`) or a launch role as the trace names it. */
export function traceRole(role: string): TraceRole {
  const named: Record<string, TraceRole> = { review: "reviewer", research: "researcher", reviewer: "reviewer", researcher: "researcher" };
  const r = named[role] ?? role;
  return (TRACE_ROLES as readonly string[]).includes(r) ? (r as TraceRole) : "unknown";
}

export interface ThreadRow {
  /** The T3 thread id; `title:<title>` for a titled thread whose id isn't known; `claude:<session>` for an inferred session. */
  readonly thread: string;
  readonly sessions?: readonly string[];
  readonly project?: string | null;
  readonly programme?: string | null;
  readonly braid?: string | null;
  readonly strand?: string | null;
  readonly role: TraceRole;
  readonly provider?: string | null;
  readonly model?: string | null;
  /** The settings as JSON (`{"effort":"high"}`): names and values only. */
  readonly settings?: string | null;
  readonly title?: string | null;
  readonly tied: Tie;
  readonly at: number;
}

/** A project the collector knows only as the hash of a folder or of T3's project id, until a tie names the repository. */
export const isProjectHash = (project: string): boolean => /^(?:claude|t3|codex)-[0-9a-f]{12}$/.test(project);

const splitSessions = (s: string | null | undefined): string[] => (s === null || s === undefined || s === "" ? [] : s.split(","));

/** Writes or merges the row: known fields fill gaps, a stronger or equal tie replaces the tied fields, sessions are unioned. */
export function upsertThread(db: DatabaseSync, row: ThreadRow): void {
  const had = db.prepare("SELECT * FROM threads WHERE thread = ?").get(row.thread) as Record<string, string | number | null> | undefined;
  const sessions = [...new Set([...splitSessions(had?.sessions as string | null), ...(row.sessions ?? [])])].join(",");
  if (had === undefined) {
    db.prepare(
      "INSERT INTO threads (thread, sessions, project, programme, braid, strand, role, provider, model, settings, title, tied, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(row.thread, sessions, row.project ?? null, row.programme ?? null, row.braid ?? null, row.strand ?? null, row.role, row.provider ?? null, row.model ?? null, row.settings ?? null, row.title ?? null, row.tied, row.at, row.at);
    return;
  }
  const wins = RANK[row.tied] >= RANK[(had.tied as Tie) ?? "inferred"];
  const pick = (key: keyof ThreadRow & string): string | number | null => {
    const mine = (row as unknown as Record<string, string | null | undefined>)[key];
    const theirs = had[key] ?? null;
    // A hash never replaces a repository's name.
    if (mine === undefined || mine === null || (key === "project" && theirs !== null && isProjectHash(mine) && !isProjectHash(String(theirs)))) {
      return theirs;
    }
    return wins || theirs === null ? mine : theirs;
  };
  const role = wins && row.role !== "unknown" ? row.role : (had.role as string);
  db.prepare(
    "UPDATE threads SET sessions = ?, project = ?, programme = ?, braid = ?, strand = ?, role = ?, provider = ?, model = ?, settings = ?, title = ?, tied = ?, first_seen = MIN(first_seen, ?), last_seen = MAX(last_seen, ?) WHERE thread = ?",
  ).run(sessions, pick("project"), pick("programme"), pick("braid"), pick("strand"), role, pick("provider"), pick("model"), pick("settings"), pick("title"), wins ? row.tied : (had.tied as string), row.at, row.at, row.thread);
}

/** What a title or first message says about a session: role and item. */
export interface Inferred {
  readonly role: TraceRole;
  readonly braid: string | null;
  readonly strand: string | null;
  readonly project: string | null;
}

const WORDS: readonly [RegExp, TraceRole][] = [
  [/\bsprinter\b/i, "sprinter"],
  [/\b(?:checks?|checker)\b/i, "checker"],
  [/\b(?:pm|programme manager|braid-pm)\b/i, "pm"],
  [/\breview(?:er)?\b/i, "reviewer"],
  [/\bresearch(?:er)?\b/i, "researcher"],
  [/\bcoordinator\b/i, "coordinator"],
  [/\bworker\b/i, "worker"],
];

const itemOf = (id: string | null): { braid: string | null; strand: string | null } => {
  const m = id === null ? null : /^(\d{4})(?:\/([A-Z]{1,2}))?$/.exec(id);
  return m === null ? { braid: null, strand: null } : { braid: m[1] ?? null, strand: m[2] ?? null };
};

/** The role and item from a session's title (a braid thread title first), else its first message; `unknown` when neither says. */
export function inferThread(title: string | null, hint: string | null, first: string | null = null): Inferred {
  const parsed = title === null ? null : parseThreadTitle(title.replace(/(?:\.\.\.|…)$/, ""));
  if (parsed !== null) {
    return { role: traceRole(parsed.role), ...itemOf(parsed.id), project: parsed.repo };
  }
  // `braid 0012/A` from the first message (`threadOf`), or a title that names one.
  const named = /^braid (\d{4}(?:\/[A-Z]{1,2})?)$/.exec(hint ?? "")?.[1] ?? /\b(\d{4}(?:\/[A-Z]{1,2})?)\b/.exec(title ?? "")?.[1] ?? null;
  const text = `${title ?? ""}\n${(first ?? "").slice(0, 400)}`;
  const role = WORDS.find(([re]) => re.test(text))?.[1] ?? "unknown";
  return { role, ...itemOf(named), project: null };
}

/** The hint stored for a session: what `threadOf` finds in its first message (a braid id, `launched by <id>`, a thread id), ids only. */
export const hintOf = (first: string | null): string | null => (first === null ? null : threadOf(first));

/** The role words of a first message, kept as a label (never the text): the role the message assigns, or null. */
export function roleWordOf(first: string | null): TraceRole | null {
  if (first === null) {
    return null;
  }
  const m = /You are (?:the |a )?(?:braid )?(worker|reviewer|researcher|sprinter|coordinator)\b/i.exec(first.slice(0, 2000));
  return m === null ? null : traceRole((m[1] ?? "").toLowerCase());
}
