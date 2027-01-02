// Programmes on the board (docs/board.md, "Programmes"): one per `pm/<slug>` plan, derived at each read from the
// plan's front matter, the braid cards, the programme's open request, T3 and the broke clock. Pure apart from the
// clock, which the step after the derivation keeps. A programme isn't a braid: it never sits in a lane, it sits in the panel.
import { compareIds } from "../braids/letters.js";
import { age, askerOf, type Request, type Who } from "../braids/requests.js";
import { reasonOf, type Pause } from "../braids/pauses.js";
import { NO_FACTS, NO_TIME, programmeHold } from "../braids/holds.js";
import { planRuns, sprinterBraids } from "../braids/sprinters.js";
import { closedBy } from "../braids/close.js";
import { autonomyView, type AutonomyView } from "./autonomy.js";
import { shownState, type Hold, type Plan, type PlanRow, type PlanState, type ShownState } from "../braids/plan.js";
import { linkOfThread, needOfAsk, needOfForward, raiseTo, type Alarm, type BraidCard, type QueueSlot, type Lane, type Need, type WaitsView, type Raise, type Signals } from "./model.js";
import { clock, holdingOf, holdingSum, pauseView, switchHolder, usage, type Holding } from "./pause.js";
import { LONG_MS, longTurnOf, type LongTurn } from "./long.js";
import type { Fault } from "./climb.js";
import { CUT_OFF, GO_ON } from "./climb.js";
import { STATE_VERSION, alarmName, nudgedKey, reachable, toldLine } from "./alarms.js";
import { GONE, routeOf, throughPm } from "./pm.js";
import type { PlanRead } from "./plans.js";
import { heldAndAsking, kindWord, needsSomeone } from "./question-list.js";
import { openItemRequests } from "./record.js";
import type { T3 } from "./t3.js";
import { inactiveOf } from "./questions.js";
import { programmeSnooze, snoozedNow } from "./snoozed.js";

/**
 * Where a programme shows (0086/G): `needs` (it asks you, or it stalled), `working`, `held` (every open braid held or paused, or the
 * programme held), `snoozed` (the user snoozed it, 0183/C), `finished` (the user closed it, or an older plan says done), null (stopped: off the panel).
 */
export type Section = "needs" | "working" | "held" | "snoozed" | "finished";

/** Whether a programme's PM and braids are still live: on the panel and not finished (stalls, nudges, pushes and the size valve read this). */
export const livePm = (p: { readonly section: Section | null }): boolean => p.section !== null && p.section !== "finished";

export interface ProgrammeRow extends Omit<PlanRow, "state"> {
  /** The row's state as the board reads it: from the braid's lane and section, only dropped kept by hand (`shownState`). */
  readonly state: ShownState;
  /** The braid's lane on the board; null when the row has no braid or the braid isn't on the board. */
  readonly lane: Lane | null;
  /** What a Working braid waits on on purpose (the badge, 0145, 0162/D); null unless it waits. */
  readonly waitsOn: WaitsView | null;
  /** Its place in the programme's line (the plan file's `queue:`); null unless the braid is in the line. */
  readonly queue: QueueSlot | null;
}

