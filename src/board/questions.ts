// What the Questions panel lists for one project (docs/board.md, "The Questions panel"): every open request that reaches the
// user, routed as the cards route it (one the PM is still handling isn't listed), with its rank and who asks; and Decided, the
// answered requests of braids and programmes. Pure: it reads the signals, the cards, GitHub and T3, and writes nothing.
import { reasonOf } from "../braids/pauses.js";
import { ACKNOWLEDGED, DISMISSED, actOf, age, askerOf, changed, closing, endings, handleOf, heard, isT3Request, isWait, outcomeOf, programmeOf, retryable, toldAt, undelivered, type Act, type Kind, type Request } from "../braids/requests.js";
import type { Github } from "./github.js";
import { linkOfThread, mergeOf, type BraidCard, type MergeInfo, type Signals } from "./model.js";
import { heldLead, heldMark, heldNote } from "./pause.js";
import { routeOf, viaNote } from "./pm.js";
import { busy, programmeOfBraid, type Programme } from "./programme.js";
import { rankQuestions, type About, type Asker, type Badge, type Inactive, type Owner, type Rank } from "./question-list.js";
import { CLOSED_KEPT, openItemRequests } from "./record.js";
import type { T3 } from "./t3.js";
import { backNow, snoozedNow } from "./snoozed.js";
import type { Snooze } from "../braids/snooze.js";

export interface Question {
  readonly code: string;
  readonly handle: string;
  /** The item (`0004/B`), or `pm/<slug>` for a programme's own request. */
  readonly id: string;
  /** The programme's slug of a programme's own request; null for a braid's. */
  readonly programme: string | null;
  /** Whom it belongs to, for the panel's owner grouping and filters (0166/A): its programme (the braid's, when it is in one), its braid, and the title of the one it names. */
  readonly owner: Owner;
  readonly kind: Kind;
  readonly act: Act;
  /** The question itself, without the lead words a card puts before it; a review reads `Merge PR #43: <title>`. */
  readonly text: string;
  /** `coordinator of 0009 Report totals`, `PM of working-product, for 0004 Billing`, `PM of storefront`. */
  readonly who: string;
  /** Who asked, from the record (0183/B): the PM (its own request, a programme's, or one it forwarded), else a coordinator. Never read from `who`. */
  readonly asker: Asker;
  /** What a programme's request is about (`ask --about`, 0183/B): its braid, strand or plan row; null for a braid's request and a programme's own. */
  readonly about: About | null;
  /** Why it is out of the list (0183/B, decision 8): its braid is held, queued or not started; null when it is active. */
  readonly inactive: Inactive | null;
  /** The user snoozed it, or its programme (0183/C): until when; null when it isn't. Snoozed beats Not active (decision 16). */
  readonly snoozed: Snooze | null;
  /** It came back from a snooze that ended by its time (ISO, the end): marked "back from snooze"; null otherwise. */
  readonly back: string | null;
  /** The badge that is true (0183/B, decision 10); null: the row says what it blocks, or nothing. */
  readonly badge: Badge | null;
  readonly blocks: readonly string[];
  readonly rank: Rank;
  /** Why it reached the user, when it escalated (the PM didn't answer, or is gone); null otherwise. */
  readonly escalated: string | null;
  /** The braid is held or paused: the mark and its line; null otherwise. */
  readonly held: { readonly as: "held" | "paused"; readonly note: string } | null;
  /** The PM's note with a forward. */
  readonly note: string | null;
  /** When it reached the user (ISO), and how long ago (`35m`). */
  readonly since: string;
  readonly age: string;
  readonly context: string | null;
  readonly options: readonly string[];
  /** The T3 link of the asking thread; null when T3 doesn't list it. */
  readonly link: string | null;
  /** A T3 approval or question (0086/K): approved or answered in T3, so the panel offers only the thread's link. */
  readonly t3: boolean;
  /** A review request: the PR and, when GitHub was read, its address; null otherwise. */
  readonly pr: { readonly number: number; readonly url: string | null } | null;
  /** What Merge on request needs, for a review request. */
  readonly merge: MergeInfo | null;
}

