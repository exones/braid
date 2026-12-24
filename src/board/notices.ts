// One notice window per thread (0108, docs/board.md "Wakes"): the board's notices to a thread (wakes, answers, reminders, nudges, a
// limit resume) go out as at most one message per window (2 minutes). It wraps the T3 runner the notice senders use:
//   - a `thread send` is not sent at once but queued, and answers `queued` (held, not delivered), which every sender treats as "not
//     yet", not as a failure;
//   - `flush` (end of each refresh, or a short timer for a send outside a refresh) sends each thread's queued notices as ONE message,
//     one line each, when the thread had no board message in the last window; with the window open the queue is dropped: the
//     senders ask again at the next refresh, since nothing was recorded (the record is the queue);
//   - right after the combined send, each of its notices whose sender gave a `sent` callback has it called, so the sender records its
//     mark at once and a board that stops before the next refresh doesn't send it again (0190/B). Each notice is also remembered as
//     delivered for a while: a sender that asks again is answered "sent" without a second message. One whose combined send FAILED is answered with that failure on its
//     next ask (status and stderr as T3 gave them), so its own failure handling runs (the resume's `failedSince` and push, the
//     wake's "answer not delivered"); the ask after that queues again: the retry at each refresh;
//   - `direct` (the page's own answer and Retry, a user's click) sends at once, outside the window, and counts as the thread's last
//     message. The same notice still waiting here (queued, or taken by a flush that hasn't come to its thread) is taken out; one
//     being sent right now is waited for; one that went, its mark perhaps still being written, is answered "sent". Not sent twice;
//   - a notice may come with a check (`NoticeCheck`): asked right before its send whether it still holds. One that doesn't (its answer was
//     changed meanwhile, 0194/B) is dropped, or answered `queued` by `direct`, and its sender asks again with the text that holds now;
//   - a thread T3 says doesn't exist (`threadGone`) is given up after GONE_TRIES failed sends: one line in the log says who wasn't told
//     what, and until the board restarts its notices are answered with that failure without a send. A `direct` send that goes through
//     ends that. Any other failure is retried for as long as its sender asks.
//   - with the threads' queues known (0196/A: signed in to T3 and its database read), a combined send whose thread still has the
//     gate's last message waiting edits that message (`t3_queue` edit) to hold the old and new notices; a newer notice about the same
//     request (`about`) replaces the older one. An edit T3 refuses is followed by a send, and so are notices that would get ahead of
//     another message of the board's own (a pause, a hold, a Go) waiting behind that one. The message's run id and notices are kept in
//     `.braid/gate.json`, which only the gate writes, so a restart doesn't lead to a second message.
// Other T3 calls pass through. One flush runs at a time.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ensureStateDir, mainCheckout } from "../braids/requests.js";
import { renameRetry } from "../braids/state.js";
import type { McpClient } from "../t3mcp/client.js";
import { waitingIn, type QueueSource } from "../usage/t3queue.js";
import type { T3CallOptions, T3Result, T3Runner } from "./t3.js";
import { isWorklistText } from "./worklist.js";

export const NOTICE_WINDOW_MS = 2 * 60_000;
/** How long a delivered (or failed) notice waits for its sender to ask again. */
const REMEMBER_MS = 10 * 60_000;
const QUEUED: T3Result = { status: 1, stdout: "", stderr: "queued: the thread's notice window", queued: true };

/** How many sends to a thread T3 says doesn't exist are tried before the gate gives it up. */
export const GONE_TRIES = 3;

/**
 * The gate's runner: a `T3Runner` whose queued send answers `queued`, and calls `options.sent` right after it went out. A runner that
 * sends at once (every other `T3Runner`) ignores `sent`, so the sender still acts on a successful result itself.
 */
export type NoticeRunner = T3Runner;

