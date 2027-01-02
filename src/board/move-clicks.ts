// The moves, Hold and Go as clicks of the outgoing list (0204/C, docs/board.md "Outgoing clicks"): what each is checked for before it is
// saved, with which clicks it goes in order, whom it still has to tell, and what the board shows until the record has it. The action itself
// is today's (src/board/lane-moves.ts, holding.ts), run by the list's runner in its own thread; its commits name the click and their step.
import { clickAnywhere, fetchBranchAsync, type BranchSpec, type FetchResult } from "../braids/gitbranch.js";
import { HOLD_ALL, loadPublicHolds, primeHolds, UNREADABLE_RUN } from "../braids/holdrecord.js";
import { checkHoldText, factsIn, holdsOf, NO_FACTS, NO_TIME, programmeHold, release, type HoldFacts } from "../braids/holds.js";
import type { LifeEvent } from "../braids/lifecycle.js";
import { knownPauses, owedGoes, type Pause } from "../braids/pauses.js";
import { isEntry, type QueueEntry } from "../braids/plan.js";
import { insertAt, planBranch } from "../braids/planqueue.js";
import { REQUESTS } from "../braids/requests.js";
import { reviewsReadable } from "../braids/reviews.js";
import { planRuns } from "../braids/sprinters.js";
import { finished } from "../braids/brief.js";
import { NotNow, UsageError } from "../commands/usage-error.js";
import type { Good } from "./feed.js";
import { targetOf, WORDS_MAX } from "./holding.js";
import { idOf } from "./lane-moves.js";
import type { BoardData, BraidCard } from "./model.js";
import { braidOf, cardOf, moveLabel, MOVES, VERB, type MoveName } from "./move-words.js";
import { laterHolds, LINE, LINE_ALL, noRemote, pressedAt, type Click, type ClickKind, type KnownHold, type Over, type Shown } from "./outgoing.js";
import { holderOf } from "./pause.js";
import { readPlans, type PlanRead } from "./plans.js";
import { sendOwed } from "./released.js";
import type { ReadSignals } from "./signals.js";
import type { T3Runner } from "./t3.js";

type Body = Click["body"];
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const slugOf = (b: Body): string | null => (typeof b["programme"] === "string" ? b["programme"] : null);
const orderOf = (b: Body): readonly string[] => (Array.isArray(b["order"]) ? (b["order"] as string[]) : []);

/** The programme whose line a click is about, from the board as shown: "" for a braid in none; undefined when that isn't known. */
function lineOf(b: Body, board: BoardData | undefined): string | undefined {
  const id = braidOf(b)?.slice(0, 4) ?? orderOf(b)[0];
  if (board === undefined || id === undefined) {
    return undefined;
  }
  const card = board.braids.find((c) => c.id === id);
  const row = (board.queueRows ?? []).find((r) => r.row === id || r.braid === id);
  return card === undefined && row === undefined ? undefined : (card?.programme ?? card?.queue?.programme ?? row?.programme ?? "");
}

/** The body as it is saved: its shape checked, only what the action takes, and the line it is about (`line`). */
function shaped(root: string, name: MoveName, raw: unknown): Record<string, unknown> {
  const b = isObj(raw) ? raw : {};
  if (name === "hold") {
    const target = targetOf(b, "hold");
    const [words, waitsFor] = [b["words"], b["waitsFor"]].map((v) => (typeof v === "string" ? v.trim() : "")) as [string, string];
    if (words === "") {
      throw new UsageError("Hold: give a reason");
    }
    if (words.length > WORDS_MAX || waitsFor.length > WORDS_MAX) {
      throw new UsageError(`Hold: the reason and "waits for" are at most ${WORDS_MAX} characters`);
    }
    checkHoldText(root, { words, waitsFor: waitsFor === "" ? null : waitsFor, who: "user" });
    return { ...target, words, ...(waitsFor === "" ? {} : { waitsFor }) };
  }
  if (name === "go") {
    const target = targetOf(b, "go");
    if (b["first"] !== undefined && (typeof b["first"] !== "string" || !/^\d{4}$/.test(b["first"]))) {
      throw new UsageError("Go: first is a braid number like 0310");
    }
    return { ...target, ...("braid" in target && b["only"] === true ? { only: true } : {}), ...("programme" in target && b["first"] !== undefined ? { first: b["first"] } : {}) };
  }
  if (name === "order") {
    const order = b["order"];
    if (!Array.isArray(order) || order.length === 0 || !order.every((n) => typeof n === "string" && /^(\d{4}|P\d+)$/.test(n))) {
      throw new UsageError("Order needs { order }: the braid numbers (or row ids) of the line, first in line first");
    }
    return { order, ...(typeof b["moved"] === "string" && order.includes(b["moved"]) ? { moved: b["moved"] } : {}) };
  }
  const at = b["at"];
  if (name === "queue" && at !== undefined && (typeof at !== "number" || !Number.isInteger(at) || at < 1)) {
    throw new UsageError("Queue: at is a place in the line, 1 for first");
  }
  return { id: idOf(b, VERB[name], name === "unqueue"), ...(name === "queue" && at !== undefined ? { at } : {}), ...((name === "queue" || name === "backlog") && b["release"] === true ? { release: true } : {}) };
}

