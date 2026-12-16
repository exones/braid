// `braid queue` (0162/B): the queue is one ordered list, `queue:` in a programme's plan file on `pm/<slug>`
// (src/braids/planqueue.ts). `braid queue <n> [--at k]` puts a Planned braid of a programme in its line, `braid unqueue <n>` takes it
// out (back to Planned), `braid queue` shows the lines, `--order a,b,c` reorders one and `--take` gives the runner the first and
// removes it; each change is one commit to `pm/<slug>`. A braid outside any programme has no queue.
//
// The mid-way wait for the PM's go (0145) that `braid queue <n> "<what>" --for pm` used to record is now `braid wait <n> --for pm`
// (src/commands/waitfor.ts); its record is unchanged (a queued request on `braid-requests`, `isQueued`), and the old forms still
// work, with a note naming the new one. `pmWaitCommand` below is that record's writer, `waitList` its listing.
import { age, isQueued, isWait, liftQueue, loadRequests, openRequest, QUEUE_OPEN, type Request, type Who } from "../braids/requests.js";
import { UsageError } from "./usage-error.js";
import { parse, readText, str } from "./edit.js";
import { etaAt, hostThread, itemId, pmOfBraid, threadOf, type RequestOptions } from "./requests.js";
import { localPrefixes, scrub } from "../braids/cleanup-request.js";
import { readPlansSync, type PlanRead } from "../board/plans.js";
import { planRuns } from "../braids/sprinters.js";
import { loadKnownBraids } from "../braids/branches.js";
import { live } from "./braids.js";
import { runGh, type GhRunner } from "../board/github.js";
import { BY_PM, behindNote, editQueue, insertAt, QueueRefusal, type QueueOp, type QueueWrite } from "../braids/planqueue.js";
import { dependencyBlock, type Status } from "../braids/brief.js";
import { holdsAt } from "../braids/holds.js";
import { reasonOf } from "../braids/pauses.js";
import { limitsCommand } from "./limits.js";
import type { Plan, QueueEntry } from "../braids/plan.js";
import type { Said } from "./inbox.js";

const USAGE =
  "usage: braid queue [--programme <slug>] | braid queue <number> [--at <place>] | braid queue --order <n>,<n>,... [--programme <slug>] | braid queue --take [--programme <slug>]  (braid unqueue <number> takes one out; the mid-way wait for the PM's go is braid wait <number> --for pm)";

const PM_WAIT_USAGE = 'usage: braid wait <number> ["<what it waits for>"] --for pm [--until <iso|16:30|2h>] --thread <id> | braid wait <number> --lift [--by pm|coordinator]';

