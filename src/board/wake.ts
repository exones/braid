// The board's wake (0071/A, docs/board.md "Wakes"): at each refresh of a running board, every open request whose "done when"
// holds (`pr:`, `braid:`, `time:`, checked by `conditionEnding` in src/braids/requests.ts, as `braid requests` checks them)
// is closed on `braid-requests`, and its asking thread gets one `t3 thread send`. A request whose asking braid is held or
// paused is left open until it resumes.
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
// resumes, a failed send for a day, an archived thread's once T3 shows it back. The rule above for answers recorded
// elsewhere stays for those an older braid recorded without that mark; one first seen too late is recorded so.
import type { Status } from "../braids/brief.js";
import { braidAt, braidAtAsync, loadKnownBraids } from "../braids/branches.js";
import { gitAsync } from "../braids/gitio.js";
import { loadLifecycle, loadLifecycleAsync, withStatuses, type Lifecycle } from "../braids/lifecycle.js";
import { factsIn, holdsOf, NO_FACTS, openBraids, programmeHold, withHolds, type HoldFacts } from "../braids/holds.js";
import { knownPauses, type Pause } from "../braids/pauses.js";
import type { PullRequest } from "./github.js";
import { answerWoken, askerOf, cause, closing, conditionEnding, DISMISSED, endRequestAsync, handleOf, heldBack, isT3Request, loadRecordAsync, markAnswerFailedAsync, markAnswerWokenAsync, outcomeOf, owed, programmeOf, READERS, REASONS, type Ending, type Reason, type Reader, type Request, type RequestEvent } from "../braids/requests.js";
import { readPlans, type PlanRead } from "./plans.js";
import { stayPut, type Read } from "./released.js";
import type { Good } from "./feed.js";
import { prOf } from "./signals.js";
import type { NoticeRunner } from "./notices.js";
import type { T3, T3Result, T3Runner } from "./t3.js";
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
  if (braid === null || (reader === "asker" ? askerOf(r) !== "coordinator" : r.forwarded !== undefined)) {
    return null;
  }
  try {
    return await stayPut(root, braid, read ?? { braids: loadKnownBraids(root, braid), prs: new Map() });
  } catch {
    // braids that can't be read never stop a wake
    return null;
  }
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
export function followerOf(r: Pick<Request, "id" | "by" | "pm" | "forwarded">, lifecycle: ReadonlyMap<string, Lifecycle>, t3?: Coordinators): string | null | undefined {
  if (r.forwarded !== undefined) {
    return r.pm;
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

/** What the follower of a request is told, one line; `age`: `answerAge`, for one that comes late. */
export function followerMessage(r: Pick<Request, "code" | "words" | "kind" | "events" | "state" | "thread">, age: string | null = null, stay: string | null = null): string {
  const e = closing(r);
  const outcome = outcomeOf(r);
  const who = ANSWERER[e?.by ?? "user"];
  const said = outcome === "dismissed" ? `dismissed by ${who} without an answer` : outcome === "acknowledged" ? `acknowledged by ${who}` : `answered by ${who}${e?.text === undefined ? "" : `: ${safeText(e.text)}`}`;
  const asker = r.thread === null ? "the request names no asking thread" : outcome === "acknowledged" ? `the asker ${r.thread} is not woken` : `the asker ${r.thread} has it too`;
  return `${handleOf(r)} ${said} (${asker})${age === null ? "" : `; ${age}`}${stay === null ? "" : `. ${stay}`}`;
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

/** Wakes being sent now, and ones delivered whose mark isn't written yet, by project root, code and reader. */
const sending = new Set<string>();
const delivered = new Set<string>();
const keyOf = (root: string, code: string, reader: Reader): string => `${root}\n${code}\n${reader}`;

/** Whether the asking braid of `r` is held or paused now: a record in `.braid/pauses.json`, or a hold an older plan file still sets (`holdsOf`). */
export async function pausedNow(root: string, r: Pick<Request, "id">): Promise<boolean> {
  const braid = askingBraid(r);
  const records = knownPauses(root).pauses;
  // An unreadable hold file is unknown: nobody is woken (0086/F).
  if (records === null) {
    return true;
  }
  if (records.some((p) => p.braid === braid)) {
    return true;
  }
  return braid !== null && holdsOf(records, await readPlans(root).catch(() => []), new Date(), factsIn(root, [braid])).has(braid);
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
 * send, else the reason ("answer not delivered"). `blocked`: why it isn't to be sent now (archived, paused).
 */
async function tell(t3: NoticeRunner, root: string, r: Request, reader: Reader, at: Date, blocked: Reason | null, warn: (line: string, once?: string) => void = toLog, coordinators?: Coordinators, read?: Read): Promise<Told> {
  const key = keyOf(root, r.code, reader);
  if (sending.has(key)) {
    return { woken: false, why: "the wake is being sent" };
  }
  sending.add(key);
  try {
    const mark = async (): Promise<void> => {
      try {
        await markAnswerWokenAsync(root, r.code, at.toISOString(), reader);
        delivered.delete(key);
      } catch (error) {
        warn(`${r.code} (${r.id}) couldn't be recorded as woken (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`, `record ${r.code}`);
      }
    };
    // Right before the send, the record is read again: a second board of the project may have woken it a moment ago.
    const now = (await loadRecordAsync(root)).requests.find((x) => x.code === r.code);
    if (now === undefined || answerWoken(now, reader)) {
      return { woken: true, why: null };
    }
    if (delivered.has(key)) {
      await mark();
      return { woken: true, why: null };
    }
    const thread = reader === "asker" ? now.thread : (followerOf(now, await loadLifecycleAsync(root), coordinators) ?? null);
    // A follower found only now to be the asking thread has the answer from the asker's wake.
    if (reader === "follower" && thread !== null && thread === now.thread) {
      await mark();
      return { woken: true, why: null };
    }
    let why: Reason | null = thread === null ? (reader === "asker" ? REASONS.noThread : REASONS.noCoordinator) : blocked;
    if (why === null && thread !== null) {
      const e = closing(now);
      const age = answerAge(now, reader, at);
      // A wake a hold or pause kept back says what the release said: its coordinator may have to stay put (0190/L).
      const stay = heldBack(now, reader) ? await stayFor(root, now, reader, read) : null;
      const message = reader === "follower" ? followerMessage(now, age, stay) : answerWakeMessage(now, e ?? { event: "answered", by: "user" }, age, stay);
      const sent = async (): Promise<void> => {
        delivered.add(key);
        await mark();
      };
      const out: T3Result = await t3(root, ["thread", "send", thread, message], undefined, sent).catch((error: unknown) => ({ status: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error) }));
      if (out.queued === true) {
        // The thread's notice window (src/board/notices.ts): nothing recorded yet; `sent` records it right after the gate's send,
        // and until then it is asked again at each refresh.
        return { woken: false, why: QUEUED };
      }
      if (out.error === undefined && out.status === 0) {
        await sent();
        return { woken: true, why: null };
      }
      why = timedOut(out.error) ? REASONS.timedOut : REASONS.failed;
      warn(`the wake of ${r.code} (${r.id}) failed (${(out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed"}); retrying at each refresh`, `wake ${r.code}`);
    }
    const reason = why ?? REASONS.noThread;
    // The cause already on the record isn't written again: the write would fetch under the record's lock at every refresh.
    if (cause(owed(now, reader)?.failed?.reason) !== cause(reason)) {
      try {
        await markAnswerFailedAsync(root, r.code, at.toISOString(), reader, reason);
      } catch (error) {
        warn(`${r.code} (${r.id}) couldn't be recorded as not delivered (${error instanceof Error ? error.message : String(error)})`, `record ${r.code}`);
      }
    }
    return { woken: false, why: reason };
  } finally {
    sending.delete(key);
  }
}

/**
 * Wakes the threads a request answered on the board's page is owed to, at once. What it returns is the asking thread's;
 * nothing owed to it (an acknowledgement): woken false, no why.
 */
export async function wakePageAnswer(t3: T3Runner, root: string, r: Request, at: Date, archived: Archived = () => false, coordinators?: Coordinators): Promise<Told> {
  const told = (await tellOwed(t3, root, r, at, archived, coordinators)).get("asker");
  return told === undefined ? { woken: false, why: null } : { woken: told.woken, why: said(told.why) };
}

/** The page's Retry: sends every wake the record still owes for `r`, past the retry window too; not woken: the first reason why. */
export async function retryWakes(t3: T3Runner, root: string, r: Request, at: Date, archived: Archived = () => false, coordinators?: Coordinators): Promise<Told> {
  const all = [...(await tellOwed(t3, root, r, at, archived, coordinators)).values()];
  return all.find((t) => !t.woken) ?? { woken: true, why: null };
}

type Archived = (thread: string) => Promise<boolean> | boolean;

/** Sends each wake `r` owes now, by reader; a held or paused asking braid's and an archived thread's are recorded, not sent. */
async function tellOwed(t3: T3Runner, root: string, r: Request, at: Date, archived: Archived, coordinators: Coordinators | undefined): Promise<Map<Reader, Told>> {
  const out = new Map<Reader, Told>();
  for (const reader of READERS) {
    // A T3 approval or question (0086/K) is the waiting thread's own prompt: nobody is woken by its closing.
    if (owed(r, reader) === null || isT3Request(r)) {
      continue;
    }
    const thread = reader === "asker" ? r.thread : (followerOf(r, await loadLifecycleAsync(root), coordinators) ?? null);
    // Before the board has read T3, a coordinator known only by its title can't be found yet: left to the running wake.
    if (reader === "follower" && thread === null && coordinators === undefined) {
      continue;
    }
    const blocked = (await pausedNow(root, r)) ? REASONS.held : thread !== null && (await archived(thread)) ? REASONS.archived : null;
    out.set(reader, await tell(t3, root, r, reader, at, blocked, toLog, coordinators));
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
    const out = await t3(root, ["thread", "send", r.thread ?? "", message], undefined, async () => {
      sent.add(r.code);
      await after();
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
          if (!(await send(root, r, wakeMessage(r, e, await stayFor(root, r, "asker", braidsRead(good))), warn, end))) {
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
        const thread = reader === "asker" ? r.thread : (followerOf(r, (lifecycle ??= await loadLifecycleAsync(root)), good.t3) ?? null);
        const state = thread === null ? undefined : good.t3.states?.get(thread);
        if (due !== null && !retries(due.failed, at, thread, state)) {
          continue;
        }
        const blocked = !live(r) ? REASONS.held : state === "archived" ? REASONS.archived : null;
        await tell(t3, root, r, reader, at, blocked, warn, good.t3, braidsRead(good));
      }
    }
  };
}