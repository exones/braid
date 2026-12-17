// A programme's plan file (`pm/<slug>.md` on the branch `pm/<slug>`): front matter in the brief's YAML subset,
// which the programme manager writes and the board reads (docs/braids-format.md, "Plan files"). The body is for
// people and is never read. Every error names its line, so `braid check --plan` and the board's "plan unreadable"
// point at what to fix.
import { FormatError, parseFrontMatter, type FrontValue } from "./frontmatter.js";
import { statusWord } from "./brief.js";

export const PLAN_STATES = ["running", "held", "done", "stopped"] as const;
export type PlanState = (typeof PLAN_STATES)[number];

/** A plan row's state (0162, "Already decided" 6): the board's words for where the braid stands. The board reads it from the braid's lane; the file's word is kept for a braid it can't see. */
export const ROW_STATES = ["backlog", "planned", "queued", "running", "held", "done", "dropped"] as const;
export type RowState = (typeof ROW_STATES)[number];

/** The older row words still read ("Already decided" 18): each reads as the new word beside it. */
export const OLD_ROW_STATES: Readonly<Record<string, RowState>> = { "waiting on user": "running", "ready to merge": "running", stopped: "dropped" };

export interface PlanRow {
  /** `P2`: the row's own name, which never changes. */
  readonly row: string;
  /** The braid number (`0006`); null before the braid exists (`-`). */
  readonly braid: string | null;
  readonly title: string;
  readonly state: RowState;
  /** The older word the row was written with (`waiting on user`, `ready to merge`, `stopped`), which `state` reads as; absent for a row in today's words. */
  readonly old?: string;
}

export interface Hold {
  /** When the hold began (ISO). */
  readonly since: string;
  /** The user's words. */
  readonly words: string;
}

export interface QueueEntry {
  /** The braid number (`0006`): for a row item (`P73`), the braid its row names; null while the row names none yet (0171, decision 10). */
  readonly braid: string | null;
  /** The row id the item is written as (`P73`), which it keeps once its row names a braid; absent for an item written as a braid number. */
  readonly row?: string;
  /** When it was queued (ISO); null when the item gives no time (written by hand). */
  readonly since: string | null;
}

export interface Plan {
  /** The slug: the branch is `pm/<slug>`. */
  readonly programme: string;
  readonly title: string;
  /** One line. */
  readonly goal: string;
  /** The PM's T3 thread id; null when not recorded. */
  readonly thread: string | null;
  /** How many braids run at once; null when not recorded. */
  readonly limit: number | null;
  readonly state: PlanState;
  readonly hold: Hold | null;
  readonly next: string | null;
  /** The latest digest, one line. */
  readonly digest: string | null;
  readonly rows: readonly PlanRow[];
  /** The line (0162/B): the braids the runner starts, in order; empty without `queue:`. */
  readonly queue: readonly QueueEntry[];
}