export interface Programme {
  readonly slug: string;
  /** The ref the plan was read from. */
  readonly branch: string;
  /** The plan's title; the slug when the plan can't be read. */
  readonly title: string;
  readonly goal: string | null;
  readonly state: PlanState | null;
  readonly section: Section | null;
  /** The PM thread's id, its T3 link and its state (`running`, `idle`, `failed`, `archived`, `unknown`); null when not recorded or T3 wasn't read. */
  readonly thread: string | null;
  readonly link: string | null;
  readonly pmState: string | null;
  /** The plan's hold, or the pause of every braid not Done; null when it isn't held. `since` is null when the hold says no time. */
  readonly hold: (Omit<Hold, "since"> & { readonly since: string | null }) | null;
  /** The programme's own hold (0086/E): its tagged hold records, or a plan's own hold that still reads with none tagged (0142); null when none. Go releases it. */
  readonly held: ProgrammeHold | null;
  /** How that hold reaches the threads of its braids (0086/E); null when it isn't held. */
  readonly holding: Holding | null;
  /** True when every braid of it that isn't Done is paused (a limit or a hold). */
  readonly paused: boolean;
  /** Resume now on its card (0074/D): when every open braid is paused for a limit (none held), those braids and the card's small line; null otherwise. */
  readonly resume: ProgrammeResume | null;
  readonly next: string | null;
  readonly digest: string | null;
  readonly limit: number | null;
  readonly rows: readonly ProgrammeRow[];
  /** Its braid numbers, in row order. */
  readonly braids: readonly string[];
  readonly done: number;
  readonly total: number;
  /** Every counted row is done and nobody closed it yet: the card offers "Finished? Close it". */
  readonly closable: boolean;
  /** Who closed it and when (the close request, src/braids/close.ts); null when not closed by a record (an older plan's `state: done` is finished with no record). */
  readonly closed: { readonly by: Who; readonly at: string } | null;
  /** Its braids that are live: started, not Done, not Queued, with an agent, pending checks, a coordinator working or waiting, or the PM handling it. */
  readonly running: number;
  /** Its braids in the Queued lane (0162/D): the line the runner starts from, a sprinter's item too. */
  readonly queued: number;
  /** Its Working braids that wait on purpose (the waits badge, 0145): nothing of them runs, and they stall nothing. */
  readonly waiting: number;
  /** Its braids in the Held lane. */
  readonly onHold: number;
  /** The oldest open programme request, the PM's long turn, or the stall; null otherwise. */
  readonly need: Need | null;
  /** The PM thread's long turn (0086/J); null when it has none, or the programme is held or over. */
  readonly long: LongTurn | null;
  /** Every open request of the programme (`pm/<slug>`), newest first (0084/C). */
  readonly asks: readonly Need[];
  /** What the PM forwarded to the user from its braids (a forwarded merge handover too): the PM asking you, each opening the PM's thread. Item, lane its card would sit in, and the need. */
  readonly forwards: readonly Forward[];
  /** The other open requests of its braids that are the user's (escalated, or addressed to the user, the PM's own too), as their cards push them. */
  readonly requests: readonly Forward[];
  /** The autonomy chip's data (0173/B); absent or null when the plan can't be read or the programme is over. */
  readonly autonomy?: AutonomyView | null;
  /** The card's one status line: the hold, what the PM is doing, or next. */
  readonly status: string;
  /** What the PM is handling now, one entry per braid: `0007 plan approval (40 s)`. */
  readonly handling: readonly string[];
  /** For a stall: what the board saw (`PM thread idle · no braid running`). */
  readonly seen: string | null;
  /** `plan unreadable: line 4: …`; null when the plan parsed. */
  readonly error: string | null;
  /** The size valve's mark (src/board/valve.ts) when the PM's thread is long or its context large, or its hand-off is pending; absent otherwise. */
  readonly valve?: string | null;
  /** "Too much for one thread" (src/board/sweep-queue.ts), while the PM's open work stays high; absent otherwise. */
  readonly swamped?: string | null;
  /** Its PM's sprinter items with no plan row (0134): waiting for the user's merge, running, then done today; the panel's Sprinters section. */
  readonly sprinters: readonly SprinterItem[];
  /** The user snoozed the programme (0183/C): until when and since when (ISO); absent or null when it isn't. */
  readonly snoozed?: { readonly until: string; readonly at: string } | null;
}

/** One sprinter item of a programme, as its Sprinters section shows it (0134). */
export interface SprinterItem {
  readonly id: string;
  readonly title: string;
  /** `merge`: an open merge handover, forwarded or not, waits for the user; `done`: Done today; `held`: held or paused; `waiting`: Working with the waits badge (0145); else `running`. */
  readonly state: "merge" | "running" | "waiting" | "held" | "done";
  /** The sprinter's thread and its T3 link (null when it can't be built). */
  readonly thread: string;
  readonly link: string | null;
  /** The line under it: the sprinter's state, the forward and its PR and head, or the merge. */
  readonly detail: string;
}

/** A programme's own hold as its card and Go dialog show it. */
export interface ProgrammeHold {
  readonly who: string;
  /** When it was held (ISO); null when the hold says no time (a plan's bare `state: held`, or an unreadable plan). */
  readonly since: string | null;
  readonly words: string | null;
  readonly waitsFor: string | null;
  /** The braids it holds. */
  readonly braids: readonly string[];
}

export interface ProgrammeResume {
  readonly braids: readonly string[];
  /** `0074, 0075 · Claude_Everix Session 92% · resumes 21:05`, or the resume under way: asked, pending. */
  readonly note: string;
  /** A resume send failed and is retried at each refresh: the card's line reads amber. */
  readonly pending: boolean;
  /** The PM got the ask (ISO); null otherwise. */
  readonly askedAt: string | null;
}

