// The words of the board page's change card and late card (0194/C, the frames of 0194/A): what braid knows about the answer a
// change would replace (`answerFacts`), as labelled rows, and what a tap does. Pure, and without a value import that needs
// Node: the page runs it, tests check it.
import type { AnswerFacts } from "./answerfacts.js";
import { recorded, type Unsent } from "./sends.js";
import { clock } from "./time.js";

export interface FactRow {
  readonly label: "Answered" | "Closed" | "Agent" | "PR" | "Item" | "Before";
  readonly text: string;
  readonly tone: "ok" | "warn" | "bad" | null;
}

export const UNDO_LINE = "braid can't tell what else the agent did, and undoes nothing.";
export const STOP_LINE = "After your tap the agent is told to stop, and to undo only its own unmerged work.";
export const REOPENS_LINE = "Changing to Not yet reopens the programme.";
export const MERGED_LINE = "Nothing merged is touched: the agent reports what putting it right would take, and waits for you.";

const WHO: Readonly<Record<AnswerFacts["closed"]["by"], string>> = { user: "you", pm: "the PM", coordinator: "the coordinator", board: "the board" };

const by = (f: AnswerFacts): string => (f.closed.by === "pm" ? "the PM" : WHO[f.closed.by]);

const merged = (f: AnswerFacts): boolean => f.item !== null && (f.item.done === true || (typeof f.item.pr === "object" && f.item.pr.state === "merged"));

/** The first line: who closed it, when, with what. */
export function closedRow(f: AnswerFacts, now: Date): FactRow {
  const at = clock(f.closed.at, now);
  const { event, text, reason } = f.closed;
  if (f.outcome !== null) {
    return { label: "Closed", text: `${f.outcome} by you at ${at}`, tone: null };
  }
  if (event === "answered") {
    return { label: "Answered", text: `by ${by(f)} at ${at}: “${text ?? ""}”${reason === null ? "" : ` · ${f.closed.by === "pm" ? "PM's reason" : "reason"}: ${reason}`}`, tone: null };
  }
  const why = text ?? reason;
  return { label: "Closed", text: `${event}${event === "withdrawn" ? ` by ${by(f)}` : ""} at ${at}${why === null ? "" : ` — “${why}”`}`, tone: null };
}

function agentRow(f: AnswerFacts, now: Date): FactRow {
  const row = (text: string, tone: FactRow["tone"]): FactRow => ({ label: "Agent", text, tone });
  // `worked` is null exactly when the request names no asking thread.
  if (f.worked === null) {
    return row("no agent is told: the request names no asking thread", null);
  }
  const worked = f.worked === "yes" ? "is working now" : f.worked === "changed" ? "its thread changed in T3 since (work, a rename or a message)" : f.worked === "no" ? "its thread hasn't changed since" : "whether it has worked since: unknown";
  if (f.told === "unknown") {
    return row(`unknown whether it was told; ${worked}`, "warn");
  }
  if (f.told !== null) {
    return row(`told at ${clock(f.told, now)}; ${worked}`, "ok");
  }
  if (f.outcome === "acknowledged") {
    return row("not told: an acknowledgement wakes nobody. It will get your answer.", null);
  }
  return row(f.had ? `not told of this one yet; ${worked}` : "not told yet. It will get only the new answer.", "warn");
}

/** The PR and Done, when the request is of an item. */
export function itemRows(f: AnswerFacts, id: string, now: Date): FactRow[] {
  const item = f.item;
  if (item === null) {
    return [];
  }
  const pr = item.pr;
  const row: FactRow =
    pr === "none"
      ? { label: "PR", text: "none yet", tone: null }
      : pr === "unknown"
        ? { label: "PR", text: `unknown: ${item.full === true ? "GitHub's list of PRs is full and doesn't hold it" : "GitHub can't be read"}`, tone: "warn" }
        : pr.state === "merged"
          ? { label: "PR", text: `#${pr.number} merged${pr.mergedAt === null ? "" : ` at ${clock(pr.mergedAt, now)}`}`, tone: "bad" }
          : { label: "PR", text: `#${pr.number} ${pr.state}, not merged`, tone: null };
  return [row, ...(item.done === true ? [{ label: "Item", text: `${id} is Done`, tone: "bad" } as const] : item.done === "unknown" ? [{ label: "Item", text: `unknown whether ${id} is Done`, tone: "warn" } as const] : [])];
}

