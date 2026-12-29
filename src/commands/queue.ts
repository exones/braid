// `braid queue` (0162/B, 0171): the queue is one ordered list, `queue:` in a programme's plan file on `pm/<slug>`
// (src/braids/planqueue.ts). `braid queue <n> [--at k]` puts a Planned or started braid of a programme in its line (`P<n>`: a row with
// no braid yet holds a place), `braid unqueue <n>` takes it out, `braid queue` shows the lines, `--order a,b,c` reorders one and
// `--take` gives the runner the first startable one, saying start or continue, and removes it; each change is one commit to
// `pm/<slug>`. A braid outside any programme has no queue.
//
// The coordinator's wait for the PM's go (a slot) is a place in the line since 0171: `braid wait <n> --for pm` (and the old
// `braid queue <n> "<what>" --for pm`) writes the line, `pmWaitCommand` below. The records it wrote before (a queued request on
// `braid-records`, `isQueued`) are still read: Queued after the line, taken after it by `--take`, lifted by `--lift` and a launch.
import { fetchBranch, onClick } from "../braids/gitbranch.js";
import { noteOldCopy } from "../trace/nochange.js";
import { age, isQueued, isWait, liftQueue, loadRecord, loadRequests, REQUESTS, type Request, type Who } from "../braids/requests.js";
import { loadLifecycle } from "../braids/lifecycle.js";
import { UsageError } from "./usage-error.js";
import { parse, readText, str } from "./edit.js";
import { hostThread, itemId, type RequestOptions } from "./requests.js";
import { checkPublicText } from "../braids/private-text.js";
import { readPlansSync, type PlanRead } from "../board/plans.js";
import { planRuns } from "../braids/sprinters.js";
import { loadKnownBraids } from "../braids/branches.js";
import { liveDeciding, recordStatuses } from "./braids.js";
import { runGh, type GhRunner } from "../board/github.js";
import { BY_COORDINATOR, BY_GO, BY_PM, behindNote, editQueue, insertAt, QueueRefusal, type QueueOp, type QueueWrite } from "../braids/planqueue.js";
import { dependencyBlock, finished, statusWord, type Status } from "../braids/brief.js";
import { entryId, isEntry, queueRefusal } from "../braids/plan.js";
import { outsideRecords, progressOf } from "../board/model.js";
import { braidOfId } from "../board/waits.js";
import type { Braid, Item } from "../braids/store.js";
import { holdsAt } from "../braids/holds.js";
import { reasonOf } from "../braids/pauses.js";
import { limitsCommand } from "./limits.js";
import type { Plan, PlanRow, QueueEntry } from "../braids/plan.js";
import { linesOf } from "../pace/read.js";
import { paceMode } from "../pace/state.js";
import { answeredAt, goingOn, nextStart } from "../pace/taken.js";
import { logTake, noPlaceWords, projectName, reserveTurn, uncheckedWords, type Ask, type GateOptions, type Reserved } from "../pace/gate.js";
import { loadReviews } from "../braids/reviews.js";
import { logTimes } from "../braids/stale.js";
import type { Said } from "./inbox.js";

const USAGE =
  "usage: braid queue [--programme <slug>] | braid queue <number>|P<row> [--at <place>] [--programme <slug>] | braid queue --order <n>|P<row>,... [--programme <slug>] | braid queue --take [<number> [--over-places]] [--programme <slug>]  (a Planned or started braid, or a row with no braid yet; braid unqueue <number>|P<row> takes one out; a coordinator's own wait for a slot is braid wait <number> --for pm)";

const PM_WAIT_USAGE = 'usage: braid wait <number> ["<what it waits for>"] --for pm [--at <place>] [--thread <id>] | braid wait <number> --lift [--by pm|coordinator]';