export interface Decided {
  readonly code: string;
  readonly handle: string;
  readonly id: string;
  readonly programme: string | null;
  readonly text: string;
  readonly who: string;
  readonly answer: string;
  readonly by: "user" | "pm";
  /** The user closed it without an answer: seen (a look) or dismissed; null for an answer. */
  readonly outcome: "acknowledged" | "dismissed" | null;
  /** The PM's reason, when the PM answered. */
  readonly reason: string | null;
  /** When it was answered (ISO). */
  readonly at: string;
  /** Why the answer wasn't delivered to a thread that waits for it; null when it was or is still to be tried. */
  readonly undelivered: string | null;
  /** Whether Retry can send that wake again. */
  readonly retry: boolean;
  /** The likely answers, for changing it (0194/C). A T3 approval or question takes no new answer. */
  readonly options: readonly string[];
  readonly changeable: boolean;
  /** What closed it before the newest answer; null when it was answered once. */
  readonly changed: { readonly what: "answered" | "acknowledged" | "dismissed" | "withdrawn" | "met"; readonly by: "user" | "pm" | "coordinator" | "board"; readonly answer: string; readonly at: string } | null;
  /** When the asking thread was told of the newest answer; `unknown`: the record doesn't say; null: it wasn't, or there is none to tell. */
  readonly told: string | null;
  /** `braid accept --merge` waits for this answer to reach the agent (0194/B). */
  readonly mergeWaits: boolean;
}

/** What closed `r` before its newest answer. */
function beforeOf(r: Request): Decided["changed"] {
  const e = changed(r) ? endings(r).at(-2)?.event : undefined;
  if (e === undefined) {
    return null;
  }
  const what = e.event === "answered" ? (e.by === "user" && e.text === ACKNOWLEDGED ? "acknowledged" : "answered") : e.text === DISMISSED ? "dismissed" : e.event === "met" ? "met" : "withdrawn";
  return { what, by: e.by, answer: what === "answered" ? (e.text ?? "") : "", at: e.at };
}

/** The braid of an item id (`0004/B` is braid `0004`), among the cards. */
const cardOf = (cards: ReadonlyMap<string, BraidCard>, id: string): BraidCard | undefined => cards.get(id.slice(0, 4));

const questionText = (r: Request, title: string): string => (r.kind === "review" && r.pr !== undefined ? `Merge PR #${r.pr}: ${title}` : r.text);

/** The title of an item (a braid or a strand); the id when the board doesn't hold it. */
function titleOf(cards: ReadonlyMap<string, BraidCard>, id: string): string {
  const card = cardOf(cards, id);
  return (id.includes("/") ? card?.strands.find((s) => s.id === id)?.title : card?.title) ?? id;
}

function whoOf(r: Request, cards: ReadonlyMap<string, BraidCard>, tags: ReadonlyMap<string, string>, forwarded: boolean): string {
  // A T3 approval or question says who waits in its context's first line (src/board/t3-requests.ts).
  const waiting = isT3Request(r) ? /^\*\*Who:\*\* (.+)$/m.exec(r.context ?? "")?.[1] : undefined;
  if (waiting !== undefined) {
    return waiting;
  }
  const programme = programmeOf(r.id);
  if (programme !== null) {
    return `PM of ${programme}`;
  }
  const number = r.id.slice(0, 4);
  const braid = `${number} ${cardOf(cards, r.id)?.title ?? ""}`.trim();
  const tag = tags.get(number);
  return askerOf(r) === "pm" || forwarded ? `PM${tag === undefined ? "" : ` of ${tag}`}, for ${braid}` : `coordinator of ${braid}`;
}

/** The items of a braid that aren't Done: its strands, or the braid itself without strands. */
const remaining = (card: BraidCard): string[] => (card.strands.length > 0 ? card.strands.filter((s) => s.lane !== "Done").map((s) => s.id) : card.lane === "Done" ? [] : [card.id]);

/** Every item the braid still has waits on this request: its own request on a strandless braid, or all its live strands among what it blocks. */
function everyItemWaits(id: string, blocks: readonly string[], card: BraidCard): boolean {
  const left = remaining(card);
  return (id === card.id && card.strands.length === 0) || (left.length > 0 && left.every((x) => blocks.includes(x)));
}

/** Never started: a braid in Not started (its brief Planned or Backlog), whatever lane a question puts its card in. */
const notStarted = (card: BraidCard): boolean => card.status === "Planned" || card.status === "Backlog";

/**
 * Why a request is out of the panel's list (0183/B, decision 8), or null. It applies to the braid the request belongs to or is about:
 * held (its own hold, its programme's or Hold all, read through the one reader of holds as `sig.pauses`), in its programme's line, or never
 * started. A braid paused for a usage limit, a plan, a `--before-start` request, a T3 approval, a coordinator's question on a braid it is still planning, and any request whose
 * braid the board doesn't know stay. A programme's own question, or one about a plan row with no braid yet, goes when its programme is held (decision 18).
 */
