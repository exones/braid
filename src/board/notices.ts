// One notice window per thread (0108, docs/board.md "Wakes"): the board's notices to a thread (wakes, answers, reminders, nudges, a
// limit resume) go out as at most one message per window (2 minutes). It wraps the T3 runner the notice senders use:
//   - a `thread send` is not sent at once but queued, and answers `queued`, which every sender treats as "not yet", not as a failure;
//   - `flush` (end of each refresh, or a short timer for a send outside a refresh, such as the page's answer) sends each thread's
//     queued notices as ONE message, one line each, when the thread had no board message in the last window; with the window open
//     the queue is dropped: the senders ask again at the next refresh, since nothing was recorded (the record is the queue);
//   - after the combined send, each of its notices is remembered as delivered for a while: the sender that asks again (and records
//     its mark) is answered "sent" without a second message.
// So the first notice after a quiet window goes at once, followers within it go together at its end, and a failed combined send
// records nothing and is tried again. Other T3 calls pass through.
import type { T3Result, T3Runner } from "./t3.js";

export const NOTICE_WINDOW_MS = 2 * 60_000;
/** How long a delivered notice waits for its sender to ask again and record it. */
const REMEMBER_MS = 10 * 60_000;
const QUEUED: T3Result = { status: 1, stdout: "", stderr: "queued: the thread's notice window", queued: true };

export interface NoticeGate {
  /** The runner the notice senders use. */
  readonly run: T3Runner;
  /** Sends what is queued, one message per thread whose window is closed. */
  flush(now: Date): Promise<void>;
}

export interface NoticeOptions {
  readonly windowMs?: number;
  /** Delay of the fallback flush for a send made outside a refresh; 0: none (tests call `flush`). */
  readonly flushAfterMs?: number;
  readonly warn?: (line: string) => void;
}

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
  const queue = new Map<string, { root: string; texts: Set<string> }>();
  const lastSent = new Map<string, number>();
  const delivered = new Map<string, number>();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = async (at: Date): Promise<void> => {
    for (const [key, until] of delivered) {
      if (until <= at.getTime()) {
        delivered.delete(key);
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
      try {
        const r = await t3(e.root, ["thread", "send", thread, "-"], texts.join("\n"));
        if (r.error !== undefined || r.status !== 0) {
          o.warn?.(`a notice to ${thread.slice(0, 8)} failed (${(r.stderr.trim().split("\n")[0] ?? "") || r.error?.message || "t3 failed"}); retrying at each refresh`);
          continue;
        }
      } catch (error) {
        o.warn?.(`a notice to ${thread.slice(0, 8)} failed (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`);
        continue;
      }
      lastSent.set(thread, at.getTime());
      for (const text of texts) {
        delivered.set(`${thread}\n${text}`, at.getTime() + REMEMBER_MS);
      }
    }
  };

  const run: T3Runner = async (root, args, input) => {
    const s = sendOf(args, input);
    if (s === null) {
      return t3(root, args, input);
    }
    const key = `${s.thread}\n${s.text}`;
    if (delivered.delete(key)) {
      return { status: 0, stdout: "", stderr: "" };
    }
    const e = queue.get(s.thread) ?? { root, texts: new Set<string>() };
    e.texts.add(s.text);
    queue.set(s.thread, e);
    if (timer === null && (o.flushAfterMs ?? 1500) > 0) {
      timer = setTimeout(() => {
        timer = null;
        void flush(new Date());
      }, o.flushAfterMs ?? 1500);
      timer.unref();
    }
    return QUEUED;
  };
  return { run, flush };
}
