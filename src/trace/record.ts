// Writes a launched or titled thread's row when tracing is on (0132/A). With tracing off it returns before reading anything
// else, so `braid launch` and `braid title` behave and print as before; any failure is counted, never thrown.
import type { DatabaseSync } from "node:sqlite";
import { gitSync } from "../braids/gitio.js";
import { parsePlan, planPath } from "../braids/plan.js";
import { loadReviews } from "../braids/reviews.js";
import { sprinterBraids, tieSprinters, type PlanSource } from "../braids/sprinters.js";
import { braidHome } from "../notify/config.js";
import { noteFailure, traceOn } from "./config.js";
import { openTrace } from "./db.js";
import { upsertThread, type ThreadRow } from "./threads.js";

/** Each `pm/*` plan's slug and Git ref (a local branch wins over its remote); empty when none or unreadable. */
function planRefs(root: string): { slug: string; ref: string }[] {
  const refs = gitSync(root, ["for-each-ref", "--format=%(refname:short)", "refs/heads/pm/", "refs/remotes/origin/pm/"]);
  if (refs.status !== 0) {
    return [];
  }
  const seen = new Set<string>();
  const out: { slug: string; ref: string }[] = [];
  for (const ref of refs.stdout.split("\n").map((l) => l.trim()).filter((l) => l !== "")) {
    const slug = /^(?:origin\/)?pm\/(.+)$/.exec(ref)?.[1];
    if (slug !== undefined && !seen.has(slug)) {
      seen.add(slug);
      out.push({ slug, ref });
    }
  }
  return out;
}

/**
 * Each braid number in a `pm/*` plan, with the plan's programme slug, read from Git; then each braid a sprinter of a running plan's
 * PM works on with no row in any plan (0134, `tieSprinters`). Empty when none or unreadable.
 */
export function programmeMap(root: string): Map<string, string> {
  const plans: PlanSource[] = [];
  for (const { slug, ref } of planRefs(root)) {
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
  const map = new Map<string, string>();
  const tied = tieSprinters(plans, loadReviews(root));
  for (const p of tied) {
    for (const row of p.plan?.rows ?? []) {
      if (row.braid !== null && !map.has(row.braid)) {
        map.set(row.braid, p.slug);
      }
    }
  }
  for (const p of tied) {
    for (const braid of sprinterBraids(p)) {
      if (!map.has(braid)) {
        map.set(braid, p.slug);
      }
    }
  }
  return map;
}

/** The programme slug of the `pm/*` plan that lists braid `number`, read from Git; null when none or unreadable. */
export const programmeOf = (root: string, number: string): string | null => programmeMap(root).get(number) ?? null;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/**
 * Each PM thread id a `pm/*` plan names, with the plan's slug (0132/J): the front-matter `thread:`, the `- Thread:` line of each
 * hand-off under `pm/<slug>/handoffs/`, and any id on a change-log line that mentions a PM thread. The first plan to name an id wins.
 */
export function pmThreadMap(root: string): Map<string, string> {
  const map = new Map<string, string>();
  const add = (id: string | null | undefined, slug: string): void => {
    if (id !== null && id !== undefined && !map.has(id.toLowerCase())) {
      map.set(id.toLowerCase(), slug);
    }
  };
  for (const { slug, ref } of planRefs(root)) {
    const text = gitSync(root, ["show", `${ref}:${planPath(slug)}`]);
    if (text.status !== 0) {
      continue;
    }
    try {
      add(parsePlan(text.stdout, planPath(slug)).thread, slug);
    } catch {
      // an unreadable plan names no thread
    }
    const log = text.stdout.split(/^## Change log\s*$/m)[1] ?? "";
    for (const line of log.split("\n").filter((l) => /\bPM\b.*\bthread\b|\bthread\b.*\bPM\b/i.test(l))) {
      for (const id of line.match(UUID) ?? []) {
        add(id, slug);
      }
    }
    const dir = `${planPath(slug).replace(/\.md$/, "")}/handoffs/`;
    const files = gitSync(root, ["ls-tree", "--name-only", ref, dir]);
    for (const file of files.status === 0 ? files.stdout.split("\n").map((l) => l.trim()).filter((l) => l !== "") : []) {
      const hand = gitSync(root, ["show", `${ref}:${file}`]);
      add(hand.status === 0 ? /^- Thread:\s*(\S+)/im.exec(hand.stdout)?.[1] : null, slug);
    }
  }
  return map;
}

const words = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Fills `threads.programme` where a thread has none: from the plan that lists its braid, and for a PM thread from its T3 thread
 * id (the plan's `thread:`, hand-offs and change log), from the sessions of a PM thread already tied (a resumed session is its
 * own row), and last from the programme slug its title names, spaces or hyphens. Run by `braid trace collect` in a checkout, so
 * the sessions the collector only inferred (older ones, or any not launched through braid) still count toward their programme.
 * Returns the threads updated.
 */
export function tieProgrammes(db: DatabaseSync, root: string): number {
  const map = programmeMap(root);
  const pms = pmThreadMap(root);
  const slugs = [...new Set([...map.values(), ...pms.values()])];
  if (slugs.length === 0) {
    return 0;
  }
  const rows = db.prepare("SELECT thread, sessions, braid, role, title, programme FROM threads").all() as { thread: string; sessions: string | null; braid: string | null; role: string; title: string | null; programme: string | null }[];
  const set = db.prepare("UPDATE threads SET programme = ? WHERE thread = ?");
  const bySession = new Map<string, string>();
  const idOf = (thread: string): string => thread.replace(/^(?:t3|claude):/, "").toLowerCase();
  const tied = new Map<string, string>();
  let n = 0;
  const tie = (r: { thread: string; sessions: string | null }, slug: string | undefined): void => {
    if (slug === undefined) {
      return;
    }
    set.run(slug, r.thread);
    tied.set(r.thread, slug);
    n += 1;
    for (const id of [idOf(r.thread), ...(r.sessions ?? "").split(",").filter((x) => x !== "")]) {
      bySession.set(id.toLowerCase(), slug);
    }
  };
  for (const r of rows) {
    if (r.programme !== null) {
      for (const id of [idOf(r.thread), ...(r.sessions ?? "").split(",").filter((x) => x !== "")]) {
        bySession.set(id.toLowerCase(), r.programme);
      }
    }
  }
  const open = rows.filter((r) => r.programme === null);
  for (const r of open) {
    const number = r.braid === null ? undefined : /^\d{4}/.exec(r.braid)?.[0];
    tie(r, (number === undefined ? undefined : map.get(number)) ?? (r.role === "pm" ? pms.get(idOf(r.thread)) : undefined));
  }
  for (const r of open.filter((x) => x.role === "pm" && !tied.has(x.thread))) {
    // a resumed PM session is its own row: it follows the thread or session already tied
    tie(r, [idOf(r.thread), ...(r.sessions ?? "").split(",")].map((id) => bySession.get(id.toLowerCase())).find((s) => s !== undefined));
  }
  for (const r of open.filter((x) => x.role === "pm" && !tied.has(x.thread))) {
    const title = ` ${words(r.title ?? "")} `;
    tie(r, slugs.find((s) => title.includes(` ${words(s)} `)));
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