/** What a notice's sender is asked and told around the send. */
export interface NoticeCheck {
  /** What the notice is about, in place of its text (`identity`): the memory of what went must not take one answer for another whose message reads the same. */
  readonly key?: string;
  /** Asked right before the send: whether the notice still holds. */
  readonly due: () => Promise<boolean>;
  /** The send that `due` allowed failed. */
  readonly lost: () => void;
}

const holds = async (check: NoticeCheck | undefined): Promise<boolean> => check === undefined || (await check.due().catch(() => false));

/**
 * Whether T3 says the thread a send went to doesn't exist: a line that starts "The thread was not found" or "Thread <id> was not
 * found", T3's two sentences for it. Not one about another thread ("The calling thread was not found") nor "… was not found in project
 * …" (the thread may be another project's).
 */
export const threadGone = (r: Pick<T3Result, "stdout" | "stderr">): boolean => /^\s*(?:error: )?(?:The thread|Thread \S+) was not found\b(?! in project)/im.test(`${r.stderr}\n${r.stdout}`);

export interface NoticeGate {
  /** The runner the notice senders use. */
  readonly run: NoticeRunner;
  /** A send that doesn't wait for the window (the user's click): sent now, answered with T3's own result. */
  readonly direct: NoticeRunner;
  /** Sends what is queued, one message per thread whose window is closed. */
  flush(now: Date): Promise<void>;
}

/** The gate's last message to a thread that T3 queued: its run id and its notices, each as `[about, text]`. */
export interface GateMessage {
  readonly run: string;
  readonly items: readonly (readonly [string, string])[];
}

export interface GateMemory {
  read(root: string, thread: string): GateMessage | null;
  write(root: string, thread: string, message: GateMessage): void;
}

/** The gate's own file: only the gate writes it (`broke.json` is rewritten whole by the signals' commit, which would undo a write). */
const gateFile = (root: string): string => join(mainCheckout(root), ".braid", "gate.json");

const readGate = (file: string): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {}; // none, or a broken file: a send as if there were none
  }
};