type Made = Pick<Click, "action" | "body" | "passed">;

/**
 * A Hold passes the clicks before it that can't go out (`Several.passes`). The end is what the clicks give one after the other: over one that
 * would have ended the hold it is of, it is a new hold (`Over`); one that touches a braid it holds goes out later and leaves the Hold on
 * (`later`). It stays behind an earlier Hold of the same thing, and behind the Undo drop of its braid: a dropped one can't be held.
 */
export function passes(hold: Made, earlier: Made): Over | "wait" | "later" | null {
  const { action, body: b } = earlier;
  const [id, slug, of] = [braidOf(hold.body), slugOf(hold.body), braidOf(b)];
  const go = action === "go";
  const lifts = (action === "queue" || action === "backlog") && b["release"] === true;
  if (action === "hold") {
    return cardOf(b) === cardOf(hold.body) ? "wait" : null;
  }
  if (id !== null) {
    if (of === id) {
      return action === "undrop" ? "wait" : go ? (b["only"] === true ? { only: [...laterHolds(earlier)] } : {}) : lifts ? {} : null;
    }
    // A Release of its programme, or Go all, puts it in the line as if it were free: only this Hold is on it.
    const over = slugOf(b);
    return go && (b["all"] === true || (over !== null && (b["first"] === id || [over, undefined].includes(hold.body["line"] as string | undefined)))) ? "later" : null;
  }
  if (slug !== null) {
    if (action === "queue" && b["at"] !== undefined && b["line"] === slug) {
      return "later"; // this Hold puts the braids that work before its place
    }
    return go && slugOf(b) === slug ? (typeof b["first"] === "string" ? { first: b["first"] } : {}) : go && of !== null && (b["line"] === slug || b["line"] === undefined) ? "later" : null;
  }
  return go && b["all"] === true ? {} : (go && of !== null) || lifts ? "later" : null;
}

/** Whether a click ends the hold that `hold` makes, were it made after it. Not known, so no, for an "Only" whose programme isn't. */
const ends = (x: Made, hold: Made): boolean => {
  const how = passes(hold, x);
  return typeof how === "object" ? how !== null : how === "later" && x.body["only"] === true && (slugOf(hold.body) === null || x.body["line"] !== undefined);
};

/** What the holds are read from: the board's last read, or this computer's files and branches now. */
interface HoldsFrom {
  readonly pauses: readonly Pause[];
  readonly plans: readonly PlanRead[];
  readonly facts: HoldFacts;
}

/** The holds on the record that a click would end, each with its card and its time there. One that says no time reads as made now: only a click that waited in a browser counts it. */
function wouldEnd(name: MoveName, b: Body, { pauses, plans, facts }: HoldsFrom): readonly { readonly card: string; readonly at: string }[] {
  const [id, only] = [braidOf(b), b["only"] === true];
  const slug = slugOf(b) ?? (only && typeof b["line"] === "string" && b["line"] !== "" ? b["line"] : null);
  const all = b["all"] === true || only ? facts.all?.hold.at : undefined;
  const by = slug === null ? null : programmeHold(slug, pauses, plans, facts);
  const plan = by === null || (by.run === NO_TIME && b["clicked"] === undefined) ? undefined : by.since;
  const own = id !== null && (name === "go" || b["release"] === true) ? pauses.find((p) => p.reason === "hold" && itsOwn(id)(p))?.at : undefined;
  return [{ card: "all", at: all }, { card: `pm/${slug ?? ""}`, at: plan }, { card: id ?? "", at: own }].flatMap(({ card, at }) => (at === undefined ? [] : [{ card, at }]));
}