/** `2026-12-08 18:00Z`. */
const stamp = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)}Z`;

const warned = (warning: string | null): string => (warning === null ? "" : `warning: ${warning}\n`);

export interface QueueOptions extends RequestOptions {
  readonly gh?: GhRunner;
  /** Whether the coordinator provider is paused for a limit (`--take` skips everything then); default: `braid limits --role coordinator`. */
  readonly limited?: () => boolean;
  /** Where `pace.json` and the board's leases are read (default `~/.braid`). */
  readonly home?: string;
}

/** What a wait waits on, as the board's badge says it: the PM, a braid, a time. */
function waitsOn(r: Request): string {
  if (isQueued(r)) {
    return "the PM's go";
  }
  if (r.to === "self") {
    return `until ${r.doneWhen.startsWith("time:") ? stamp(r.doneWhen.slice(5)) : r.doneWhen}`;
  }
  return `braid ${r.to ?? "?"}`;
}

/**
 * The open waits (`braid wait` with no number), oldest first: the PM's go, another braid, a time. The thread column is the whole
 * thread id, so an agent can copy it into `--thread` or a T3 tool (leftover 2026-12-14-qbnw).
 */
export function waitList(requests: readonly Request[], now: Date): string {
  const open = requests.filter((r) => r.state === "open" && /^\d{4}/.test(r.id) && (isQueued(r) || isWait(r))).sort((a, b) => a.at.localeCompare(b.at));
  if (open.length === 0) {
    return "No braid waits.\n";
  }
  const rows = open.map((r) => {
    const until = isQueued(r) && r.queue.until !== null ? `${stamp(r.queue.until)}${now.getTime() >= Date.parse(r.queue.until) ? " (passed)" : ""}` : "-";
    return [r.id, waitsOn(r), `${stamp(r.at)} (${age(r.at, now)})`, until, r.thread ?? "-", r.text];
  });
  const head = ["Item", "Waits on", "Since", "Until", "Thread", "What"];
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((row) => (row[i] ?? "").length)));
  const line = (cells: readonly string[]): string => cells.map((cell, i) => (i === cells.length - 1 ? cell : cell.padEnd(widths[i] ?? 0))).join("  ").trimEnd();
  const pm = open.filter(isQueued).length;
  return `${[line(head), ...rows.map(line)].join("\n")}\n${open.length} waiting${pm === 0 ? "" : `, ${pm} for the PM's go`}.\n`;
}

/** Who lifts a wait for the PM: `--by pm|coordinator`, the coordinator when not given. */
function liftedBy(values: Parameters<typeof str>[0]): Who {
  const by = str(values, "by") ?? "coordinator";
  if (by !== "pm" && by !== "coordinator") {
    throw new UsageError(`--by is pm or coordinator; got: ${by}`);
  }
  return by;
}

/**
 * The coordinator's wait for the PM's go (0171, decision 6): `<number> ["<what>"] --for pm [--at <place>]` puts the braid in its programme's
 * line (the end by default), as one commit whose subject says it was the coordinator's, and writes no wait record. `<number> --lift
 * [--by]` closes a record written before 0171. `braid wait <n> --for pm` and the old `braid queue <n> … --for pm` both come here.
 */
export function pmWaitCommand(root: string, args: readonly string[], opts: RequestOptions = {}): string {
  const { positionals, values } = parse("braid wait", args, { for: { type: "string" }, until: { type: "string" }, thread: { type: "string" }, lift: { type: "boolean" }, by: { type: "string" }, file: { type: "string" }, at: { type: "string" } });
  const now = (opts.now ?? (() => new Date()))();
  if (positionals.length === 0) {
    throw new UsageError(PM_WAIT_USAGE);
  }
  const number = itemId(root, positionals[0], "braid wait");
  if (number.includes("/")) {
    throw new UsageError(`a wait for the PM's go takes a braid number, not a strand (${number}): the braid waits, its strands with it; nothing changed`);
  }
  if (values["lift"] === true) {
    if (positionals.length !== 1 || str(values, "for") !== undefined || str(values, "until") !== undefined || str(values, "at") !== undefined) {
      throw new UsageError(PM_WAIT_USAGE);
    }
    const by = liftedBy(values);
    const lift = () => liftQueue(root, number, by, `lifted by the ${by === "pm" ? "PM" : "coordinator"}`, now);
    let out = lift();
    if (out.lifted.length === 0) {
      // "No open wait" is only said of the record as origin has it (0097/N).
      const fetched = fetchBranch(root, REQUESTS);
      if (fetched.state === "offline") {
        noteOldCopy(REQUESTS.branch, fetched.why);
      }
      out = lift();
    }
    return out.lifted.length === 0 ? `${number} has no open wait for the PM's go; nothing changed\n` : `Lifted the wait of ${number} for the PM's go (by the ${by === "pm" ? "PM" : "coordinator"}): ${out.lifted.join(", ")}.\n${warned(out.warning)}`;
  }
  if (str(values, "by") !== undefined) {
    throw new UsageError("--by goes with --lift; a wait is the coordinator's");
  }
  const file = str(values, "file");
  if (positionals.length > (file === undefined ? 2 : 1)) {
    throw new UsageError(PM_WAIT_USAGE);
  }
  const text = (file === undefined ? (positionals[1] ?? "") : readText({ file })).replace(/\s+/g, " ").trim();
  if (str(values, "for") !== "pm") {
    throw new UsageError(`braid wait: --for pm (the PM's go) is the one reason here; got: ${str(values, "for") ?? "nothing"}; nothing changed`);
  }
  // 0171, decision 6: the line's items have no room for a reminder time, so --until with --for pm is refused.
  if (str(values, "until") !== undefined) {
    throw new UsageError(`braid wait --for pm puts ${number} in its programme's line, which keeps no until time: the PM takes it in line order. For a time, wait on it alone: braid wait ${number} --until <time> --thread <id>; nothing changed`);
  }
  const atRaw = placeArg(values);
  const p = programmes(root, undefined).filter((x) => x.plan.rows.some((r) => r.braid === number));
  if (p.length !== 1) {
    throw new UsageError(
      p.length === 0
        ? `${number} is in no running programme, so it has no line to wait in for the PM's go: wait on a time (braid wait ${number} --until <time> --thread <id>) or ask the PM (braid ask ${number} "<what>" --to pm --thread <id>); nothing changed`
        : `${number} is in the rows of ${p.map((x) => `pm/${x.slug}`).join(" and ")} (braid check --plan refuses a braid in two plans); nothing changed`,
    );
  }
  const prog = p[0] as PlanRead & { readonly plan: Plan };
  checkPublicText(root, `pm/${prog.slug}`, [["what the braid waits for", text]], "nothing changed");
  const { title } = queueableCheck(root, number, opts.gh ?? runGh);
  const said = text === "" ? "" : `: ${text.slice(0, 80)}`;
  let was = 0;
  const w = edit(root, prog.slug, (plan) => {
    was = placeOf(plan.queue, number);
    if (was > 0) {
      return { queue: plan.queue, message: "" };
    }
    const queue = insertAt(plan.queue, { braid: number, since: now.toISOString() }, atRaw);
    return { queue, message: `queue ${number} at ${placeOf(queue, number)}${said}${BY_COORDINATOR}` };
  }, { env: {} });
  if (was > 0) {
    return `${number} (${title}) is already in the line of pm/${prog.slug}, at place ${was} of ${w.plan.queue.length}: it waits there for the PM's continue; nothing changed.\n`;
  }
  return `${number} (${title}) waits in the line of pm/${prog.slug} for the PM's go, at place ${placeOf(w.plan.queue, number)} of ${w.plan.queue.length} (${sha(w)}): finish the current step to its PR and start nothing new; the PM's continue resumes it.\n${behindNote(w, prog.slug)}`;
}

/** The old `braid queue` forms that recorded the wait for the PM's go: a second word, `--for`, `--until`, `--lift`, `--by`, `--thread` or `--file`. */
export function oldQueueForm(args: readonly string[]): string | null {
  const flags = ["--for", "--until", "--lift", "--by", "--thread", "--file"];
  const words = args.filter((a, i) => !a.startsWith("-") && !(i > 0 && ["--for", "--until", "--by", "--thread", "--file", "--at", "--order", "--programme"].includes(args[i - 1] ?? "")));
  if (!args.some((a) => flags.some((f) => a === f || a.startsWith(`${f}=`))) && words.length < 2) {
    return null;
  }
  const n = /^\d{1,4}$/.test(words[0] ?? "") ? (words[0] ?? "").padStart(4, "0") : (words[0] ?? "<number>");
  return args.includes("--lift") ? `note: braid queue ${n} --lift is now braid wait ${n} --lift` : `note: braid queue ${n} "<what>" --for pm is now braid wait ${n} "<what>" --for pm (both put it in its programme's line)`;
}

/** What names an item of the line: a braid number (`0006` from `6`) or a row id (`P73`); a strand id or anything else is refused. */
function lineId(raw: string | undefined, command: string): string {
  if (raw !== undefined && /^\d{1,4}\/[A-Za-z]{1,2}$/.test(raw)) {
    throw new UsageError(`${command} takes a braid number, not a strand (${raw}): a braid is queued, its strands with it; nothing changed`);
  }
  if (raw !== undefined && /^[Pp]\d+$/.test(raw)) {
    return raw.toUpperCase();
  }
  if (raw === undefined || !/^\d{1,4}$/.test(raw)) {
    throw new UsageError(USAGE);
  }
  return raw.padStart(4, "0");
}

const isRow = (id: string): boolean => id.startsWith("P");

/** `--at <place>`: a place in the line, 1 for first; undefined when not given. */
function placeArg(values: Parameters<typeof str>[0]): number | undefined {
  const raw = str(values, "at");
  if (raw !== undefined && !/^[1-9]\d*$/.test(raw)) {
    throw new UsageError(`--at is a place in the line, 1 for first; got: ${raw}`);
  }
  return raw === undefined ? undefined : Number(raw);
}

