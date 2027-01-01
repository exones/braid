// What a released agent is told (0190/L), one rule for every sender: go on, start nothing, or back in the line. The go texts of a
// release (`sendGo`, src/board/holding.ts), the board's own late go after a hold text (src/board/steerer.ts), the go texts still owed
// after a process was killed, and the board's wake (src/board/wake.ts) all read it here.
import { finished } from "../braids/brief.js";
import { factsIn, holdsOf } from "../braids/holds.js";
import { loadPublicHolds, primeHolds } from "../braids/holdrecord.js";
import { lastMove, loadLifecycleAsync, withStatuses, type Lifecycle } from "../braids/lifecycle.js";
import { claimOwed, knownPauses, owedGoes, reasonOf, settleOwed, type Owed, type Pause, type PauseTarget } from "../braids/pauses.js";
import { openRequest } from "../braids/requests.js";
import { planRuns } from "../braids/sprinters.js";
import type { Braid } from "../braids/store.js";
import { deliver } from "./deliver.js";
import type { PullRequest } from "./github.js";
import type { GoReply } from "./holding.js";
import { readPlans, type PlanRead } from "./plans.js";
import { backInLine, backlogText, goLineText, goText, goUnstartedText, pmBacklogText, pmGoText, type GoLine } from "./steer.js";
import { idleOf } from "./switch.js";
import type { T3Runner } from "./t3.js";

/**
 * The threads a limit pause's own resume will still reach (0086/E): a board record's agents not yet resumed (each gets its resume text, directly or after the
 * PM's `braid resume --limit`); a `braid pause --provider` record's pausing thread, which its resume asks. None without a limit.
 */
export function limitReaches(limit: Pause | undefined): Set<string> {
  if (limit === undefined) {
    return new Set();
  }
  if (limit.by !== "board") {
    return new Set(limit.thread === "" ? [] : [limit.thread]);
  }
  // An agent its resume already reached (`resumed`, a half-done resume still retried for the others) gets no second one.
  const resumed = new Set(limit.resumed ?? []);
  return new Set((limit.targets ?? []).filter((t) => t.kind !== "pm" && !resumed.has(t.thread)).map((t) => t.thread));
}

/** Where a released agent stands. */
export interface Standing {
  /** The provider a limit pause under the hold still waits for, when its resume reaches this thread. */
  readonly limit: string | null;
  /** Nobody has started the braid. */
  readonly unstarted: boolean;
  /** The braid's place in its programme's line. */
  readonly line: GoLine | null;
}

/** The go text of one thread: a coordinator of a braid never started, or back in the line, is not told to go on. */
export function releasedText(braid: string, t: Pick<PauseTarget, "kind" | "item">, s: Standing): string {
  const stays = t.kind === "coordinator" && s.limit === null;
  return stays && s.unstarted ? goUnstartedText(braid, "user") : stays && s.line !== null ? goLineText(braid, s.line, "user") : goText(t, braid, "user", s.limit);
}

/** The braid's place in a running programme's line (0171), or null. */
export function lineOf(plans: readonly PlanRead[], braid: string): GoLine | null {
  const read = plans.find((r) => r.plan !== null && planRuns(r.plan) && r.plan.queue.some((e) => e.braid === braid));
  return read?.plan == null ? null : { braid, slug: read.slug, place: read.plan.queue.findIndex((e) => e.braid === braid) + 1, moved: false };
}

/** What the braids are read from: their briefs, the PRs that move their status, and a lifecycle to fall back on. */
export interface Read {
  readonly braids: readonly Braid[];
  readonly prs: ReadonlyMap<string, PullRequest>;
  readonly lifecycle?: ReadonlyMap<string, Lifecycle> | undefined;
}

/** Never started as `sendGo` reads it: the whole record and the PRs over the stored words, strands too. */
const unstartedIn = (read: Read, braid: string, life: ReadonlyMap<string, Lifecycle>): boolean =>
  idleOf(read.braids.filter((b) => b.number === braid).map((b) => withStatuses(b, life, read.prs))).get(braid) === "unstarted";

/** A wake to the coordinator of a braid nobody has started: true whether or not it was held, and it takes back no go. */
export const WAKE_UNSTARTED = "Its braid is not started yet, and this wake is no Start: go on with any planning; start its items only on your PM's or the user's Start.";

