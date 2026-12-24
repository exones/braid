// What braid knows about the answer a change would replace (0194/B): who closed the request, whether the agent was told, whether its
// thread runs or changed since, whether the item's PR merged or the item is Done. `braid answer` and the board's `answer` action show the same
// facts, each with its own readers. What can't be read is said to be unknown, never left out.
import type { Status } from "../braids/brief.js";
import { withStatuses, type Lifecycle } from "../braids/lifecycle.js";
import { closedBy } from "../braids/close.js";
import { changed, closing, endings, heard, outcomeOf, owed, programmeOf, toldAt, type Request, type RequestEvent, type Who } from "../braids/requests.js";
import type { Braid } from "../braids/store.js";
import type { Github } from "./github.js";
import type { Where } from "./t3.js";

/** How the CLI and the board each read what the record doesn't hold. */
export interface FactReads {
  /** A thread as T3 shows it; null when T3 can't be read or doesn't know it. */
  thread(id: string): Promise<Pick<Where, "status" | "updatedAt"> | null>;
  github(): Promise<Github> | Github;
  /** The braid with this number, its stored statuses; undefined when it isn't known here. */
  braid(number: string): Promise<Braid | undefined> | Braid | undefined;
  lifecycle(): Promise<ReadonlyMap<string, Lifecycle>> | ReadonlyMap<string, Lifecycle>;
}

export interface AnswerFacts {
  /** The closing event a change replaces: its time is what the change is sent with. */
  readonly closed: { readonly at: string; readonly by: Who; readonly event: RequestEvent["event"]; readonly text: string | null; readonly reason: string | null };
  /** Closed by the user without an answer: seen or dismissed; null otherwise. */
  readonly outcome: "acknowledged" | "dismissed" | null;
  /** The asking thread had this answer, or an earlier one it was told of. */
  readonly had: boolean;
  /** When the asking thread was told of it; `unknown`: the record doesn't say; null: it wasn't. */
  readonly told: string | "unknown" | null;
  /**
   * Whether the asking thread worked since. `yes`: it is running now. `changed`: T3 changed it since, which may be work, but a rename or a
   * message too: `thread show` gives no time of the latest run. `no`: not even that. Null: the request names none.
   */
  readonly worked: "yes" | "changed" | "no" | "unknown" | null;
  /** The answer closed its programme: another one reopens it. */
  readonly reopens?: boolean;
  /** The item's PR and whether it is Done; null for a programme's request, which has neither. */
  readonly item: {
    readonly pr: { readonly number: number; readonly state: "open" | "merged" | "closed"; readonly mergedAt: string | null } | "none" | "unknown";
    readonly done: boolean | "unknown";
    /** GitHub's list of PRs came back full and doesn't hold the item's. */
    readonly full?: boolean;
  } | null;
  /** The facts in plain words, one line each, then what a change does. */
  readonly lines: readonly string[];
}

const WHO: Readonly<Record<Who, string>> = { user: "the user", pm: "the PM", coordinator: "the coordinator", board: "the board" };

/** `2026-11-23 12:05Z`. */
const stamp = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)}Z`;
const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

/** How the request was closed, in words. */
function closedLine(r: Request, e: RequestEvent): string {
  const outcome = outcomeOf(r);
  const text = e.text === undefined || outcome !== null ? "" : `: ${oneLine(e.text)}`;
  return `${outcome ?? e.event} by ${WHO[e.by]} at ${stamp(e.at)}${text}${e.reason === undefined ? "" : ` (reason: ${oneLine(e.reason)})`}`;
}

function toldLine(r: Request, e: RequestEvent, told: AnswerFacts["told"]): string {
  if (r.thread === null) {
    return "no agent was told: the request names no asking thread";
  }
  if (told === "unknown") {
    return "unknown whether the agent was told: the record doesn't say";
  }
  if (told !== null) {
    return `the agent was told at ${stamp(told)}`;
  }
  if (e.event !== "answered" && outcomeOf(r) === null) {
    return "the agent never had an answer";
  }
  const why = owed(r, "asker")?.failed?.reason;
  return `the agent wasn't told${outcomeOf(r) === "acknowledged" ? ": an acknowledgement wakes nobody" : why === undefined ? " yet" : `: ${why}`}`;
}