/** The running programmes, or the one `--programme` names. */
function programmes(root: string, slug: string | undefined): (PlanRead & { readonly plan: Plan })[] {
  const plans = readPlansSync(root).filter((p): p is PlanRead & { readonly plan: Plan } => planRuns(p.plan));
  if (slug === undefined) {
    return plans;
  }
  const one = plans.filter((p) => p.slug === slug);
  if (one.length === 0) {
    throw new UsageError(`no running programme pm/${slug}; nothing changed`);
  }
  return one;
}

/** The programme whose rows name the braid, or the row (`P73`). */
function programmeOf(root: string, id: string, slug: string | undefined): PlanRead & { readonly plan: Plan } {
  const runs = programmes(root, slug).filter((p) => p.plan.rows.some((r) => (isRow(id) ? r.row === id : r.braid === id)));
  if (runs.length === 0) {
    throw new UsageError(
      isRow(id)
        ? `no running programme${slug === undefined ? "" : ` pm/${slug}`} has a row ${id}; nothing changed`
        : `no programme runs ${id}${slug === undefined ? "" : ` in pm/${slug}`}: start it with braid launch or the board's Start; a braid outside a programme has no queue; nothing changed`,
    );
  }
  if (runs.length > 1) {
    throw new UsageError(`${id} is in the rows of ${runs.map((p) => `pm/${p.slug}`).join(" and ")}; give --programme <slug> (braid check --plan refuses a braid in two plans); nothing changed`);
  }
  return runs[0] as PlanRead & { readonly plan: Plan };
}

/** Runs a queue change, a refusal on the fetched tip as a usage error. */
function edit(root: string, slug: string, op: QueueOp, opts: RequestOptions = {}): QueueWrite {
  // The PM's own change says so in its commit subject, so the board wakes nobody for it (0162/H).
  const me = hostThread(opts);
  // Every braid that was in the line before the write or is in it after.
  let touched: string[] = [];
  let pm = false;
  const braidsOf = (queue: readonly QueueEntry[]): string[] => queue.flatMap((e) => (e.braid === null ? [] : [e.braid]));
  const marked: QueueOp = (plan) => {
    const r = op(plan);
    pm = me !== null && plan.thread === me;
    touched = [...braidsOf(plan.queue), ...braidsOf(r.queue)];
    return pm ? { ...r, message: `${r.message}${BY_PM}` } : r;
  };
  try {
    const written = editQueue(root, slug, marked);
    liftInLine(root, slug, touched, pm ? "pm" : "user");
    return written;
  } catch (error) {
    if (error instanceof QueueRefusal) {
      throw new UsageError(error.message);
    }
    throw error;
  }
}

/**
 * A braid the line holds, or held until this write, has no wait record from before 0171 left open (decision 7): else the take after it
 * would find the braid again outside the line. Every line write goes through `edit`, so this is the one place.
 */
export function liftInLine(root: string, slug: string, braids: readonly string[], who: Who): void {
  // One read of the requests for the whole line; only a braid with an open wait is written.
  let requests: ReturnType<typeof loadRequests> = [];
  try {
    requests = loadRequests(root);
  } catch (error) {
    process.stderr.write(`warning: waits for the PM's go couldn't be read (${error instanceof Error ? error.message : String(error)})\n`);
  }
  const waiting = new Set(requests.filter((r) => isQueued(r)).map((r) => r.id.slice(0, 4)));
  for (const n of new Set(braids.filter((b) => waiting.has(b)))) {
    try {
      liftQueue(root, n, who, `in the line of pm/${slug}`, new Date(), requests);
    } catch (error) {
      process.stderr.write(`warning: the wait of ${n} for the PM's go couldn't be lifted (${error instanceof Error ? error.message : String(error)}); run braid wait ${n} --lift\n`);
    }
  }
}

/** The waits a board's click still has to lift after its line was written (0204/C): those of every braid in a line, as any line write lifts them. */
export function liftLines(root: string): void {
  for (const p of programmes(root, undefined)) {
    liftInLine(root, p.slug, p.plan.queue.flatMap((e) => (e.braid === null ? [] : [e.braid])), "user");
  }
}

const sha = (w: QueueWrite): string => (w.commit === null ? "no change" : w.commit.slice(0, 7));

/** The 1-based place of the item a braid number or row id names; 0 when it isn't in the line. */
const placeOf = (queue: readonly QueueEntry[], ...ids: readonly (string | null)[]): number => queue.findIndex((e) => ids.some((id) => id !== null && isEntry(e, id))) + 1;

/** An item of the line in words: `0042`, `P73 → 0042`, `P73 · not planned yet`. */
const named = (e: QueueEntry): string => (e.row === undefined ? (e.braid ?? "") : e.braid === null ? `${e.row} · not planned yet` : `${e.row} → ${e.braid}`);

/** `braid queue` with no number: each running programme's line, first in line first. */
function lines(root: string, slug: string | undefined, now: Date): string {
  const plans = programmes(root, slug);
  if (plans.length === 0) {
    return "No programme runs here: a queue belongs to a programme's plan (pm/<slug>).\n";
  }
  const out: string[] = [];
  for (const p of plans) {
    const q = p.plan.queue;
    if (q.length === 0) {
      out.push(`pm/${p.slug} (${p.plan.title}): the line is empty.`);
      continue;
    }
    const title = (e: QueueEntry) => p.plan.rows.find((r) => (e.row !== undefined ? r.row === e.row : r.braid === e.braid))?.title ?? "";
    const rows = q.map((e, i) => [String(i + 1), named(e), title(e), e.since === null ? "-" : `${stamp(e.since)} (${age(e.since, now)})`]);
    const head = ["Place", "Braid", "Title", "Since"];
    const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)));
    const line = (cells: readonly string[]): string => cells.map((c, i) => (i === cells.length - 1 ? c : c.padEnd(widths[i] ?? 0))).join("  ").trimEnd();
    out.push(`pm/${p.slug} (${p.plan.title}): ${q.length} in the line`, ...[head, ...rows].map((r) => `  ${line(r)}`));
  }
  const waiting = loadRequests(root).filter((r) => r.state === "open" && isQueued(r)).length;
  const pmWaits = waiting === 0 ? "" : `${waiting} started braid${waiting === 1 ? "" : "s"} wait${waiting === 1 ? "s" : ""} for the PM's go outside the line (recorded before 0171): braid wait lists them; braid queue --take takes them after the line.\n`;
  return `${out.join("\n")}\n${pmWaits}`;
}