export interface Forward {
  /** Not active (`inactiveOf`): it doesn't put the programme in Needs You. */
  readonly inactive?: true;
  /** The item the request is on (`0069/B`). */
  readonly id: string;
  /** The braid's (or strand's) title, for a push body. */
  readonly title: string;
  readonly need: Need;
  /** A merge handover: the head commit handed over; the group's push key holds it, so a moved head sends again. */
  readonly head?: string;
  /** The PM's note with the forward. */
  readonly note?: string;
}

const AFTER_NUDGE_PM = "Stalled after a nudge: the PM stopped and none of its braids is working now";
export const STALLED_TEXT = "Stalled: the PM stopped and none of its braids is working now";

/** Whether something of a braid works right now (an agent, its coordinator, checks pending): what keeps its programme from stalling. */
export const busy = (card: BraidCard, t3: T3): boolean => card.lane !== "Done" && (card.running || card.activity !== null || t3.coordinators?.has(card.id) === true);

/** Whether the PM is handling a request of this braid now (not one it forwarded to you). */
const handled = (card: BraidCard): boolean => card.pm !== null && card.pm.forwarded !== true && card.pm.fyi !== true;

/**
 * Whether a braid card takes one of its programme's slots, its "N running" (0077/E, 0171 decision 3): busy, or Working with a waits
 * badge (a real wait takes a slot: a time, another braid, the PM, or the line after this step), or started and not Done with a
 * coordinator that is alive though waiting (idle, neither failed nor archived), or with the PM handling it. Queued and Held never take one.
 */
function runs(card: BraidCard, t3: T3): boolean {
  // Held and paused braids don't work (0086/D): only a pause that didn't reach everyone counts, while something of the braid is
  // in fact busy. A braid in the line that needs nobody waits for its turn: no slot.
  if ((card.lane === "Held" && !heldAndAsking(card)) || (card.lane === "Queued" && !needsSomeone(card))) {
    return false;
  }
  // A braid waiting on a snoozed question takes no slot while nothing of it runs (0183, decision 19): other work can start.
  if ((card.snoozed?.length ?? 0) > 0 && !busy(card, t3)) {
    return false;
  }
  // Held by a switch (0180): only while something of it still runs; its open question takes no slot.
  if (card.heldWith !== undefined) {
    return busy(card, t3);
  }
  if (card.waitsOn != null && card.pause === null && card.lane !== "Done") {
    return true;
  }
  if (card.pause !== null && card.lane !== "Done") {
    const outcome = card.pause.record.replies?.outcome;
    return (outcome === "failed" || outcome === "partial") && busy(card, t3);
  }
  if (busy(card, t3)) {
    return true;
  }
  if (card.lane === "Done" || card.lane === "To Do") {
    return false;
  }
  const waiting = t3.idleCoordinators?.get(card.id);
  return handled(card) || (waiting !== undefined && !GONE.has(t3.states?.get(waiting.id) ?? ""));
}

const hhmm = (iso: string): string => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

/**
 * The programmes of one project. `repo` names the stall clock (`<repo>/<slug> pm`, in the project's own
 * `.braid/broke.json`). The clock is asked for every programme at every read, so one that stops holding starts again from zero.
 */
export function toProgrammes(repo: string, plans: readonly PlanRead[], cards: readonly BraidCard[], t3: T3, sig: Signals, gh: { readonly status: { readonly state: string } }, alarms: Alarm[] = []): Programme[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const requests = (slug: string): Request[] => (sig.programmes ?? []).filter((r) => r.id === `pm/${slug}`).sort((a, b) => b.at.localeCompare(a.at));
  const live = plans.filter((p) => p.plan === null || ((p.plan.state === "running" || p.plan.state === "held") && closedBy(p.slug, sig.closed ?? []) === null)).length;
  return plans.map((read) => programmeOf(repo, read, byId, requests(read.slug), t3, sig, gh.status.state === "ok", live === 1, alarms));
}

/**
 * Whether a running PM checker belongs to this programme. Its title (`🧭 <repo> pm check: …`) has no slug, so it counts
 * when it names the programme's slug or one of its braid numbers, or when this is the project's only live programme (D82: one PM per project).
 */
export function checkerOf(checks: readonly string[], slug: string, braids: readonly string[], only: boolean): boolean {
  return checks.some((text) => only || text.includes(slug) || braids.some((n) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(text)));
}

/** The requests on a braid's card and its strands that ask the user: the ones `pushesOf` pushes from the card (a forwarded one is no card need). */
function requestsOfCard(card: BraidCard): Forward[] {
  if (card.lane === "Done") {
    return [];
  }
  return [card, ...card.strands.filter((s) => s.lane !== "Done")].flatMap(({ id, title, asks }) => asks.map((need) => ({ id, title, need })));
}