export function factRows(f: AnswerFacts, id: string, now: Date): FactRow[] {
  // An offline machine's withdrawal behind the answer the agent heard: the facts' own words for it.
  const before = f.lines.find((l) => l.startsWith("before that, "));
  return [closedRow(f, now), ...(before === undefined ? [] : [{ label: "Before", text: before.slice("before that, ".length), tone: null } as const]), agentRow(f, now), ...itemRows(f, id, now)];
}

/** What the tap does, in one line; null when the Agent row already says it all. */
export function thenLine(f: AnswerFacts): string | null {
  if (!f.had || f.worked === null) {
    return null;
  }
  return merged(f) ? MERGED_LINE : STOP_LINE;
}

/** The banner of a change or a late answer that was refused because a newer answer came meanwhile. */
export function newerBanner(f: AnswerFacts, label: string, now: Date): string {
  const what = f.outcome !== null ? `${by(f)} ${f.outcome} it` : f.closed.event === "answered" ? `${by(f)} answered again` : `it was ${f.closed.event}`;
  const said = f.outcome === null && f.closed.text !== null ? ` (“${f.closed.text}”)` : "";
  return `${what} at ${clock(f.closed.at, now)}${said}, after the answer you were looking at. Your “${label}” was not recorded.`;
}

/** Whether the record, as `facts` read it, shows this very text as the user's answer: it arrived, though no reply did. */
export const arrivedAs = (kept: Unsent, facts: AnswerFacts): boolean => facts.closed.event === "answered" && recorded(kept, { by: facts.closed.by === "pm" ? "pm" : "user", answer: facts.closed.text ?? "", outcome: facts.outcome });

/**
 * The text a change or late card sent, after the send came back refused or unanswered: it stays in its box, with why, also
 * after a reload. `facts`: read afterwards; a newer answer than `over`, the one the card showed, is named in place of the
 * board's words. Null: the record shows this text, so it arrived and nothing is refused.
 */
export function refusedUnsent<Q>(kept: Unsent<Q>, note: string | null, facts: AnswerFacts | null, over: string, now: Date): Unsent<Q> | null {
  if (facts !== null && arrivedAs(kept, facts)) {
    return null;
  }
  const newer = facts !== null && facts.closed.at !== over ? newerBanner(facts, kept.label, now) : null;
  return { ...kept, refused: newer ?? note ?? "no reply from the board; it may still be recorded" };
}

/** What the late card calls what it holds (frames 6a to 6c). `tried`: a send of it was refused or has left. */
export const keptTitle = (option: boolean, tried: boolean): string => (option ? "Your answer, kept:" : tried ? "Your text, kept:" : "Your text, not sent:");

/** The typed field's hint: a question without options takes only this (frame 3d). */
export const fieldHint = (options: number, late: boolean): string => (options === 0 ? "The new answer, in one line" : late ? "Your answer, in one line" : "Or type the new answer");

/** The late card's banner: why it isn't sent. `tried`: a send of it was refused. */
export function lateBanner(f: AnswerFacts, tried: boolean, now: Date): { readonly lead: string; readonly text: string } {
  const at = clock(f.closed.at, now);
  const why = f.closed.text ?? f.closed.reason;
  const how =
    f.outcome !== null
      ? `${f.outcome} by you at ${at}.`
      : f.closed.event === "answered"
        ? `${by(f)} answered at ${at}${f.closed.text === null ? "" : `: “${f.closed.text}”`}.`
        : `${f.closed.event === "met" ? "Met" : `Withdrawn by ${by(f)}`} at ${at}${why === null ? "" : ` — “${why}”`}.`;
  const lead = !tried ? "Closed while you typed:" : f.closed.event === "answered" && f.outcome === null ? "Not sent:" : "Not sent: it closed first.";
  return { lead, text: how.charAt(0).toUpperCase() + how.slice(1) };
}

/** The late card's facts, as the frames show them: all of them over an answer, else only an item that is merged or Done. */
export function lateRows(f: AnswerFacts, id: string, now: Date): FactRow[] {
  return f.closed.event === "answered" && f.outcome === null ? factRows(f, id, now) : merged(f) ? itemRows(f, id, now).reverse() : [];
}