/** Whether the braid may join a line (0171, decision 1): Planned or started (Working), as every reader sees it (the record, the PRs, the stored status). */
function queueableCheck(root: string, number: string, gh: GhRunner): { readonly title: string; readonly started: boolean } {
  const braid = liveDeciding(root, loadKnownBraids(root, number), gh).find((b) => b.number === number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number}`);
  }
  const s = statusWord(braid.brief.status) ?? braid.brief.status;
  if (queueRefusal(s, false) !== null || (s !== "Planned" && s !== "Working")) {
    const why = s === "Backlog" ? "plan it first (its plan approved, it reads Planned), or queue its plan row (P<n>) to hold a place meanwhile" : `it is ${s}`;
    throw new UsageError(`${number} is ${s}: only a Planned or started braid joins the line; ${why}; nothing changed`);
  }
  return { title: braid.brief.title, started: s === "Working" };
}

/** A braid's progress in words (`started 1/3`, `started`), or null when it isn't started. */
const progress = (b: Braid): string | null => {
  const kept = b.strands.filter((s) => (statusWord(s.brief.status) ?? s.brief.status) !== "Dropped");
  return progressOf({ status: b.brief.status, done: kept.filter((s) => (statusWord(s.brief.status) ?? s.brief.status) === "Done").length, total: kept.length });
};


export function queueCommand(root: string, args: readonly string[], opts: QueueOptions = {}): Said {
  if (oldQueueForm(args) !== null) {
    return { stdout: pmWaitCommand(root, args, opts), stderr: `${oldQueueForm(args) ?? ""}\n` };
  }
  const { positionals, values } = parse("braid queue", args, { at: { type: "string" }, order: { type: "string" }, take: { type: "boolean" }, "over-places": { type: "boolean" }, programme: { type: "string" } });
  const now = (opts.now ?? (() => new Date()))();
  const slug = str(values, "programme");
  const order = str(values, "order");
  const take = values["take"] === true;
  const atRaw = str(values, "at");
  if ((order !== undefined || take) && (positionals.length > (take ? 1 : 0) || atRaw !== undefined || (order !== undefined && take))) {
    throw new UsageError(USAGE);
  }
  const over = values["over-places"] === true;
  if (over && (!take || positionals.length === 0)) {
    throw new UsageError(`--over-places goes with --take <number>, for a braid the user asked for by name; nothing taken\n${USAGE}`);
  }
  if (take) {
    return positionals.length === 0 ? takeFirst(root, slug, opts) : takeNamed(root, lineId(positionals[0], "braid queue --take"), slug, opts, over);
  }
  if (order !== undefined) {
    return reorder(root, order, slug, opts);
  }
  if (positionals.length === 0) {
    if (atRaw !== undefined) {
      throw new UsageError(USAGE);
    }
    return { stdout: lines(root, slug, now), stderr: "" };
  }
  if (positionals.length !== 1) {
    throw new UsageError(USAGE);
  }
  const id = lineId(positionals[0], "braid queue");
  const at = placeArg(values);
  const p = programmeOf(root, id, slug);
  // A row that names a braid queues that braid; a row with none holds the place by its id (0171, decision 10).
  const row: PlanRow | undefined = isRow(id) ? p.plan.rows.find((r) => r.row === id) : undefined;
  const number = isRow(id) ? (row?.braid ?? null) : id;
  const check = number === null ? null : queueableCheck(root, number, opts.gh ?? runGh);
  const title = check?.title ?? row?.title ?? "";
  const entry: QueueEntry = number === null ? { braid: null, row: id, since: now.toISOString() } : { braid: number, since: now.toISOString() };
  const shown = number ?? id;
  const w = edit(root, p.slug, (plan) => {
    const k = placeOf(plan.queue, number, id);
    if (k > 0) {
      throw new QueueRefusal(`${shown} is already in the line of pm/${p.slug}, at place ${k}${plan.queue[k - 1]?.row === undefined || number === null ? "" : ` (as its row ${plan.queue[k - 1]?.row ?? ""})`}: braid queue --order moves it; nothing changed`);
    }
    const queue = insertAt(plan.queue, entry, at);
    return { queue, message: `queue ${shown} at ${placeOf(queue, shown)}` };
  }, opts);
  const then = number === null ? ` ${id} is not planned yet: launch its coordinator to plan it; it starts from this place once Planned.` : check?.started === true ? " It has started: its running step finishes, then it waits here for the PM's continue." : "";
  return { stdout: `Queued ${shown} (${title}) in pm/${p.slug} at place ${placeOf(w.plan.queue, shown)} of ${w.plan.queue.length} (${sha(w)}).${then}\n`, stderr: behindNote(w, p.slug) };
}

/**
 * `braid queue --order a,b,c`: the same items in a new order, each named as the line writes it (a braid number, or a row id for a row
 * item; a row item that names a braid may be named by either). A braid that waits for the PM's go outside the line (a record from before
 * 0171) has no place to order: named, it is left out. The board's order move (`board: true`) names only its cards, so the row items
 * with no braid it can't show keep their places, and the named items fill the rest in the order given.
 */
export function reorder(root: string, raw: string, slug: string | undefined, opts: RequestOptions, board = false): Said {
  const wanted = raw.split(",").map((s) => s.trim()).filter((s) => s !== "").map((s) => lineId(s, "braid queue --order"));
  if (wanted.length === 0 || new Set(wanted).size !== wanted.length) {
    throw new UsageError(`--order names each item of the line once, first in line first; got: ${raw}`);
  }
  const plans = programmes(root, slug).filter((p) => p.plan.queue.some((e) => wanted.some((id) => isEntry(e, id))));
  if (plans.length !== 1) {
    throw new UsageError(plans.length === 0 ? `${wanted[0] ?? ""} is in no${slug === undefined ? "" : ` pm/${slug}`} line; braid queue shows the lines; nothing changed` : `the items name lines of ${plans.map((p) => `pm/${p.slug}`).join(" and ")}: give --programme <slug>; nothing changed`);
  }
  const p = plans[0] as PlanRead & { readonly plan: Plan };
  const requests = loadRequests(root);
  const w = edit(root, p.slug, (plan) => {
    const rows = new Set(plan.rows.flatMap((r) => (r.braid === null ? [] : [r.braid])));
    const inLine = (id: string): boolean => plan.queue.some((e) => isEntry(e, id));
    const records = outsideRecords(requests, (n) => rows.has(n) && !plan.queue.some((e) => e.braid === n));
    const outside = new Set(records.map((r) => braidOfId(r.id)));
    // The board's move: an outside braid put anywhere but where it already shows (after the line, oldest first) takes that place in the
    // line, so the card stays where it was dropped; those still in their old order at the end stay outside.
    const added = new Map<string, QueueEntry>();
    if (board) {
      // The cards the move was made on, in the order they showed: a row the page didn't send counts for nothing.
      const now = [...plan.queue.flatMap((e) => wanted.find((id) => isEntry(e, id)) ?? []), ...records.map((r) => braidOfId(r.id) as string).filter((n) => wanted.includes(n))];
      const moved = wanted.reduce((last, id, i) => (id === now[i] ? last : i), -1);
      for (const r of records) {
        const n = braidOfId(r.id) as string;
        const at = wanted.indexOf(n);
        if (at >= 0 && at <= moved) {
          added.set(n, { braid: n, since: r.at });
        }
      }
    }
    const named = wanted.filter((id) => inLine(id) || added.has(id) || !outside.has(id));
    const stray = named.find((id) => !inLine(id) && !added.has(id));
    if (stray !== undefined) {
      throw new QueueRefusal(`${stray} is in no line of pm/${p.slug}: its line is ${plan.queue.map(entryId).join(", ") || "empty"}; nothing changed`);
    }
    const picked = named.map((id) => plan.queue.find((e) => isEntry(e, id)) ?? added.get(id));
    const ids = picked.map((e) => (e === undefined ? "" : entryId(e)));
    const unnamed = plan.queue.filter((e) => !picked.includes(e));
    const fill = board && unnamed.every((e) => e.braid === null);
    if (picked.some((e) => e === undefined) || new Set(ids).size !== ids.length || (!fill && unnamed.length > 0)) {
      throw new QueueRefusal(`the line of pm/${p.slug} is ${plan.queue.map(entryId).join(", ") || "empty"}: --order names each of them once; nothing changed`);
    }
    const queue: QueueEntry[] = [];
    const rest = [...(picked as QueueEntry[])];
    for (let i = 0; i < plan.queue.length + added.size; i += 1) {
      const e = plan.queue[i];
      queue.push(e !== undefined && unnamed.includes(e) ? e : (rest.shift() as QueueEntry));
    }
    return { queue, message: `queue order ${queue.map(entryId).join(",")}` };
  }, opts);
  return { stdout: `The line of pm/${p.slug}: ${w.plan.queue.map((e, i) => `${i + 1}. ${entryId(e)}`).join(", ")} (${sha(w)}).\n`, stderr: behindNote(w, p.slug) };
}
/**
 * The board's Queue of a held braid (0170/D): into its programme's line, at `at` or the end, or left at the place it holds. One commit
 * marked as a Go's, so the board's line wakes stay quiet: the go texts that follow the release say where it is.
 */
export function queueHeld(root: string, number: string, at: number | undefined, opts: QueueOptions = {}): void {
  const p = programmeOf(root, number, undefined);
  queueableCheck(root, number, opts.gh ?? runGh);
  const now = (opts.now ?? (() => new Date()))();
  edit(root, p.slug, (plan) => {
    const k = placeOf(plan.queue, number);
    if (k > 0 && at === undefined) {
      return { queue: plan.queue, message: "" };
    }
    const queue = insertAt(plan.queue, plan.queue[k - 1] ?? { braid: number, since: now.toISOString() }, at);
    const place = placeOf(queue, number);
    return { queue: place === k ? plan.queue : queue, message: place === k ? "" : `queue ${number} at ${place}${BY_GO}` };
  }, { env: {} });
}

/** The braid's place leaves its programme's line (a held braid sent to the backlog); nothing when it is in none. */
export function dropFromLine(root: string, number: string): void {
  for (const p of programmes(root, undefined)) {
    if (p.plan.queue.some((e) => e.braid === number)) {
      edit(root, p.slug, (plan) => ({ queue: plan.queue.filter((e) => e.braid !== number), message: `unqueue ${number}` }), { env: {} });
    }
  }
}

/** Where a Go left a released braid in its programme's line: `moved` when the Go put it at the front, `error` when that write failed. */
export interface GoPlace {
  readonly braid: string;
  readonly slug: string;
  readonly place: number | null;
  readonly moved: boolean;
  readonly error?: string;
}

/**
 * A Go puts its braids back in the line (0171, decision 8), every Go by this one path (`sendGo`, src/board/holding.ts). In a running
 * programme: a braid already in the line keeps its place; a started one that is not goes to the front, one commit per programme,
 * several in number order; a braid not started stays where it was. A braid in no programme is not returned: today's Go.
 */
export function placeForGo(root: string, braids: readonly string[], opts: QueueOptions = {}): GoPlace[] {
  const now = (opts.now ?? (() => new Date()))();
  const out: GoPlace[] = [];
  for (const p of programmes(root, undefined)) {
    const mine = [...new Set(braids)].filter((n) => p.plan.rows.some((r) => r.braid === n)).sort();
    if (mine.length === 0) {
      continue;
    }
    const known = liveDeciding(root, mine.flatMap((n) => loadKnownBraids(root, n)), opts.gh ?? runGh);
    const word = (status: Status): string => statusWord(status) ?? status;
    // A finished braid never goes (back) to the line: it gets today's Go (0171, decision 1).
    const over = new Set(known.filter((b) => word(b.brief.status) === "Done" || word(b.brief.status) === "Dropped").map((b) => b.number));
    const started = new Set(known.filter((b) => word(b.brief.status) === "Working" || (word(b.brief.status) !== "Backlog" && b.strands.some((s) => word(s.brief.status) === "Done"))).map((b) => b.number));
    const inLine = mine.filter((n) => !over.has(n) && p.plan.queue.some((e) => e.braid === n));
    const front = mine.filter((n) => !over.has(n) && !inLine.includes(n) && started.has(n));
    let line = p.plan.queue;
    let failed: string | undefined;
    if (front.length > 0) {
      try {
        line = edit(root, p.slug, (plan) => {
          const missing = front.filter((n) => !plan.queue.some((e) => e.braid === n));
          let queue = [...plan.queue];
          for (const [i, n] of missing.entries()) {
            queue = insertAt(queue, { braid: n, since: now.toISOString() }, i + 1);
          }
          return { queue, message: `queue ${missing.join(",")} at the front${BY_GO}` };
        }, { env: {} }).plan.queue;
      } catch (error) {
        if (onClick()) {
          throw error; // the board tries the click again, with nothing released yet
        }
        failed = error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error);
      }
    }
    for (const n of [...inLine, ...front]) {
      const k = placeOf(line, n);
      out.push({ braid: n, slug: p.slug, place: k > 0 ? k : null, moved: front.includes(n), ...(k > 0 || failed === undefined ? {} : { error: failed }) });
    }
  }
  return out;
}

/** Whether the coordinator's provider is paused for a limit; a BRAID.md or a cache that can't be read says no (the PM checks `braid limits` as well). */
export function coordinatorLimited(root: string): boolean {
  try {
    return limitsCommand(root, ["--role", "coordinator"]).code !== 0;
  } catch {
    return false;
  }
}

/**
 * Keeps a place for a braid of the line, and what the places say of it (0135/J): null when its next step needs none, or nothing waits (the
 * mode isn't `on`). A take that then doesn't take the braid gives the place back (`undo`).
 */
type PlaceOf = (b: Braid | undefined) => (Reserved & { readonly ask: Ask & { readonly programme: string } }) | null;

function placeCheck(root: string, slug: string, gate: GateOptions): PlaceOf {
  const now = (gate.now ?? new Date()).getTime();
  const src = { records: loadReviews(root), life: loadLifecycle(root), answers: answeredAt(loadRecord(root).requests, now), now, logged: (item: Item) => logTimes(root, item) };
  const models = linesOf([root]);
  const project = projectName(root, gate.home);
  return (b) => {
    const next = b === undefined ? null : nextStart(b, goingOn(b, src), models);
    if (b === undefined || next === null) {
      return null;
    }
    const over = new Set(b.strands.filter((s) => finished(statusWord(s.brief.status) ?? s.brief.status)).map((s) => `${b.number}/${s.letter}`));
    const ask = { provider: next.provider ?? "the worker's provider", project, item: next.id, programme: slug, started: progress(b) !== null, finished: over };
    if (next.provider === null) {
      const mode = paceMode(gate.home);
      return mode === "off" || mode === "shadow" ? null : { ask, answer: { kind: "unknown", why: "BRAID.md names no provider for it" }, undo: null };
    }
    const kept = reserveTurn(ask, gate);
    return kept.answer.kind === "off" ? null : { ask, ...kept };
  };
}

const gateOf = (opts: QueueOptions, now: Date): GateOptions => ({ now, ...(opts.home === undefined ? {} : { home: opts.home }) });

/** The note of a take that went ahead without knowing the places. */
const uncheckedNote = (at: ReturnType<PlaceOf>): string => (at?.answer.kind === "unknown" ? uncheckedWords(at.ask.provider, at.answer.why) : "");

/** One item of the line the take passes over, and why. */
interface Skipped {
  readonly item: string;
  readonly why: string;
}

/** The go the take names: `start` for a Planned braid, `continue` for a started one with its progress, and the message for its coordinator. */
export function goOf(n: string, b: Braid | undefined, slug: string, from = `it was first in the line of pm/${slug}`): string {
  const title = b === undefined ? "" : ` (${b.brief.title})`;
  const started = b === undefined ? null : progress(b);
  return started === null
    ? `start ${n}: send its coordinator "Go: start ${n}${title}; ${from}."\n`
    : `continue ${n} (${started}): send its coordinator "Go: continue ${n}${title} from where it stopped (${started}); ${from}."\n`;
}

/**
 * `braid queue --take`: the runner's take, the first startable item of the line, printed and removed (0162/H, 0171 decision 5). An item
 * that is held (its own hold, its programme's, a limit pause), whose coordinator provider is paused for a limit, that depends on a braid
 * not Done, or a row not planned yet (no braid, or its braid not Planned: "plan it first") is skipped, named with why, and stays where it
 * is: the line is the user's, so the take never reorders it. After the numbered line come the started braids whose wait for the PM's go
 * was recorded before 0171 (decision 7), oldest first; taking one lifts its record. Standard output is the braid number alone; standard
 * error says start or continue and the message for its coordinator.
 *
 * With the pace `on` (0135/J) the started braids go before the new ones, and one whose next step needs a place is passed over while none
 * is free; with every braid passed over for that, nothing is taken and the last line says so with the places.
 */
function takeFirst(root: string, slug: string | undefined, opts: QueueOptions): Said {
  const plans = programmes(root, slug);
  if (plans.length !== 1) {
    throw new UsageError(plans.length === 0 ? "no programme runs here: a queue belongs to a programme; nothing taken" : `several programmes run (${plans.map((p) => p.slug).join(", ")}): give --programme <slug>; nothing taken`);
  }
  const p = plans[0] as PlanRead & { readonly plan: Plan };
  const now = (opts.now ?? (() => new Date()))();
  const old = (plan: Plan): Request[] => {
    const rows = new Set(plan.rows.flatMap((r) => (r.braid === null ? [] : [r.braid])));
    const inLine = new Set(plan.queue.flatMap((e) => (e.braid === null ? [] : [e.braid])));
    return outsideRecords(loadRequests(root), (n) => rows.has(n) && !inLine.has(n));
  };
  if (p.plan.queue.length === 0 && old(p.plan).length === 0) {
    return { stdout: "", stderr: `the line of pm/${p.slug} is empty; nothing taken\n` };
  }
  const check = startableCheck(root, aboutOf(p.plan), opts);
  const gate = gateOf(opts, now);
  const placeFor = placeCheck(root, p.slug, gate);
  /** The places' answer for the braid taken, and the first refusal. */
  let place: ReturnType<PlaceOf> = null;
  let full: NonNullable<ReturnType<PlaceOf>> | null = null;
  /** The places kept while the line was read; the write may read it again and take another braid. */
  const kept = new Map<string, () => void>();
  /** Gives back the places of the braids that still stand in the line; one that left it was taken by another take, which has the place now. */
  const giveBack = (inLine: (n: string) => boolean): void => {
    for (const [n, undo] of kept) {
      if (inLine(n)) {
        undo();
      }
    }
  };
  const noPlace = (n: string): string | null => {
    place = placeFor(check.braid(n));
    if (place?.undo != null) {
      kept.set(n, place.undo);
    }
    if (place?.answer.kind !== "none") {
      return null;
    }
    full ??= place;
    return `no free place on ${place.ask.provider}`;
  };
  const on = paceMode(opts.home) === "on";
  const startedFirst = (queue: readonly QueueEntry[]): readonly QueueEntry[] => {
    const begun = (e: QueueEntry): boolean => {
      const b = e.braid === null ? undefined : check.braid(e.braid);
      return b !== undefined && progress(b) !== null;
    };
    return on ? [...queue.filter(begun), ...queue.filter((e) => !begun(e))] : queue;
  };
  let first: QueueEntry | undefined;
  let skipped: Skipped[] = [];
  let rest: Request[] = [];
  const op: QueueOp = (plan) => {
    skipped = [];
    first = undefined;
    for (const e of startedFirst(plan.queue)) {
      const why = e.braid === null ? `not planned yet: plan it first (launch its coordinator to plan ${e.row ?? ""})` : (check.why(e.braid, e.row !== undefined) ?? noPlace(e.braid));
      if (why === null) {
        first = e;
        break;
      }
      skipped.push({ item: named(e), why });
    }
    rest = old(plan);
    return { queue: first === undefined ? plan.queue : plan.queue.filter((e) => e !== first), message: `queue take ${first === undefined ? "none" : entryId(first)}` };
  };
  let w: QueueWrite;
  try {
    w = edit(root, p.slug, op, opts);
  } catch (error) {
    giveBack((n) => lineOf(root, n) !== null);
    throw error;
  }
  giveBack((n) => w.plan.queue.some((e) => e.braid === n));
  const passed = (): string => skipped.map((s) => `skipped ${s.item}: ${s.why}; it stays in the line\n`).join("");
  const taken = first as QueueEntry | undefined;
  if (taken?.braid != null) {
    const n = taken.braid;
    const said = uncheckedNote(place);
    return { stdout: `${n}\n`, stderr: `${passed()}${said}took ${n} from the line of pm/${p.slug} (${sha(w)}); ${w.plan.queue.length} left; if it isn't started, put it back: braid queue ${n} --at 1\n${goOf(n, check.braid(n), p.slug)}${behindNote(w, p.slug)}` };
  }
  for (const r of rest) {
    const n = braidOfId(r.id) ?? "";
    const why = check.why(n, false) ?? noPlace(n);
    if (why !== null) {
      skipped.push({ item: `${n} (outside the line)`, why });
      continue;
    }
    const out = liftQueue(root, n, "pm", "taken from the line by the PM", now);
    return { stdout: `${n}\n`, stderr: `${passed()}${uncheckedNote(place)}took ${n}, waiting outside the line since ${stamp(r.at)} (recorded before 0171); lifted its wait: ${out.lifted.join(", ")}\n${goOf(n, check.braid(n), p.slug)}${warned(out.warning)}` };
  }
  const refused = full as NonNullable<ReturnType<PlaceOf>> | null;
  if (refused?.answer.kind === "none") {
    logTake(refused.ask, refused.answer, false, gate);
    return { stdout: "", stderr: `${passed()}${noPlaceWords(refused.ask, refused.answer)}; nothing taken\n` };
  }
  return { stdout: "", stderr: `${passed()}nothing startable in the line of pm/${p.slug} (${skipped.length} skipped); nothing taken\n` };
}