function inactiveOf(r: Request, braid: string | null, card: BraidCard | undefined, programme: Programme | undefined, sig: Signals): Inactive | null {
  if (isT3Request(r) || r.kind === "plan" || r.beforeStart === true) {
    return null;
  }
  if (braid === null) {
    return programme?.held != null ? { why: "held", note: `Held by its programme ${programme.slug}` } : null;
  }
  if (card === undefined || card.lane === "Done") {
    return null;
  }
  const pause = sig.pauses?.get(braid);
  if (pause !== undefined && reasonOf(pause) === "hold") {
    return { why: "held", note: pause.via === "programme" ? `Held by its programme ${pause.programme ?? ""}`.trim() : pause.via === "all" ? "Held by Hold all" : heldLead(pause, sig.now) };
  }
  // A limit pause is no hold (decision 8): its questions stay, also when the braid is in its programme's line.
  if (pause !== undefined) {
    return null;
  }
  if (card.queue !== null) {
    return { why: "queued", note: card.queue.outside === true ? `Queued: waits for the PM's go in ${card.queue.programme}` : `Queued: place ${card.queue.place} of ${card.queue.of} in ${card.queue.programme}` };
  }
  // A coordinator asking about a braid it hasn't started is still planning it: its question stays.
  return notStarted(card) && (askerOf(r) === "pm" || programmeOf(r.id) !== null) ? { why: "not started", note: "Not started: the braid is in Not started" } : null;
}

/**
 * The badge that is true (0183/B, decision 10). `can't start`: a plan or `--before-start` request of a braid that never started.
 * `stops braid`: the braid is active, nothing of it runs, and every item it still has waits on this request. `stops programme`: a
 * programme's own question, not an FYI, while no braid of the programme runs and none is in its line to start.
 */
function badgeOf(r: Request, item: string | null, card: BraidCard | undefined, programme: Programme | undefined, blocks: readonly string[], t3: T3, inactive: boolean): Badge | null {
  if (r.kind === "look" || isT3Request(r) || inactive) {
    return null;
  }
  if (item === null) {
    return programme !== undefined && programme.running === 0 && !lineCanStart(programme) ? "stops programme" : null;
  }
  if (card === undefined || card.lane === "Done") {
    return null;
  }
  if ((r.kind === "plan" || r.beforeStart === true) && notStarted(card)) {
    return "can't start";
  }
  // A braid that never started isn't active: a question of it stops no braid (its plan, above, can't start).
  return !notStarted(card) && !busy(card, t3) && everyItemWaits(item, blocks, card) ? "stops braid" : null;
}

/** Whether a braid in the programme's line can start: one in the Queued lane, or in the line with a question that put its card in Needs You; a held one can't. */
const lineCanStart = (p: Programme): boolean => p.queued > 0 || p.rows.some((r) => r.queue !== null && r.queue.outside !== true && r.lane !== null && r.lane !== "Held" && r.lane !== "Done");

/** The urgency rank (decision 10, and leftover gxg6): escalated first, an escalated FYI too; then FYI, T3, a true badge, what it blocks. */
function rankOf(r: Request, escalated: boolean, blocks: readonly string[], badge: Badge | null): Rank {
  if (escalated) {
    return "escalated";
  }
  if (r.kind === "look") {
    return "look";
  }
  if (isT3Request(r)) {
    return "t3";
  }
  if (badge !== null) {
    return "stops";
  }
  return blocks.length > 1 ? "several" : blocks.length === 1 ? "one" : "none";
}

/** What a programme's request is about, read at each read: a plan row resolves to its braid once the row has one. */
function aboutOf(r: Request, programme: Programme | undefined, cards: ReadonlyMap<string, BraidCard>): About | null {
  if (r.about === undefined || programmeOf(r.id) === null) {
    return null;
  }
  const row = /^P\d+$/.test(r.about) ? r.about : null;
  const id = row === null ? r.about : (programme?.rows.find((x) => x.row === row)?.braid ?? null);
  return { id, row, title: id === null ? (programme?.rows.find((x) => x.row === row)?.title ?? row ?? "") : titleOf(cards, id) };
}

