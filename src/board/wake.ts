// The board's wake (0071/A, docs/board.md "Wakes"): at each refresh of a running board, every open request whose "done when"
// holds (`pr:`, `braid:`, `time:`, checked by `conditionEnding` in src/braids/requests.ts, as `braid requests` checks them)
// is closed on `braid-records`, and its asking thread gets one `t3 thread send`. A request whose asking braid is held or
// paused is left open until it resumes. An answer or a dismissal is different: the PM hears it whatever is held or paused
// (0199), everyone else once the braid resumes.
//
// Exactly once, with no state of its own: the wake is sent first and the ending recorded after it, so the `met` event is the
// memory of a delivered wake. A failed send records nothing and is tried again at the next refresh; a refused or failed push
// keeps the commit on the local branch, which the record is read from, so it is never sent again; a record write that throws
// after a delivered send is retried at the next refresh without sending again (the codes sent are kept for the board's life).
// Behind the notice gate (src/board/notices.ts), which sends later than it is asked, the record is written right after the
// gate's send, not at the next refresh (0190/B). The one gap left is a board that dies between the send and the end of that
// write (a fetch, a commit and a push each, one after another for the wakes of one message): that wake may come twice, which beats an answer that never comes.
//
// An answer recorded outside the asking thread (0072/D: the PM's own answer, `braid answer --from pm`; the user's answer the
// PM records on a request that went through it) wakes the asking thread the same way, once: the send first, then a `reminded`
// event by `board` (`ANSWER_WOKEN`) as the memory, a kind older braid versions read. Answers before `ANSWER_WAKES_FROM` or
// older than a day are never woken, so a first run doesn't flood threads with old answers.
//
// An answer given by `braid answer` or the board's page records, in the same write, which threads are still to hear it
// (`owed` in src/braids/requests.ts): the asking thread, and the follower (the PM that forwarded the request). A board
// sends each such wake once, however long after the answer it first runs. One that can't go is recorded with its reason
// ("answer not delivered") and tried again by later refreshes while it can still go: a held or paused braid's once it
// resumes (never the PM's, which isn't held back), a failed send for a day, an archived thread's once T3 shows it back. The rule above for answers recorded
// elsewhere stays for those an older braid recorded without that mark; one first seen too late is recorded so.
//
// An answer can be changed (0194/B): the request's newest answer is the one owed. A thread that had the old one is told that it changed,
// from what to what, and a send of the old one still waiting in the notice gate is dropped. A mark names the answer it is about.
import type { Status } from "../braids/brief.js";
import { braidAt, braidAtAsync, loadKnownBraids } from "../braids/branches.js";
import { gitAsync } from "../braids/gitio.js";
import { loadLifecycle, loadLifecycleAsync, withStatuses, type Lifecycle } from "../braids/lifecycle.js";
import { factsIn, holdsOf, NO_FACTS, openBraids, programmeHold, withHolds, type HoldFacts } from "../braids/holds.js";
import { knownPauses, type Pause } from "../braids/pauses.js";
import type { PullRequest } from "./github.js";
import { answerWoken, askerOf, cause, changed, closing, conditionEnding, DISMISSED, endings, endRequestAsync, handleOf, heard, heldBack, isT3Request, keptBack, loadRecordAsync, markAnswerFailedAsync, markAnswerWokenAsync, outcomeOf, overPm, owed, programmeOf, READERS, REASONS, toldAt, type Ending, type Reason, type Reader, type Request, type RequestEvent } from "../braids/requests.js";
import { ownerOf, saysMerge } from "../braids/owners.js";
import { planOfBraid } from "../braids/sprinters.js";
import { readPlans, type PlanRead } from "./plans.js";
import { stayPut, type Read } from "./released.js";
import type { Good } from "./feed.js";
import { prOf } from "./signals.js";
import type { NoticeCheck, NoticeRunner } from "./notices.js";
import type { T3, T3Result } from "./t3.js";
import { timedOut } from "./timeout.js";

/** Done is true, Dropped is `"dropped"` (a wait on it ends, saying so), anything else false. */
const doneOrDropped = (s: Status): boolean | "dropped" => (s === "Dropped" ? "dropped" : s === "Done");

/**
 * Whether braid `number`, as `origin/<main>` has it, is Done (or `"dropped"`): its PR merged after its strands, or an older stored Done
 * (`withStatuses`); `prs` gives the PRs when GitHub can be read, else null. Each braid read once per call of this. Null: not there.
 */
export function braidDoneOn(root: string, main: string, prs: () => ReadonlyMap<string, PullRequest> | null): (number: string) => boolean | "dropped" | null {
  const memo = new Map<string, boolean | "dropped" | null>();
  return (number) => {
    if (!memo.has(number)) {
      const b = braidAt(root, `origin/${main}`, number);
      memo.set(number, b === null ? null : doneOrDropped(withStatuses(b, loadLifecycle(root), prs() ?? new Map()).brief.status));
    }
    return memo.get(number) ?? null;
  };
}