/**
 * The programme card's line for a thread of its braids that waits on the user in T3 (0086/K), the oldest first: "The PM needs
 * you: a worker of 0086 waits for your approval in T3 (35m)". It opens the waiting thread. Null when none waits.
 */
export function pmNeedsYou(requests: readonly Forward[]): Need | null {
  const first = requests.filter((f) => f.need.t3 === true).sort((a, b) => (a.need.since ?? "").localeCompare(b.need.since ?? ""))[0];
  if (first === undefined) {
    return null;
  }
  const braid = first.id.slice(0, 4);
  const said = /^A (\w+) waits for (.+)$/.exec(first.need.text);
  const what = said === null ? `a thread of ${braid} waits for your answer in T3` : `a ${said[1] ?? "worker"} of ${braid} waits for ${said[2] ?? "you in T3"}`;
  return { ...first.need, text: `The PM needs you: ${what}${first.need.age === null ? "" : ` (${first.need.age})`}`, by: "pm" };
}

/** Every coordinator request forwarded to the user through the PM; a newer one still with the PM doesn't hide it. */
const forwardedOf = (sig: Signals, t3: T3, read: PlanRead): Request[] => openItemRequests(sig).filter((r) => askerOf(r) === "coordinator" && throughPm(r, routeOf(r, sig.now, t3, sig.pauses?.has(r.id.slice(0, 4)) === true), [read], sig.closed));

/** The title of an item (a braid or one of its strands) from the board's cards; the id when the card isn't there. */
const titleOf = (cards: ReadonlyMap<string, BraidCard>, id: string): string => {
  const card = cards.get(id.slice(0, 4));
  return (id.includes("/") ? card?.strands.find((s) => s.id === id)?.title : card?.title) ?? id;
};

/** The place of a row with no braid card in the line (`P73 · not planned yet`, 0171 decision 10), for the board to draw; null when not in it. */
function rowSlot(read: PlanRead, row: string): QueueSlot | null {
  const line = read.plan === null || !planRuns(read.plan) ? [] : ((read.plan.queue as Plan["queue"] | undefined) ?? []);
  const at = line.findIndex((e) => e.row === row);
  const e = line[at];
  return e === undefined ? null : { place: at + 1, of: line.length, programme: read.slug, since: e.since, row };
}

/** How each PM thread's last ended turn ended, as this process saw it: a running turn says nothing yet. */
const failedTurns = new Map<string, boolean>();

/** Whether the thread's last ended turn failed; while it runs, what the one before it did (else each new turn would read as a change). */
function turnFailed(thread: string | null, state: string | null): boolean {
  if (thread === null) {
    return false;
  }
  // While T3 can't be read the turn stays as it was, so the PM isn't told twice (0205/B).
  if (state === "running" || state === null) {
    return failedTurns.get(thread) ?? false;
  }
  const failed = state === "failed" || state === "interrupted";
  failedTurns.set(thread, failed);
  return failed;
}

