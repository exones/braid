// What a card or strand row shows besides its title: the lane label, the reason icon, the eye for
// a PR to review, the activity icon (an agent, a review or CI running), the tick for Done, and the
// line saying what is needed. Pure, so tests can check them on the demo data; the page only draws them.
import { ROLES } from "../braids/roles.js";
import { FYI } from "./question-list.js";
import type { Activity, BraidCard, Lane, Need, StrandCard, ThreadRole } from "./model.js";

/** The words the board shows for each lane (0162): the lane names in code that differ are In Progress (Working) and To Do (Not started). */
export const LANE_LABEL: Readonly<Record<Lane, string>> = {
  "In Progress": "Working",
  Queued: "Queued",
  Held: "Held",
  "To Do": "Not started",
  Done: "Done",
};

export type ReasonKind = "question" | "checks" | "stalled" | "ask" | "plan" | "look" | "limit" | "long" | `failed-${NonNullable<Need["failure"]>["kind"]}`;

export interface ReasonIcon {
  readonly kind: ReasonKind;
  /** The hover text and the aria-label; several open questions are one line each. */
  readonly tooltip: string;
  /** How many questions the icon stands for, with Details off and more than one open. */
  readonly count?: number;
}

export interface ActivityIcon {
  readonly kind: Activity;
  readonly tooltip: string;
}

/** The pause mark: sky while paused, amber once the resume is overdue. */
export interface PausedIcon {
  readonly state: "paused" | "pausing" | "due";
  readonly tooltip: string;
}

export interface Marks {
  readonly reasons: readonly ReasonIcon[];
  /** The braid is paused (`braid pause`); null when not, or when a card on the user's side shows its need instead. */
  readonly paused: PausedIcon | null;
  /** The compass: a request the PM is handling (its hover text); null when none. */
  readonly pm: string | null;
  /** The hover text of the review eye, or null. */
  readonly review: string | null;
  /** What runs: an agent, a review, or only CI. */
  readonly activities: readonly ActivityIcon[];
  readonly done: boolean;
}

const ACTIVITY_TIP: Readonly<Record<Activity, string>> = { agent: "agent running", review: "review running", checks: "checks running" };

/** `35m` as "35 min", `2h` as "2 h", `3d` as "3 d". */
function span(age: string): string {
  const unit = age.slice(-1);
  return `${age.slice(0, -1)} ${unit === "m" ? "min" : unit}`;
}

/** The words a programme's need box starts with, and the rest: the need's own lead, else who asks (a PM's, else a coordinator's; a thread waiting in T3, 0086/K). */
export function leadOf(need: Pick<Need, "text" | "by" | "t3">): { readonly lead: string; readonly rest: string } {
  const words = /^((?:The (?:PM|coordinator) asks you(?: to)?|The PM needs you|Escalated to you):)\s*(.*)$/s.exec(need.text);
  return { lead: words?.[1] ?? (need.t3 === true ? "Waits in T3:" : need.by === "pm" ? "The PM asks you:" : "The coordinator asks you:"), rest: words?.[2] ?? need.text };
}

/** "asked 35 min ago" for a request, "for 14 min" for a broke alarm; empty when the time isn't known. */
export function ageText(need: Need): string {
  return need.age === null ? "" : need.verb === "asked" ? `asked ${span(need.age)} ago` : `${need.failure === undefined ? "" : "stalled "}for ${span(need.age)}`;
}

/** The line `braid status` prints under an item: the text, with the strand and the age when known. */
export function needLine(need: Need): string {
  const parts = [need.who === null ? null : `strand ${need.who}`, ageText(need)].filter((p) => p !== null && p !== "");
  return parts.length === 0 ? need.text : `${need.text} (${parts.join(", ")})`;
}

/** The full text of a need as a tooltip when the lines are hidden: on a braid card it also says which strand, and how many more. */
export function needTip(need: Need, braid: boolean): string {
  const age = ageText(need);
  // A second alarm under the need (a broken wait or pause) has its own line.
  const also = need.also === undefined ? "" : `\n${needTip(need.also, false)}`;
  if (!braid) {
    return `${age === "" ? need.text : `${need.text} — ${age}`}${also}`;
  }
  const where = need.who === null ? "braid, no strand involved" : `strand ${need.who}`;
  return `${need.text} — ${where}${age === "" ? "" : ` · ${age}`}${need.more > 0 ? ` (+${need.more} more in strands)` : ""}${also}`;
}