/** What a wake says instead of "go on" to a coordinator that must stay put; null for one that may go on. */
export async function stayPut(root: string, braid: string, read: Read): Promise<string | null> {
  if (unstartedIn(read, braid, await loadLifecycleAsync(root))) {
    return WAKE_UNSTARTED;
  }
  const line = lineOf(await readPlans(root).catch(() => []), braid);
  return line === null ? null : backInLine(line);
}

export interface Sender {
  readonly t3: T3Runner;
  /** The read of the public holds before each decision (tests). */
  readonly prime?: ((root: string) => Promise<unknown>) | undefined;
  readonly warn?: ((line: string, once: string) => void) | undefined;
  /** The read of the plans before each decision, rejecting when they can't be read (tests). */
  readonly plans?: ((root: string) => Promise<readonly PlanRead[]>) | undefined;
}

/** What came of the go texts sent late: the threads a text reached, the sends T3 refused, and the FYIs the board shows for those. */
export interface Outcome {
  readonly told: Set<string>;
  readonly failed: GoReply["failed"][number][];
  readonly fyis: Set<string>;
}
export const outcome = (): Outcome => ({ told: new Set(), failed: [], fyis: new Set() });

/** The holds again: a release in another process (`braid release`) since counts at once. */
export async function reread(s: Sender, root: string): Promise<void> {
  const prime = (): Promise<unknown> => (s.prime ?? primeHolds)(root).catch(() => undefined);
  await prime();
  // A failed read is tried once more: taken as unknown, a release at this moment would get no go after its hold text.
  if (loadPublicHolds(root).note !== null) {
    await prime();
  }
}

/** The records a go text is decided on; null while the hold file is unreadable: then no go text goes (0086/F). */
export function knownRecords(s: Sender, root: string): readonly Pause[] | null {
  const { pauses, note } = knownPauses(root);
  if (note !== null) {
    s.warn?.(`the hold file is unreadable, so no go text is sent (${note})`, `no go ${root} ${note}`);
  }
  return pauses;
}

/**
 * The holds of these braids as they are now, and the plans they were read from: read again, as after a Go no copy of a moment ago
 * counts. Null when the plans can't be read: a programme's hold may be in them, so then nothing is sent.
 */
export async function holdsNow(s: Sender, root: string, records: readonly Pause[], braids: readonly string[], at: Date): Promise<{ readonly holds: Map<string, Pause>; readonly plans: readonly PlanRead[] } | null> {
  const plans = await (s.plans ?? ((r: string) => readPlans(r, true)))(root).catch((error: unknown) => {
    const why = error instanceof Error ? error.message : String(error);
    s.warn?.(`the plans can't be read, so no go text is sent (${why})`, `no plans ${root} ${why}`);
    return null;
  });
  return plans === null ? null : { holds: holdsOf(records, plans, at, factsIn(root, braids)), plans };
}

/**
 * The whole record as it is now, braids' and strands' entries (`braid backlog`, `braid drop` and `braid start` may run in another
 * process), over `before` for what a failed read leaves out.
 */
async function lifeNow(root: string, before: ReadonlyMap<string, Lifecycle> = new Map()): Promise<ReadonlyMap<string, Lifecycle>> {
  const fresh = await loadLifecycleAsync(root).catch(() => undefined);
  return new Map([...before, ...(fresh ?? [])]);
}

/** The PM of the running programme that lists this braid, from the plans; null when none does or they can't be read. */
async function pmOfBraid(root: string, item: string): Promise<string | null> {
  const plans = await readPlans(root).catch((): readonly PlanRead[] => []);
  const read = plans.find((r) => r.plan !== null && planRuns(r.plan) && [...r.plan.queue, ...r.plan.rows].some((e) => e.braid === item.slice(0, 4)));
  return read?.plan?.thread ?? null;
}