/** `braidDoneOn` for the board: the braids are read first, without blocking, and the answer is then a plain lookup. */
export async function braidsDoneOn(root: string, main: string, numbers: readonly string[], prs: () => ReadonlyMap<string, PullRequest> | null): Promise<(number: string) => boolean | "dropped" | null> {
  const done = new Map<string, boolean | "dropped" | null>();
  const lifecycle = numbers.length === 0 ? new Map() : await loadLifecycleAsync(root);
  for (const number of new Set(numbers)) {
    const b = await braidAtAsync(root, `origin/${main}`, number);
    done.set(number, b === null ? null : doneOrDropped(withStatuses(b, lifecycle, prs() ?? new Map()).brief.status));
  }
  return (number) => done.get(number) ?? null;
}

/** The braid a request's asker works on (`0042` of `0042/B`); null for a programme's request. */
const askingBraid = (r: Pick<Request, "id">): string | null => /^(\d{4})(?:\/|$)/.exec(r.id)?.[1] ?? null;

/** A request's text for a T3 send: it goes through cmd.exe on Windows, so no quote or shell character may reach it; one line, no closing full stop. */
export const safeText = (text: string): string => text.replace(/["%^&|<>!\r\n]+/g, " ").replace(/\s+/g, " ").trim().replace(/[.\s]+$/, "");

/**
 * What a wake tells a braid's coordinator that must stay put (never started, or back in its programme's line), else null: the rule
 * of a release's go texts (src/board/released.ts). Only a coordinator has that state.
 */
async function stayFor(root: string, r: Pick<Request, "id" | "by" | "forwarded">, reader: Reader, read: Read | undefined): Promise<string | null> {
  const braid = askingBraid(r);
  if (braid === null || askerOf(r) !== (reader === "asker" ? "coordinator" : "pm")) {
    return null;
  }
  try {
    return await stayPut(root, braid, read ?? { braids: loadKnownBraids(root, braid), prs: new Map() });
  } catch {
    // braids that can't be read never stop a wake
    return null;
  }
}

/** What is left to do for a braid's owner (`braid take`) whose pull request was merged on GitHub itself; null for anyone else. */
function finishFor(root: string, r: Pick<Request, "id" | "kind" | "thread" | "head">, e: Ending): string | null {
  return e.state === "met" && r.kind === "review" && r.head !== undefined && r.thread !== null && ownerOf(root, r.id.slice(0, 4)) === r.thread ? `braid deliver ${r.id} --merge ${r.head.slice(0, 7)} does the rest.` : null;
}

/** What the asking thread is sent. */
export function wakeMessage(r: Pick<Request, "code" | "words" | "text">, e: Ending, stay: string | null = null): string {
  const text = safeText(r.text);
  return `Wake: ${handleOf(r)} is met (${e.text ?? "its condition holds"}): ${text}. ${stay ?? "Go on where you left off."}`;
}

/** Answers recorded before this are never woken: they are older than the answer wake (0072/D). */
export const ANSWER_WAKES_FROM = "2026-11-25T23:00:00.000Z";

/** An answer older than this when the board first sees it is not woken: the asking thread has moved on. */
export const ANSWER_WAKE_MS = 24 * 60 * 60_000;

const ANSWERER: Readonly<Record<RequestEvent["by"], string>> = { user: "the user", pm: "the PM", coordinator: "the coordinator", board: "the board" };

/**
 * The answer that closed `r`, when it was recorded outside the asking thread, so the asker may not know it: the asker's own
 * role never wakes itself; the user's answer wakes a coordinator only on a request that went through the PM (`to: pm` or
 * forwarded), where the PM records it; a request straight to the user is answered in the asker's thread. Null otherwise.
 */
export function answerFromElsewhere(r: Pick<Request, "state" | "kind" | "events" | "by" | "to" | "forwarded">): RequestEvent | null {
  // A dismissal is the user's, outside the asking thread, whoever the request was for.
  if (outcomeOf(r) === "dismissed") {
    return closing(r);
  }
  const e = r.state === "answered" ? closing(r) : null;
  if (e === null || e.event !== "answered" || e.by === askerOf(r)) {
    return null;
  }
  if (e.by === "user" && !(askerOf(r) === "coordinator" && (r.to === "pm" || r.forwarded !== undefined))) {
    return null;
  }
  return e;
}

/** An answer older than this when its wake goes says when it was given. */
export const ANSWER_LATE_MS = 60 * 60_000;

/**
 * When an answer whose wake goes only now was given, for the message: "given 2026-12-05 13:23Z, held back until now by a hold or
 * pause". Null for one that goes soon after it was given and that no hold held back.
 */
export function answerAge(r: Pick<Request, "events">, reader: Reader, at: Date): string | null {
  const e = closing(r);
  const held = heldBack(r, reader);
  if (e === null || (!held && !(at.getTime() - Date.parse(e.at) > ANSWER_LATE_MS))) {
    return null;
  }
  return `given ${e.at.slice(0, 10)} ${e.at.slice(11, 16)}Z${held ? ", held back until now by a hold or pause" : ""}`;
}

/** What the asking thread is sent when its request was answered elsewhere, or dismissed; `age`: `answerAge`, for one that comes late. */
export function answerWakeMessage(r: Pick<Request, "code" | "words">, e: Pick<RequestEvent, "event" | "by" | "text" | "reason">, age: string | null = null, stay: string | null = null): string {
  if (e.event === "withdrawn" && e.by === "user" && e.text === DISMISSED) {
    return `Wake: ${handleOf(r)} ${DISMISSED}${age === null ? "" : ` (${age})`}; if you still need it, ask again with what changed.${stay === null ? "" : ` ${stay}`}`;
  }
  const said = e.text === undefined ? "" : safeText(e.text);
  const reason = e.reason === undefined ? "" : safeText(e.reason);
  return `Wake: ${handleOf(r)} answered by ${ANSWERER[e.by]}${said === "" ? "" : `: ${said}`}${reason === "" ? "" : ` (reason: ${reason})`}. ${age === null ? "Recap it in one line, then act." : `It was ${age}: if you already acted on it, end the turn; else recap it in one line, then act.`}${stay === null ? "" : ` ${stay}`}`;
}

/** What a reader knows of a request from before its newest answer. */
export interface Before {
  readonly event: RequestEvent;
  /** The reader had this answer (or dismissal); false: it only knows the request was withdrawn or met. */
  readonly told: boolean;
}

/** What `reader` knew before the newest answer (0194/B); null when it had none. `went`: sends of an answer, by its time, that the record doesn't show yet. */
export function knownBefore(r: Pick<Request, "events">, reader: Reader, went: (at: string) => boolean = () => false): Before | null {
  const earlier = changed(r) ? endings(r).slice(0, -1) : [];
  const told = earlier.findLast((c) => toldAt(c, reader) !== null || went(c.event.at));
  if (told !== undefined) {
    return { event: told.event, told: true };
  }
  const shut = reader === "asker" ? earlier.findLast((c) => c.event.event !== "answered" && c.event.text !== DISMISSED) : undefined;
  return shut === undefined ? null : { event: shut.event, told: false };
}

const minute = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)}Z`;

/** An answer's text and reason for a T3 send: `: B. Yes (reason: cheaper)`. */
const saidOf = (e: Pick<RequestEvent, "text" | "reason">): string => {
  const [text, reason] = [safeText(e.text ?? ""), safeText(e.reason ?? "")];
  return `${text === "" ? "" : `: ${text}`}${reason === "" ? "" : ` (reason: ${reason})`}`;
};

const MERGED = "For anything merged, deleted or sent, say what happened and what putting it right would take, and wait for the user's word.";

/** What the asking thread is sent for an answer that replaces one it had, or that came after the request was withdrawn or met; one line. */
export function changedWakeMessage(r: Pick<Request, "code" | "words">, e: RequestEvent, before: Before, age: string | null = null, stay: string | null = null): string {
  const now = `${saidOf(e)}${age === null ? "" : ` (${age})`}`;
  if (!before.told) {
    return `Wake: ${handleOf(r)} answered late by ${ANSWERER[e.by]}${now}. The request was ${before.event.event} at ${minute(before.event.at)}${saidOf(before.event)}, before this answer. Recap it in one line, then act on it. ${MERGED}${stay === null ? "" : ` ${stay}`}`;
  }
  const old = before.event.event === "answered" ? `${ANSWERER[before.event.by]} answered${saidOf(before.event)}` : `it was ${DISMISSED}`;
  return `Wake: the answer to ${handleOf(r)} changed. ${ANSWERER[e.by].replace(/^t/, "T")} now answers${now}. Before, at ${minute(before.event.at)}, ${old}. Stop work that rests on the old answer and undo only what is still yours and unmerged. ${MERGED}${stay === null ? "" : ` ${stay}`}`;
}

/** What a reader of `r` is sent now, from the record as it is; `stay`: `stayFor`. */
function messageFor(r: Request, reader: Reader, at: Date, went: (at: string) => boolean, stay: string | null): string {
  const age = answerAge(r, reader, at);
  const e = closing(r);
  const before = knownBefore(r, reader, went);
  if (reader === "follower") {
    return followerMessage(r, age, before, stay);
  }
  if (e === null || before === null) {
    return answerWakeMessage(r, e ?? { event: "answered", by: "user" }, age, stay);
  }
  // Changed and changed back before it heard of the first change: it has this answer already.
  if (before.told && before.event.event === "answered" && before.event.text === e.text) {
    return answerWakeMessage(r, e, age ?? `given ${minute(e.at)}`, stay);
  }
  return changedWakeMessage(r, e, before, age, stay);
}

/**
 * Whether a request on a programme item (`pm/<slug>`) belongs to a held or paused programme: its own hold is on (0180), or every braid
 * of it still open is held or paused by itself.
 */
export function programmeHeld(r: Pick<Request, "id">, plans: readonly PlanRead[] | undefined, held: ReadonlyMap<string, Pause>, facts: HoldFacts = NO_FACTS): boolean {
  const slug = programmeOf(r.id);
  const read = slug === null ? undefined : plans?.find((p) => p.slug === slug);
  const plan = read?.plan;
  if (plan === undefined || plan === null) {
    return false;
  }
  if (slug !== null && programmeHold(slug, [...held.values()], plans ?? [], facts) !== null) {
    return true;
  }
  const open = openBraids(plan, read?.sprinters);
  const all = withHolds(plans ?? [], held, new Date(), facts);
  return open.length > 0 && open.every((braid) => all.has(braid));
}

export interface WakeProject {
  readonly root: string;
  readonly good: Good;
  /** The served project's name, as the page and `pace.json` name it. */
  readonly name?: string;
}

/** One project's wake step, run after a good read; `warn` reports what it couldn't do. */
export type Waker = (project: WakeProject, at: Date, warn: (line: string, once?: string) => void) => Promise<void>;

/** Several steps as one, in order; one that throws is reported and doesn't stop the next. */
export function steps(...all: readonly Waker[]): Waker {
  return async (project, at, warn) => {
    for (const step of all) {
      try {
        await step(project, at, warn);
      } catch (error) {
        warn(`a board step failed this refresh (${error instanceof Error ? error.message : String(error)})`, `step ${project.root}`);
      }
    }
  };
}

/** The coordinator threads of a T3 read, which names them by their title. */
export type Coordinators = Pick<T3, "coordinators" | "idleCoordinators">;

/**
 * The thread besides the asker's that follows `r`: the PM's for a request it forwarded; for the PM's own request about an
 * item, the braid's coordinator, found as the board finds it (the thread T3 titles so, running or idle), else the one the
 * lifecycle records as starting the item, the braid or, newest first, one of its strands. Null: such a request, and no
 * coordinator found. Undefined: nobody follows it.
 */
export function followerOf(r: Pick<Request, "id" | "by" | "pm" | "forwarded"> & Partial<Pick<Request, "events">>, lifecycle: ReadonlyMap<string, Lifecycle>, t3?: Coordinators): string | null | undefined {
  if (r.forwarded !== undefined) {
    return r.pm;
  }
  // The user changed the PM's own answer (0194/B): the PM is told; its thread is known from a request to it, else from its plan (`followerNow`).
  if (askerOf(r) === "coordinator" && r.events !== undefined && overPm({ events: r.events })) {
    return r.pm ?? null;
  }
  if (askerOf(r) !== "pm" || programmeOf(r.id) !== null) {
    return undefined;
  }
  const braid = r.id.slice(0, 4);
  const titled = t3?.coordinators?.get(braid) ?? t3?.idleCoordinators?.get(braid);
  if (titled !== undefined) {
    return titled.id;
  }
  const startedBy = (match: (id: string) => boolean): string | null =>
    [...lifecycle]
      .flatMap(([id, life]) => (match(id) ? life.events.flatMap((e) => (e.kind === "started" && e.thread !== null ? [{ at: e.at, thread: e.thread }] : [])) : []))
      .sort((a, b) => b.at.localeCompare(a.at))[0]?.thread ?? null;
  return startedBy((id) => id === r.id) ?? startedBy((id) => id === braid) ?? startedBy((id) => id.startsWith(`${braid}/`));
}

/**
 * Whether `r` is a merge request the PM brought to the user, who said a plain yes, of a braid whose owner merges it (`braid take`): the
 * PM has nothing to do until then, and that owner's `braid deliver --merge` tells it how it went. Older skills' PMs merge themselves.
 */
function ownerMerges(root: string, r: Request): boolean {
  const e = closing(r);
  return r.kind === "review" && r.forwarded !== undefined && r.thread !== null && r.state === "answered" && e?.by === "user" && saysMerge(e.text ?? "") && !overPm(r) && ownerOf(root, r.id.slice(0, 4)) === r.thread;
}

/** `followerOf`, with the PM's thread from the plan that runs the braid when the request doesn't name it; null: none found. */
async function followerNow(root: string, r: Request, lifecycle: ReadonlyMap<string, Lifecycle>, t3?: Coordinators): Promise<string | null> {
  const known = followerOf(r, lifecycle, t3) ?? null;
  return known !== null || askerOf(r) === "pm" || !overPm(r) ? known : (planOfBraid(r.id.slice(0, 4), await readPlans(root).catch(() => []), true)?.plan?.thread ?? null);
}

/** What the follower of a request is told, one line; `age`: `answerAge`, for one that comes late; `before`: the answer this one replaces. */
export function followerMessage(r: Pick<Request, "code" | "words" | "kind" | "events" | "state" | "thread">, age: string | null = null, before: Before | null = null, stay: string | null = null): string {
  const e = closing(r);
  const outcome = outcomeOf(r);
  const who = ANSWERER[e?.by ?? "user"];
  const said = outcome === "dismissed" ? `dismissed by ${who} without an answer` : outcome === "acknowledged" ? `acknowledged by ${who}` : `answered by ${who}${e?.text === undefined ? "" : `: ${safeText(e.text)}`}`;
  const has = owed(r, "asker")?.failed?.reason === REASONS.held ? "does not have it yet (its braid is held or paused)" : "has it too";
  const asker = r.thread === null ? "the request names no asking thread" : outcome === "acknowledged" ? `the asker ${r.thread} is not woken` : `the asker ${r.thread} ${has}`;
  // The PM's own answer was never sent to it: it gave it.
  const old = before?.event ?? (overPm(r) ? endings(r).findLast((c) => c.event.by === "pm")?.event : undefined);
  const was = old === undefined ? "" : `, changed from ${old.event === "answered" ? `the answer ${ANSWERER[old.by]} gave at ${minute(old.at)}${saidOf(old)}` : `a dismissal at ${minute(old.at)}`}`;
  return `${handleOf(r)} ${said}${was} (${asker})${age === null ? "" : `; ${age}`}${stay === null ? "" : `. ${stay}`}`;
}


/** A late answer of an older braid is recorded as not delivered only from this time on, so a first run doesn't mark the whole history. */
export const LATE_MARKS_FROM = "2026-11-28T00:00:00.000Z";

/**
 * Whether the board tries an owed wake again by itself, `thread` and `state` being what is known of its reader now: not
 * yet tried, held back by a pause, a send that first failed within the last day, a coordinator found within a day of
 * none, or an archived thread T3 now shows otherwise.
 */
function retries(failed: { readonly at: string; readonly reason: string } | null, at: Date, thread: string | null, state: string | undefined): boolean {
  if (failed === null || failed.reason === REASONS.held) {
    return true;
  }
  if (failed.reason === REASONS.archived) {
    return state !== undefined && state !== "archived";
  }
  const lately = at.getTime() - Date.parse(failed.at) < ANSWER_WAKE_MS;
  return lately && (cause(failed.reason) === REASONS.failed || (failed.reason === REASONS.noCoordinator && thread !== null));
}

/** What the page is told of a wake that didn't go: the recorded reason, and what the board does about it. */
const said = (why: string | null): string | null =>
  why === REASONS.held ? `${why}; the board wakes the thread when it resumes` : cause(why ?? undefined) === REASONS.failed ? `${why ?? ""}; the board tries again at each refresh` : why;

/** The board's own log for what the record never holds. */
const toLog = (line: string): void => void process.stderr.write(`braid board: ${line}\n`);

/** Wakes being sent now, by project root, code and reader: the time of the answer sent, and when that send is over. */
const sending = new Map<string, { readonly of: string | undefined; readonly over: Promise<void> }>();
/** Answers delivered whose mark isn't written yet, and ones the notice gate is sending, by the same key and the answer's time. */
const delivered = new Set<string>();
const going = new Set<string>();
const keyOf = (root: string, code: string, reader: Reader): string => `${root}\n${code}\n${reader}`;

/**
 * Whether the asking braid of `r` is held or paused now: a record in `.braid/pauses.json`, or a hold an older plan file still sets
 * (`holdsOf`); an unreadable hold file counts as held. The PM hears an answer all the same (`isPm`).
 */
export async function pausedNow(root: string, r: Pick<Request, "id">): Promise<boolean> {
  const braid = askingBraid(r);
  const records = knownPauses(root).pauses;
  // An unreadable hold file is unknown: counted as held (0086/F).
  if (records === null) {
    return true;
  }
  if (records.some((p) => p.braid === braid)) {
    return true;
  }
  return braid !== null && holdsOf(records, await readPlans(root).catch(() => []), new Date(), factsIn(root, [braid])).has(braid);
}

/**
 * Whether this reader of `r`, in `thread`, is the PM, which hears an answer whatever holds or pauses (0199): a hold keeps the
 * braid's own agents still, and the answer may be what ends it. It is the asker of its own request and the follower of anyone
 * else's; a thread that is the PM's and the coordinator's at once counts as the PM's.
 */
async function isPm(root: string, r: Request, reader: Reader, thread: string | null): Promise<boolean> {
  if ((askerOf(r) === "pm") === (reader === "asker")) {
    return true;
  }
  return thread !== null && thread === (r.pm ?? planOfBraid(r.id.slice(0, 4), await readPlans(root).catch(() => []), true)?.plan?.thread);
}

/** Why a wake isn't recorded yet while the notice gate holds it for the thread's window. */
const QUEUED = "queued: goes with the thread's other notices";

export interface Told {
  readonly woken: boolean;
  /** Why not, when not woken. */
  readonly why: string | null;
}

/**
 * Sends one reader the wake of an answered or dismissed request and records how it went: the "sent" mark after a delivered
 * send, else the reason ("answer not delivered"). `blocked`: why it isn't to be sent now (archived, paused). `starting`: called
 * once the wake is this call's or an earlier one's to send, with the guard against a second send already held (0097/E).
 */
async function tell(t3: NoticeRunner, root: string, r: Request, reader: Reader, at: Date, blocked: Reason | null, warn: (line: string, once?: string) => void = toLog, coordinators?: Coordinators, known?: Read, starting?: () => void): Promise<Told> {
  const key = keyOf(root, r.code, reader);
  const busy = sending.get(key);
  if (busy !== undefined) {
    if (busy.of === closing(heard(r))?.at) {
      starting?.();
      return { woken: false, why: "the wake is being sent" };
    }
    // The answer before this one is on its way: this one goes after it.
    if (blocked === null && r.thread !== null) {
      starting?.();
    }
    await busy.over;
    return tell(t3, root, r, reader, at, blocked, warn, coordinators, known, starting);
  }
  let over = (): void => {};
  sending.set(key, { of: closing(heard(r))?.at, over: new Promise((done) => (over = done)) });
  try {
    let of = "";
    const mark = async (): Promise<void> => {
      try {
        await markAnswerWokenAsync(root, r.code, at.toISOString(), reader, of);
        delivered.delete(`${key}\n${of}`);
      } catch (error) {
        warn(`${r.code} (${r.id}) couldn't be recorded as woken (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`, `record ${r.code}`);
      }
    };
    // Right before the send, the record is read again: a second board of the project may have woken it a moment ago.
    const read = async (): Promise<Request | undefined> => (await loadRecordAsync(root)).requests.filter((x) => x.code === r.code).map(heard)[0];
    const now = await read();
    if (now === undefined || answerWoken(now, reader)) {
      return { woken: true, why: null };
    }
    of = closing(now)?.at ?? "";
    const answer = `${key}\n${of}`;
    if (delivered.has(answer)) {
      await mark();
      return { woken: true, why: null };
    }
    if (reader === "follower" && ownerMerges(root, now)) {
      const asker = owed(now, "asker");
      if (asker === null) {
        await mark();
        return { woken: true, why: null };
      }
      // Its owner hasn't heard the yes yet: the next refresh looks again. One that can't be reached won't merge, so the PM hears it.
      if (asker.failed === null) {
        return { woken: false, why: QUEUED };
      }
    }
    const thread = reader === "asker" ? now.thread : (await followerNow(root, now, await loadLifecycleAsync(root), coordinators));
    // A follower found only now to be the asking thread has the answer from the asker's wake.
    if (reader === "follower" && thread !== null && thread === now.thread) {
      await mark();
      return { woken: true, why: null };
    }
    let why: Reason | null = thread === null ? (reader === "asker" ? REASONS.noThread : REASONS.noCoordinator) : blocked;
    if (why === null && thread !== null) {
      const went = (when: string): boolean => delivered.has(`${key}\n${when}`) || going.has(`${key}\n${when}`);
      // A wake a hold or pause kept back says what the release said: its coordinator may have to stay put (0190/L).
      const build = async (of: Request): Promise<string> => messageFor(of, reader, at, went, keptBack(of, reader) ? await stayFor(root, of, reader, known) : null);
      const message = await build(now);
      const sent = async (): Promise<void> => {
        delivered.add(answer);
        going.delete(answer);
        await mark();
      };
      // Asked right before a send that waited: the answer may have been changed, or an older one sent, since the message was written.
      const check: NoticeCheck = {
        key: answer,
        due: async () => {
          const then = await read();
          if (then === undefined || answerWoken(then, reader) || (await build(then)) !== message) {
            return false;
          }
          going.add(answer);
          return true;
        },
        lost: () => void going.delete(answer),
      };
      starting?.();
      const out: T3Result = await t3(root, ["thread", "send", thread, message], undefined, { sent, check, about: r.code }).catch((error: unknown) => ({ status: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error) }));
      if (out.queued === true) {
        // The thread's notice window (src/board/notices.ts): nothing recorded yet; `sent` records it right after the gate's send,
        // and until then it is asked again at each refresh.
        return { woken: false, why: QUEUED };
      }
      if (out.error === undefined && out.status === 0) {
        await sent();
        return { woken: true, why: null };
      }
      going.delete(answer);
      why = timedOut(out.error) ? REASONS.timedOut : REASONS.failed;
      warn(`the wake of ${r.code} (${r.id}) failed (${(out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed"}); retrying at each refresh`, `wake ${r.code}`);
    }
    const reason = why ?? REASONS.noThread;
    // The cause already on the record isn't written again: the write would fetch under the record's lock at every refresh.
    if (cause(owed(now, reader)?.failed?.reason) !== cause(reason)) {
      try {
        await markAnswerFailedAsync(root, r.code, at.toISOString(), reader, reason, of);
      } catch (error) {
        warn(`${r.code} (${r.id}) couldn't be recorded as not delivered (${error instanceof Error ? error.message : String(error)})`, `record ${r.code}`);
      }
    }
    return { woken: false, why: reason };
  } finally {
    sending.delete(key);
    over();
  }
}