/** `2026-12-08 18:00Z`. */
const stamp = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)}Z`;

const warned = (warning: string | null): string => (warning === null ? "" : `warning: ${warning}\n`);

export interface QueueOptions extends RequestOptions {
  readonly gh?: GhRunner;
  /** Whether the coordinator provider is paused for a limit (`--take` skips everything then); default: `braid limits --role coordinator`. */
  readonly limited?: () => boolean;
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
 * The wait for the PM's go (0145): `<number> "<what>" --for pm [--until] --thread <id>` opens the queued record, `<number> --lift
 * [--by]` closes it. `braid wait <n> --for pm` and the old `braid queue <n> … --for pm` both come here.
 */
export function pmWaitCommand(root: string, args: readonly string[], opts: RequestOptions = {}): string {
  const { positionals, values } = parse("braid wait", args, { for: { type: "string" }, until: { type: "string" }, thread: { type: "string" }, lift: { type: "boolean" }, by: { type: "string" }, file: { type: "string" } });
  const now = (opts.now ?? (() => new Date()))();
  if (positionals.length === 0) {
    throw new UsageError(PM_WAIT_USAGE);
  }
  const number = itemId(root, positionals[0], "braid wait");
  if (number.includes("/")) {
    throw new UsageError(`a wait for the PM's go takes a braid number, not a strand (${number}): the braid waits, its strands with it; nothing changed`);
  }
  if (values["lift"] === true) {
    if (positionals.length !== 1 || str(values, "for") !== undefined || str(values, "until") !== undefined) {
      throw new UsageError(PM_WAIT_USAGE);
    }
    const by = liftedBy(values);
    const out = liftQueue(root, number, by, `lifted by the ${by === "pm" ? "PM" : "coordinator"}`, now);
    return out.lifted.length === 0 ? `${number} has no open wait for the PM's go; nothing changed\n` : `Lifted the wait of ${number} for the PM's go (by the ${by === "pm" ? "PM" : "coordinator"}): ${out.lifted.join(", ")}.\n${warned(out.warning)}`;
  }
  if (str(values, "by") !== undefined) {
    throw new UsageError("--by goes with --lift; a wait is the coordinator's");
  }
  const file = str(values, "file");
  if (positionals.length > (file === undefined ? 2 : 1)) {
    throw new UsageError(PM_WAIT_USAGE);
  }
  const text = (file === undefined ? (positionals[1] ?? "the PM's go") : readText({ file })).replace(/\s+/g, " ").trim();
  if (text === "") {
    throw new UsageError("braid wait: say what the braid waits for; nothing opened");
  }
  if (str(values, "for") !== "pm") {
    throw new UsageError(`braid wait: --for pm (the PM's go) is the one reason here; got: ${str(values, "for") ?? "nothing"}; nothing opened`);
  }
  const raw = str(values, "until");
  const until = raw === undefined ? null : etaAt(raw, now);
  if (raw !== undefined && until === null) {
    throw new UsageError(`--until is a time still to come: an ISO time (2026-12-12T09:00), a time today or tomorrow (16:30) or a duration (2h, 1d); got: ${raw}; nothing opened`);
  }
  const thread = threadOf(values) ?? hostThread(opts);
  if (thread === null) {
    throw new UsageError("braid wait needs --thread <your thread id> (the coordinator's): the PM's go and the board's reminder name it; nothing opened");
  }
  const pm = pmOfBraid(root, number);
  const opened = openRequest(root, { id: number, kind: "question", text: scrub(text, localPrefixes(root, [])), at: now.toISOString(), thread, to: "self", doneWhen: until === null ? QUEUE_OPEN : `time:${until}`, queue: { for: "pm", until }, ...(pm === null ? {} : { pm }) });
  const replaced = opened.replaced.length === 0 ? "" : `Replaced ${opened.replaced.join(", ")}.\n`;
  const noPm = pm === null ? "warning: the brief names no PM (PM-run (thread <id>)), so a passed until time reminds the programme's PM, if any\n" : "";
  return `${number} waits for the PM's go${until === null ? "" : ` until ${stamp(until)}`} (${opened.handle}).\n${replaced}${noPm}${warned(opened.warning)}`;
}

/** The old `braid queue` forms that recorded the wait for the PM's go: a second word, `--for`, `--until`, `--lift`, `--by`, `--thread` or `--file`. */
export function oldQueueForm(args: readonly string[]): string | null {
  const flags = ["--for", "--until", "--lift", "--by", "--thread", "--file"];
  const words = args.filter((a, i) => !a.startsWith("-") && !(i > 0 && ["--for", "--until", "--by", "--thread", "--file", "--at", "--order", "--programme"].includes(args[i - 1] ?? "")));
  if (!args.some((a) => flags.some((f) => a === f || a.startsWith(`${f}=`))) && words.length < 2) {
    return null;
  }
  const n = /^\d{1,4}$/.test(words[0] ?? "") ? (words[0] ?? "").padStart(4, "0") : (words[0] ?? "<number>");
  return args.includes("--lift") ? `note: braid queue ${n} --lift is now braid wait ${n} --lift` : `note: braid queue ${n} "<what>" --for pm is now braid wait ${n} "<what>" --for pm (braid queue ${n} puts a Planned braid in its programme's line)`;
}