export function reasonIcon(reason: string, failed: readonly string[] = [], key: string | null = null): ReasonIcon {
  if (reason === "question") {
    return { kind: "question", tooltip: "Question: waiting for your answer" };
  }
  if (reason === "plan") {
    return { kind: "plan", tooltip: "Plan approval needed" };
  }
  if (reason === "decision") {
    return { kind: "ask", tooltip: key === null ? "Decision needed" : `Decision needed: ${key}` };
  }
  if (reason === "look") {
    return { kind: "look", tooltip: `${FYI}: for you to see; nothing waits on it` };
  }
  if (reason === "action") {
    return { kind: "ask", tooltip: "The PM asks you to do something" };
  }
  if (reason === "limit") {
    return { kind: "limit", tooltip: "Provider limit: a weekly window or a failed pause needs you" };
  }
  if (reason === "checks failed") {
    return { kind: "checks", tooltip: failed.length > 0 ? `Checks failed: ${failed.join(", ")}` : "Checks failed" };
  }
  if (reason === "unreadable") {
    return { kind: "ask", tooltip: "Brief can't be read: run braid check and fix it" };
  }
  if (reason === "long turn") {
    return { kind: "long", tooltip: "Long turn: a thread has run for over an hour on one turn" };
  }
  return { kind: "stalled", tooltip: "Stalled: nobody is working and nothing was asked" };
}

/** The flag's hover: an `ask:<key>` label marks a decision expected at review. */
export function askTooltip(key: string): string {
  return `Will need your decision: ${key}`;
}

export type Row = Pick<StrandCard, "lane" | "reason" | "need" | "ask" | "pr" | "activity" | "pause" | "pm"> & { readonly asks?: StrandCard["asks"] };

/** The questions of the open requests, newest first: what a card shows one of, beside any handover. */
export const questionsIn = (asks: readonly Need[]): Need[] => asks.filter((n) => n.kind !== "review");

/** With several questions open, the tooltip names each; a braid card ends with where they are. */
function severalTip(row: Row, questions: readonly Need[], braid: boolean): string {
  const lines = questions.map((n) => `${n.handle === undefined ? "" : `${n.handle} `}${n.text}${ageText(n) === "" ? "" : ` — ${ageText(n)}`}`);
  const need = row.need;
  if (braid && need !== null) {
    lines.push(`${need.more > 0 ? `+${need.more} more in strands · ` : ""}${need.who === null ? "braid, no strand involved" : `strand ${need.who}`}`);
  }
  // A second alarm under the need (a broken wait or pause) is said here too.
  for (let also = need?.also; also !== undefined; also = also.also) {
    lines.push(also.text);
  }
  return lines.join("\n");
}

const pmTip = (pm: Row["pm"]): string | null => (pm === null || pm.fyi === true ? null : `${pm.text}${pm.more === undefined ? "" : ` +${pm.more} more${pm.forwarded === true ? " with the PM" : ""}`} · to the PM ${pm.age} ago`);

/** A strand row's tooltip is the pause line; a card's, with Details off, also carries the smaller line. */
const pausedOf = (pause: Row["pause"], full: boolean): PausedIcon | null => (pause === null ? null : { state: pause.state, tooltip: full ? `${pause.text} — ${pause.note}` : pause.text });

const reviewTip = (row: Pick<Row, "need" | "pr">): string => {
  const n = row.need?.pr ?? row.pr?.number;
  return n === undefined ? "PR to review" : `PR #${n} to review`;
};

function ofRow(row: Row, details: boolean, braid: boolean): { reasons: ReasonIcon[]; review: string | null } {
  const reasons = row.reason === null ? [] : [reasonIcon(row.reason, row.pr?.failed, row.need?.key)];
  if (row.ask !== null && row.reason !== "decision") {
    reasons.push({ kind: "ask", tooltip: askTooltip(row.ask) });
  }
  let review = row.lane !== "Done" && row.need?.kind === "review" ? reviewTip(row) : null;
  if (!details && row.need !== null) {
    const questions = questionsIn(row.asks ?? []);
    const several = questions.length > 1;
    const tip = several ? severalTip(row, questions, braid) : needTip(row.need, braid);
    if (reasons[0] !== undefined && row.reason !== null) {
      reasons[0] = { ...reasons[0], tooltip: tip, ...(several ? { count: questions.length } : {}) };
    } else if (review !== null) {
      review = tip;
    }
  }
  // A failed thread: the stall's icon is its reason's, and the tooltip T3's whole error.
  const failure = row.need?.failure;
  if (row.reason === "stalled" && failure !== undefined && reasons[0] !== undefined) {
    reasons[0] = { kind: `failed-${failure.kind}`, tooltip: failure.full };
  }
  return { reasons, review };
}

const iconOf = (activity: Activity | null): ActivityIcon[] => (activity === null ? [] : [{ kind: activity, tooltip: ACTIVITY_TIP[activity] }]);