const KEYS = new Set(["programme", "title", "goal", "thread", "limit", "state", "hold", "next", "digest", "rows", "queue"]);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Parses a plan file's text; throws FormatError naming the line of the first problem. */
export function parsePlan(text: string, file: string): Plan {
  const fm = parseFrontMatter(text, file);
  const at = (key: string): string => `line ${fm.lines.get(key) ?? 1}`;
  for (const key of fm.fields.keys()) {
    if (!KEYS.has(key)) {
      throw new FormatError(file, `${at(key)}: unknown key: ${key} (a plan has ${[...KEYS].join(", ")})`);
    }
  }
  // `key:` with nothing after it reads as an empty list; for a one-line field it means empty.
  const scalar = (key: string): string | null => {
    const v: FrontValue | undefined = fm.fields.get(key);
    if (v === undefined || (Array.isArray(v) && v.length === 0)) {
      return null;
    }
    if (typeof v !== "string") {
      throw new FormatError(file, `${at(key)}: ${key} is one line, not a list`);
    }
    const t = v.trim();
    return t === "" || t === "-" ? null : t;
  };
  const required = (key: string): string => {
    const v = scalar(key);
    if (v === null) {
      throw new FormatError(file, fm.lines.has(key) ? `${at(key)}: ${key} must not be empty` : `missing key: ${key}`);
    }
    return v;
  };
  const programme = required("programme");
  if (!SLUG.test(programme)) {
    throw new FormatError(file, `${at("programme")}: programme is the slug of pm/<slug> (lower-case words joined by -); got: ${programme}`);
  }
  const state = required("state");
  if (!(PLAN_STATES as readonly string[]).includes(state)) {
    throw new FormatError(file, `${at("state")}: state is ${PLAN_STATES.join(", ")}; got: ${state}`);
  }
  const limitText = scalar("limit");
  if (limitText !== null && !/^[1-9]\d*$/.test(limitText)) {
    throw new FormatError(file, `${at("limit")}: limit is a whole number of braids; got: ${limitText}`);
  }
  const holdText = scalar("hold");
  let hold: Hold | null = null;
  if (holdText !== null) {
    const m = /^(\S+)\s+(.+)$/.exec(holdText);
    if (m === null || Number.isNaN(Date.parse(m[1] ?? ""))) {
      throw new FormatError(file, `${at("hold")}: hold is "<ISO time> <the user's words>", or empty; got: ${holdText}`);
    }
    hold = { since: new Date(m[1] ?? "").toISOString(), words: (m[2] ?? "").trim() };
  }
  const raw = fm.fields.get("rows") ?? [];
  if (typeof raw === "string") {
    throw new FormatError(file, `${at("rows")}: rows is a list of "P<n> | <braid number or -> | <title> | <state>"`);
  }
  const rowsLine = fm.lines.get("rows") ?? 1;
  // A block list's items follow the key's line; an inline list stays on it.
  const itemLines = rowLines(text, rowsLine);
  const rows = raw.map((r, i) => {
    const where = `line ${itemLines[i] ?? rowsLine}`;
    const parts = r.split("|").map((p) => p.trim());
    if (parts.length !== 4) {
      throw new FormatError(file, `${where}: a row is "P<n> | <braid number or -> | <title> | <state>"; got: ${r}`);
    }
    const [row = "", braid = "", title = "", st = ""] = parts;
    if (!/^P\d+$/.test(row)) {
      throw new FormatError(file, `${where}: a row's name is P<n>; got: ${row}`);
    }
    if (braid !== "-" && !/^\d{4}$/.test(braid)) {
      throw new FormatError(file, `${where}: a row's braid is a four-digit number or -; got: ${braid}`);
    }
    if (title === "") {
      throw new FormatError(file, `${where}: a row's title must not be empty`);
    }
    const old = Object.hasOwn(OLD_ROW_STATES, st) ? st : undefined;
    if (old === undefined && !(ROW_STATES as readonly string[]).includes(st)) {
      throw new FormatError(file, `${where}: a row's state is ${ROW_STATES.join(", ")}; got: ${st}`);
    }
    return { row, braid: braid === "-" ? null : braid, title, state: old === undefined ? (st as RowState) : (OLD_ROW_STATES[old] as RowState), ...(old === undefined ? {} : { old }) };
  });
  const seen = new Set<string>();
  for (const r of rows) {
    if (r.braid !== null && seen.has(r.braid)) {
      throw new FormatError(file, `line ${rowsLine}: braid ${r.braid} is in two rows`);
    }
    if (r.braid !== null) {
      seen.add(r.braid);
    }
  }
  const queue = parseQueue(fm.fields.get("queue"), fm.lines.get("queue") ?? 1, text, file, rows);
  return { programme, title: required("title"), goal: required("goal"), thread: scalar("thread"), limit: limitText === null ? null : Number(limitText), state: state as PlanState, hold, next: scalar("next"), digest: scalar("digest"), rows, queue };
}

/**
 * The `queue:` list (0162/B): each item `<braid number> [<ISO time>]` of a braid of the rows, or `P<n> [<ISO time>]` of a row (0171,
 * decision 10), read as its row's braid once the row names one. A braid is in it once, whether by its number or its row.
 */