/**
 * Why a click comes too late: a hold it would end was made after the user pressed it. Every hold on the record counts by its time there, but
 * one that a click this board knows made (`holds`) by that click's press: it may have waited too, and an earlier press loses to a later one
 * whichever came first.
 */
function overtaken(name: MoveName, b: Body, on: HoldsFrom, holds: readonly KnownHold[], pressed: number, passed: ReadonlySet<string> = new Set()): string | null {
  return lateHold(name, b, on, holds, pressed, passed) === undefined ? null : heldAgain(b);
}
/** The card of the first such hold. */
function lateHold(name: MoveName, b: Body, on: HoldsFrom, holds: readonly KnownHold[], pressed: number, passed: ReadonlySet<string> = new Set()): string | undefined {
  return wouldEnd(name, b, on).find(({ card, at }) => !passed.has(card) && Date.parse(holds.find((h) => h.card === card && Date.parse(h.made) === Date.parse(at))?.pressed ?? at) > pressed)?.card;
}
const heldAgain = (b: Body): string => `${b["all"] === true ? "everything" : (slugOf(b) ?? braidOf(b) ?? "it")} was held again after this click`;
/** The holds as a read of the board has them. */
const readOf = ({ sig }: Good): HoldsFrom => ({ pauses: [...(sig.pauses?.values() ?? [])], plans: sig.plans ?? [], facts: sig.holdFacts ?? NO_FACTS });

/** `overtaken` when it arrives, for one that waited in a browser: by the board's last read, if there is one, and by the Holds on the list or out, which that may not have yet. */
function comesLate(name: MoveName, b: Body, { good, going, out }: Shown): string | null {
  if (name === "hold" || typeof b["clicked"] !== "string") {
    return null;
  }
  const pressed = Date.parse(b["clicked"]);
  const clicks = [...out, ...going].filter((c) => c.action === "hold");
  if (clicks.some((c) => ends({ action: name, body: b }, c) && Date.parse(pressedAt(c)) > pressed)) {
    return heldAgain(b);
  }
  const holds = clicks.flatMap((c) => (c.made === undefined ? [] : [{ card: cardOf(c.body), made: c.made, pressed: pressedAt(c) }]));
  return good === undefined ? null : overtaken(name, b, readOf(good.read ?? good), holds, pressed);
}

/**
 * `overtaken` when any of them goes out, on the branches as just fetched: it may have come before the board's first read, or the PM or a
 * terminal held while it waited here. What a later Hold that passed it holds doesn't count, whoever held that anew since: its action leaves
 * that on, and does the rest. One whose release is made already is only finished.
 */
async function goesLate(root: string, name: MoveName, c: Click, good: Good): Promise<void> {
  if (name !== "go" && c.body["release"] !== true) {
    return;
  }
  await primeHolds(root);
  const { pauses } = knownPauses(root);
  if (pauses === null) {
    return; // its action says so
  }
  const body = { ...c.body, line: lineOf(c.body, good.board) };
  const id = braidOf(body);
  const on: HoldsFrom = { pauses, plans: await readPlans(root), facts: factsIn(root, id === null ? [] : [id]) };
  const late = overtaken(name, body, on, c.holds ?? [], Date.parse(pressedAt(c)), laterHolds(c));
  if (late !== null && (await clickAnywhere(root, `${c.id} release`)).commit === null) {
    throw new UsageError(`${VERB[name]}: ${late}${(await clickAnywhere(root, c.id)).commit === null ? "; nothing changed" : ""}`);
  }
}

/** Why a hold stops a Merge: made after the press, or it can't be told when: it says no time, or its record can't be read. */
export interface HeldAfter {
  readonly card: string;
  readonly why: "after" | "untimed" | "unreadable";
}