/** A strand row: with Details off, the text of what is needed moves into the reason icon's tooltip. */
export function strandMarks(strand: Row, details = true): Marks {
  const { reasons, review } = ofRow(strand, details, false);
  return { reasons, paused: pausedOf(strand.pause, false), pm: pmTip(strand.pm), review, activities: iconOf(strand.activity), done: strand.lane === "Done" };
}

/**
 * A card that needs someone carries only its most urgent icon, the one of the
 * request or alarm it shows. Any other card shows each distinct activity of its strands once. A Held card keeps its pause
 * icon and adds the icon of what it asks and, with a PR to merge anywhere in it, the review mark.
 */
/** The row a card's need comes from, as the card shows it. */
function needRow(card: BraidCard): Row {
  const who = card.need?.who ?? null;
  const source: Row = who === null ? card : (card.strands.find((s) => s.id === who) ?? card);
  return { lane: card.lane, reason: card.reason, need: card.need, ask: null, pr: source.pr, activity: null, pause: null, pm: null, asks: source.asks ?? [] };
}

/** The review mark of a Held card: its first PR to merge, whether or not a question is shown before it. */
function heldReview(card: BraidCard, details: boolean): string | null {
  for (const item of [card, ...card.strands.filter((s) => s.lane !== "Done")]) {
    const need = [...(item.need === null ? [] : [item.need]), ...item.asks].find((n) => n.kind === "review");
    if (need !== undefined) {
      const row = { need, pr: item.pr };
      return !details && card.need?.kind === "review" ? needTip(card.need, true) : reviewTip(row);
    }
  }
  return null;
}

export function cardMarks(card: BraidCard, details = true): Marks {
  const rows: Row[] = card.strands.length === 0 ? [card] : [...card.strands];
  const reasons = new Map<ReasonKind, ReasonIcon>();
  const activities = new Map<Activity, ActivityIcon>();
  const needs = card.need !== null && card.lane !== "Done";
  if (needs && card.lane !== "Held") {
    const { reasons: own, review } = ofRow(needRow(card), details, true);
    const running = new Map(rows.flatMap((row) => iconOf(row.activity)).map((a) => [a.kind, a]));
    return { reasons: own.slice(0, 1), paused: pausedOf(card.pause, !details), pm: pmTip(card.pm), review, activities: [...running.values()], done: false };
  }
  const asking = needs;
  // The card's own need first, so a goal's own question keeps its icon and its text.
  for (const r of asking ? ofRow(needRow(card), details, true).reasons : []) {
    reasons.set(r.kind, r);
  }
  for (const row of rows) {
    for (const r of ofRow(row, details, false).reasons) {
      if (!reasons.has(r.kind)) {
        reasons.set(r.kind, r);
      }
    }
    for (const a of iconOf(row.activity)) {
      activities.set(a.kind, a);
    }
  }
  return { reasons: [...reasons.values()], paused: pausedOf(card.pause, !details), pm: pmTip(card.pm), review: card.lane === "Held" ? heldReview(card, details) : null, activities: [...activities.values()], done: card.lane === "Done" };
}

const T3_SEGMENT = /^[\w.%~-]+$/;

/** `t3code://threads/<env>/<thread>` from T3's thread link (`<host>/<env>/<thread>` or the newer `<host>/threads/<env>/<thread>`, any host); null when the link is neither shape. */
export function t3codeUrl(link: string): string | null {
  let path: string;
  try {
    path = new URL(link).pathname;
  } catch {
    return null;
  }
  const m = /^\/(?:threads\/)?([^/]+)\/([^/]+)\/?$/.exec(path);
  return m !== null && T3_SEGMENT.test(m[1] ?? "") && T3_SEGMENT.test(m[2] ?? "") ? `t3code://threads/${m[1]}/${m[2]}` : null;
}

/** A braid number or strand id split for display: `0034/A` is `00` + `34` + `/A`; an all-zero number keeps its last zero as the significant digit. */
export function splitId(id: string): { readonly zeros: string; readonly digits: string; readonly rest: string } {
  const [, zeros = "", digits = "", rest = ""] = /^(0*)(\d*)(.*)$/.exec(id) ?? [];
  return digits === "" && zeros !== "" ? { zeros: zeros.slice(0, -1), digits: "0", rest } : { zeros, digits, rest };
}

/** The emoji on the Open thread button: the role of the thread (worker 💻, review 👀, research), 💻 when the role is not known. */
export function threadEmoji(role: ThreadRole | null): string {
  return role === "reviewer" ? ROLES.review : role === "researcher" ? ROLES.research : ROLES.worker;
}
