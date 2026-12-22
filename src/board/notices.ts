// One notice window per thread (0108, docs/board.md "Wakes"): the board's notices to a thread (wakes, answers, reminders, nudges, a
// limit resume) go out as at most one message per window (2 minutes). It wraps the T3 runner the notice senders use:
//   - a `thread send` is not sent at once but queued, and answers `queued` (held, not delivered), which every sender treats as "not
//     yet", not as a failure;
//   - `flush` (end of each refresh, or a short timer for a send outside a refresh) sends each thread's queued notices as ONE message,
//     one line each, when the thread had no board message in the last window; with the window open the queue is dropped: the
//     senders ask again at the next refresh, since nothing was recorded (the record is the queue);
//   - after the combined send, each of its notices is remembered as delivered for a while: the sender that asks again (and records
//     its mark) is answered "sent" without a second message. One whose combined send FAILED is answered with that failure on its
//     next ask (status and stderr as T3 gave them), so its own failure handling runs (the resume's `failedSince` and push, the
//     wake's "answer not delivered"); the ask after that queues again: the retry at each refresh;
//   - `direct` (the page's own answer and Retry, a user's click) sends at once, outside the window, and counts as the thread's last
//     message.
// Other T3 calls pass through. One flush runs at a time.
import type { T3Result, T3Runner } from "./t3.js";

export const NOTICE_WINDOW_MS = 2 * 60_000;
/** How long a delivered (or failed) notice waits for its sender to ask again. */
const REMEMBER_MS = 10 * 60_000;
const QUEUED: T3Result = { status: 1, stdout: "", stderr: "queued: the thread's notice window", queued: true };

export interface NoticeGate {
  /** The runner the notice senders use. */
  readonly run: T3Runner;
  /** A send that doesn't wait for the window (the user's click): sent now, answered with T3's own result. */
  readonly direct: T3Runner;
  /** Sends what is queued, one message per thread whose window is closed. */
  flush(now: Date): Promise<void>;
}

export interface NoticeOptions {
  readonly windowMs?: number;
  /** The clock of `direct` and the fallback flush. */
  readonly now?: () => Date;
  /** Delay of the fallback flush for a send made outside a refresh; 0: none (tests call `flush`). */
  readonly flushAfterMs?: number;
  readonly warn?: (line: string) => void;
}

/** What identifies a notice: its text without a percentage (the resume ask embeds the usage reading, which moves between two refreshes). */
const identity = (text: string): string => text.replace(/\b\d+(?:\.\d+)?%/g, "#%");

/** The thread and text of a `thread send`, else null. */
function sendOf(args: readonly string[], input: string | undefined): { thread: string; text: string } | null {
  if (args[0] !== "thread" || args[1] !== "send" || args[2] === undefined) {
    return null;
  }
  const text = args[3] === "-" ? input : args[3];
  return text === undefined ? null : { thread: args[2], text };
}

export function noticeGate(t3: T3Runner, o: NoticeOptions = {}): NoticeGate {
  const windowMs = o.windowMs ?? NOTICE_WINDOW_MS;
  const clock = o.now ?? (() => new Date());
  const queue = new Map<string, { root: string; texts: Set<string> }>();
  const lastSent = new Map<string, number>();
  const delivered = new Map<string, number>();
  /** Notices of a combined send that failed, by key: the failure their sender is told at its next ask. */
  const failed = new Map<string, { until: number; result: T3Result }>();
  let chain: Promise<void> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const doFlush = async (at: Date): Promise<void> => {
    for (const memory of [delivered, failed]) {
      for (const [key, v] of memory) {
        if ((typeof v === "number" ? v : v.until) <= at.getTime()) {
          memory.delete(key);
        }
      }
    }
    const jobs = [...queue];
    queue.clear();
    for (const [thread, e] of jobs) {
      const last = lastSent.get(thread);
      if (last !== undefined && at.getTime() - last < windowMs) {
        continue;
      }
      const texts = [...e.texts];
      let result: T3Result;
      try {
        result = await t3(e.root, ["thread", "send", thread, "-"], texts.join("\n"));
      } catch (error) {
        result = { status: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error) };
      }
      if (result.error !== undefined || result.status !== 0) {
        o.warn?.(`a notice to ${thread.slice(0, 8)} failed (${(result.stderr.trim().split("\n")[0] ?? "") || result.error?.message || "t3 failed"}); retrying at each refresh`);
        for (const text of texts) {
          failed.set(`${thread}\n${identity(text)}`, { until: at.getTime() + REMEMBER_MS, result });
        }
        continue;
      }
      lastSent.set(thread, at.getTime());
      for (const text of texts) {
        delivered.set(`${thread}\n${identity(text)}`, at.getTime() + REMEMBER_MS);
      }
    }
  };
  /** One flush at a time: the end-of-refresh flush and the fallback timer never send to one thread together. */
  const flush = (at: Date): Promise<void> => (chain = chain.then(() => doFlush(at)));

  const direct: T3Runner = async (root, args, input) => {
    const r = await t3(root, args, input);
    const s = sendOf(args, input);
    if (s !== null && r.error === undefined && r.status === 0) {
      lastSent.set(s.thread, clock().getTime());
    }
    return r;
  };

  const run: T3Runner = async (root, args, input) => {
    const s = sendOf(args, input);
    if (s === null) {
      return t3(root, args, input);
    }
    const key = `${s.thread}\n${identity(s.text)}`;
    if (delivered.delete(key)) {
      return { status: 0, stdout: "", stderr: "" };
    }
    const lost = failed.get(key);
    if (lost !== undefined) {
      failed.delete(key);
      return lost.result;
    }
    const e = queue.get(s.thread) ?? { root, texts: new Set<string>() };
    e.texts.add(s.text);
    queue.set(s.thread, e);
    if (timer === null && (o.flushAfterMs ?? 1500) > 0) {
      timer = setTimeout(() => {
        timer = null;
        void flush(clock());
      }, o.flushAfterMs ?? 1500);
      timer.unref();
    }
    return QUEUED;
  };
  return { run, direct, flush };
}