/** A braid number, `0006` from `6` or `0006`; a strand id or anything else is refused. */
function braidNumber(raw: string | undefined, command: string): string {
  if (raw !== undefined && /^\d{1,4}\/[A-Za-z]{1,2}$/.test(raw)) {
    throw new UsageError(`${command} takes a braid number, not a strand (${raw}): a braid is queued, its strands with it; nothing changed`);
  }
  if (raw === undefined || !/^\d{1,4}$/.test(raw)) {
    throw new UsageError(USAGE);
  }
  return raw.padStart(4, "0");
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

/** The programme whose rows name the braid. */
function programmeOf(root: string, number: string, slug: string | undefined): PlanRead & { readonly plan: Plan } {
  const runs = programmes(root, slug).filter((p) => p.plan.rows.some((r) => r.braid === number));
  if (runs.length === 0) {
    throw new UsageError(`no programme runs ${number}${slug === undefined ? "" : ` in pm/${slug}`}: start it with braid launch or the board's Start; a braid outside a programme has no queue; nothing changed`);
  }
  if (runs.length > 1) {
    throw new UsageError(`${number} is in the rows of ${runs.map((p) => `pm/${p.slug}`).join(" and ")}; give --programme <slug> (braid check --plan refuses a braid in two plans); nothing changed`);
  }
  return runs[0] as PlanRead & { readonly plan: Plan };
}

/** Runs a queue change, a refusal on the fetched tip as a usage error. */
function edit(root: string, slug: string, op: QueueOp, opts: RequestOptions = {}): QueueWrite {
  // The PM's own change says so in its commit subject, so the board wakes nobody for it (0162/H).
  const me = hostThread(opts);
  const marked: QueueOp = (plan) => {
    const r = op(plan);
    return me !== null && plan.thread === me ? { ...r, message: `${r.message}${BY_PM}` } : r;
  };
  try {
    return editQueue(root, slug, marked);
  } catch (error) {
    if (error instanceof QueueRefusal) {
      throw new UsageError(error.message);
    }
    throw error;
  }
}

const sha = (w: QueueWrite): string => (w.commit === null ? "no change" : w.commit.slice(0, 7));

const place = (queue: readonly QueueEntry[], braid: string): number => queue.findIndex((e) => e.braid === braid) + 1;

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
    const title = (n: string) => p.plan.rows.find((r) => r.braid === n)?.title ?? "";
    const rows = q.map((e, i) => [String(i + 1), e.braid, title(e.braid), e.since === null ? "-" : `${stamp(e.since)} (${age(e.since, now)})`]);
    const head = ["Place", "Braid", "Title", "Since"];
    const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? "").length)));
    const line = (cells: readonly string[]): string => cells.map((c, i) => (i === cells.length - 1 ? c : c.padEnd(widths[i] ?? 0))).join("  ").trimEnd();
    out.push(`pm/${p.slug} (${p.plan.title}): ${q.length} in the line`, ...[head, ...rows].map((r) => `  ${line(r)}`));
  }
  const waiting = loadRequests(root).filter((r) => r.state === "open" && isQueued(r)).length;
  const pmWaits = waiting === 0 ? "" : `${waiting} started braid${waiting === 1 ? "" : "s"} wait${waiting === 1 ? "s" : ""} mid-way for the PM's go: braid wait lists them.\n`;
  return `${out.join("\n")}\n${pmWaits}`;
}