/**
 * Wakes the threads a request answered on the board's page is owed to, at once. What it returns is the asking thread's;
 * nothing owed to it (an acknowledgement): woken false, no why.
 */
export async function wakePageAnswer(t3: NoticeRunner, root: string, r: Request, at: Date, archived: Archived = () => false, coordinators?: Coordinators): Promise<Told> {
  return askers(await tellOwed(t3, root, r, at, archived, coordinators));
}

const askers = (all: ReadonlyMap<Reader, Told>): Told => {
  const told = all.get("asker");
  return told === undefined ? { woken: false, why: null } : { woken: told.woken, why: said(told.why) };
};

/**
 * `wakePageAnswer` for a reply that doesn't wait for the send (0097/E). `asked` resolves as the asking thread's send starts
 * ("telling"), or with how it went when nothing is sent to it (held, archived, no thread, nothing owed). `done` resolves once
 * every owed wake has been tried. Neither rejects: a failure is logged, and the record still owes the wake to a later refresh.
 */
export function startPageWake(t3: NoticeRunner, root: string, r: Request, at: Date, archived: Archived = () => false, coordinators?: Coordinators): { readonly asked: Promise<Told | "telling">; readonly done: Promise<void> } {
  let asked = (_told: Told | "telling"): void => {};
  const first = new Promise<Told | "telling">((done) => (asked = done));
  const done = tellOwed(t3, root, r, at, archived, coordinators, (told) => asked(told === "telling" ? told : askers(told))).then(
    (all) => asked(askers(all)),
    (error: unknown) => {
      toLog(`the wake of ${r.code} (${r.id}) failed (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`);
      asked({ woken: false, why: said(REASONS.failed) });
    },
  );
  return { asked: first, done };
}

