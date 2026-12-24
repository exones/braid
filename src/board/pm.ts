// Requests addressed to the programme manager (PM): whom a request is for right now, derived at each read
// from the request, the clock, the PM's thread in T3 and the braid's pause. Pure; the board writes nothing.
import { age, awaited, type Request } from "../braids/requests.js";
import { closedBy } from "../braids/close.js";
import type { HeldMark } from "./pause.js";
import { planOfBraid } from "../braids/sprinters.js";
import type { PlanRead } from "./plans.js";
import type { T3 } from "./t3.js";

/** A question, decision or plan escalates when the PM hasn't answered for this long. */
export const PM_QUESTION_MS = 20 * 60_000;
/** A handover (a review) escalates after this long: the PM's live check can take most of an hour. */
export const PM_REVIEW_MS = 60 * 60_000;

/** The thread states that mean no one is there: a PM that can't answer, a braid's dead coordinator. */
export const GONE = new Set(["archived", "failed", "error", "errored"]);

export type Via = "timeout" | "gone" | "forwarded";

export type Routed =
  /** The user's, as before. */
  | { readonly to: "user" }
  /** The PM answers first: no lane change, no push. */
  | { readonly to: "pm" }
  /** It reached the user's side: `since` (ISO) keys the one push, `words` leads the need line. */
  | { readonly to: "user"; readonly via: Via; readonly since: string; readonly words: string };

/** What an escalated request's line starts with: it reached the user, not the PM. */
export const ESCALATED_WORDS = "Escalated to you:";

/** What a forwarded request's line starts with on the braid's own card. */
export const FORWARDED_WORDS = "Forwarded by the PM:";

/** Whether a programme that runs now (a plan neither done nor stopped) runs the braid of this item: a row, or its sprinter (0134). */
export function runByProgramme(plans: readonly PlanRead[] | undefined, id: string, closed: readonly Request[] = []): boolean {
  const number = id.slice(0, 4);
  return planOfBraid(number, (plans ?? []).filter((p) => closedBy(p.slug, closed) === null), true) !== undefined;
}

/**
 * A forwarded request that is the PM asking the user, not the braid: it came from a PM-run braid (a forwarded merge handover too:
 * the PM's merges that wait for the user are one push). The programme's panel shows it; the braid's card keeps its lane.
 */
export const throughPm = (req: Request, routed: Routed, plans: readonly PlanRead[] | undefined, closed: readonly Request[] = []): boolean =>
  "via" in routed && routed.via === "forwarded" && runByProgramme(plans, req.id, closed);

/** Whether the PM's thread can't answer: archived, failed, or unknown to T3. null when T3 wasn't read (nothing can be told). */
export function pmGone(t3: T3, thread: string | undefined): boolean | null {
  if (t3.status.state !== "ok" || t3.states === undefined) {
    return null;
  }
  const state = thread === undefined ? undefined : t3.states.get(thread);
  return state === undefined || GONE.has(state);
}

/** Whether the request has an estimate that is a valid time later than `now`. */
const etaPending = (req: Request, now: Date): boolean => req.eta !== null && Date.parse(req.eta) > now.getTime();

/**
 * Whom a request is for now. A request with no `to` is the user's. A forwarded request reads as the user's with
 * "Forwarded by the PM:", on a paused or held braid too (marked held there, with no push until the resume). A request to
 * the PM escalates after 20 min (a handover: 60; not before its estimate, `braid eta`, has passed), when its PM thread is gone, and never while the braid is paused or held.
 */
export function routeOf(req: Request, now: Date, t3: T3, paused: boolean): Routed {
  if (req.forwarded !== undefined) {
    return { to: "user", via: "forwarded", since: req.forwarded, words: FORWARDED_WORDS };
  }
  if (req.to !== "pm") {
    return { to: "user" };
  }
  // A pause or hold keeps a request to the PM with the PM until `braid resume`.
  if (paused) {
    return { to: "pm" };
  }
  const limit = req.kind === "review" ? PM_REVIEW_MS : PM_QUESTION_MS;
  // The PM's own estimate (`braid eta`) keeps the request with it until it passes; a gone PM thread still escalates below.
  if (!etaPending(req, now) && now.getTime() - Date.parse(req.at) >= limit) {
    return { to: "user", via: "timeout", since: req.at, words: ESCALATED_WORDS };
  }
  return pmGone(t3, req.pm) === true ? { to: "user", via: "gone", since: req.at, words: ESCALATED_WORDS } : { to: "pm" };
}

/**
 * Whether the user sees `r` now, so `accept` and `start` may not close it: one that is `awaited`, or a question to the PM
 * that escalated (`routeOf`). A handover to the PM that escalated is not held: accepting is what it asks for.
 */
export function userSees(r: Request, now: Date, t3: T3, paused: boolean): boolean {
  return awaited(r) || (r.to === "pm" && r.kind !== "review" && routeOf(r, now, t3, paused).to === "user");
}

/** Why an escalated request reached the user, for the end of its line. */
export function viaNote(via: Via, req: Request, now: Date): string {
  if (via === "forwarded") {
    return req.note === undefined ? "" : ` — ${req.note}`;
  }
  if (via === "timeout" && req.eta !== null && Number.isFinite(Date.parse(req.eta))) {
    const past = age(req.eta, now).replace(/m$/, " min").replace(/h$/, " h").replace(/d$/, " d");
    return ` (the PM's estimate passed ${past === "0 min" ? "just now" : `${past} ago`})`;
  }
  return via === "timeout" ? ` (the PM hasn't answered for ${age(req.at, now).replace(/m$/, " min").replace(/h$/, " h").replace(/d$/, " d")})` : " (the PM thread is gone)";
}

/** What a card says of a request the PM is handling. */
export interface PmLine {
  /** `The PM is handling: <text>` (a handover: `The PM is checking: <text>`). */
  readonly text: string;
  /** `40 s ago`-style age: `3m`. */
  readonly age: string;
  /** When it was sent to the PM (ISO). */
  readonly since: string;
  readonly kind: Request["kind"];
  /** True for a forwarded request the user is asked, through the PM: the PM isn't handling it. */
  readonly forwarded?: boolean;
  /** When the PM expects to answer (`braid eta`, ISO), while that time is still ahead. */
  readonly eta?: string;
  /** How many other requests are with the PM beside this one. */
  readonly more?: number;
  /** True for an FYI (kind `look`): `text` is the FYI itself, the PM handles nothing, and no push comes of it. */
  readonly fyi?: boolean;
  /** A forwarded request on a held or paused braid. */
  readonly held?: HeldMark;
  /** A forwarded request's context and the PM's note with the forward, when it has them. */
  readonly context?: string;
  readonly note?: string;
}

export function pmLine(req: Request, now: Date): PmLine {
  const checking = req.kind === "review";
  const text = checking && req.pr !== undefined ? `PR #${req.pr}, its live check runs` : req.text;
  return { text: `The PM is ${checking ? "checking" : "handling"}: ${text}`, age: age(req.at, now), since: req.at, kind: req.kind, ...(req.eta !== null && etaPending(req, now) ? { eta: req.eta } : {}) };
}

/** The card's quiet line for a request forwarded to the user, through the PM. */
export function forwardedLine(req: Request, now: Date): PmLine {
  return { text: `Waiting on the user, through the PM: ${req.text}`, age: age(req.forwarded ?? req.at, now), since: req.forwarded ?? req.at, kind: req.kind, forwarded: true, ...(req.context === undefined ? {} : { context: req.context }), ...(req.note === undefined ? {} : { note: req.note }) };
}