/** The open requests that are the user's now, ranked. `cards` are the board's braid cards, `programmes` its programmes. */
export function questionsOf(cards: readonly BraidCard[], programmes: readonly Programme[], t3: T3, sig: Signals, gh: Github): Question[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const tags = programmeOfBraid(programmes);
  const bySlug = new Map(programmes.map((p) => [p.slug, p]));
  const open = [...openItemRequests(sig), ...(sig.programmes ?? [])].filter((r) => !isWait(r));
  const out = open.flatMap((r): Question[] => {
    const slug = programmeOf(r.id);
    // A programme's request and the PM's own are the user's; a coordinator's goes where the cards send it.
    const routed = slug !== null || askerOf(r) === "pm" ? { to: "user" as const } : routeOf(r, sig.now, t3, sig.pauses?.has(r.id.slice(0, 4)) === true);
    if (routed.to === "pm") {
      return [];
    }
    const via = "via" in routed ? routed.via : null;
    const escalated = via === "timeout" || via === "gone" ? viaNote(via, r, sig.now).trim().replace(/^\(the/, "The").replace(/\)$/, "") : null;
    // Back from a snooze, it reached the user again when the snooze ended: newest first puts it at the top of its group (decision 12).
    const back = backNow(r, sig);
    const reached = "via" in routed ? routed.since : r.at;
    const since = back !== null && back > reached ? back : reached;
    const about = aboutOf(r, slug === null ? undefined : bySlug.get(slug), byId);
    // The braid it belongs to, or the one a programme's request is about; null for a programme's own (or a row with no braid yet).
    const braid = slug === null ? r.id.slice(0, 4) : (about?.id?.slice(0, 4) ?? null);
    const card = braid === null ? undefined : byId.get(braid);
    const programme = slug !== null ? bySlug.get(slug) : braid === null ? undefined : bySlug.get(tags.get(braid) ?? "");
    const blocks = slug === null ? (sig.unblocks?.(r) ?? []) : about?.id != null ? (sig.unblocks?.({ ...r, id: about.id }) ?? []) : [];
    const inactive = inactiveOf(r, braid, card, programme, sig);
    const badge = badgeOf(r, slug === null ? r.id : (about?.id ?? null), card, programme, blocks, t3, inactive !== null);
    const title = slug === null ? titleOf(byId, r.id) : (programmes.find((p) => p.slug === slug)?.title ?? slug);
    const review = r.kind === "review" && r.pr !== undefined ? r.pr : null;
    const pause = slug === null ? sig.pauses?.get(r.id.slice(0, 4)) : undefined;
    const mark = pause === undefined ? null : heldMark(pause, r.forwarded !== undefined);
    return [{
      code: r.code,
      handle: handleOf(r),
      id: r.id,
      programme: slug,
      // A programme's request about a braid is that braid's for the braid filter and the chip, and stays under its programme.
      owner: { programme: slug ?? tags.get(r.id.slice(0, 4)) ?? null, braid: slug === null ? r.id.slice(0, 4) : braid, title: slug === null ? (cardOf(byId, r.id)?.title ?? title) : braid === null ? title : (card?.title ?? title) },
      kind: r.kind,
      act: actOf(r.kind),
      text: questionText(r, title),
      who: whoOf(r, byId, tags, via === "forwarded"),
      asker: slug !== null || askerOf(r) === "pm" || via === "forwarded" ? "pm" : "coordinator",
      about,
      inactive,
      snoozed: snoozedNow(r, sig),
      back,
      badge,
      blocks,
      rank: rankOf(r, escalated !== null, blocks, badge),
      escalated,
      held: pause === undefined || mark === null ? null : { as: mark.as, note: heldNote(pause, mark, sig.now) },
      note: via === "forwarded" ? (r.note ?? null) : null,
      since,
      age: age(since, sig.now),
      context: r.context ?? null,
      options: r.options ?? [],
      link: linkOfThread(t3, r.thread),
      t3: isT3Request(r),
      pr: review === null ? null : { number: review, url: [...gh.prs.values()].find((p) => p.number === review)?.url ?? null },
      merge: review === null || askerOf(r) === "pm" ? null : mergeOf(r.id, gh, sig, t3, r),
    }];
  });
  return rankQuestions(out);
}

const toldOf = (r: Request): string | null => {
  const last = endings(heard(r)).at(-1);
  return r.thread === null || last === undefined ? null : toldAt(last, "asker");
};

/** The requests the user or the PM answered, and the ones the user acknowledged or dismissed, braids' and programmes', newest first; waits ask neither and are left out. */
export function decidedOf(cards: readonly BraidCard[], programmes: readonly Programme[], sig: Signals): Decided[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const tags = programmeOfBraid(programmes);
  return (sig.closed ?? [])
    .flatMap((r): Decided[] => {
      const outcome = outcomeOf(r);
      const end = r.state === "answered" || outcome === "dismissed" ? closing(r) : null;
      if (end === null || (end.by !== "user" && end.by !== "pm") || isWait(r)) {
        return [];
      }
      const slug = programmeOf(r.id);
      return [{
        code: r.code,
        handle: handleOf(r),
        id: r.id,
        programme: slug,
        text: questionText(r, slug ?? titleOf(byId, r.id)),
        who: whoOf(r, byId, tags, false),
        answer: outcome === null ? (end.text ?? "") : "",
        by: end.by,
        outcome,
        reason: end.reason ?? null,
        at: end.at,
        undelivered: undelivered(r),
        retry: retryable(r),
        options: r.options ?? [],
        changeable: !isT3Request(r),
        changed: beforeOf(r),
        told: toldOf(r),
        mergeWaits: slug === null && r.thread !== null && beforeOf(r) !== null && outcome === null && toldOf(r) === null,
      }];
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, CLOSED_KEPT);
}
