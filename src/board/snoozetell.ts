// The board tells the askers of a snooze (0183/C, docs/board.md "Snooze"): at each refresh, for each snooze still ahead, the asking
// thread of a snoozed question gets one message, and so does the PM that forwarded it. A programme's snooze is told once to its PM
// and once to each thread with a question of it open. A T3 approval's thread can't read a message and gets none. Nothing is sent
// when a snooze ends or is brought back.
//
// As the wake: send first, record after. The `told` event in the snooze file is the memory, so a board that restarts sends only what
// is still untold, and a second board of the project reads it after its fetch. A failed send records nothing and is tried at the next
// refresh; a send delivered whose record failed is kept for the board's life and recorded again without sending.
import { handleOf, isT3Request, loadRecordAsync, type Request } from "../braids/requests.js";
import { isTold, lastOf, programmeSnoozeMessage, snoozeMessage, type SnoozeFile } from "../braids/snooze.js";
import { loadSnoozes, primeSnoozes, snoozeOffThread } from "../braids/snoozes.js";
import type { Good } from "./feed.js";
import type { PlanRead } from "./plans.js";
import { programmeOfRequest } from "./snoozed.js";
import type { T3Runner } from "./t3.js";
import type { Waker } from "./wake.js";

/** One message owed: to `thread`, for the snooze of `of` recorded at `for`. */
export interface Tell {
  readonly of: string;
  readonly for: string;
  readonly thread: string;
  readonly message: string;
}

/** The threads a question's snooze reaches: its asker, and the PM that forwarded it; none for a T3 approval. */
const threadsOf = (r: Request): string[] => (isT3Request(r) ? [] : [...(r.thread === null ? [] : [r.thread]), ...(r.forwarded !== undefined && r.pm !== undefined ? [r.pm] : [])]);

/**
 * The messages owed now (pure): per snooze file whose last user event snoozes until a time still ahead, every thread it reaches that
 * its `told` events don't name for that event. `asked` are the open requests the user sees (the Questions panel's), by code.
 */
export function owedTells(files: ReadonlyMap<string, SnoozeFile>, asked: readonly Request[], plans: readonly PlanRead[] | undefined, now: Date): Tell[] {
  const out: Tell[] = [];
  for (const f of files.values()) {
    const e = lastOf(f);
    if (e === null || e.until === null || Date.parse(e.until) <= now.getTime()) {
      continue;
    }
    const told = new Set(f.events.filter(isTold).filter((t) => t.for === e.at).map((t) => t.told));
    const owe = (thread: string, message: string): void => {
      if (!told.has(thread) && !out.some((t) => t.of === f.of && t.thread === thread)) {
        out.push({ of: f.of, for: e.at, thread, message });
      }
    };
    const slug = /^pm\/(.+)$/.exec(f.of)?.[1];
    if (slug === undefined) {
      const r = asked.find((x) => x.code === f.of);
      for (const thread of r === undefined ? [] : threadsOf(r)) {
        owe(thread, snoozeMessage(handleOf(r as Request), e.until));
      }
      continue;
    }
    const pm = plans?.find((p) => p.slug === slug)?.plan?.thread ?? null;
    if (pm !== null) {
      owe(pm, programmeSnoozeMessage(slug, e.until));
    }
    // Each other thread with a question of the programme open: one message naming its questions.
    const mine = asked.filter((r) => programmeOfRequest(r, plans) === slug);
    const byThread = new Map<string, Request[]>();
    for (const r of mine) {
      for (const thread of threadsOf(r)) {
        byThread.set(thread, [...(byThread.get(thread) ?? []), r]);
      }
    }
    for (const [thread, rs] of byThread) {
      if (thread !== pm) {
        owe(thread, snoozeMessage(rs.map(handleOf).join(", "), e.until));
      }
    }
  }
  return out;
}

/** Sends delivered whose `told` event isn't recorded yet: `<root> <of> <for> <thread>`. */
const sent = new Set<string>();
/** By project, the telling under way: the refresh's and a click's go one after the other, so no thread is told twice. */
const telling = new Map<string, Promise<unknown>>();

export function snoozeTeller(t3: T3Runner): Waker {
  return async ({ root, good }, at, warn) => void (await tellSnoozes(t3, root, good, at, warn));
}

/** Sends the messages owed now, or those of the one snooze `only` is of; how many of them are still owed to a thread that can hear one. */
export function tellSnoozes(t3: T3Runner, root: string, good: Good, at: Date, warn: (line: string, once?: string) => void, only?: string): Promise<number> {
  const mine = (telling.get(root) ?? Promise.resolve()).catch(() => undefined).then(() => tellNow(t3, root, good, at, warn, only));
  telling.set(root, mine);
  return mine;
}

async function tellNow(t3: T3Runner, root: string, good: Good, at: Date, warn: (line: string, once?: string) => void, only: string | undefined): Promise<number> {
  let left = 0;
  const shown = new Set(good.board.questions.map((q) => q.code));
  if (only !== undefined) {
    // A click's snooze was recorded a moment ago, perhaps by another board, and no refresh has read it yet.
    await primeSnoozes(root);
  }
  const files = [...loadSnoozes(root).files].filter(([of]) => only === undefined || of === only);
  if (files.length === 0) {
    return 0;
  }
  const asked = (await loadRecordAsync(root)).requests.filter((r) => r.state === "open" && shown.has(r.code));
  const states = good.t3.states;
  for (const tell of owedTells(new Map(files), asked, good.sig.plans, at)) {
    const key = `${root} ${tell.of} ${tell.for} ${tell.thread}`;
    // An archived thread hears nothing; T3 unread: try at the next refresh.
    if (states?.get(tell.thread) === "archived") {
      continue;
    }
    left++;
    if (good.t3.status.state !== "ok") {
      continue;
    }
    if (!sent.has(key)) {
      const out = await t3(root, ["thread", "send", tell.thread, tell.message]);
      if (out.queued === true) {
        continue;
      }
      if (out.error !== undefined || out.status !== 0) {
        const why = (out.stderr.trim().split("\n")[0] ?? "") || out.error?.message || "t3 failed";
        warn(`the snooze message of ${tell.of} failed (${why}); retrying at each refresh`, `snooze ${tell.of}`);
        continue;
      }
      sent.add(key);
    }
    try {
      await snoozeOffThread({ told: true, args: [root, tell.of, tell.for, [tell.thread], at.toISOString()] });
      sent.delete(key);
      left--;
    } catch (error) {
      warn(`the snooze message of ${tell.of} couldn't be recorded (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`, `record snooze ${tell.of}`);
    }
  }
  return left;
}