/** Sends one go or backlog text; one T3 refuses twice shows as an FYI on the board (`reportUnreached`). */
async function sendLate(s: Sender, root: string, to: { readonly item: string; readonly kind: PauseTarget["kind"]; readonly thread: string }, text: string, came?: Outcome): Promise<void> {
  const out = await deliver(s.t3, root, to.thread, text);
  if (out.ok) {
    came?.told.add(to.thread);
    return;
  }
  s.warn?.(`a send to ${to.thread.slice(0, 8)} failed (${out.reason})`, `send ${to.thread} ${out.reason}`);
  const fyi = isArchived(out.reason) ? null : reportUnreached(root, { failed: [{ ...to, reason: out.reason }], viaCoordinator: [] }, await pmOfBraid(root, to.item));
  came?.failed.push({ ...to, reason: out.reason });
  if (fyi !== null) {
    came?.fyis.add(fyi);
  }
}

/**
 * One thread's go, late: after a hold text to it (0086/E), or owed since a killed process. Nothing while the braid is held. A limit
 * pause the Go put back keeps its own threads waiting (`limitReaches`). A braid the record now says is Dropped gets nothing, and one
 * in the backlog the backlog text, not a go: its release resumes nothing. `held`: the thread is still owed its go. `own`: the caller
 * sent the hold text that was in flight.
 */
export async function lateGo(s: Sender, root: string, braid: string, t: PauseTarget, read: () => Read, at: Date, own = false, came?: Outcome): Promise<"held" | "done"> {
  await reread(s, root);
  const all = knownRecords(s, root);
  const now = all === null ? null : await holdsNow(s, root, all, [braid], at);
  if (all === null || now === null || now.holds.has(braid)) {
    return "held";
  }
  const limit = all.find((q) => q.braid === braid && reasonOf(q) === "limit");
  const waiting = limitReaches(limit).has(t.thread) ? (limit?.provider ?? null) : null;
  const known = read();
  const life = await lifeNow(root, known.lifecycle);
  // The braid's own entry: only its move puts a braid in the backlog or drops it (`statusOf`).
  const moved = lastMove(life.get(braid))?.kind;
  if (moved !== "dropped") {
    // A braid back in its programme's line is told to start nothing (0171).
    const line = lineOf(now.plans, braid);
    const unstarted = t.kind === "coordinator" && waiting === null && unstartedIn(known, braid, life);
    await sendLate(s, root, { item: t.item, kind: t.kind, thread: t.thread }, moved === "backlog" ? backlogText(braid, null) : releasedText(braid, t, { limit: waiting, unstarted, line }), came);
  }
  settleOwed(root, [braid], t.thread, own);
  return "done";
}

/** A PM's late go: one text naming the braids of `braids` whose hold is gone, with their places. Returns the braids still held. */
export async function latePmGo(s: Sender, root: string, thread: string, braids: readonly string[], at: Date, own = false, came?: Outcome): Promise<readonly string[]> {
  await reread(s, root);
  const pauses = knownRecords(s, root);
  if (pauses === null) {
    return braids;
  }
  const now = await holdsNow(s, root, pauses, braids, at);
  if (now === null) {
    return braids;
  }
  const { holds, plans } = now;
  const released = braids.filter((b) => !holds.has(b));
  if (released.length > 0) {
    const limited = released.flatMap((b) => {
      const l = pauses.find((q) => q.braid === b && reasonOf(q) === "limit");
      return l?.provider == null ? [] : [{ braid: b, provider: l.provider }];
    });
    const life = await lifeNow(root);
    const moved = (kind: "backlog" | "dropped") => (b: string): boolean => lastMove(life.get(b))?.kind === kind;
    const backlog = released.filter(moved("backlog"));
    const go = released.filter((b) => !moved("backlog")(b) && !moved("dropped")(b));
    const to = (list: readonly string[]) => ({ item: list.join(","), kind: "pm" as const, thread });
    if (backlog.length > 0) {
      await sendLate(s, root, to(backlog), pmBacklogText(backlog, null), came);
    }
    if (go.length > 0) {
      await sendLate(s, root, to(go), pmGoText(go, null, "user", limited.filter((l) => go.includes(l.braid)), go.flatMap((b) => lineOf(plans, b) ?? [])), came);
    }
    settleOwed(root, released, thread, own);
  }
  return braids.filter((b) => holds.has(b));
}

/**
 * The go texts still owed for these braids (null: all) whose hold is gone and that no other process is sending (0190/L): the running
 * board's at each refresh, and a second release's. A braid that is Done or Dropped by now is owed none: nobody is told to go on.
 */