function programmeOf(repo: string, read: PlanRead, cards: ReadonlyMap<string, BraidCard>, requests: readonly Request[], t3: T3, sig: Signals, ghOk: boolean, only: boolean, alarms: Alarm[]): Programme {
  const raise: Raise = raiseTo(sig, alarms);
  const stallKey = `${repo}/${read.slug} pm`;
  const plan = read.plan;
  // A snoozed request (0183/C) asks nobody until its time: out of the asks and the need, still something asked, so the PM isn't stalled.
  const snoozed = requests.filter((r) => snoozedNow(r, sig) !== null);
  const asks = requests.filter((r) => !snoozed.includes(r)).map((r) => needOfAsk(r, sig.now, t3));
  // An FYI blocks nothing: it stays listed among the asks, but never makes the programme need you (D0149.1).
  const asked = asks.find((n) => n.kind !== "look") ?? null;
  const request = requests[0];
  if (plan === null) {
    raise(stallKey, "stalled", false);
    return {
      slug: read.slug, branch: read.branch, title: read.slug, goal: null, state: null, section: asked === null ? "working" : "needs", thread: request?.thread ?? null, link: asked?.link ?? null, pmState: null,
      hold: null, held: null, holding: null, paused: false, resume: null, next: null, digest: null, limit: null, rows: [], braids: [], done: 0, total: 0, closable: false, closed: null, running: 0, queued: 0, waiting: 0, onHold: 0, need: asked, long: null, asks, forwards: [], requests: [], sprinters: [],
      status: `plan unreadable: ${read.error ?? "unknown"}`, handling: [], seen: null, error: `plan unreadable: ${read.error ?? "unknown"}`,
    };
  }
  const rows = plan.rows.map((r): ProgrammeRow => {
    const card = r.braid === null ? undefined : cards.get(r.braid);
    const lane = card?.lane ?? null;
    return { ...r, state: shownState(r, lane, card?.section ?? null, card?.dropped != null), lane, waitsOn: card?.waitsOn ?? null, queue: card?.queue ?? rowSlot(read, r.row) };
  });
  // The braids it runs: its rows', then those of its PM's sprinters with no row in any plan (0134).
  const braids = [...rows.flatMap((r) => (r.braid === null ? [] : [r.braid])), ...sprinterBraids(read)];
  const mine = braids.flatMap((n) => {
    const c = cards.get(n);
    return c === undefined ? [] : [c];
  });
  // A dropped row is no work to do: it leaves the count.
  const counted = rows.filter((r) => r.state !== "dropped");
  const done = counted.filter((r) => r.state === "done").length;
  const running = mine.filter((c) => runs(c, t3)).length;
  // One in the line that waits for the user waits for no PM (0205/D).
  const queued = mine.filter((c) => c.lane === "Queued" && !needsSomeone(c)).length;
  // The real waits (0145); the `line` badge is a braid finishing its step, so it runs.
  const waiting = mine.filter((c) => c.waitsOn != null && c.waitsOn.reason !== "line" && c.waitsOn.reason !== "hold" && c.lane !== "Held").length;
  const onHold = mine.filter((c) => c.lane === "Held").length;
  const t3ok = t3.status.state === "ok";
  const thread = plan.thread ?? request?.thread ?? null;
  const pmState = !t3ok || thread === null ? null : (t3.states?.get(thread) ?? "unknown");
  const link = linkOfThread(t3, thread);
  const pmRunning = pmState === "running";
  const open = mine.filter((c) => c.lane !== "Done");
  const paused = open.length > 0 && open.every((c) => c.pause !== null);
  // The programme's hold, one switch, through the one reader (0180); every open braid off by itself reads as a paused programme.
  const all = [...(sig.pauses?.values() ?? [])];
  const one = programmeHold(read.slug, all, sig.plans ?? [read], sig.holdFacts ?? NO_FACTS, sig.now);
  const heldSince = one === null || one.run === NO_TIME ? null : one.since;
  const hold = one !== null ? { since: heldSince, words: one.words ?? "" } : paused ? holdOfPauses(open, sig) : null;
  const held = one !== null || paused;
  const closed = closedBy(read.slug, sig.closed ?? []);
  const finished = plan.state === "done" || closed !== null;
  // Finished and stopped programmes stop stalls, nudges, forwards and asks.
  const over = finished || plan.state === "stopped";
  // The braids it holds, each with what the board did for it; one with a hold of its own, or let run, isn't among them.
  const under = over ? [] : all.filter((p) => p.via === "programme" && p.programme === read.slug);
  const checking = checkerOf(t3.pmChecks ?? [], read.slug, braids, only);
  // The stall: neither the PM nor any braid of it runs. Unknown (T3 or GitHub unread) neither starts nor stops the clock.
  // What the PM forwarded to the user from its braids: the PM asks you, whoever's braid it was.
  const forwards: Forward[] = over
    ? []
    : forwardedOf(sig, t3, read).flatMap((r) => {
        if (snoozedNow(r, sig) !== null) {
          return [];
        }
        return braids.includes(r.id.slice(0, 4)) ? [{ id: r.id, title: titleOf(cards, r.id), need: needOfForward(r, sig.now, t3, sig.unblocks?.(r) ?? [], sig), ...(r.head === undefined ? {} : { head: r.head }), ...(r.note === undefined ? {} : { note: r.note }) }] : [];
      });
  // What the user is asked by its braids (`theirs`) is no stall of the PM's either: the PM may be idle for the user's answer (kmi7).
  const theirs = over ? [] : mine.flatMap(requestsOfCard).filter((f) => f.need.kind !== "look");
  // An open wait (`braid wait`, timed or on another braid, or a PM's-go record from before 0171) is on purpose: not idle until it ends or its until time passes (0172).
  const waits = (sig.waits ?? []).filter((w) => {
    const braid = w.id.slice(0, 4);
    return w.id === `pm/${read.slug}` || (braids.includes(braid) && cards.get(braid)?.lane !== "Done");
  });
  const onWait = waits.some((w) => w.queue?.until == null || Date.parse(w.queue.until) > sig.now.getTime());
  // The programme snoozed, or a question of it or its braids snoozed (0183/C): the PM waits for the user on purpose, so it isn't stalled or nudged.
  const pmSnooze = over ? null : programmeSnooze(read.slug, sig);
  const asleep = pmSnooze !== null || snoozed.some((r) => r.kind !== "look") || openItemRequests(sig).some((r) => braids.includes(r.id.slice(0, 4)) && r.kind !== "look" && snoozedNow(r, sig) !== null);
  // Only an active request, by the panel's own rule (`inactiveOf`), puts the programme in Needs You and keeps the stall and its
  // nudge off: a Not active one stays listed, and nobody can answer it usefully now.
  const dormant = (r: Request | undefined): boolean => {
    if (r === undefined) {
      return false;
    }
    const about = r.about === undefined ? undefined : /^P\d+$/.test(r.about) ? (plan.rows.find((x) => x.row === r.about)?.braid ?? undefined) : r.about;
    const braid = r.id === `pm/${read.slug}` ? (about?.slice(0, 4) ?? null) : r.id.slice(0, 4);
    return inactiveOf(r, braid, braid === null ? undefined : cards.get(braid), { slug: read.slug, held: over ? null : one }, sig) !== null;
  };
  const open_ = openItemRequests(sig);
  const byCode = (code: string | undefined): Request | undefined => open_.find((r) => r.code === code);
  const askedNow = asks.find((n) => n.kind !== "look" && !dormant(requests.find((r) => r.code === n.code))) ?? null;
  const forwarded = forwards.map((f) => (dormant(byCode(f.need.code)) ? { ...f, inactive: true as const } : f));
  const theirsNow = theirs.map((f) => (dormant(byCode(f.need.code)) ? { ...f, inactive: true as const } : f));
  // An unread T3 or GitHub, or a thread of an open braid T3 wasn't asked about yet, neither starts nor stops the clock, and tells nothing of what changed.
  const failed = turnFailed(thread, pmState);
  const elsewhere = mine.some((c) => busy(c, t3)) || checking;
  // A nudged PM whose last turn failed and runs again: not yet going on, so the stall and its nudge stay as they are (zbia).
  const retrying = pmRunning && failed && sig.nudged?.(stallKey) === true && !elsewhere;
  const holds = !(t3ok && ghOk) || open.some((c) => t3.unasked?.has(c.id) === true) ? null : over || held || onWait || asleep || askedNow !== null || forwarded.some((f) => f.need.kind !== "look" && f.inactive !== true) || theirsNow.some((f) => f.inactive !== true) ? false : retrying ? null : !(pmRunning || elsewhere);
  // The PM thread, known and idle, is told once before the stall shows; without one the stall shows after ten minutes as before.
  const pmThread = thread !== null && pmState !== null && pmState !== "unknown" ? reachable(thread, t3, sig) : null;
  const fault: Fault | undefined = !t3ok ? undefined : {
    name: alarmName(`pm-${read.slug}`, "stall"), key: `${stallKey} stalled`, who: `the PM of ${read.slug}`, title: "Stalled", stall: true, selfPm: true, slug: read.slug, ...(thread === null ? {} : { thread }),
    wrong: "looks idle: no braid running, no open request, no hold", todo: pmState === "interrupted" ? CUT_OFF : GO_ON,
    agents: [{ role: "pm", thread: pmThread }], marks: { pm: nudgedKey(stallKey) },
  };
  // What a nudge is re-armed by: a braid started, stopped or finished, a request or wait opened or ended, a hold, the plan's line or
  // state, and a PM turn that ended failed where the last one didn't, or the other way round.
  const pending = [...requests, ...openItemRequests(sig).filter((r) => braids.includes(r.id.slice(0, 4))), ...waits];
  const state = holds === null ? undefined : STATE_VERSION + JSON.stringify([mine.map((c) => `${c.id} ${c.lane}${busy(c, t3) ? " busy" : ""}`).sort(), pending.map((r) => `${r.id} ${r.at}`).sort(), held, plan.next, plan.state, failed]);
  const since = raise(stallKey, "stalled", holds, fault, state);
  const handling = mine.filter(handled).map((c) => `${c.id} ${c.pm?.kind === "review" ? "live check" : kindWord(c.pm?.kind ?? "request")} (${c.pm?.age ?? ""})`);
  const stall: Need | null =
    since === null ? null : { kind: "stalled", text: sig.nudged?.(stallKey) === true ? AFTER_NUDGE_PM : STALLED_TEXT, verb: "for", age: age(since, sig.now), since, key: null, pr: null, who: null, more: 0, by: "pm", link, ...toldLine(sig, fault) };
  const saw = (id: string, run: string): void => void alarms.push({ id, reason: "turn", holds: true, run });
  const turn = thread === null ? null : longTurnOf(thread, `PM of ${read.slug}`, t3, sig, saw);
  const long = over || held || pmSnooze !== null ? null : turn;
  // Nobody else can be told of the PM's own long turn: it is the user's at once.
  const longFault: Fault | undefined = long === null ? undefined : {
    name: alarmName(`pm-${read.slug}`, "long"), key: `${stallKey} long`, who: read.slug, title: "Long turn", since: long.past ?? long.since, after: long.past === undefined ? LONG_MS : 0,
    wrong: long.text, todo: "", agents: [], slug: read.slug, thread: long.thread, run: long.run,
  };
  raise(stallKey, "long", long?.working === true ? null : long !== null, longFault);
  const longNeed: Need | null = long === null ? null : { kind: "long turn", text: long.text, verb: "for", age: age(long.since, sig.now), since: long.since, key: null, pr: null, who: null, more: 0, by: "pm", link: long.link ?? link, ...(long.working === true ? {} : toldLine(sig, longFault)) };
  const t3Need = pmNeedsYou(theirs);
  const need = over ? null : (askedNow ?? t3Need ?? longNeed ?? stall);
  const pmWords = pmState === null ? "PM thread not known" : pmState === "unknown" ? "the PM thread is gone" : `PM thread ${pmState}`;
  const status = held
    ? one !== null && one.words !== null
      ? `On hold${heldSince === null ? "" : ` since ${clock(heldSince, sig.now)}`}: “${one.words}”`
      : (hold?.words ?? "") !== ""
        ? `On hold: “${hold?.words ?? ""}”`
        : paused && one === null
          ? "Paused: every braid of it is paused"
          : "On hold: the plan says held"
    : running === 0
      ? `No braid running${waiting > 0 ? ` · ${waiting} waiting` : ""}${queued > 0 ? ` · ${queued} waiting for the PM` : ""}${pmRunning ? " · the PM is working" : ""}${handling.length > 0 ? ` · the PM is handling ${handling.join(", ")}` : ""}`
      : plan.next === null
        ? `${running} braid${running === 1 ? "" : "s"} running`
        : `Next: ${plan.next}`;
  return {
    slug: read.slug,
    branch: read.branch,
    title: plan.title,
    goal: plan.goal,
    state: plan.state,
    section: finished ? "finished" : over ? null : need !== null || forwarded.some((f) => f.need.kind !== "look" && f.inactive !== true) || theirsNow.some((f) => f.inactive !== true) ? "needs" : pmSnooze !== null ? "snoozed" : held ? "held" : "working",
    thread,
    link,
    pmState,
    hold,
    held: over || one === null ? null : { who: switchHolder({ who: one.who, by: "pm", programme: read.slug }), since: heldSince, words: one.words, waitsFor: one.waitsFor, braids: under.map((p) => p.braid).sort() },
    holding: holdingSum(under.filter((p) => p.fromPlan !== true).map(holdingOf)),
    paused,
    resume: one !== null || !paused ? null : resumeOf(open, sig),
    next: plan.next,
    digest: plan.digest,
    limit: plan.limit,
    rows,
    braids,
    done,
    total: counted.length,
    closable: !over && counted.length > 0 && done === counted.length,
    closed,
    running,
    queued,
    waiting,
    onHold,
    need,
    long: long === null ? null : { ...long, ...toldLine(sig, longFault) },
    asks: over ? [] : asks,
    forwards: forwarded,
    requests: theirsNow,
    status,
    handling,
    seen: stall === null ? null : `${pmWords} · no braid running: no agent thread, no check, no PR checks pending`,
    error: null,
    autonomy: over ? null : autonomyView(read, sig.now),
    sprinters: sprintersOf(read, cards, forwards, t3, sig.now),
    snoozed: pmSnooze,
  };
}