/** The page's Retry: sends every wake the record still owes for `r`, past the retry window too; not woken: the first reason why. */
export async function retryWakes(t3: NoticeRunner, root: string, r: Request, at: Date, archived: Archived = () => false, coordinators?: Coordinators): Promise<Told> {
  const all = [...(await tellOwed(t3, root, r, at, archived, coordinators)).values()];
  return all.find((t) => !t.woken) ?? { woken: true, why: null };
}

type Archived = (thread: string) => Promise<boolean> | boolean;

/** Sends each wake `r` owes now, by reader; an archived thread's is recorded, not sent, and so is a held or paused asking braid's unless the reader is the PM. */
async function tellOwed(t3: NoticeRunner, root: string, r: Request, at: Date, archived: Archived, coordinators: Coordinators | undefined, asker?: (told: "telling" | ReadonlyMap<Reader, Told>) => void): Promise<Map<Reader, Told>> {
  const out = new Map<Reader, Told>();
  for (const reader of READERS) {
    // The asking thread is the first reader: the follower's send doesn't hold the reply.
    if (reader !== "asker") {
      asker?.(out);
    }
    const starting = reader === "asker" && asker !== undefined ? () => asker("telling") : undefined;
    // A T3 approval or question (0086/K) is the waiting thread's own prompt: nobody is woken by its closing.
    if (owed(r, reader) === null || isT3Request(r)) {
      continue;
    }
    const thread = reader === "asker" ? r.thread : await followerNow(root, r, await loadLifecycleAsync(root), coordinators);
    // Before the board has read T3, a coordinator known only by its title can't be found yet: left to the running wake.
    if (reader === "follower" && thread === null && coordinators === undefined) {
      continue;
    }
    const blocked = (await pausedNow(root, r)) && !(await isPm(root, r, reader, thread)) ? REASONS.held : thread !== null && (await archived(thread)) ? REASONS.archived : null;
    const told = await tell(t3, root, r, reader, at, blocked, toLog, coordinators, undefined, starting);
    // The gate held it back: another send to the thread went first, or the answer changed. Once more, with what holds now.
    out.set(reader, told.why === QUEUED ? await tell(t3, root, r, reader, at, blocked, toLog, coordinators, undefined, starting) : told);
  }
  return out;
}