export const gateMemory: GateMemory = {
  read(root, thread) {
    const m = readGate(gateFile(root))[thread] as Partial<GateMessage> | undefined;
    return typeof m?.run === "string" && Array.isArray(m.items) ? (m as GateMessage) : null;
  },
  write(root, thread, message) {
    const file = gateFile(root);
    const next = { ...readGate(file), [thread]: message };
    ensureStateDir(dirname(file));
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`);
    renameRetry(tmp, file);
  },
};

/** What the gate needs to keep one message of its own waiting in a thread. */
export interface GateQueue {
  readonly view: QueueSource;
  /** The signed-in client, or null: `t3_queue` is only there. */
  readonly mcp: () => McpClient | null;
  /** `.braid/gate.json` unless given. */
  readonly memory?: GateMemory;
}

/** T3's limit of a queued message's text. */
const MAX_TEXT = 100_000;

/** The waiting message's notices and the new ones, which replace the earlier send's about the same thing; one send's own all stay. */
const mergeItems = (had: GateMessage["items"], batch: GateMessage["items"]): GateMessage["items"] => {
  const fresh = new Set(batch.map(([about]) => about));
  return [...had.filter(([about]) => !fresh.has(about)), ...batch];
};

/** The run id `t3 thread send --json` answers with; null when it says none. */
const runOf = (stdout: string): string | null => {
  try {
    const id = (JSON.parse(stdout) as { runId?: unknown } | null)?.runId;
    return typeof id === "string" && id !== "" ? id : null;
  } catch {
    return null;
  }
};

/** The threads' news (0196/C, src/board/news.ts). */
export interface GateNews {
  /** Whether the thread takes news now; asked before a notice's own check, which counts it as on its way. */
  takes(thread: string): boolean;
  /** Leaves a notice that needs no answer in the thread's worklist; false: it is sent as a message. */
  leave(thread: string, news: NonNullable<T3CallOptions["news"]>, text: string, at: Date): Promise<boolean>;
  /** The line a message to the thread ends with while it has news nothing named; `named` once that message went. */
  line(thread: string): { readonly text: string; readonly named: () => Promise<void> } | null;
}

export interface NoticeOptions {
  /** Absent: every combined send is a new message. */
  readonly queue?: GateQueue;
  /** Absent: news is sent like any notice. */
  readonly news?: GateNews;
  readonly windowMs?: number;
  /** The clock of `direct` and the fallback flush. */
  readonly now?: () => Date;
  /** Delay of the fallback flush for a send made outside a refresh; 0: none (tests call `flush`). */
  readonly flushAfterMs?: number;
  readonly warn?: (line: string) => void;
}

/** What identifies a notice: its text without a percentage (the resume ask embeds the usage reading, which moves between two refreshes). */
const identity = (text: string): string => text.replace(/\b\d+(?:\.\d+)?%/g, "#%");

/** The key a notice is remembered by. */
const memoryKey = (thread: string, text: string, check: NoticeCheck | undefined): string => `${thread}\n${check?.key ?? identity(text)}`;

/** The start of a notice, for the log: it names the request or braid it is about. */
const short = (text: string): string => (text.length > 100 ? `${text.slice(0, 100)}…` : text);

/** The thread and text of a `thread send`, else null. */
function sendOf(args: readonly string[], input: string | undefined): { thread: string; text: string } | null {
  if (args[0] !== "thread" || args[1] !== "send" || args[2] === undefined) {
    return null;
  }
  const text = args[3] === "-" ? input : args[3];
  return text === undefined ? null : { thread: args[2], text };
}

/** What a notice's sender wants done once it went, and its check. */
interface Notice {
  readonly sent: (() => Promise<void>) | undefined;
  readonly check: NoticeCheck | undefined;
  /** What it is about (a request's code): a newer notice about the same replaces it in a waiting message. */
  readonly about?: string | undefined;
}

/** A thread's queued notices, by text. */
interface Entry {
  readonly root: string;
  readonly texts: Map<string, Notice>;
}

export function noticeGate(t3: T3Runner, o: NoticeOptions = {}): NoticeGate {
  const windowMs = o.windowMs ?? NOTICE_WINDOW_MS;
  const clock = o.now ?? (() => new Date());
  const queue = new Map<string, Entry>();
  const lastSent = new Map<string, number>();
  const delivered = new Map<string, number>();
  /** Notices of a combined send that failed, by key: the failure their sender is told at its next ask. */
  const failed = new Map<string, { until: number; result: T3Result }>();
  /** Failed sends per thread T3 said doesn't exist; and, once given up, that failure. */
  const missing = new Map<string, number>();
  const gone = new Map<string, T3Result>();
  /** What the running flush took from the queue and hasn't come to yet, by thread. */
  const taken = new Map<string, Entry>();
  /** The combined send under way, by thread, from the first check of its notices on: settles once `delivered` or `failed` says how it went. */
  const flying = new Map<string, Promise<unknown>>();
  let chain: Promise<void> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | null = null;

  /**
   * One thread's notices as one message: added to the gate's waiting one when there is one, else sent. With the queues known, the sent
   * message is remembered while it waits.
   */
  const post = async (thread: string, root: string, notices: readonly (readonly [string, Notice])[]): Promise<T3Result> => {
    const news = o.news?.line(thread) ?? null;
    const texts = [...notices.map(([text]) => text), ...(news === null ? [] : [news.text])];
    /** Named only once a message with the line went. */
    const named = async (result: T3Result): Promise<T3Result> => {
      if (news !== null && result.error === undefined && result.status === 0) {
        await news.named().catch((error: unknown) => o.warn?.(`the news named to ${thread.slice(0, 8)} couldn't be noted (${error instanceof Error ? error.message : String(error)})`));
      }
      return result;
    };
    const client = o.queue?.mcp() ?? null;
    const view = client === null ? null : (o.queue?.view() ?? null);
    if (client === null || view === null) {
      return named(await t3(root, ["thread", "send", thread, "-"], texts.join("\n")));
    }
    const memory = o.queue?.memory ?? gateMemory;
    const batch = [...notices.map(([text, n]) => [n.about ?? identity(text), text] as const), ...(news === null ? [] : [["news", news.text] as const])];
    const remember = (run: string, items: GateMessage["items"]): void => {
      try {
        memory.write(root, thread, { run, items });
      } catch (error) {
        o.warn?.(`the waiting message to ${thread.slice(0, 8)} couldn't be noted (${error instanceof Error ? error.message : String(error)})`);
      }
    };
    const had = memory.read(root, thread);
    // Read anew: a pause or a hold sent a moment ago must show. An edit puts the new notices where the old message stands, so it is
    // made only when no other message of the board's own (no sender thread) waits behind it: a resume must not get ahead of its pause.
    // The worklist message (0196/B) doesn't count: it is true at any moment, so its place among the notices doesn't matter.
    const lane = had === null ? [] : (waitingIn(o.queue?.view(true), thread)?.messages.filter((m) => m.lane === "message") ?? []);
    const at = lane.findIndex((m) => m.run === had?.run);
    if (had !== null && at >= 0 && !lane.slice(at + 1).some((m) => m.writer === "other" && !isWorklistText(m.text))) {
      const items = mergeItems(had.items, batch);
      const merged = items.map(([, text]) => text).join("\n");
      if (merged.length <= MAX_TEXT) {
        try {
          await client.callTool("t3_queue", { action: "edit", threadId: thread, queuedRunId: had.run, text: merged });
          remember(had.run, items);
          return named({ status: 0, stdout: "", stderr: "" });
        } catch {
          // It has just left the queue, or T3 refuses: a message of its own. So too when only the answer to an edit T3 made is lost:
          // the thread then reads these notices twice, never zero times.
        }
      }
    }
    const result = await t3(root, ["thread", "send", thread, "-", "--json"], texts.join("\n"));
    const run = result.error === undefined && result.status === 0 ? runOf(result.stdout) : null;
    if (run !== null) {
      remember(run, batch);
    }
    return named(result);
  };

  /** Sends one thread's notices as one message and remembers how it went; true when it was delivered. */
  const sendTo = async (thread: string, root: string, notices: readonly (readonly [string, Notice])[], at: Date): Promise<boolean> => {
    const texts = notices.map(([text]) => text);
    let result: T3Result;
    try {
      result = await post(thread, root, notices);
    } catch (error) {
      result = { status: 1, stdout: "", stderr: error instanceof Error ? error.message : String(error) };
    }
    if (result.error !== undefined || result.status !== 0) {
      for (const [text, { check }] of notices) {
        failed.set(memoryKey(thread, text, check), { until: at.getTime() + REMEMBER_MS, result });
      }
      const why = (result.stderr.trim().split("\n")[0] ?? "") || result.error?.message || "t3 failed";
      const tries = threadGone(result) ? (missing.get(thread) ?? 0) + 1 : 0;
      if (tries > 0) {
        missing.set(thread, tries);
      }
      if (tries >= GONE_TRIES) {
        gone.set(thread, result);
        o.warn?.(`gave up on the thread ${thread} after ${tries} tries (${why}); it wasn't told: ${texts.map(short).join(" | ")}`);
      } else {
        o.warn?.(`a notice to ${thread.slice(0, 8)} failed (${why}); retrying at each refresh`);
      }
      return false;
    }
    lastSent.set(thread, at.getTime());
    missing.delete(thread);
    for (const [text, { check }] of notices) {
      delivered.set(memoryKey(thread, text, check), at.getTime() + REMEMBER_MS);
    }
    return true;
  };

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
    taken.clear();
    for (const [thread, e] of jobs) {
      taken.set(thread, e);
    }
    const marks: Promise<void>[] = [];
    for (const [thread, e] of jobs) {
      taken.delete(thread);
      const last = lastSent.get(thread);
      if (last !== undefined && at.getTime() - last < windowMs) {
        continue;
      }
      if (e.texts.size === 0) {
        continue;
      }
      /** The notices that went; none when the send failed or none still held. */
      const going = (async () => {
        const due: [string, Notice][] = [];
        for (const [text, notice] of e.texts) {
          if (await holds(notice.check)) {
            due.push([text, notice]);
          }
        }
        if (due.length === 0 || (await sendTo(thread, e.root, due, at))) {
          return due.map(([, notice]) => notice);
        }
        for (const [, notice] of due) {
          notice.check?.lost();
        }
        return [];
      })();
      flying.set(thread, going);
      let went: Awaited<typeof going>;
      try {
        went = await going;
      } finally {
        flying.delete(thread);
      }
      if (went.length === 0) {
        continue;
      }
      // The marks are written while the next threads are sent to: a slow write holds no other thread's notices.
      marks.push(
        (async () => {
          for (const { sent } of went) {
            try {
              await sent?.();
            } catch (error) {
              o.warn?.(`a delivered notice to ${thread.slice(0, 8)} couldn't be recorded yet (${error instanceof Error ? error.message : String(error)})`);
            }
          }
        })(),
      );
    }
    await Promise.all(marks);
  };
  /** One flush at a time: the end-of-refresh flush and the fallback timer never send to one thread together. */
  const flush = (at: Date): Promise<void> => (chain = chain.then(() => doFlush(at)));

  const direct: NoticeRunner = async (root, args, input, options) => {
    const check = options?.check;
    const s = sendOf(args, input);
    if (s !== null) {
      const key = memoryKey(s.thread, s.text, check);
      // Not sent yet: this send replaces it. If this one fails, the record still owes it and its sender asks again.
      for (const texts of [queue.get(s.thread)?.texts, taken.get(s.thread)?.texts]) {
        for (const [text] of [...(texts ?? [])].filter(([t, n]) => memoryKey(s.thread, t, n.check) === key)) {
          texts?.delete(text);
        }
      }
      // Whatever is on its way to the thread arrives first; what it said may change what this one should say.
      await flying.get(s.thread);
      if (delivered.has(key)) {
        return { status: 0, stdout: "", stderr: "" };
      }
      if (!(await holds(check))) {
        return QUEUED;
      }
      if (options?.news !== undefined && o.news?.takes(s.thread) === true && (await o.news.leave(s.thread, options.news, s.text, clock()))) {
        return { status: 0, stdout: "", stderr: "" };
      }
    }
    const r = await t3(root, args, input, options);
    if (s !== null && r.error === undefined && r.status === 0) {
      lastSent.set(s.thread, clock().getTime());
      missing.delete(s.thread);
      gone.delete(s.thread);
    }
    return r;
  };

  const run: NoticeRunner = async (root, args, input, options) => {
    const check = options?.check;
    const s = sendOf(args, input);
    if (s === null) {
      return t3(root, args, input, options);
    }
    const key = memoryKey(s.thread, s.text, check);
    if (delivered.delete(key)) {
      return { status: 0, stdout: "", stderr: "" };
    }
    const lost = failed.get(key);
    if (lost !== undefined) {
      failed.delete(key);
      return lost.result;
    }
    const lostThread = gone.get(s.thread);
    if (lostThread !== undefined) {
      return lostThread;
    }
    if (options?.news !== undefined && o.news?.takes(s.thread) === true && (await holds(check))) {
      if (await o.news.leave(s.thread, options.news, s.text, clock())) {
        return { status: 0, stdout: "", stderr: "" };
      }
      check?.lost(); // it couldn't be written: only queued now, not on its way
    }
    const e = queue.get(s.thread) ?? { root, texts: new Map() };
    e.texts.set(s.text, { sent: options?.sent, check, about: options?.about });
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