function itemLine(id: string, item: NonNullable<AnswerFacts["item"]>): string {
  const pr = item.pr === "unknown" ? `unknown whether ${id}'s PR has merged: ${item.full === true ? "GitHub's list of PRs is full and doesn't hold it" : "GitHub can't be read"}` : item.pr === "none" ? `no PR of ${id} found on GitHub` : item.pr.state === "merged" ? `PR #${item.pr.number} merged${item.pr.mergedAt === null ? "" : ` at ${stamp(item.pr.mergedAt)}`}` : `PR #${item.pr.number} is ${item.pr.state}, not merged`;
  return `${pr}; ${item.done === "unknown" ? `unknown whether ${id} is Done` : `${id} is ${item.done ? "" : "not "}Done`}`;
}

/** The item's PR and whether it is Done, from GitHub, the record and the brief. */
async function itemOf(r: Request, reads: FactReads): Promise<AnswerFacts["item"]> {
  if (programmeOf(r.id) !== null) {
    return null;
  }
  const [github, braid, lifecycle] = await Promise.all([Promise.resolve(reads.github()).catch(() => null), Promise.resolve(reads.braid(r.id.slice(0, 4))).catch(() => undefined), Promise.resolve(reads.lifecycle()).catch(() => null)]);
  const prs = github?.status.state === "ok" ? github.prs : null;
  const pr = prs?.get(r.id);
  // A full list can have cut the item's PR off: not finding it says nothing.
  const cut = pr === undefined && github?.full === true;
  const read = braid === undefined || lifecycle === null ? undefined : withStatuses(braid, lifecycle, prs ?? new Map());
  const status: Status | undefined = r.id.includes("/") ? read?.strands.find((s) => `${read.number}/${s.letter}` === r.id)?.brief.status : read?.brief.status;
  return {
    ...(cut ? { full: true } : {}),
    pr: prs === null || cut ? "unknown" : pr === undefined ? "none" : { number: pr.number, state: pr.state, mergedAt: pr.mergedAt ?? null },
    // The record alone can say Done; without GitHub it can't say that an item isn't.
    done: status === "Done" ? true : status === undefined || prs === null || cut ? "unknown" : false,
  };
}

/** The facts about the newest closing event of a closed request; null while it is open. */
export async function answerFacts(r: Request, reads: FactReads): Promise<AnswerFacts | null> {
  const e = closing(r);
  // What the agent was told: the newest answer or dismissal, also behind a later withdrawal from an offline machine.
  const h = heard(r);
  const last = endings(h).at(-1);
  if (e === null || last === undefined) {
    return null;
  }
  const told = r.thread === null ? null : toldAt(last, "asker");
  const [where, item] = await Promise.all([r.thread === null ? null : reads.thread(r.thread).catch(() => null), itemOf(r, reads)]);
  // Told: since then, else since the request was closed. The wake itself changes the thread too.
  const since = told === null || told === "unknown" ? e.at : told;
  const active = where?.updatedAt ?? null;
  const worked = r.thread === null ? null : where?.status === "running" ? "yes" : active === null || Number.isNaN(Date.parse(active)) ? "unknown" : Date.parse(active) > Date.parse(since) ? "changed" : "no";
  // An earlier answer the agent had counts too: it may have acted on it before this one replaced it.
  const had = told !== null || (changed(h) && endings(h).slice(0, -1).some((c) => toldAt(c, "asker") !== null));
  const lines = [
    closedLine(r, e),
    ...(h === r ? [] : [`before that, ${closedLine(h, last.event)}`]),
    toldLine(h, last.event, told),
    ...(worked === null ? [] : [worked === "unknown" ? "unknown whether its thread has worked since: T3 can't be read or doesn't say" : worked === "no" ? "its thread hasn't changed in T3 since" : worked === "yes" ? "its thread is working now" : `its thread last changed in T3 at ${stamp(active ?? "")}: that may be work, a rename or a message`]),
    ...(item === null ? [] : [itemLine(r.id, item)]),
    ...(had ? ["braid can't tell what else the agent did, and undoes nothing"] : []),
    r.thread === null
      ? "a new answer is recorded, and no agent is told"
      : had
        ? "with a new answer the agent is told to stop work that rests on the old one and to undo only its own unmerged work; for anything merged, deleted or sent it says what putting it right would take, and waits for the user's word"
        : "with a new answer the agent is told that answer",
  ];
  const slug = programmeOf(r.id);
  const reopens = slug !== null && closedBy(slug, [r]) !== null;
  return { ...(reopens ? { reopens } : {}), closed: { at: e.at, by: e.by, event: e.event, text: e.text ?? null, reason: e.reason ?? null }, outcome: outcomeOf(r), had, told, worked, item, lines };
}