const ORDER = { merge: 0, running: 1, waiting: 2, held: 3, done: 4 } as const;
/** The local day of a time, for "done today". */
const dayOf = (d: Date): string => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** The Sprinters section (0134): each sprinter braid tied to the plan with its card, waiting for the user's merge first; one Done before today drops out. */
export function sprintersOf(read: PlanRead, cards: ReadonlyMap<string, BraidCard>, forwards: readonly Forward[], t3: T3, now: Date): SprinterItem[] {
  return (read.sprinters ?? [])
    .flatMap((s): SprinterItem[] => {
      const card = cards.get(s.braid);
      if (card === undefined) {
        return [];
      }
      const link = linkOfThread(t3, s.thread);
      if (card.lane === "Done") {
        const at = card.doneAt ?? card.pr?.mergedAt ?? null;
        return at !== null && dayOf(new Date(at)) === dayOf(now) ? [{ id: card.id, title: card.title, state: "done", thread: s.thread, link, detail: `merged ${hhmm(at)}${card.pr === null ? "" : ` · PR #${card.pr.number}`}` }] : [];
      }
      const forward = forwards.find((f) => f.id === card.id);
      if (card.merge !== null || forward !== undefined) {
        const pr = card.merge === null ? "" : `PR #${card.merge.pr}${card.merge.head === null ? "" : ` at ${card.merge.head.slice(0, 7)}`}`;
        const by = forward === undefined ? "handed over" : `forwarded by the PM ${forward.need.age} ago`;
        return [{ id: card.id, title: card.title, state: "merge", thread: s.thread, link, detail: [by, pr].filter((x) => x !== "").join(" · ") }];
      }
      // Held or paused, by its own or by its programme's hold: under a switch only once nothing of it runs (0180).
      if (card.lane === "Held" || (card.heldWith !== undefined && !busy(card, t3))) {
        const hold = card.pause?.hold;
        const detail = hold !== undefined ? `held by ${hold.who} since ${hold.since}` : card.heldWith !== undefined ? (card.heldWith.programme === null ? "held by Hold all" : `held with ${card.heldWith.programme}`) : "paused";
        return [{ id: card.id, title: card.title, state: "held", thread: s.thread, link, detail }];
      }
      if (card.waitsOn != null) {
        return [{ id: card.id, title: card.title, state: "waiting", thread: s.thread, link, detail: `waits on ${card.waitsOn.label} · since ${card.waitsOn.age}` }];
      }
      // A recorded sprinter is a subagent, which the thread list leaves out: the coordinator maps know it.
      const known = t3.coordinators?.get(s.braid)?.id === s.thread ? "running" : t3.idleCoordinators?.get(s.braid)?.id === s.thread ? "idle" : undefined;
      const state = t3.states?.get(s.thread) ?? known;
      return [{ id: card.id, title: card.title, state: "running", thread: s.thread, link, detail: state === undefined ? "sprinter thread not known" : `sprinter ${state}` }];
    })
    .sort((a, b) => ORDER[a.state] - ORDER[b.state] || compareIds(a.id, b.id));
}

/** The programme card's Resume now: its open braids' limit records (null when any is held), with the line under the paused box. */
function resumeOf(open: readonly BraidCard[], sig: Signals): ProgrammeResume | null {
  const records = open.flatMap((c) => {
    const p = sig.pauses?.get(c.id);
    return p === undefined ? [] : [p];
  });
  if (records.length === 0 || records.some((p) => reasonOf(p) === "hold")) {
    return null;
  }
  const braids = records.map((p) => p.braid);
  const first = records[0] as Pause;
  const pending = records.find((p) => p.resuming?.failedSince != null);
  const asked = records.map((p) => p.resuming?.askedAt ?? null).find((a) => a !== null) ?? null;
  const note = pending !== undefined
    ? `${pauseView(pending, sig.now).text.replace(/^Paused: [^;]*; /, "")}`
    : asked !== null
      ? `${braids.join(", ")} · asked the PM to resume at ${clock(asked, sig.now)}`
      : `${braids.join(", ")} · ${usage(first)}${first.resumeAt === null ? "" : ` · resumes ${clock(first.resumeAt, sig.now)}`}`;
  return { braids, note, pending: pending !== undefined, askedAt: asked };
}

/** A hold from the pause records of a programme whose every open braid is paused: the oldest pause, with a hold's words when there are some. */
function holdOfPauses(open: readonly BraidCard[], sig: Signals): Hold | null {
  const records = open.flatMap((c) => {
    const p = sig.pauses?.get(c.id);
    return p === undefined ? [] : [p];
  });
  const first = [...records].sort((a, b) => (a.at < b.at ? -1 : 1))[0];
  if (first === undefined) {
    return null;
  }
  const words = records.find((p) => (p.words ?? "") !== "")?.words ?? "";
  return { since: first.at, words };
}

/** The programme slug of each braid number: the first programme that isn't done or stopped and lists it, else any that lists it. */
export function programmeOfBraid(programmes: readonly Programme[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const live of [true, false]) {
    for (const p of programmes) {
      if (livePm(p) !== live) {
        continue;
      }
      for (const n of p.braids) {
        if (!out.has(n)) {
          out.set(n, p.slug);
        }
      }
    }
  }
  return out;
}
