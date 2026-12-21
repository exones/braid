// What a braid's pause looks like on the board and in `braid status`: its phase by the clock and its texts.
// Pure (no Node.js), so the page uses it too. The record comes from src/braids/pauses.ts.
import { leftOf, percent } from "../braids/percent.js";
import { reasonOf, type NoAnswer, type Pause, type PauseTarget, type Replies, type StopThread } from "../braids/pauses.js";
import type { Lane } from "./model.js";

/** Past `resumeAt` by this much with the record still there, the mark says the resume was due. */
export const DUE_MS = 15 * 60_000;
/** Past `resumeAt` by this much (the due time plus ten minutes), a paused item reads `stalled` again. */
export const STALL_MS = 25 * 60_000;

/** `paused` until `resumeAt` + 15 min, `due` until + 25 min, then `over`: stalled shows again if nobody works. */
export type PausePhase = "paused" | "due" | "over";

/** When a limit's resume is due, ms; a hold has no resume time and is never overdue. */
const dueAt = (pause: Pause): number => (pause.resumeAt === null ? Number.POSITIVE_INFINITY : Date.parse(pause.resumeAt));

export function phaseOf(pause: Pause, now: Date): PausePhase {
  const past = now.getTime() - dueAt(pause);
  return past < DUE_MS ? "paused" : past < STALL_MS ? "due" : "over";
}

/** When a paused item reads stalled again (ISO). */
export function stalledSince(pause: Pause): string {
  return new Date(dueAt(pause) + STALL_MS).toISOString();
}

const pad = (n: number): string => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Local time as `21:05`, with the date (`Nov 23 21:05`) when it isn't today's. */
export function clock(iso: string, now: Date): string {
  const d = new Date(iso);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return d.toDateString() === now.toDateString() ? time : `${MONTHS[d.getMonth()] ?? ""} ${d.getDate()} ${time}`;
}