/**
 * `braid queue --take <n>` (0180): the take of a braid the user or the PM names, whatever stands before it, so one told to continue is out
 * of the line. Refused, with why, when it can't start (held, paused, waiting for another) or is in no line; nothing changes then.
 */
function takeNamed(root: string, id: string, slug: string | undefined, opts: QueueOptions, over: boolean): Said {
  const p = programmeOf(root, id, slug);
  const check = startableCheck(root, aboutOf(p.plan), opts);
  const now = (opts.now ?? (() => new Date()))();
  const n = isRow(id) ? (p.plan.rows.find((r) => r.row === id)?.braid ?? null) : id;
  if (n === null) {
    throw new UsageError(`${id} is not planned yet: plan it first (launch its coordinator to plan it); nothing taken`);
  }
  const why = check.why(n, isRow(id));
  if (why !== null) {
    const held = holdsAt(root, readPlansSync(root), [n], now).get(n);
    const how = held?.via === "programme" ? `: braid release ${n} --only takes it out of the line and lets only it run; braid release --programme ${held.programme ?? p.slug} --first ${n} ends the hold with it first` : "";
    throw new UsageError(`${n} can't start: ${why}${how}; nothing taken`);
  }
  const gate = gateOf(opts, now);
  const place = placeCheck(root, p.slug, gate)(check.braid(n));
  // Logged only for a braid that is there to take.
  const refused = place?.answer.kind === "none" ? { ask: place.ask, answer: place.answer } : null;
  if (refused !== null && !over) {
    logTake(refused.ask, refused.answer, false, gate);
    throw new UsageError(`${noPlaceWords(refused.ask, refused.answer)}, so ${n} stays in the line: --over-places takes it all the same when the user asked for it by name; nothing taken`);
  }
  /** What the take did about the places, and the go for the coordinator, whose launch then needs the flag too. */
  const after = (): { readonly note: string; readonly from: string } => {
    const from = `it is out of the line of pm/${p.slug}`;
    if (refused === null) {
      return { note: uncheckedNote(place), from };
    }
    logTake(refused.ask, refused.answer, true, gate);
    return { note: `${noPlaceWords(refused.ask, refused.answer)}; taken all the same (--over-places)\n`, from: `${from}; no place is free and the user asked for it by name, so launch ${refused.ask.item} with --over-places` };
  };
  if (!p.plan.queue.some((e) => e.braid === n)) {
    const out = liftQueue(root, n, "pm", "taken from the line by the PM", now);
    if (out.lifted.length === 0) {
      place?.undo?.();
      throw new UsageError(`${n} is not in the line of pm/${p.slug}; nothing taken`);
    }
    const done = after();
    return { stdout: `${n}\n`, stderr: `${done.note}took ${n}, waiting outside the line (recorded before 0171); lifted its wait: ${out.lifted.join(", ")}\n${goOf(n, check.braid(n), p.slug, done.from)}${warned(out.warning)}` };
  }
  let w: QueueWrite;
  try {
    w = edit(root, p.slug, (plan) => {
      if (!plan.queue.some((e) => e.braid === n)) {
        throw new QueueRefusal(`${n} left the line of pm/${p.slug} meanwhile; nothing taken`);
      }
      return { queue: plan.queue.filter((e) => e.braid !== n), message: `queue take ${n}` };
    }, opts);
  } catch (error) {
    // Out of the line meanwhile: another take has it, and the place with it.
    if (lineOf(root, n) !== null) {
      place?.undo?.();
    }
    throw error;
  }
  const done = after();
  return { stdout: `${n}\n`, stderr: `${done.note}took ${n} from the line of pm/${p.slug} (${sha(w)}); ${w.plan.queue.length} left; if it isn't started, put it back: braid queue ${n} --at 1\n${goOf(n, check.braid(n), p.slug, done.from)}${behindNote(w, p.slug)}` };
}