export async function sendOwed(s: Sender, root: string, braids: readonly string[] | null, read: (braids: readonly string[]) => Read, at: Date = new Date()): Promise<Outcome> {
  const came = outcome();
  const due = owedGoes(root).filter((o) => braids === null || braids.includes(o.braid));
  if (due.length === 0) {
    return came;
  }
  await reread(s, root);
  const pauses = knownRecords(s, root);
  const now = pauses === null ? null : await holdsNow(s, root, pauses, due.map((o) => o.braid), at);
  const free = [...new Set(due.filter((o) => now !== null && !now.holds.has(o.braid)).map((o) => o.braid))];
  if (free.length === 0) {
    return came;
  }
  const { claimed, done } = claimOwed(root, free, true);
  try {
    const known = read(free);
    const life = await lifeNow(root, known.lifecycle);
    const over = free.filter((braid) => lastMove(life.get(braid))?.kind === "dropped" || known.braids.some((b) => b.number === braid && finished(withStatuses(b, life, known.prs).brief.status)));
    settleOwed(root, over);
    const pms = new Map<string, Owed[]>();
    for (const o of claimed.filter((c) => !over.includes(c.braid))) {
      if (o.kind === "pm") {
        pms.set(o.thread, [...(pms.get(o.thread) ?? []), o]);
      } else {
        await lateGo(s, root, o.braid, { thread: o.thread, kind: o.kind, item: o.item }, () => known, at, false, came);
      }
    }
    for (const [thread, theirs] of pms) {
      await latePmGo(s, root, thread, theirs.map((o) => o.braid).sort(), at, false, came);
    }
    return came;
  } finally {
    done();
  }
}

/** Why no go is sent to a thread T3 shows as archived. */
export const ARCHIVED = "its thread is archived";
/** Whether a thread wasn't told because it is archived (the words above, or T3's own refusal): nobody works there, so nobody waits for the go. */
export const isArchived = (reason: string): boolean => /\barchived\b/i.test(reason);

/**
 * Makes a go that did not reach everyone visible on the board (0156): one FYI request (a look, blocking nothing) on the first braid
 * concerned, naming the braid ids and thread ids only (requests are public), who was told instead and what the user does about it.
 * Nothing when every thread got its go, or only archived ones didn't. `pm`: the PM's thread, which the FYI's "Open asking thread"
 * opens; without one it opens the thread that wasn't told. A request that can't be written is not an error here: the command output
 * and the exit code already say it.
 */
export function reportUnreached(root: string, reply: Pick<GoReply, "failed" | "viaCoordinator">, pm: string | null, now: Date = new Date()): string | null {
  const failed = reply.failed.filter((f) => !isArchived(f.reason));
  const first = failed[0];
  if (first === undefined) {
    return null;
  }
  // Requests are public: braid ids and thread ids and fixed words only. T3's own reason (it may carry a path or a host name) stays in the command output.
  const lines = failed.map((f) => {
    const to = reply.viaCoordinator.find((v) => v.thread === f.thread)?.coordinator;
    return `- ${f.item} ${f.kind} (thread ${f.thread})${to === undefined ? "" : `: its coordinator was told instead (thread ${to})`}`;
  });
  const id = /^\d{4}/.exec(first.item)?.[0] ?? first.item;
  const wait = [...new Set(failed.filter((f) => !reply.viaCoordinator.some((v) => v.thread === f.thread)).map((f) => f.item))];
  // The PM itself not told, or no PM: the user writes to the thread the link opens.
  const todo =
    wait.length === 0
      ? "nothing, the coordinator goes on with it."
      : pm === null
        ? `open the thread (the button below) and write: "${first.item} is released, go on".`
        : `open the PM's thread (the button below) and write: "${wait.join(", ")} ${wait.length === 1 ? "is" : "are"} released, but the message didn't arrive. Get the work going again."`;
  const context = [`**What happened:** the hold is released, but T3 refused the message that says so (tried twice). These agents may still be waiting:\n\n${lines.join("\n")}`, `**What to do:** ${todo}`].join("\n\n");
  try {
    return openRequest(root, { id, kind: "look", text: wait.length === 0 ? `${id} is released; one agent was told through its coordinator` : `${id} is released, but not every agent heard it`, context, at: now.toISOString(), thread: pm ?? first.thread }).handle;
  } catch {
    return null;
  }
}