/** `18 min`, `3 h`, `2 d`. */
function span(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  return min < 60 ? `${min} min` : min < 2880 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / 1440)} d`;
}

const at = (iso: string | null, now: Date): string => (iso === null ? "" : clock(iso, now));
const who = (p: Pause): string => (p.by === "pm" ? "the PM" : p.by === "board" ? "the board" : "the coordinator");
const agentsWord = (n: number): string => `${n} agent${n === 1 ? "" : "s"}`;

/** `Claude_Everix Session 8% left`: the provider, the window's label and what was left of it, as far as they are known. */
export function usage(p: Pause): string {
  return [p.provider, p.label, p.usedPercent === null ? null : `${percent(leftOf(p.usedPercent))}% left`].filter((s) => s !== null).join(" ");
}

/** Who holds: `you`, `the PM of ios-beta`, `the coordinator`; a record without `who` reads by the kind of thread that recorded it. */
export function holderOf(p: Pick<Pause, "who" | "by" | "programme">): string {
  const holder = p.who ?? p.by;
  if (holder === "user") {
    return p.programme === undefined ? "you" : `you, with ${p.programme}`;
  }
  return holder === "pm" ? `the PM${p.programme === undefined ? "" : ` of ${p.programme}`}` : holder === "board" ? "the board" : "the coordinator";
}

/** Who turned a switch (0180): its programme is said beside it, so the user's reads `you`. */
export const switchHolder = (p: Pick<Pause, "who" | "by" | "programme">): string => ((p.who ?? p.by) === "user" ? "you" : holderOf(p));

/** A request on a held or paused braid. `quiet`: the PM forwarded it, so no push is sent until the resume. */
export interface HeldMark {
  readonly as: "held" | "paused";
  readonly quiet: boolean;
}

export const heldMark = (p: Pause, forwarded: boolean): HeldMark => ({ as: reasonOf(p) === "hold" ? "held" : "paused", quiet: forwarded });

/** The Questions panel's line under a request on a held or paused braid. */
export function heldNote(p: Pause, mark: HeldMark, now: Date): string {
  const lead = mark.as === "held" ? `Held by ${holderOf(p)} since ${clock(p.at, now)}${(p.words ?? "").trim() === "" ? "" : ` for “${p.words}”`}` : `Paused for a limit since ${clock(p.at, now)}`;
  return `${lead} · ${mark.quiet ? "no push while it lasts · " : ""}the braid acts on your answer after ${mark.as === "held" ? "Go" : "it resumes"}`;
}

/** What a Held card says of a deliberate hold, besides the pause line. */
export interface HoldView {
  readonly who: string;
  readonly since: string;
  /** The hold's words; null for a plan's `state: held`, which has none. */
  readonly words: string | null;
  readonly waitsFor: string | null;
  /** `3 of 3 threads answered Held`, or the settled count with who didn't answer, and what still works; empty when nothing was sent. */
  readonly replies: string;
  /** The holding progress (0086/E): who was told, who answered `Held:`, who still works and who couldn't be told. */
  readonly holding: Holding;
}

/** A thread a hold's card names: its item, its kind and its T3 link. */
export interface HoldingThread {
  readonly item: string;
  readonly kind: PauseTarget["kind"];
  readonly thread: string;
  readonly link: string | null;
}

/** How a hold reaches its threads (0086/E), for the card's Holding box and the programme card. */
export interface Holding {
  /** When the board sent the hold texts (ISO); null while it hasn't (no acting board yet, or this board sends nothing). */
  readonly sent: string | null;
  /** Whether the board still counts the `Held:` replies (up to 10 minutes). */
  readonly counting: boolean;
  /** Threads that answered `Held:`, of those counted (the PM is told, not counted). */
  readonly answered: number;
  readonly total: number;
  /** Counted threads told and not answered yet: still working, or stopped without the line. */
  readonly still: readonly HoldingThread[];
  /** Threads whose send failed: not told (the PM too). */
  readonly untold: readonly HoldingThread[];
  /** Whether a PM was told. */
  readonly pm: boolean;
  /** The provider of a limit pause kept under the hold, which stays after Go; null for none. */
  readonly limit: string | null;
  /** The board sends nothing for this hold: read only from an older plan, or taken over on upgrade and left quiet (`quietHold`). */
  readonly fromPlan: boolean;
}

const threadOf = (t: PauseTarget): HoldingThread => ({ item: t.item, kind: t.kind, thread: t.thread, link: t.link ?? null });

/**
 * A hold from before the upgrade that the board took over while the braid worked (0182): no thread was told and none will be. Hold all,
 * or the programme held again with other words, ends that.
 */
export const quietHold = (p: Pause): boolean => p.untold === true && p.old === true && p.replies === undefined && p.all === undefined && p.heldAll === undefined;

/** A hold's holding progress, from its record: the targets the board told, its count, and the sends that failed. */
export function holdingOf(p: Pause): Holding {
  const r = p.replies;
  const targets = p.targets ?? [];
  const failed = new Set(r?.failed ?? []);
  const got = new Set(r?.got ?? []);
  const counted = targets.filter((t) => t.kind !== "pm");
  return {
    sent: r?.sent ?? null,
    counting: r?.outcome === "pausing",
    answered: counted.filter((t) => got.has(t.thread)).length,
    total: counted.length,
    still: r === undefined ? [] : counted.filter((t) => !got.has(t.thread) && !failed.has(t.thread)).map(threadOf),
    untold: targets.filter((t) => failed.has(t.thread)).map(threadOf),
    pm: targets.some((t) => t.kind === "pm" && !failed.has(t.thread)),
    limit: p.limit?.provider ?? null,
    fromPlan: p.fromPlan === true || quietHold(p),
  };
}

/** Several holds' progress as one (a programme's braids): the counts added up, each thread named once. */
export function holdingSum(list: readonly Holding[]): Holding | null {
  if (list.length === 0) {
    return null;
  }
  const once = (xs: readonly HoldingThread[]): HoldingThread[] => xs.filter((x, i) => xs.findIndex((y) => y.thread === x.thread) === i);
  const sent = list.flatMap((h) => (h.sent === null ? [] : [h.sent])).sort();
  return {
    sent: list.some((h) => h.sent === null && !h.fromPlan) ? null : (sent.at(-1) ?? null),
    counting: list.some((h) => h.counting),
    answered: list.reduce((n, h) => n + h.answered, 0),
    total: list.reduce((n, h) => n + h.total, 0),
    still: once(list.flatMap((h) => h.still)),
    untold: once(list.flatMap((h) => h.untold)),
    pm: list.some((h) => h.pm),
    limit: list.find((h) => h.limit !== null)?.limit ?? null,
    fromPlan: list.every((h) => h.fromPlan),
  };
}

function holdView(p: Pause, now: Date): HoldView {
  const r = p.replies;
  const replies = r === undefined || r.total === 0 ? "" : r.outcome === "pausing" || r.noAnswer.length === 0 ? `${r.got.length} of ${r.total} thread${r.total === 1 ? "" : "s"} answered Held` : repliesText(r).replace(/^paused/, "held");
  return { who: holderOf(p), since: clock(p.at, now), words: (p.words ?? "").trim() === "" ? null : (p.words ?? null), waitsFor: p.waitsFor ?? null, replies: `${replies}${stopNote(p)}`.replace(/^ · /, ""), holding: holdingOf(p) };
}

/** What a card, a strand row and `braid status` show of a pause. */
export interface PauseView {
  /** `paused`: sky; `pausing`: sky, while the board counts the replies; `due` (also once `over`, or an agent that didn't answer): amber. */
  readonly state: "paused" | "pausing" | "due";
  readonly phase: PausePhase;
  /** `Paused: Claude_Everix Session 92%, resumes 21:05`, or `…; resume was due at 20:27`. */
  readonly text: string;
  /** The smaller line: who paused and when, or when it reads Stalled. */
  readonly note: string;
  readonly record: Pause;
  /** A deliberate hold's parts; absent for a limit pause. */
  readonly hold?: HoldView;
}

/**
 * How a resume of this record goes (0074/D): `direct`, the board sends each agent its resume text and clears the record; `pm`, the
 * board asks the PM, who resumes it with `braid resume <number> --limit`; `pauser`, a `braid pause` of a coordinator or PM: that
 * thread is asked. Null for a hold: Resume now never clears one.
 */
export function resumeMode(p: Pause): "direct" | "pm" | "pauser" | null {
  if (reasonOf(p) === "hold") {
    return null;
  }
  if (p.by !== "board") {
    return "pauser";
  }
  return (p.targets ?? []).some((t) => t.kind === "pm") ? "pm" : "direct";
}

/** Whether a braid's card carries ▶ Resume now: a paused braid in Held, or in Needs You (a failed or partial pause keeps its record there). */
export const resumeOnCard = (pause: PauseView | null, lane: Lane): pause is PauseView => pause !== null && (lane === "Held" || lane === "Waiting");

/**
 * Whether a braid's card carries ⏸ Hold (0086/E, frame 4a): a braid with a thread (`threaded`) in Needs You, To Review or Working
 * with no hold, a Queued braid (threaded or not), or one paused for a limit (the hold keeps that pause under it). A held card carries Go instead; Not started and Done none.
 */
export function holdOnCard(pause: PauseView | null, lane: Lane, threaded: boolean): boolean {
  if (pause?.hold !== undefined) {
    return false;
  }
  // A Queued braid has no thread yet; a hold on it still keeps the PM's auto-advance from starting it.
  if (lane === "Queued") {
    return true;
  }
  if (!threaded) {
    return false;
  }
  return lane === "Waiting" || lane === "In Progress" || (lane === "Held" && pause !== null);
}

/** Who a resume asks: `the PM` or `the coordinator`. */
export const askWho = (p: Pause): string => (resumeMode(p) === "pm" || (p.by === "pm" && resumeMode(p) === "pauser") ? "the PM" : "the coordinator");

/** The card line of a resume under way: pending (a send failed, retried at each refresh), asked (the PM got it), or asked for. Null otherwise. */
function resumingView(p: Pause, phase: PausePhase, now: Date): PauseView | null {
  const r = p.resuming;
  if (r === undefined) {
    return null;
  }
  if (r.failedSince !== null) {
    const agents = (p.targets ?? []).filter((t) => t.kind !== "pm");
    const reached = r.direct ? `${agents.filter((t) => (p.resumed ?? []).includes(t.thread)).length} of ${agentsWord(agents.length)} reached` : `${askWho(p)} not reached yet`;
    return { state: "due", phase, text: `Paused: ${usage(p)}; resume pending: T3 unreachable since ${clock(r.failedSince, now)}`, note: `retried at each refresh${r.lastTry === null ? "" : ` · last try ${clock(r.lastTry, now)}`} · ${reached}`, record: p };
  }
  const resumes = p.resumeAt === null ? "" : `, resumes ${at(p.resumeAt, now)}`;
  if (r.lastTry === null) {
    return { state: "paused", phase, text: `Paused: ${usage(p)}${resumes}`, note: `resume asked for at ${clock(r.at, now)} · the acting board sends it`, record: p };
  }
  if (!r.direct && r.askedAt !== null) {
    return { state: "paused", phase, text: `Paused: ${usage(p)}${resumes}`, note: `asked ${askWho(p)} to resume at ${clock(r.askedAt, now)}`, record: p };
  }
  return null;
}

/** `Held: “Please freeze work”`: a hold shows the words it was given; with none (a plan's `state: held`) it says so. */
const heldText = (p: Pause): string => ((p.words ?? "").trim() === "" ? "Held: the plan says held" : `Held: “${p.words}”`);

/** `0080/E`, or `0080/E (child 1a2b3c4d)` for a delegated child that isn't a target itself: a still-working thread as the card and the push name it. */
export function stopItem(s: StopThread, targets: readonly PauseTarget[]): string {
  return targets.some((t) => t.thread === s.thread) ? s.item : `${s.item} (child ${s.thread.slice(-8)})`;
}

/**
 * What the board's stop left (0080/E), for the card's note: the threads still working after it and the stops T3 refused, with why.
 * Empty when it stopped nothing or all went quiet.
 */
export function stopNote(p: Pause): string {
  const s = p.stop;
  if (s === undefined) {
    return "";
  }
  const still = s.still.length === 0 ? "" : ` · still working: ${s.still.map((x) => stopItem(x, p.targets ?? [])).join(", ")}`;
  const refused = s.refused.length === 0 ? "" : ` · stop refused: ${s.refused.map((x) => `${x.item} (${x.why ?? "refused"})`).join(", ")}`;
  return `${still}${refused}`;
}

export function pauseView(p: Pause, now: Date): PauseView {
  const base = baseView(p, now);
  const v = reasonOf(p) === "hold" ? { ...base, hold: holdView(p, now) } : base;
  const extra = stopNote(p);
  return extra === "" ? v : { ...v, note: `${v.note}${extra}` };
}

function baseView(p: Pause, now: Date): PauseView {
  const phase = phaseOf(p, now);
  if (reasonOf(p) === "hold") {
    const r = p.replies;
    const replies = r === undefined || r.total === 0 ? "" : r.outcome === "pausing" ? ` · ${r.got.length} of ${agentsWord(r.total)} answered so far` : ` · ${repliesText(r).replace(/^paused/, "held")}`;
    return { state: r?.outcome === "partial" || r?.outcome === "failed" ? "due" : "paused", phase, text: heldText(p), note: `held by ${holderOf(p)} since ${clock(p.at, now)}${replies}`, record: p };
  }
  const resuming = resumingView(p, phase, now);
  if (resuming !== null) {
    return resuming;
  }
  const s = p.replies;
  if (phase === "paused" && s !== undefined) {
    // The board's pause (0064, 0074/C): the texts it sent and the replies it counted.
    const ago = `paused by the board ${span(now.getTime() - Date.parse(p.at))} ago`;
    if (s.outcome === "pausing") {
      return { state: "pausing", phase, text: `Pausing for ${usage(p)}: ${agentsWord(s.total)} asked to pause`, note: `sent ${span(now.getTime() - Date.parse(s.sent))} ago · ${s.got.length} of ${s.total} answered so far`, record: p };
    }
    if (s.outcome === "partial") {
      return { state: "due", phase, text: `Paused ${s.answered}/${s.total}: ${usage(p)}; ${agentsWord(s.noAnswer.length)} didn’t answer`, note: `${ago} · no answer: ${s.noAnswer.map(noAnswerItem).join(", ")}; check its thread`, record: p };
    }
    if (s.outcome === "failed") {
      return { state: "due", phase, text: `Pause failed: ${s.reason ?? "no send went through"}`, note: `${ago} · agents may still be running on ${p.provider ?? "the provider"}`, record: p };
    }
    return { state: "paused", phase, text: `Paused: ${usage(p)}, resumes ${at(p.resumeAt, now)}`, note: `${ago} · ${s.answered} of ${agentsWord(s.total)} answered${resumeMode(p) === "pm" ? " · the PM resumes it" : ""}`, record: p };
  }
  if (phase === "paused") {
    return { state: "paused", phase, text: `Paused: ${usage(p)}, resumes ${at(p.resumeAt, now)}`, note: `paused by ${who(p)} ${span(now.getTime() - Date.parse(p.at))} ago`, record: p };
  }
  if (p.by === "board") {
    return { state: "due", phase, text: `Paused: ${usage(p)}; resume was due at ${at(p.resumeAt, now)}`, note: "no board was running then · resumes at the next refresh after a re-check", record: p };
  }
  const stall = clock(stalledSince(p), now);
  return {
    state: "due",
    phase,
    text: `Paused: ${usage(p)}; resume was due at ${at(p.resumeAt, now)}`,
    note: phase === "due" ? `reads Stalled at ${stall} unless it resumes` : `nobody resumed it; Stalled since ${stall} if nobody works`,
    record: p,
  };
}

/** `0074/C (link)`: a target without an answer, with its thread link (else its thread id) and why, unless it still worked. */
export function noAnswerItem(n: NoAnswer): string {
  return `${n.item}${n.link !== null ? ` (${n.link})` : n.thread === "" ? "" : ` (thread ${n.thread})`}${n.why === "working" ? "" : `: ${n.why}`}`;
}

/** `paused 3/4; no answer: 0074/C (link)`: what a settled board pause reached. */
export function repliesText(r: Replies): string {
  return `paused ${r.answered}/${r.total}${r.noAnswer.length === 0 ? "" : `; no answer: ${r.noAnswer.map(noAnswerItem).join(", ")}`}`;
}

/**
 * What a board pause asks of the user (0064, reason `limit`): a weekly window until its reset (wait, or move the roles), or a pause
 * that didn't reach everyone (0074/C: a failed send or no answer in 10 min). Null for any other pause. Derived from the record: no request file.
 */
export function limitNeed(p: Pause, now: Date): { readonly text: string; readonly since: string } | null {
  if (p.by !== "board" || reasonOf(p) !== "limit") {
    return null;
  }
  const r = p.replies;
  if (r?.outcome === "failed") {
    return { text: `Pause failed for ${p.provider ?? "the provider"}: ${r.reason ?? "no send went through"}; ${repliesText(r)}. Its agents may still be running: open their threads, or pause by hand`, since: r.sent };
  }
  if (r?.outcome === "partial") {
    return { text: `Pause for ${p.provider ?? "the provider"}: ${repliesText(r)}. Those may still be running: open their threads, or pause by hand`, since: r.sent };
  }
  const weekly = /seven_day|week/i.test(`${p.window ?? ""} ${p.label ?? ""}`);
  if (weekly && (p.resumeAt === null || Date.parse(p.resumeAt) > now.getTime())) {
    const until = p.resetsAt ?? p.resumeAt;
    return { text: `Weekly limit: ${usage(p)} until ${until === null ? "the reset" : clock(until, now)}. Wait for the reset, or move its roles to another provider in BRAID.md models`, since: p.at };
  }
  return null;
}

/** The stalled text of a paused item whose resume never came. */
export function stalledText(p: Pause, now: Date): string {
  return `Stalled: paused for ${p.provider ?? "a limit"}; resume was due at ${at(p.resumeAt, now)} and nobody resumed it`;
}

/** The details panel's box: heading, text and the small line under it. */
export function pauseBox(view: PauseView, now: Date): { readonly head: string; readonly text: string; readonly foot: string } {
  const p = view.record;
  // The whole id (leftover 2026-12-14-qbnw): an agent copies it into --thread or a T3 tool.
  const thread = p.thread;
  if (reasonOf(p) === "hold") {
    return { head: `Held · since ${clock(p.at, now)}`, text: `${heldText(p)}. It has no resume time and never turns stalled.`, foot: `Held by ${holderOf(p)}${thread === "" ? "" : ` (thread ${thread})`}. Nothing to do: braid resume ${p.braid} clears it.` };
  }
  const window = p.label === null ? (p.provider ?? "") : `${p.provider} ${p.label} window${p.usedPercent === null ? "" : ` with ${percent(leftOf(p.usedPercent))}% left`}`;
  const command = `braid resume ${p.braid}`;
  if (p.by === "board") {
    const s = p.replies;
    const steer = s === undefined ? "" : `, its text sent to ${agentsWord(s.total)} at ${clock(s.sent, now)}`;
    const reset = p.resetsAt === null ? "" : ` (resets ${clock(p.resetsAt, now)})`;
    return {
      head: view.state === "due" && view.phase !== "paused" ? `Paused · resume was due at ${at(p.resumeAt, now)}` : `Paused · since ${clock(p.at, now)}`,
      text: `${window}${reset}. ${view.text}.`,
      foot: `Paused by the board${steer}. The board re-checks the limit at ${at(p.resumeAt, now)}, and earlier when a fresh reading is back above the threshold, then ${resumeMode(p) === "pm" ? "asks the PM to resume it" : "resumes every paused agent"}; ▶ Resume now does it at once, and ${command} --limit resumes it from a terminal.`,
    };
  }
  if (view.state === "paused") {
    const buffer = p.resetsAt === null ? null : Math.round((dueAt(p) - Date.parse(p.resetsAt)) / 60_000);
    const reset = p.resetsAt === null ? "" : ` (resets ${clock(p.resetsAt, now)})`;
    const resumes = `Resumes ${at(p.resumeAt, now)}${buffer === null || buffer <= 0 ? "" : `, with the ${buffer} min buffer`}.`;
    const task = p.task === null ? "; no resume task was recorded" : `; its resume task ${p.task} wakes it at ${at(p.resumeAt, now)}`;
    return { head: `Paused · since ${clock(p.at, now)}`, text: `${window}${reset}. ${resumes}`, foot: `Paused by ${who(p)} (thread ${thread})${task}. Nothing to do: ${command} clears it by hand.` };
  }
  const reset = p.resetsAt === null ? "" : ` (reset ${clock(p.resetsAt, now)})`;
  const stall = clock(stalledSince(p), now);
  const later = view.phase === "due" ? `Reads Stalled at ${stall}.` : `Stalled since ${stall} if nobody works.`;
  return {
    head: `Paused · resume was due at ${at(p.resumeAt, now)}`,
    text: `${window}${reset}. The resume didn't come: T3 may have been down, the task deleted, or the ${p.by === "pm" ? "PM" : "coordinator"} thread archived. ${later}`,
    foot: `Paused by ${who(p)} (thread ${thread})${p.task === null ? "" : `, resume task ${p.task}`}. Open the ${p.by === "pm" ? "PM" : "coordinator"} thread and tell it to resume, or run ${command}.`,
  };
}

/** The line `braid status` prints under a paused braid. */
export function statusLine(view: PauseView, now: Date): string {
  const p = view.record;
  const by = p.by === "board" ? "by the board" : `by ${p.by === "pm" ? "PM" : "coordinator"} ${p.thread}`;
  const task = p.task === null ? "" : `, task ${p.task}`;
  if (reasonOf(p) === "hold") {
    // The board's Hold records no thread: its `by` says only which kind of thread would have recorded it.
    return `${view.text} (${p.thread === "" ? "set on the board" : by} at ${clock(p.at, now)})`;
  }
  if (view.state === "paused") {
    return `${view.text} (${by} at ${clock(p.at, now)}${task})`;
  }
  return `${view.text} (${by}${task}); ${view.phase === "due" ? `reads Stalled at ${clock(stalledSince(p), now)}` : `Stalled since ${clock(stalledSince(p), now)} if nobody works`}`;
}

/** The lane suffix in `braid status`: `paused` or `paused, resume was due`. */
export function laneNote(view: PauseView): string {
  return view.record.reason === "hold" ? "held" : view.state === "paused" ? "paused" : "paused, resume was due";
}