/** The braids a take can decide about or print: the programme's rows and the braids in its line. */
const aboutOf = (plan: Plan): string[] => [...plan.rows, ...plan.queue].flatMap((e) => (e.braid === null ? [] : [e.braid]));

/**
 * Why a braid of the line can't start now, or null when it can, and the braid as every reader sees it: `about` and what they
 * depend on are read once. A braid the plan got after that read is read when it is asked about.
 */
function startableCheck(root: string, about: readonly string[], opts: QueueOptions): { readonly why: (braid: string, row: boolean) => string | null; readonly braid: (braid: string) => Braid | undefined } {
  const limited = (opts.limited ?? (() => coordinatorLimited(root)))();
  const known = loadKnownBraids(root);
  const wanted = new Set(about);
  const read = (): ReturnType<typeof startableWhy> => {
    const deps = known.filter((b) => wanted.has(b.number)).flatMap((b) => b.brief.dependencies.map((d) => d.slice(0, 4)));
    const braids = liveDeciding(root, known.filter((b) => wanted.has(b.number) || deps.includes(b.number)), opts.gh ?? runGh);
    return startableWhy(braids, holdsAt(root, readPlansSync(root), braids.map((b) => b.number), (opts.now ?? (() => new Date()))()), limited);
  };
  let checked = read();
  const fresh = (braid: string): ReturnType<typeof startableWhy> => {
    if (!wanted.has(braid)) {
      wanted.add(braid);
      checked = read();
    }
    return checked;
  };
  return { why: (braid, row) => fresh(braid).why(braid, row), braid: (braid) => fresh(braid).braid(braid) };
}