/**
 * For a Merge (0204/G): the hold that holds the braid now and was made after the user pressed, by the comparison of an old Go; null when
 * there is none. A Merge never goes out unchecked: the record and the plans are fetched first, and what can't be fetched or read is tried
 * again (`NotNow`); only a repository with no `origin` is read as this computer has it. A hold whose time can't be known stops it too.
 */
export async function heldAfter(root: string, number: string, holds: readonly KnownHold[], pressed: string): Promise<HeldAfter | null> {
  const unread = (what: string): never => {
    throw new NotNow(`Merge: ${what}`);
  };
  const listed = (): Promise<PlanRead[]> => readPlans(root, true).catch(() => unread("the plans can't be read"));
  for (const spec of [REQUESTS, ...(await listed()).filter((p) => planRuns(p.plan)).map((p) => planBranch(p.slug))]) {
    const f = await fetchBranchAsync(root, spec);
    if (f.state === "offline" && !noRemote(f.why)) {
      unread(f.why);
    }
  }
  await primeHolds(root);
  const { pauses } = knownPauses(root);
  if (pauses === null) {
    return unread("the holds can't be read");
  }
  // Without them a programme's sprinter braid would read as none of its own.
  if (!reviewsReadable(root)) {
    unread("the launch records (.braid/reviews.json) can't be read");
  }
  // A damaged hold file stands in with a time long past: which came first can't be told.
  const { all, runs } = loadPublicHolds(root);
  if (all?.run === UNREADABLE_RUN || runs.get(number) === UNREADABLE_RUN) {
    return { card: all?.run === UNREADABLE_RUN ? "all" : number, why: "unreadable" };
  }
  const [plans, facts] = [await listed(), factsIn(root, [number])];
  // One let run despite a switch isn't held by it.
  if (!holdsOf(pauses, plans, new Date(), facts).has(number)) {
    return null;
  }
  const covering = new Map([...plans.map((p) => p.slug), ...pauses.flatMap((p) => p.programme ?? [])].flatMap((slug) => {
    const h = programmeHold(slug, pauses, plans, facts);
    return h?.braids.includes(number) === true ? [[slug, h] as const] : [];
  }));
  for (const line of covering.size === 0 ? [""] : covering.keys()) {
    // What a Go "Only" of it would end: Hold all, its programme's hold and its own.
    const late = lateHold("go", { id: number, only: true, line, clicked: pressed }, { pauses, plans, facts }, holds, Date.parse(pressed));
    if (late !== undefined) {
      return { card: late, why: late === `pm/${line}` && covering.get(line)?.run === NO_TIME ? "untimed" : "after" };
    }
  }
  return null;
}

/** What the board already knows against a click, in the words of its action. */
function refuse(name: MoveName, b: Body, shown: Shown): void {
  const { good, going } = shown;
  const late = comesLate(name, b, shown);
  if (late !== null) {
    throw new UsageError(`${VERB[name]}: ${late}; nothing changed`);
  }
  if (good === undefined) {
    return;
  }
  const id = braidOf(b);
  const slug = slugOf(b);
  const plan = slug === null ? undefined : good.board.programmes.find((p) => p.slug === slug);
  // A Hold that is still on its way holds nothing on the board yet: a Go after it is for it, and a second Hold is one too many. The latest
  // of them counts, and a Hold after a Go that can't go out is for the braid as it is, still held.
  const latest = going.filter((c) => (c.action === "hold" || c.action === "go") && braidOf(c.body) === id && slugOf(c.body) === slug && c.body["all"] === b["all"]).at(-1)?.action;
  const holding = latest === "hold";
  const lifting = name === "hold" && going.some((c) => {
    const how = passes({ action: name, body: b }, c);
    return typeof how === "object" && how !== null;
  });
  const no = (why: string): never => {
    throw new UsageError(`${VERB[name]}: ${why}; nothing changed`);
  };
  if (slug !== null && plan === undefined) {
    no(`no programme ${slug} on the board`);
  }
  if (name === "hold" && holding) {
    no("its hold is already going out");
  }
  if (name === "hold" && plan?.held != null && !lifting) {
    no(`programme ${slug ?? ""} is already held; Go releases it`);
  }
  if (name === "go" && slug !== null && plan?.held == null && !holding) {
    no(`programme ${slug} is not held`);
  }
  if (id === null || id.includes("/") || id.startsWith("P")) {
    return;
  }
  const card = good.board.braids.find((c) => c.id === id);
  if (card === undefined) {
    return no(`no braid ${id} on the board`);
  }
  const own = card.pause?.hold !== undefined && card.pause.record.via === undefined ? card.pause.record : null;
  const inLine = card.queue !== null && card.queue.outside !== true ? card.queue : null;
  if (name === "hold") {
    if (own !== null && !lifting) {
      no(`${id} is already held by ${holderOf(own)}; Go releases it`);
    }
  } else if (name === "go") {
    if (card.pause?.hold === undefined && card.heldWith === undefined && !holding) {
      no(`${id} is not held`);
    }
  } else if (name === "queue" || name === "requeue") {
    if (card.programme === null) {
      no(`no programme runs ${id}: a braid outside a programme has no queue`);
    }
    if (inLine !== null && b["release"] !== true) {
      no(`${id} is already in the line of pm/${inLine.programme}, at place ${inLine.place}`);
    }
  } else if (name === "unqueue" && card.queue === null) {
    no(`${id} is in no line`);
  } else if (name === "backlog" && card.status === "Backlog" && own === null) {
    no(`${id} can't move to Backlog: it is already in the backlog`);
  } else if (name === "undrop" && card.dropped === null) {
    no(`${id} is ${card.status}, not Dropped: there is no drop to undo`);
  }
  if ((name === "queue" || name === "backlog") && b["release"] === true && own?.heldAll !== undefined) {
    no(`Hold all also holds ${id}; Go all first`);
  }
  if (name === "backlog" && b["release"] === true && own?.limit !== undefined) {
    no(`${id} is also paused for a usage limit; resume it first (braid resume ${id} --limit)`);
  }
}