/** Whether the braid may join a line: Planned, as every reader sees it (the record, the PRs, the stored status). */
function plannedCheck(root: string, number: string, gh: GhRunner): string {
  const braid = live(root, loadKnownBraids(root, number), gh).find((b) => b.number === number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number}`);
  }
  const s = braid.brief.status;
  if (s !== "Planned") {
    const why = s === "Backlog" ? "plan it first (its plan approved, it reads Planned)" : s === "Working" ? "it has started" : `it is ${s}`;
    throw new UsageError(`${number} is ${s}, not Planned: only a Planned braid joins the line; ${why}; nothing changed`);
  }
  return braid.brief.title;
}

export function queueCommand(root: string, args: readonly string[], opts: QueueOptions = {}): Said {
  if (oldQueueForm(args) !== null) {
    return { stdout: pmWaitCommand(root, args, opts), stderr: `${oldQueueForm(args) ?? ""}\n` };
  }
  const { positionals, values } = parse("braid queue", args, { at: { type: "string" }, order: { type: "string" }, take: { type: "boolean" }, programme: { type: "string" } });
  const now = (opts.now ?? (() => new Date()))();
  const slug = str(values, "programme");
  const order = str(values, "order");
  const take = values["take"] === true;
  const atRaw = str(values, "at");
  if ((order !== undefined || take) && (positionals.length > 0 || atRaw !== undefined || (order !== undefined && take))) {
    throw new UsageError(USAGE);
  }
  if (take) {
    return takeFirst(root, slug, opts);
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
  const number = braidNumber(positionals[0], "braid queue");
  if (atRaw !== undefined && !/^[1-9]\d*$/.test(atRaw)) {
    throw new UsageError(`--at is a place in the line, 1 for first; got: ${atRaw}`);
  }
  const p = programmeOf(root, number, slug);
  const title = plannedCheck(root, number, opts.gh ?? runGh);
  const w = edit(root, p.slug, (plan) => {
    const k = place(plan.queue, number);
    if (k > 0) {
      throw new QueueRefusal(`${number} is already in the line of pm/${p.slug}, at place ${k}: braid queue --order moves it; nothing changed`);
    }
    const queue = insertAt(plan.queue, { braid: number, since: now.toISOString() }, atRaw === undefined ? undefined : Number(atRaw));
    return { queue, message: `queue ${number} at ${place(queue, number)}` };
  }, opts);
  return { stdout: `Queued ${number} (${title}) in pm/${p.slug} at place ${place(w.plan.queue, number)} of ${w.plan.queue.length} (${sha(w)}).\n`, stderr: behindNote(w, p.slug) };
}

/** `braid queue --order a,b,c`: the same braids in a new order. */
function reorder(root: string, raw: string, slug: string | undefined, opts: RequestOptions): Said {
  const wanted = raw.split(",").map((s) => s.trim()).filter((s) => s !== "").map((s) => braidNumber(s, "braid queue --order"));
  if (wanted.length === 0 || new Set(wanted).size !== wanted.length) {
    throw new UsageError(`--order names each braid of the line once, first in line first; got: ${raw}`);
  }
  const plans = programmes(root, slug).filter((p) => p.plan.queue.some((e) => e.braid === wanted[0]));
  if (plans.length !== 1) {
    throw new UsageError(`${wanted[0] ?? ""} is in no${slug === undefined ? "" : ` pm/${slug}`} line; braid queue shows the lines; nothing changed`);
  }
  const p = plans[0] as PlanRead & { readonly plan: Plan };
  const w = edit(root, p.slug, (plan) => {
    const have = plan.queue.map((e) => e.braid);
    if (have.length !== wanted.length || !have.every((n) => wanted.includes(n))) {
      throw new QueueRefusal(`the line of pm/${p.slug} is ${have.join(", ") || "empty"}: --order names each of them once; nothing changed`);
    }
    return { queue: wanted.map((n) => plan.queue.find((e) => e.braid === n) as QueueEntry), message: `queue order ${wanted.join(",")}` };
  }, opts);
  return { stdout: `The line of pm/${p.slug}: ${w.plan.queue.map((e, i) => `${i + 1}. ${e.braid}`).join(", ")} (${sha(w)}).\n`, stderr: behindNote(w, p.slug) };
}

/** Whether the coordinator's provider is paused for a limit; a BRAID.md or a cache that can't be read says no (the PM checks `braid limits` as well). */
function coordinatorLimited(root: string): boolean {
  try {
    return limitsCommand(root, ["--role", "coordinator"]).code !== 0;
  } catch {
    return false;
  }
}

/** One braid of the line the take passes over, and why. */
interface Skipped {
  readonly braid: string;
  readonly why: string;
}

/**
 * `braid queue --take`: the runner's take, the first startable braid of the line, printed and removed (0162/H). A braid that is
 * held (its own hold, its programme's, a limit pause), whose coordinator provider is paused for a limit, or that depends on a
 * braid not Done is skipped, named with why, and stays where it is: the line is the user's, so the take never reorders it.
 */
function takeFirst(root: string, slug: string | undefined, opts: QueueOptions): Said {
  const plans = programmes(root, slug);
  if (plans.length !== 1) {
    throw new UsageError(plans.length === 0 ? "no programme runs here: a queue belongs to a programme; nothing taken" : `several programmes run (${plans.map((p) => p.slug).join(", ")}): give --programme <slug>; nothing taken`);
  }
  const p = plans[0] as PlanRead & { readonly plan: Plan };
  const startable = startableCheck(root, p, opts);
  let first: QueueEntry | undefined;
  let skipped: Skipped[] = [];
  const w = edit(root, p.slug, (plan) => {
    skipped = [];
    first = undefined;
    for (const e of plan.queue) {
      const why = startable(e.braid);
      if (why === null) {
        first = e;
        break;
      }
      skipped.push({ braid: e.braid, why });
    }
    return { queue: first === undefined ? plan.queue : plan.queue.filter((e) => e.braid !== first?.braid), message: `queue take ${first?.braid ?? "none"}` };
  }, opts);
  const passed = skipped.map((s) => `skipped ${s.braid}: ${s.why}; it stays in the line\n`).join("");
  if (first === undefined) {
    return { stdout: "", stderr: `${passed}${skipped.length === 0 ? `the line of pm/${p.slug} is empty; nothing taken\n` : `nothing startable in the line of pm/${p.slug} (${skipped.length} skipped); nothing taken\n`}` };
  }
  return { stdout: `${first.braid}\n`, stderr: `${passed}took ${first.braid} from the line of pm/${p.slug} (${sha(w)}); ${w.plan.queue.length} left; if it isn't started, put it back: braid queue ${first.braid} --at 1\n${behindNote(w, p.slug)}` };
}