/** The checks of `--take` over braids already read (their statuses live) and the holds over them; the queue wake names the first braid they pass. */
export function startableWhy(braids: readonly Braid[], holds: ReturnType<typeof holdsAt>, limited: boolean): { readonly why: (braid: string, row: boolean) => string | null; readonly braid: (braid: string) => Braid | undefined } {
  const status = new Map<string, Status>(braids.flatMap((b) => [[b.number, b.brief.status] as const, ...b.strands.map((s) => [s.brief.id, s.brief.status] as const)]));
  const why = (braid: string, row: boolean): string | null => {
    const s = status.get(braid);
    const word = s === undefined ? undefined : (statusWord(s) ?? s);
    if (word !== "Planned" && word !== "Working") {
      // A row's braid before its plan is approved, or one that isn't there: plan it first (0171, decision 10).
      return row || word === undefined || word === "Backlog" ? `${braid} is ${word ?? "not found"}, not planned yet: plan it first (launch its coordinator to plan it)` : `${braid} is ${word}`;
    }
    const hold = holds.get(braid);
    if (hold !== undefined) {
      return reasonOf(hold) === "limit" ? "paused for a usage limit" : `held${hold.via === "programme" ? " with its programme" : hold.via === "all" ? " by Hold all" : ""}${hold.words == null || hold.words === "" ? "" : ` (${hold.words})`}`;
    }
    if (limited) {
      return "the coordinator's provider is paused for a limit";
    }
    const deps = braids.find((b) => b.number === braid)?.brief.dependencies ?? [];
    return dependencyBlock(deps, (d) => status.get(d));
  };
  return { why, braid: (n) => braids.find((b) => b.number === n) };
}