/** What the list calls it, with the place a Queue comes to in the line as it stands after the clicks before it. */
function labelOf(name: MoveName, b: Body, good: Good | undefined): string {
  if (name !== "queue" || typeof b["at"] === "number") {
    return moveLabel(name, b);
  }
  const id = braidOf(b) ?? "";
  const line = good?.sig.plans?.find((p) => p.plan !== null && planRuns(p.plan) && p.plan.rows.some((r) => r.braid === id))?.plan?.queue;
  return moveLabel(name, b, line === undefined ? null : line.findIndex((e) => isEntry(e, id)) + 1 || line.length + 1);
}

/* ---- what the board shows until the record has it ---- */

/** The signals with the line of the running programme that `of` picks changed; null when there is none, or nothing changes. */
function withLine(sig: ReadSignals, of: (p: PlanRead) => boolean, change: (queue: readonly QueueEntry[]) => readonly QueueEntry[]): ReadSignals | null {
  let changed = false;
  const plans = (sig.plans ?? []).map((p): PlanRead => {
    if (p.plan === null || !planRuns(p.plan) || !of(p)) {
      return p;
    }
    const queue = change(p.plan.queue);
    changed ||= queue.length !== p.plan.queue.length || queue.some((e, i) => e !== p.plan?.queue[i]);
    return { ...p, plan: { ...p.plan, queue } };
  });
  return changed ? { ...sig, plans } : null;
}

const has = (id: string) => (e: QueueEntry): boolean => isEntry(e, id);
const inRows = (id: string) => (p: PlanRead): boolean => p.plan?.rows.some((r) => r.braid === id) === true;
const without = (sig: ReadSignals, id: string): ReadSignals => withLine(sig, () => true, (q) => (q.some(has(id)) ? q.filter((e) => !has(id)(e)) : q)) ?? sig;

/** The named items of the line in the order given, in the places they have now; what left the line meanwhile is passed over. */
export function reordered(queue: readonly QueueEntry[], order: readonly string[]): readonly QueueEntry[] {
  const named = order.flatMap((id) => queue.find(has(id)) ?? []);
  let k = 0;
  return queue.map((e) => (named.includes(e) ? (named[k++] ?? e) : e));
}

/** The signals without the holds of `which`, as a release leaves them: a hold made after the click stays. */
function freed(sig: ReadSignals, at: string, which: (p: Pause) => boolean): ReadSignals {
  const list = [...(sig.pauses ?? new Map<string, Pause>()).values()];
  const gone = list.filter((p) => p.reason === "hold" && p.at <= at && which(p));
  return gone.length === 0 ? sig : { ...sig, pauses: new Map(release(list, gone).map((p) => [p.braid, p])) };
}
const itsOwn = (id: string) => (p: Pause): boolean => p.braid === id && p.programme === undefined && p.all === undefined;