/** The braids as this refresh read them. */
const braidsRead = (good: Good): Read => ({ braids: good.braids, prs: good.github.status.state === "ok" ? good.github.prs : new Map() });

export function waker(t3: NoticeRunner): Waker {
  /** Codes whose condition wake was delivered but whose ending isn't recorded yet. */
  const sent = new Set<string>();
  /** Sends one wake; false (and a warning) when it failed, or when the notice gate sends it later and then calls `after`. */
  const send = async (root: string, r: Request, message: string, warn: (line: string, once?: string) => void, after: () => Promise<void>): Promise<boolean> => {
    const out = await t3(root, ["thread", "send", r.thread ?? "", message], undefined, {
      about: r.code,
      sent: async () => {
        sent.add(r.code);
        await after();
      },
    });
    if (out.queued === true) {
      return false;
    }
    if (out.error !== undefined || out.status !== 0) {
      const why = (out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed";
      warn(`the wake of ${r.code} (${r.id}) failed (${why}); retrying at each refresh`, `wake ${r.code}`);
      return false;
    }
    sent.add(r.code);
    return true;
  };

  return async ({ root, good }, at, warn) => {
    const held = good.sig.pauses ?? new Map();
    const live = (r: Request): boolean => !held.has(askingBraid(r) ?? "") && !programmeHeld(r, good.sig.plans, held, good.sig.holdFacts);
    const archived = (r: Request): boolean => r.thread !== null && good.t3.states?.get(r.thread) === "archived";
    const record = (await loadRecordAsync(root)).requests;
    const open = record.filter((r) => r.state === "open" && live(r));
    if (open.length > 0) {
      const main = good.start.main;
      // A `braid:` condition reads main as origin has it now; a failed fetch leaves the last one.
      if (open.some((r) => r.doneWhen.startsWith("braid:"))) {
        await gitAsync(root, ["fetch", "-q", "origin", main]).catch(() => undefined);
      }
      const waiting = open.flatMap((r) => (r.doneWhen.startsWith("braid:") ? [r.doneWhen.slice("braid:".length).trim()] : []));
      const braidDone = await braidsDoneOn(root, main, waiting, () => (good.github.status.state === "ok" ? good.github.prs : null));
      const check = { pr: (n: number) => prOf(good.github, n), braidDone, now: at };
      for (const r of open) {
        const e = conditionEnding(r, check);
        if (e === null) {
          continue;
        }
        const end = async (): Promise<void> => {
          try {
            await endRequestAsync(root, r.code, { ...e, at: at.toISOString() });
            sent.delete(r.code);
          } catch (error) {
            warn(`${r.code} (${r.id}) couldn't be recorded as ${e.state} (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`, `record ${r.code}`);
          }
        };
        if (e.state === "met" && r.thread !== null && !archived(r) && !sent.has(r.code)) {
          // Right before the send, the record is read again: a second board of the project may have woken it a moment ago.
          if ((await loadRecordAsync(root)).requests.find((x) => x.code === r.code)?.state !== "open") {
            continue;
          }
          if (!(await send(root, r, wakeMessage(r, e, finishFor(root, r, e) ?? (await stayFor(root, r, "asker", braidsRead(good)))), warn, end))) {
            continue;
          }
        }
        await end();
      }
    }
    // Answers: the ones a thread is still owed, whatever their age; and, as an older braid recorded them (no such mark),
    // the ones recorded outside the asking thread within the last day (0072/D).
    const since = Math.max(Date.parse(ANSWER_WAKES_FROM), at.getTime() - ANSWER_WAKE_MS);
    let lifecycle: ReadonlyMap<string, Lifecycle> | null = null;
    for (const r of record.filter((x) => !isT3Request(x))) {
      for (const reader of READERS) {
        const due = owed(r, reader);
        const elsewhere = due === null && reader === "asker" && !answerWoken(r) ? answerFromElsewhere(r) : null;
        if (due === null && elsewhere === null) {
          continue;
        }
        if (elsewhere !== null && !(Date.parse(elsewhere.at) >= since)) {
          if (Date.parse(elsewhere.at) >= Date.parse(LATE_MARKS_FROM)) {
            await markAnswerFailedAsync(root, r.code, at.toISOString(), reader, r.thread === null ? REASONS.noThread : REASONS.tooLate).catch(() => undefined);
          }
          continue;
        }
        const thread = reader === "asker" ? r.thread : await followerNow(root, r, (lifecycle ??= await loadLifecycleAsync(root)), good.t3);
        const state = thread === null ? undefined : good.t3.states?.get(thread);
        if (due !== null && !retries(due.failed, at, thread, state)) {
          continue;
        }
        const blocked = !live(r) && !(await isPm(root, r, reader, thread)) ? REASONS.held : state === "archived" ? REASONS.archived : null;
        await tell(t3, root, r, reader, at, blocked, warn, good.t3, braidsRead(good));
      }
    }
  };
}