/** `braid unqueue <n>|P<row>`: out of the line; a Planned braid is back to Planned, a started one back to Working. */
export function unqueueCommand(root: string, args: readonly string[]): Said {
  const { positionals, values } = parse("braid unqueue", args, { programme: { type: "string" } });
  if (positionals.length !== 1) {
    throw new UsageError("usage: braid unqueue <number>|P<row> [--programme <slug>]  (out of its programme's line: a Planned braid back to Planned, a started one back to Working)");
  }
  const id = lineId(positionals[0], "braid unqueue");
  const slug = str(values, "programme");
  const plans = programmes(root, slug).filter((p) => p.plan.queue.some((e) => isEntry(e, id)));
  if (plans.length === 0) {
    // A card "not in the line" is a wait for the PM's go recorded before 0171: unqueueing it lifts that record.
    if (slug === undefined && /^\d{4}$/.test(id) && outsideRecords(loadRequests(root), (n) => n === id).length > 0) {
      const out = liftQueue(root, id, "user", "unqueued");
      return { stdout: `Unqueued ${id}: lifted its wait for the PM's go recorded before 0171 (${out.lifted.join(", ")}).\n`, stderr: warned(out.warning) };
    }
    throw new UsageError(`${id} is in no${slug === undefined ? "" : ` pm/${slug}`} line; nothing changed`);
  }
  const p = plans[0] as PlanRead & { readonly plan: Plan };
  let out: QueueEntry | undefined;
  const w = edit(root, p.slug, (plan) => {
    out = plan.queue.find((e) => isEntry(e, id));
    if (out === undefined) {
      throw new QueueRefusal(`${id} has left the line of pm/${p.slug} meanwhile; nothing changed`);
    }
    return { queue: plan.queue.filter((e) => e !== out), message: `unqueue ${id}` };
  });
  const n = (out as QueueEntry | undefined)?.braid ?? null;
  // The status the record gives (as `braid check --plan` reads it), not the stored one: a braid Done on the record isn't "back to Planned".
  const s = n === null ? undefined : recordStatuses(root).get(n);
  const word = statusWord(s ?? "") ?? s;
  const back = n === null ? "out of the line, its row not planned yet" : word === "Working" ? "back to Working" : word === "Done" || word === "Dropped" ? `left ${word}` : "back to Planned";
  return { stdout: `Unqueued ${id} from pm/${p.slug}: ${back} (${w.plan.queue.length} left in the line, ${sha(w)}).\n`, stderr: behindNote(w, p.slug) };
}

/** Where braid `number` stands in a running programme's line, or null when it is in none. */
export function lineOf(root: string, number: string): { readonly slug: string; readonly place: number; readonly of: number } | null {
  for (const p of programmes(root, undefined)) {
    const k = placeOf(p.plan.queue, number);
    if (k > 0) {
      return { slug: p.slug, place: k, of: p.plan.queue.length };
    }
  }
  return null;
}

/**
 * A worker launch on a started braid that stands in its programme's line (0171, decision 4) is refused: nothing new starts from the
 * line until the PM's continue takes it out. The refusal's words, or null when the launch may go on (not in a line, or Planned: a start).
 */
export function lineRefusal(root: string, number: string, gh: GhRunner): string | null {
  const at = lineOf(root, number);
  if (at === null) {
    return null;
  }
  const b = liveDeciding(root, loadKnownBraids(root, number), gh).find((x) => x.number === number);
  const s = b === undefined ? undefined : (statusWord(b.brief.status) ?? b.brief.status);
  if (s !== "Working") {
    return null;
  }
  // Marked Working but never launched (a go sent without `braid queue --take`): the way out is another than the PM's continue.
  const launched = [...loadLifecycle(root)].some(([id, l]) => (id === number || id.startsWith(`${number}/`)) && l.events.some((e) => e.kind === "started" || e.kind === "accepted" || e.kind === "done"));
  if (!launched) {
    // Out of the line, a story marked Working with no branch is still "not ready" to `braid launch` (start.ts `startBranch`), so its way out starts it first.
    const then = (b?.strands.length ?? 0) > 0 ? "launch a Planned strand" : `braid start ${number} --no-worktree --force starts it, then launch it${(b?.brief.dependencies.length ?? 0) > 0 ? " (--force also skips the dependency check)" : ""}`;
    return `${number} is marked Working and stands in the line of pm/${at.slug}, at place ${at.place} of ${at.of}, but the record as this checkout has it holds no start for it (a start made on another machine and not fetched doesn't show): if it was never launched, braid unqueue ${number} takes it out of the line, then ${then}; nothing was started`;
  }
  return `${number} has started and stands in the line of pm/${at.slug}, at place ${at.place} of ${at.of}: wait for the PM's continue (braid queue --take takes it out); a reviewer or researcher may still launch; nothing was started`;
}

/**
 * A start (`braid launch`) of a braid still in a line removes it there (decision 17), as a line for standard error: what it did, or why
 * it couldn't. Nothing when the braid is in no line.
 */
export function unqueueOnStart(root: string, number: string): string {
  let out = "";
  for (const p of programmes(root, undefined).filter((x) => x.plan.queue.some((e) => e.braid === number))) {
    try {
      const w = editQueue(root, p.slug, (plan) => ({ queue: plan.queue.filter((e) => e.braid !== number), message: `start ${number}` }));
      out += `${w.commit === null ? `${number} had left the line of pm/${p.slug}` : `took ${number} out of the line of pm/${p.slug} (started)`}\n${behindNote(w, p.slug)}`;
    } catch (error) {
      out += `warning: ${number} couldn't be taken out of the line of pm/${p.slug} (${error instanceof Error ? error.message : String(error)}); run braid unqueue ${number}\n`;
    }
  }
  return out;
}