const moved = (sig: ReadSignals, id: string, at: string): ReadSignals => {
  const event: LifeEvent = { kind: "backlog", at, thread: null };
  const life = new Map(sig.lifecycle ?? []);
  life.set(id, { id, events: [...(life.get(id)?.events ?? []), event] });
  return { ...sig, lifecycle: life };
};
const started = (sig: ReadSignals, id: string): boolean => [...(sig.lifecycle ?? new Map<string, { events: readonly LifeEvent[] }>())].some(([k, l]) => (k === id || k.startsWith(`${id}/`)) && l.events.some((e) => e.kind === "started"));

/** A braid let run while its programme's hold and Hold all stay on. */
function despite(sig: ReadSignals, id: string, at: string, but: ReadonlySet<string>): ReadSignals {
  const facts = sig.holdFacts;
  if (facts === undefined) {
    return sig;
  }
  const by = [...(sig.plans ?? []).filter((p) => inRows(id)(p) && !but.has(`pm/${p.slug}`)).map((p) => p.slug), ...(facts.all === null || but.has("all") ? [] : [HOLD_ALL])];
  const mine = new Map([...(facts.despite.get(id) ?? []), ...by.map((s) => [s, Date.parse(at)] as const)]);
  return { ...sig, holdFacts: { ...facts, despite: new Map([...facts.despite, [id, mine]]) } };
}

function shownWith(name: MoveName, sig: ReadSignals, c: Click): ReadSignals | null {
  // A later Hold of the same thing passed it: it moves, and frees nothing.
  const stays = laterHolds(c).has(cardOf(c.body));
  if (stays && name === "go") {
    return c.body["only"] === true ? without(sig, braidOf(c.body) ?? "") : null;
  }
  const b: Body = stays ? { ...c.body, release: false } : c.body;
  const id = braidOf(b) ?? "";
  const joins = (s: ReadSignals, at: number | undefined, again: boolean): ReadSignals | null =>
    withLine(s, inRows(id), (q) => (q.some(has(id)) && !again ? q : insertAt(q, q.find(has(id)) ?? { braid: id, since: c.at }, at)));
  switch (name) {
    case "queue": {
      const at = typeof b["at"] === "number" ? b["at"] : undefined;
      const free = b["release"] === true ? freed(sig, c.at, itsOwn(id)) : sig;
      const next = joins(free, at, c.body["release"] === true && at !== undefined);
      return next ?? (free === sig ? null : free);
    }
    case "requeue":
      return joins(sig, undefined, false);
    case "unqueue":
      return withLine(sig, () => true, (q) => (q.some(has(id)) ? q.filter((e) => !has(id)(e)) : q));
    case "order":
      return withLine(sig, (p) => p.plan?.queue.some((e) => orderOf(b).some((x) => isEntry(e, x))) === true, (q) => reordered(q, orderOf(b)));
    case "backlog":
      return moved(b["release"] === true ? freed(without(sig, id), c.at, itsOwn(id)) : stays ? without(sig, id) : sig, id, c.at);
    case "undrop":
      return moved(sig, id, c.at);
    case "hold":
      return null; // a card isn't shown held before the record says so
    case "go": {
      if (b["all"] === true) {
        const facts = sig.holdFacts;
        const off = facts === undefined || facts.all === null || facts.all.hold.at > c.at ? sig : { ...sig, holdFacts: { ...facts, all: null } };
        const pauses = [...(off.pauses ?? new Map<string, Pause>()).values()].flatMap((p) => {
          const { heldAll, ...rest } = p;
          return heldAll === undefined ? [p] : [rest as Pause];
        });
        return freed({ ...off, pauses: new Map(pauses.map((p) => [p.braid, p])) }, c.at, (p) => p.all !== undefined);
      }
      const slug = slugOf(b);
      if (slug !== null) {
        const plans = (sig.plans ?? []).map((p): PlanRead => {
          if (p.slug !== slug || p.plan === null || (p.plan.hold !== null && p.plan.hold.since > c.at)) {
            return p;
          }
          const { beside: _beside, ...read } = p;
          const first = typeof b["first"] === "string" ? b["first"] : null;
          const queue = first === null ? p.plan.queue : insertAt(p.plan.queue, p.plan.queue.find(has(first)) ?? { braid: first, since: c.at }, 1);
          return { ...read, plan: { ...p.plan, hold: null, state: p.plan.state === "held" ? "running" : p.plan.state, queue } };
        });
        return freed({ ...sig, plans }, c.at, (p) => p.programme === slug);
      }
      if (b["only"] === true) {
        return despite(freed(without(sig, id), c.at, itsOwn(id)), id, c.at, laterHolds(c));
      }
      const free = freed(sig, c.at, itsOwn(id));
      // As a Go puts it back: a started braid at the front, one that has a place keeps it.
      return free === sig ? null : started(sig, id) ? (joins(free, 1, false) ?? free) : free;
    }
  }
}