/** Why a braid of the line can't start now, or null when it can: read once, then a lookup per braid. */
function startableCheck(root: string, p: PlanRead & { readonly plan: Plan }, opts: QueueOptions): (braid: string) => string | null {
  if (p.plan.queue.length === 0) {
    return () => null;
  }
  const limited = (opts.limited ?? (() => coordinatorLimited(root)))();
  const braids = live(root, loadKnownBraids(root), opts.gh ?? runGh);
  const status = new Map<string, Status>(braids.flatMap((b) => [[b.number, b.brief.status] as const, ...b.strands.map((s) => [s.brief.id, s.brief.status] as const)]));
  const holds = holdsAt(root, readPlansSync(root), (opts.now ?? (() => new Date()))());
  return (braid) => {
    const hold = holds.get(braid);
    if (hold !== undefined) {
      return reasonOf(hold) === "limit" ? "paused for a usage limit" : `held${hold.fromPlan === true ? " with its programme" : ""}${hold.words == null || hold.words === "" ? "" : ` (${hold.words})`}`;
    }
    if (limited) {
      return "the coordinator's provider is paused for a limit";
    }
    const deps = braids.find((b) => b.number === braid)?.brief.dependencies ?? [];
    return dependencyBlock(deps, (d) => status.get(d));
  };
}

/** `braid unqueue <n>`: out of the line, back to Planned. */
export function unqueueCommand(root: string, args: readonly string[]): Said {
  const { positionals, values } = parse("braid unqueue", args, { programme: { type: "string" } });
  if (positionals.length !== 1) {
    throw new UsageError("usage: braid unqueue <number> [--programme <slug>]  (Queued → Planned: out of its programme's line, its plan kept)");
  }
  const number = braidNumber(positionals[0], "braid unqueue");
  const slug = str(values, "programme");
  const plans = programmes(root, slug).filter((p) => p.plan.queue.some((e) => e.braid === number));
  if (plans.length === 0) {
    throw new UsageError(`${number} is in no${slug === undefined ? "" : ` pm/${slug}`} line; nothing changed`);
  }
  const p = plans[0] as PlanRead & { readonly plan: Plan };
  const w = edit(root, p.slug, (plan) => {
    if (place(plan.queue, number) === 0) {
      throw new QueueRefusal(`${number} has left the line of pm/${p.slug} meanwhile; nothing changed`);
    }
    return { queue: plan.queue.filter((e) => e.braid !== number), message: `unqueue ${number}` };
  });
  return { stdout: `Unqueued ${number} from pm/${p.slug}: back to Planned (${w.plan.queue.length} left in the line, ${sha(w)}).\n`, stderr: behindNote(w, p.slug) };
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