function parseQueue(raw: FrontValue | undefined, keyLine: number, text: string, file: string, rows: readonly PlanRow[]): QueueEntry[] {
  if (raw === undefined) {
    return [];
  }
  if (typeof raw === "string") {
    if (raw.trim() === "" || raw.trim() === "-") {
      return [];
    }
    throw new FormatError(file, `line ${keyLine}: queue is a list of braid numbers or row ids, first in line first`);
  }
  const itemLines = rowLines(text, keyLine);
  const seen = new Set<string>();
  return raw.map((item, i) => {
    const where = `line ${itemLines[i] ?? keyLine}`;
    const m = /^(\d{1,4}|P\d+)(?:\s+(\S+))?$/.exec(item.trim());
    if (m === null) {
      throw new FormatError(file, `${where}: a queue item is "<braid number or row id> [<ISO time it was queued>]"; got: ${item}`);
    }
    const id = m[1] ?? "";
    const time = m[2];
    if (time !== undefined && (!/^\d{4}-\d{2}-\d{2}/.test(time) || Number.isNaN(Date.parse(time)))) {
      throw new FormatError(file, `${where}: a queue item's time is an ISO time; got: ${time}`);
    }
    const since = time === undefined ? null : new Date(time).toISOString();
    if (id.startsWith("P")) {
      const row = rows.find((r) => r.row === id);
      if (row === undefined) {
        throw new FormatError(file, `${where}: row ${id} is in the queue but not in rows; queue only rows of this plan`);
      }
      for (const key of [id, ...(row.braid === null ? [] : [row.braid])]) {
        if (seen.has(key)) {
          throw new FormatError(file, `${where}: ${key === id ? `row ${id}` : `braid ${key} (row ${id})`} is in the queue twice`);
        }
        seen.add(key);
      }
      return { braid: row.braid, row: id, since };
    }
    const braid = id.padStart(4, "0");
    if (seen.has(braid)) {
      throw new FormatError(file, `${where}: braid ${braid} is in the queue twice`);
    }
    seen.add(braid);
    if (!rows.some((r) => r.braid === braid)) {
      throw new FormatError(file, `${where}: braid ${braid} is in the queue but in no row; queue only braids of this plan`);
    }
    return { braid, since };
  });
}

/** What an item of the line is named by: its row id when written so (`P73`), else its braid number. */
export const entryId = (e: QueueEntry): string => e.row ?? e.braid ?? "";

/** Whether `id` (a braid number or a row id) names this item: its braid, or the row it is written as. */
export const isEntry = (e: QueueEntry, id: string): boolean => e.braid === id || (e.row !== undefined && e.row === id);

/**
 * Why a braid of status `status` can't stand in the line, or null when it can (0171, decision 1): Planned and Working can; a row item's
 * braid may also be Backlog (its row is being planned, decision 10); Done and Dropped never. An unknown status (a braid not in the
 * working tree) is not refused.
 */
export function queueRefusal(stored: string | undefined, rowItem: boolean): string | null {
  const status = stored === undefined ? undefined : (statusWord(stored) ?? stored);
  if (status === undefined || status === "Planned" || status === "Working" || (rowItem && status === "Backlog")) {
    return null;
  }
  return status === "Backlog" ? "Backlog, not planned yet (queue its row, P<n>, to hold a place while it is planned)" : `${status}`;
}

/** A queue item as `setQueue` writes it: the row id it was written as, else the braid. */
const queueItem = (e: QueueEntry): string => (e.since === null ? entryId(e) : `${entryId(e)} ${e.since}`);
/**
 * The plan file's text with its `queue:` list replaced by `queue` (0162/B): only the `queue:` key and its items change, or the key is
 * added as the last line of the front matter. Every other line, and the file's line endings, stay as they were.
 */
export function setQueue(text: string, queue: readonly QueueEntry[]): string {
  const eol = /\r\n/.test(text) ? "\r\n" : "\n";
  const bom = text.charCodeAt(0) === 0xfeff ? text.slice(0, 1) : "";
  const all = text.slice(bom.length).split(/\r?\n/);
  const end = all.indexOf("---", 1);
  if (all[0] !== "---" || end === -1) {
    throw new FormatError(planPath("?"), "the front matter is not between --- lines");
  }
  const block = queue.length === 0 ? ["queue:"] : ["queue:", ...queue.map((e) => `  - ${queueItem(e)}`)];
  const at = all.findIndex((l, i) => i > 0 && i < end && /^queue:/.test(l));
  if (at === -1) {
    all.splice(end, 0, ...block);
  } else {
    let stop = at + 1;
    while (stop < end && /^\s+-\s/.test(all[stop] ?? "")) {
      stop++;
    }
    all.splice(at, stop - at, ...block);
  }
  return bom + all.join(eol);
}