/* ---- who still has to be told ---- */

const openOf = (good: Good): string[] => good.board.braids.filter((c) => c.lane !== "Done" && !finished(c.status)).map((c: BraidCard) => c.id);

/** The holds in force now, as this computer has them; null while they can't be read. */
async function holdsNow(root: string, good: Good): Promise<ReadonlyMap<string, Pause> | null> {
  await primeHolds(root);
  const { pauses } = knownPauses(root);
  return pauses === null ? null : holdsOf(pauses, await readPlans(root), new Date(), factsIn(root, openOf(good)));
}

const agents = (n: number): string => `agent${n === 1 ? "" : "s"}`;

/** Why the agents of a Hold aren't all told: the acting board's step sends the texts, and tries the failed ones again at each refresh. */
async function untold(root: string, b: Body, good: Good): Promise<string | null | "queued"> {
  const holds = await holdsNow(root, good);
  if (holds === null) {
    return "not told yet: the hold file can't be read";
  }
  const id = braidOf(b);
  const slug = slugOf(b);
  const open = new Set(openOf(good));
  const mine = [...holds.values()].filter((p) => open.has(p.braid) && p.fromPlan !== true && (id !== null ? p.braid === id && p.via === undefined : slug !== null ? p.via === "programme" && p.programme === slug : p.via === "all" || p.heldAll !== undefined));
  if (mine.some((p) => p.replies === undefined || p.replies.sending === true)) {
    return good.t3.status.state === "ok" ? "queued" : "not told yet: T3 can't be read";
  }
  const all = new Set(mine.flatMap((p) => (p.targets ?? []).map((t) => t.thread)));
  const failed = new Set(mine.flatMap((p) => p.replies?.failed ?? []));
  return failed.size === 0 ? null : `not told yet: T3 didn't take the text for ${failed.size} of ${all.size} ${agents(all.size)}`;
}

/** Sends what a release still owes: after a killed try, the texts it never sent. One T3 refuses is named by an FYI, as in a release that ran through. */
async function tellGo(root: string, b: Body, good: Good, t3: T3Runner): Promise<string | null | "queued"> {
  const id = braidOf(b);
  const due = async (): Promise<boolean> => {
    const owed = owedGoes(root).filter((o) => id === null || o.braid === id);
    const holds = owed.length === 0 ? null : await holdsNow(root, good);
    return owed.some((o) => holds?.has(o.braid) === false);
  };
  if (!(await due())) {
    return null;
  }
  if (good.t3.status.state !== "ok") {
    return "not told yet: T3 can't be read";
  }
  await sendOwed({ t3 }, root, id === null ? null : [id], () => ({ braids: good.braids, prs: good.github.prs, lifecycle: good.sig.lifecycle }));
  return (await due()) ? "queued" : null;
}

export interface MoveRuns {
  /** Today's action of this name, in its thread, with the click's id for its commits. */
  readonly act: (name: MoveName) => (body: unknown, board: () => Promise<BoardData | null>, known: undefined, click: string) => Promise<unknown>;
  readonly t3: T3Runner;
  /** Has the acting board send a hold's texts now; null when this board sends none (`--no-pause`): then a recorded hold is out. */
  readonly steer: () => (() => void) | null;
}