/** The 1-based lines of a block list's items after the key on `keyLine`. */
function rowLines(text: string, keyLine: number): number[] {
  const all = text.replace(/^﻿/, "").split(/\r?\n/);
  const out: number[] = [];
  for (let i = keyLine; i < all.length; i++) {
    const line = all[i] ?? "";
    if (line === "---" || /^[a-z]/.test(line)) {
      break;
    }
    if (/^\s+-\s/.test(line)) {
      out.push(i + 1);
    }
  }
  return out;
}

/** The plan file's path on its branch. */
export const planPath = (slug: string): string => `pm/${slug}.md`;

/** What a row shows: the board's states, read from the braid's lane (`held` and `queued` come from its Held and Queued lanes). */
export type ShownState = RowState;

/**
 * A row's state as the board reads it (0086/G, 0162/D): a row that names a braid on the board takes its state from the braid's lane
 * (Done: done, or dropped when it was dropped; Held: held; Queued: queued; Needs You or Working: running; Not started: planned or backlog by its
 * section), a row with no braid reads as written (backlog or planned, else planned). A hand-kept `dropped` stays dropped. A braid the board
 * doesn't hold (`lane` null) keeps the plan's own state, so an older plan with its braids archived still reads. `section` is the braid card's
 * Not started section and `dropped` whether it was dropped; both are only read for the lanes they belong to.
 */
export function shownState(row: Pick<PlanRow, "braid" | "state">, lane: string | null, section: string | null = null, dropped = false): ShownState {
  if (row.state === "dropped") {
    return "dropped";
  }
  if (row.braid === null) {
    return row.state === "backlog" ? "backlog" : "planned";
  }
  switch (lane) {
    case "Done":
      return dropped ? "dropped" : "done";
    case "Held":
      return "held";
    case "Queued":
      return "queued";
    case "Waiting":
    case "In Progress":
      return "running";
    case "To Do":
      return section === "Backlog" ? "backlog" : "planned";
    default:
      return row.state;
  }
}

/**
 * What `braid check --plan` notes (0086/G): a row's hand-kept state the board ignores. `done` maps each braid of the working
 * tree to whether it is Done, or `"dropped"` (a braid not in it isn't checked; null: none known, so only rows without a braid are checked). The check still passes.
 * `notDoneKnown` false: `done` was read offline (the record, no GitHub), so a braid not Done there may still be Done by a merged
 * PR, and a row that says done isn't judged (0174/A).
 */
export function planNotes(plan: Plan, done: ReadonlyMap<string, boolean | "dropped"> | null, notDoneKnown = true): string[] {
  const notes: string[] = [];
  for (const r of plan.rows) {
    // An older word reads as its new one (0162, "Already decided" 18): said once, whatever else the row says.
    if (r.old !== undefined) {
      notes.push(`row ${r.row} says ${r.old}, an older state: the board reads it ${r.state}${r.old === "stopped" ? "" : " (Needs You shows in the braid's lane)"}; write ${r.state}`);
    }
    if (r.state === "dropped") {
      // 0174/A (r2v7): a row the PM drops without braid drop leaves its braid open, and the board reads the braid.
      const is = r.braid === null || done === null ? undefined : done.get(r.braid);
      if (is === true) {
        notes.push(`row ${r.row} says dropped but braid ${r.braid ?? ""} is Done: the board reads it done; write done`);
      } else if (is === false) {
        notes.push(`row ${r.row} says dropped but braid ${r.braid ?? ""} is not Dropped: the board reads the row from the braid's lane; record the drop with braid drop ${r.braid ?? ""} --why "<reason>"`);
      }
      continue;
    }
    if (r.braid === null) {
      if (r.state !== "planned" && r.state !== "backlog") {
        notes.push(`row ${r.row} says ${r.state} but names no braid: the board reads it planned`);
      }
      continue;
    }
    if (done === null) {
      continue;
    }
    const isDone = done.get(r.braid);
    if (isDone === undefined) {
      continue;
    }
    if (isDone === "dropped") {
      // A dropped braid is finished, not merged (0162/A): its row says dropped, kept by hand.
      notes.push(`row ${r.row} says ${r.state} but braid ${r.braid} is Dropped: the board reads the row dropped from the braid; write dropped`);
    } else if (isDone && r.state !== "done") {
      notes.push(`row ${r.row} says ${r.state} but braid ${r.braid} is Done: the board reads it done`);
    } else if (!isDone && r.state === "done" && notDoneKnown) {
      notes.push(`row ${r.row} says done but braid ${r.braid} is not Done: the board reads it from the braid's lane`);
    }
  }
  return notes;
}