export function moveKinds(root: string, runs: MoveRuns): Readonly<Record<MoveName, ClickKind>> {
  const kind = (name: MoveName): ClickKind => {
    const plan = (c: Click): boolean => {
      const inLine = c.body["line"] !== "";
      // The later Hold of the programme made its Go's change of the line too.
      return name === "go" && slugOf(c.body) !== null && laterHolds(c).has(cardOf(c.body)) ? false : name === "hold" ? slugOf(c.body) !== null : name === "backlog" ? c.body["release"] === true && inLine : name === "undrop" ? false : name !== "go" || inLine;
    };
    const frees = name === "go" || name === "queue" || name === "backlog";
    return {
      checked: (raw, at, _known, shown) => {
        // How long the page kept it: a time of this board's clock, whatever the page's says.
        const age = isObj(raw) && typeof raw["age"] === "number" && raw["age"] > 0 ? raw["age"] : 0;
        const asked = { ...shaped(root, name, raw), ...(age === 0 ? {} : { clicked: new Date(at.getTime() - age).toISOString() }) };
        const line = lineOf(asked, shown.good?.board);
        const body = { ...asked, ...(line === undefined ? {} : { line }) };
        refuse(name, body, shown);
        return body;
      },
      label: (body, good) => labelOf(name, body, good),
      key: (body) => {
        const line = slugOf(body) ?? body["line"];
        return body["all"] === true || typeof line !== "string" ? LINE_ALL : `${LINE}${line === "" ? (braidOf(body)?.slice(0, 4) ?? "") : line}`;
      },
      name: (body) => braidOf(body) ?? slugOf(body) ?? (body["all"] === true ? "all" : orderOf(body).join(",")),
      several: {
        thing: (body) => braidOf(body) ?? slugOf(body) ?? (body["all"] === true ? "all" : `order ${String(body["line"] ?? "")}`),
        fetch: async (c, good) => {
          const slug = slugOf(c.body) ?? c.body["line"];
          const slugs = !plan(c) ? [] : typeof slug === "string" && slug !== "" ? [slug] : (good.sig.plans ?? []).filter((p) => planRuns(p.plan)).map((p) => p.slug);
          const specs: BranchSpec[] = [REQUESTS, ...slugs.map(planBranch)];
          let last: FetchResult = { state: "present" };
          for (const spec of specs) {
            const f = await fetchBranchAsync(root, spec);
            if (f.state === "offline") {
              return f;
            }
            last = f;
          }
          return last;
        },
        plan,
        heardFirst: name === "hold",
        card: cardOf,
        ...(name === "hold" ? { passes } : {}),
        ...(frees ? { about: (body: Body, good: Good, at: Date) => (body["clicked"] !== undefined ? [] : wouldEnd(name, body, readOf(good)).map((h) => ({ card: h.card, made: h.at, pressed: at.toISOString() }))) } : {}),
      },
      record: async (c, good) => {
        if (good !== undefined) {
          await goesLate(root, name, c, good);
        }
        const { line: _line, moved: _moved, clicked: _clicked, ...body } = c.body;
        const later = [...laterHolds(c)];
        const made = await runs.act(name)({ ...body, ...(later.length === 0 ? {} : { later }), ...(c.over === undefined ? {} : { over: c.over }) }, () => Promise.resolve(good?.board ?? null), undefined, c.id);
        if (name === "hold") {
          runs.steer()?.();
        }
        const [say, at] = isObj(made) ? [made["say"], made["made"]] : [];
        return { note: typeof say === "string" ? say : null, made: typeof at === "string" ? at : undefined };
      },
      tell: async (c, good) => {
        if (name === "hold" && runs.steer() !== null) {
          return good === undefined ? "queued" : untold(root, c.body, good.read ?? good);
        }
        return !frees || laterHolds(c).has(cardOf(c.body)) || (name !== "go" && c.body["release"] !== true) ? null : good === undefined ? "queued" : tellGo(root, c.body, good.read ?? good, runs.t3);
      },
      apply: (sig, c) => shownWith(name, sig, c),
      // Only the runner knows whether all of its writes are made (`Steps`).
      recorded: () => false,
    };
  };
  return Object.fromEntries(MOVES.map((name) => [name, kind(name)])) as Record<MoveName, ClickKind>;
}
