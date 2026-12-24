// The sweep (0196/B, docs/board.md "The worklist"): when more agents' messages than the machine's threshold wait in a PM's or
// coordinator's thread, the board moves them to the thread's worklist file (src/board/worklist.ts), by code, in this order:
//   1. It queues the worklist message and reads the queue back. Where that message landed is the boundary; not found: nothing is swept.
//   2. Every message before it that may be swept is saved as `taking`, flushed to disk. Nothing behind it is touched.
//   3. Those are cancelled, at most 4 at once and 25 per refresh. T3's database, not the cancel's answer, says what became of each:
//      cancelled: `open`; started: `delivered`; still queued: again at the next refresh.
// So a message is always in the queue, with the agent, or in the file. A sweep under way needs no other memory than the `taking`
// entries: after a stop the next board goes on with them. One board at a time sweeps a thread (`WorklistStore.sweeping`). Each cancel is noted before it goes out (the second file), so a message its
// sender cancelled is told from one the board did, and a lost file is filled again.
// When the sweep has ended, one worklist message stays: the first in line. Entries the agent wasn't told of get one of their own.
// The alarm: open work (waiting plus open in the file) above the threshold for an hour and no lower than at its start is pushed to
// the user once, and again only after it was short (a third of the threshold).
// Only plain messages of agents are swept (`sweepable`). Without T3's sign-in or its database nothing is taken.
import { createHash } from "node:crypto";
import { McpError, type McpClient } from "../t3mcp/client.js";
import { waitingIn, type QueueSource, type RunsSource, type ThreadQueue, type WaitingMessage } from "../usage/t3queue.js";
import { stable } from "../usage/t3db.js";
import type { Good } from "./feed.js";
import { t3codeUrl } from "./marks.js";
import type { BoardData, Signals } from "./model.js";
import { LIMIT_KEY, type LimitPush } from "./steer.js";
import type { T3 } from "./t3.js";
import { busy, watched, type Watched } from "./valve.js";
import type { Waker } from "./wake.js";
import { inState, isNote, messagesIn, NEWS_MESSAGE, openWork, readThreshold, shortAgain, threadFile, unnamedNews, workText, WORKLIST_MESSAGE, type Entry, type Line, type ThreadMarks, type Worklist, type WorklistStore } from "./worklist.js";

const AT_ONCE = 4;
const PER_REFRESH = 25;
const HOUR_MS = 60 * 60_000;
/** News the thread heard nothing of for this long gets a message of its own. */
const NEWS_MS = 2 * HOUR_MS;
const DAY_MS = 24 * HOUR_MS;
/** After this many refreshes without a worklist message to be found in the queue the log names the thread. */
const LOST_TRIES = 3;
/** What T3 calls a run that started, now or once; any other word but `queued` and `cancelled` is one braid doesn't know. */
const STARTED = new Set(["preparing", "starting", "running", "waiting", "completed", "failed", "interrupted"]);

/** Whether the board may take a waiting message: an agent's, plain text, in the lane of messages, with a place there. */
export const sweepable = (m: WaitingMessage): boolean => m.writer === "agent" && m.lane === "message" && m.odd === null && m.position !== null;

export interface SweepOptions {
  readonly mcp: () => McpClient | null;
  readonly queue: QueueSource;
  readonly runs: RunsSource;
  readonly store: WorklistStore;
  /** The user's push, once per key; absent: none. */
  readonly push?: (root: string, push: LimitPush) => void;
}

/** A worklist message sent and not yet used as a boundary; `run` null: its send had no answer. */
interface Pending {
  readonly run: string | null;
  /** The worklist messages that waited before it was sent. */
  readonly before: ReadonlySet<string>;
  readonly tries: number;
}

const why = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const linkOf = (good: Good, thread: string): string | null => {
  const link = good.t3.links?.get(thread);
  return link === undefined ? null : t3codeUrl(link);
};
const nameOf = (w: Watched): string => (w.kind === "pm" ? `the PM of ${w.who}` : `the ${w.who} coordinator`);

/** The braid a message is about: its sender's; for a PM else the first braid of the project its text names. */
export function braidOf(m: Pick<WaitingMessage, "sender" | "text">, w: Pick<Watched, "kind" | "who">, good: Pick<Good, "board" | "t3">): string | null {
  const sender = m.sender === null ? null : stable(m.sender);
  for (const [braid, c] of [...(good.t3.coordinators ?? []), ...(good.t3.idleCoordinators ?? [])]) {
    if (stable(c.id) === sender) {
      return braid;
    }
  }
  if (w.kind === "coordinator") {
    return w.who;
  }
  for (const [item, list] of [...good.t3.threads, ...(good.t3.idle ?? [])]) {
    if (list.some((t) => stable(t.id) === sender)) {
      return item.slice(0, 4);
    }
  }
  const known = new Set(good.board.braids.map((b) => b.id));
  return [...m.text.matchAll(/\b\d{4}\b/g)].map(([n]) => n).find((n) => known.has(n)) ?? null;
}

/** Whether a turn of the thread would be for nothing now: it is held or paused, or its provider is on a usage limit. */
function resting(w: Watched, good: Good): boolean {
  if (good.sig.failures?.get(w.thread)?.kind === "limit") {
    return true;
  }
  if (w.kind === "pm") {
    return good.board.programmes.some((p) => p.slug === w.who && p.hold !== null);
  }
  const card = good.board.braids.find((b) => b.id === w.who);
  return card !== undefined && (card.pause !== null || card.heldWith !== undefined);
}

export function queueSweeper(o: SweepOptions): Waker {
  const { store } = o;
  const pending = new Map<string, Pending>();
  /** Cancels tried per message, so one T3 keeps refusing doesn't hold back the others. */
  const attempts = new Map<string, number>();
  /** Threads whose sweep hasn't ended, with their project: they are finished also when the board no longer watches them. */
  const unfinished = new Map<string, { readonly root: string; readonly w: Watched }>();
  /** When a worklist message went out that couldn't be noted in the file. */
  const unnoted = new Map<string, number>();
  let cleaned = 0;

  /** One thread's step; `say` warns with the thread's name. */
  const one = async (root: string, w: Watched, good: Good, client: McpClient, first: ThreadQueue | undefined, limit: number | null, at: Date, say: (line: string, once: string) => void): Promise<void> => {
    const thread = w.thread;
    const now = at.toISOString();
    let list = store.read(thread);
    if (list.broken.length > 0) {
      say(`the worklist file has ${list.broken.length} line${list.broken.length === 1 ? "" : "s"} that can't be read (${list.broken.join(", ")}): skipped`, `broken ${list.broken.join()}`);
    }
    const waiting = first?.messages.filter((m) => m.lane === "message") ?? [];
    const many = limit !== null && waiting.filter(sweepable).length > limit;
    const odd = waiting.find((m) => m.writer === "agent" && m.odd !== null);
    if (odd !== undefined) {
      say(`an agent's message stays in the queue and wasn't moved to the worklist: T3 gives its \`${odd.odd}\` as not that of a plain message. The thread reads it as usual, nothing to do; if no message is ever moved, T3 has changed and braid needs an update`, `odd ${odd.odd ?? ""}`);
    }

    /** The lane of messages now, read anew; null when it can't be. */
    const lane = (): readonly WaitingMessage[] | null => {
      const view = o.queue(true);
      return view === null ? null : (waitingIn(view, thread)?.messages.filter((m) => m.lane === "message") ?? []);
    };
    const send = async (message = WORKLIST_MESSAGE): Promise<string | null> => {
      const out = (await client.callTool("t3_thread_send", { threadId: thread, message, mode: "queue" })) as { runId?: unknown } | null;
      return typeof out?.runId === "string" && out.runId !== "" ? out.runId : null;
    };

    /** 1. The boundary: the worklist message sent before and not yet used, else a new one. Null: none can be found now. */
    const boundary = async (waiting: readonly WaitingMessage[]): Promise<WaitingMessage | null> => {
      const find = (p: Pending, rows: readonly WaitingMessage[]): WaitingMessage | undefined => rows.find((m) => m.position !== null && (p.run === null ? isNote(m, list) && !p.before.has(m.run) : m.run === p.run));
      const had = pending.get(thread);
      const missed = (p: Pending): null => {
        pending.set(thread, p);
        if (p.tries >= LOST_TRIES) {
          say(`the worklist message can't be found in the queue after ${p.tries} tries: nothing is moved to the worklist`, "boundary");
        }
        return null;
      };
      if (had !== undefined) {
        const found = find(had, waiting);
        if (found !== undefined) {
          return found;
        }
        // Another one goes only when that one has left the queue; one T3 doesn't know yet is looked for again.
        const state = had.run === null ? undefined : o.runs([had.run]);
        if (state === null || (had.run !== null && (state?.get(had.run)?.status ?? "queued") === "queued")) {
          return missed({ ...had, tries: had.tries + 1 });
        }
      }
      const tries = (had?.tries ?? 0) + 1;
      const before = new Set(waiting.filter((m) => isNote(m, list)).map((m) => m.run));
      let run: string | null;
      try {
        run = await send();
      } catch (error) {
        say(`the worklist message couldn't be sent (${why(error)}); trying again at each refresh`, "send");
        // T3 may have it all the same.
        return error instanceof McpError && error.kind === "unreachable" ? missed({ run: null, before, tries }) : null;
      }
      const sent: Pending = { run, before, tries };
      return find(sent, lane() ?? []) ?? missed(sent);
    };

    /** 1 and 2: the boundary, then everything before it saved. */
    const start = async (waiting: readonly WaitingMessage[]): Promise<void> => {
      const edge = await boundary(waiting);
      if (edge === null) {
        return;
      }
      // Kept until the save went through: a full disk leads to one message, not to one per refresh.
      const kept = pending.get(thread);
      pending.set(thread, { run: edge.run, before: kept?.before ?? new Set(), tries: 0 });
      const rows = lane();
      const place = rows?.find((m) => m.run === edge.run)?.position ?? null;
      if (rows === null || place === null) {
        return;
      }
      const take = rows.filter((m) => sweepable(m) && (m.position as number) < place);
      list = await store.change(thread, (had) => [
        ...(had.notes.has(edge.run) ? [] : [{ kind: "note", run: edge.run, at: now, role: w.kind, who: w.who } as const]),
        ...take.flatMap((m): Line[] => {
          const e = had.entries.get(m.run);
          return e === undefined
            ? [{ kind: "entry", run: m.run, thread: m.sender, braid: braidOf(m, w, good), sent: m.at, at: now, text: m.text, state: "taking" }]
            : e.state === "taking"
              ? []
              : [{ kind: "state", run: m.run, state: "taking", at: now, text: m.text }];
        }),
      ]);
      pending.delete(thread);
    };

    /** 3. The cancels of this refresh, then what T3's database says of every entry still `taking`. */
    const remove = async (mine: () => void): Promise<void> => {
      const taking = inState(list, "taking");
      const batch = [...taking].sort((a, b) => (attempts.get(a.run) ?? 0) - (attempts.get(b.run) ?? 0)).slice(0, PER_REFRESH);
      // What became of them first: nothing is cancelled while the database can't say it afterwards, and one gone already needs no cancel.
      const before = o.runs(taking.map((e) => e.run));
      if (before === null) {
        return;
      }
      const due = batch.filter((e) => before.get(e.run)?.status === "queued").map((e) => e.run);
      const { known } = store.cancelled(thread); // before the note makes a lost file anew
      mine();
      await store.noteCancelled(thread, due);
      for (let i = 0, stop = false; i < due.length && !stop; i += AT_ONCE) {
        mine();
        await Promise.all(
          due.slice(i, i + AT_ONCE).map(async (run) => {
            attempts.set(run, (attempts.get(run) ?? 0) + 1);
            try {
              await client.callTool("t3_queue", { action: "cancel", threadId: thread, queuedRunId: run });
            } catch (error) {
              // Whatever it says: it may hide a cancel that went through, so the database is asked.
              stop ||= !(error instanceof McpError && error.kind === "error");
            }
          }),
        );
      }
      if (due.length > 0) {
        o.queue(true); // the steps after this one must not see what has just left the queue
      }
      const asked = new Set(taking.map((e) => e.run));
      const after = o.runs([...asked]);
      if (after === null) {
        return;
      }
      /** Whether a cancel of the board's may be what cancelled it: each is noted before it goes out, and this sweep's count even if the second file has just gone. */
      const noted = store.cancelled(thread).runs;
      const ours = (run: string): boolean => !known || noted.has(run) || due.includes(run);
      const next = (e: Entry): Line | null => {
        const r = after.get(e.run);
        if (r === undefined) {
          return { kind: "state", run: e.run, state: "open", at: now }; // T3 has it no longer: only the file does
        }
        if (r.status === "cancelled") {
          return !r.started && !ours(e.run)
            ? { kind: "state", run: e.run, state: "withdrawn", at: now }
            : { kind: "state", run: e.run, state: "open", at: now, ...(r.text === null || r.text === e.text ? {} : { text: r.text }) };
        }
        if (r.status === "queued") {
          return null;
        }
        if (!STARTED.has(r.status)) {
          say(`T3 gives a message's state as ${r.status}, which braid doesn't know: it is listed in the worklist`, `status ${r.status}`);
        }
        return { kind: "state", run: e.run, state: STARTED.has(r.status) ? "delivered" : "open", at: now };
      };
      list = await store.change(thread, (had) => {
        mine();
        // Only those asked about: another board may have added some meanwhile.
        return inState(had, "taking").filter((e) => asked.has(e.run)).flatMap((e) => next(e) ?? []);
      });
      for (const e of taking) {
        if (list.entries.get(e.run)?.state !== "taking") {
          attempts.delete(e.run);
        } else if ((attempts.get(e.run) ?? 0) >= LOST_TRIES) {
          say("T3 keeps refusing to take a message off the queue; it stays there until the agent reads it", "refused");
        }
      }
    };

    /** The sweep has ended: one worklist message stays, the first in line; entries nobody was told of get one. */
    const finish = async (waited: readonly WaitingMessage[]): Promise<void> => {
      if (messagesIn(list, "open").length === 0 && waited.filter((m) => isNote(m, list)).length < 2) {
        return;
      }
      const rows = lane();
      if (rows === null) {
        return;
      }
      const notes = rows.filter((m) => isNote(m, list));
      for (const extra of notes.slice(1)) {
        await client.callTool("t3_queue", { action: "cancel", threadId: thread, queuedRunId: extra.run }).catch((error: unknown) => say(`a second worklist message couldn't be cancelled (${why(error)}); trying again at each refresh`, "second"));
      }
      const newest = Math.max(-1, ...messagesIn(list, "open").map((e) => e.opened));
      if (newest < 0) {
        return;
      }
      const known = Math.max(list.seen.line, list.told.line);
      if (notes.length > 0) {
        if (newest > known) {
          list = await store.change(thread, () => [{ kind: "told", at: now }]);
        }
        return;
      }
      if (resting(w, good) || at.getTime() - (unnoted.get(thread) ?? -Infinity) < HOUR_MS) {
        return;
      }
      const quiet = at.getTime() - Math.max(Date.parse(list.seen.at ?? "") || 0, Date.parse(list.told.at ?? "") || 0) >= HOUR_MS && !busy(good.t3.states?.get(thread));
      // Never seen (its turn failed, a fresh context): once an hour while idle. Seen and left: once, then none until more opens.
      const again = newest <= known && quiet && (newest > list.seen.line || list.again.line < newest);
      if (newest <= known && !again) {
        return;
      }
      let run: string | null;
      try {
        run = await send();
      } catch (error) {
        say(`the worklist message couldn't be sent (${why(error)}); trying again at each refresh`, "send");
        return;
      }
      unnoted.set(thread, at.getTime());
      list = await store.change(thread, () => [{ kind: "note", run, at: now, role: w.kind, who: w.who, told: true, ...(again ? { again: true as const } : {}) }]);
      unnoted.delete(thread);
    };

    /** News nothing named for 2 hours: one message, when the thread is idle and no worklist message waits. */
    const tellNews = async (): Promise<void> => {
      const due = unnamedNews(list);
      const since = Math.min(...due.map((e) => Date.parse(e.news?.since ?? "") || 0));
      if (due.length === 0 || at.getTime() - since < NEWS_MS || resting(w, good) || busy(good.t3.states?.get(thread)) || at.getTime() - (unnoted.get(thread) ?? -Infinity) < HOUR_MS) {
        return;
      }
      const rows = lane();
      if (rows === null || rows.some((m) => isNote(m, list))) {
        return;
      }
      // Held back an hour unless it is noted: an answer lost on the way may hide a message T3 has.
      unnoted.set(thread, at.getTime());
      let run: string | null;
      try {
        run = await send(NEWS_MESSAGE);
      } catch (error) {
        say(`the news message couldn't be sent (${why(error)}); trying again`, "news");
        if (!(error instanceof McpError && error.kind === "unreachable")) {
          unnoted.delete(thread);
        }
        return;
      }
      list = await store.change(thread, () => [
        { kind: "note", run, at: now, role: w.kind, who: w.who },
        { kind: "named", runs: due.map((e) => e.run), at: now },
      ]);
      unnoted.delete(thread);
    };

    const sweep = async (mine: () => void): Promise<void> => {
      list = await restore(root, w, good, store.read(thread), at);
      if (inState(list, "taking").length === 0) {
        if (many) {
          await start(waiting);
        } else {
          pending.delete(thread);
        }
      }
      if (inState(list, "taking").length > 0) {
        unfinished.set(thread, { root, w });
        await remove(mine);
      }
      if (inState(list, "taking").length === 0) {
        unfinished.delete(thread);
        if (!pending.has(thread)) {
          await finish(waiting);
          await tellNews();
        }
      }
    };
    // Most threads have nothing to sweep: no lock for them.
    const due = many || inState(list, "taking").length + messagesIn(list, "open").length + unnamedNews(list).length > 0 || missingOf(thread, list).length > 0 || waiting.filter((m) => isNote(m, list)).length > 1;
    if (!due) {
      pending.delete(thread);
      unfinished.delete(thread);
    } else if (!(await store.sweeping(thread, sweep))) {
      return; // another board sweeps this thread now
    }
    const view = o.queue();
    if (view !== null) {
      await alarm(root, w, good, list, waitingIn(view, thread), limit, at);
    }
  };

  /** Ids the board cancelled that the file no longer has. */
  const missingOf = (thread: string, list: Worklist): string[] => {
    const { runs, settled } = store.cancelled(thread);
    return [...runs].filter((r) => !list.entries.has(r) && !settled.has(r));
  };

  /** Ids the board cancelled that the file no longer has (it was lost or damaged) are written again from T3's database. */
  const restore = async (root: string, w: Watched, good: Good, list: Worklist, at: Date): Promise<Worklist> => {
    const missing = missingOf(w.thread, list);
    const found = missing.length === 0 ? null : o.runs(missing);
    if (found === null) {
      return list;
    }
    const now = at.toISOString();
    const back: Line[] = [];
    const gone: string[] = [];
    const over: string[] = [];
    for (const run of missing) {
      const r = found.get(run);
      if (r !== undefined && STARTED.has(r.status)) {
        over.push(run); // the agent got it
      } else if (r === undefined || (r.text === null && r.status !== "queued")) {
        gone.push(run);
      } else if (r.status !== "queued") {
        const text = r.text as string;
        back.push({ kind: "entry", run, thread: r.sender, braid: braidOf({ sender: r.sender, text }, w, good), sent: r.at, at: now, text, state: "open", restored: true });
      }
    }
    const next = back.length === 0 ? list : await store.change(w.thread, (had) => back.filter((l) => l.kind === "entry" && !had.entries.has(l.run)));
    if (gone.length > 0) {
      const n = gone.length;
      o.push?.(root, {
        key: `${LIMIT_KEY}worklist-lost:${createHash("sha1").update(gone.join()).digest("hex").slice(0, 16)}`,
        title: `${w.who}: ${n} message${n === 1 ? "" : "s"} lost`,
        body: `The worklist file of ${nameOf(w)} was damaged, and T3 no longer has the text of ${n} message${n === 1 ? "" : "s"} taken from its queue. Ask the agents for their newest state.`,
        tags: ["warning"],
        priority: "high",
        thread: linkOf(good, w.thread),
      });
    }
    if (gone.length + over.length > 0) {
      await store.noteCancelled(w.thread, [...gone, ...over], true);
    }
    return next;
  };

  const alarm = async (root: string, w: Watched, good: Good, list: Worklist, queue: ThreadQueue | undefined, limit: number | null, at: Date): Promise<void> => {
    const was = list.alarm;
    const work = openWork(list, queue, at);
    const step = (next: Worklist["alarm"]) => store.change(w.thread, () => [{ kind: "alarm", ...next }]);
    if (limit === null || (was.on ? work.open <= shortAgain(limit) : work.open <= limit)) {
      if (was.since !== null) {
        await step({ since: null, from: 0, on: false });
      }
      return;
    }
    if (was.on) {
      return;
    }
    if (was.since === null) {
      await step({ since: at.toISOString(), from: work.open, on: false });
      return;
    }
    if (at.getTime() - Date.parse(was.since) < HOUR_MS) {
      return;
    }
    if (work.open < was.from) {
      await step({ since: at.toISOString(), from: work.open, on: false }); // it falls: the hour starts anew
      return;
    }
    // The push first: its key holds the start, so a stop before the note sends nothing twice.
    o.push?.(root, {
      key: `${LIMIT_KEY}swamped:${threadFile(w.thread)}:${was.since}`,
      title: `${w.who}: too much for one thread`,
      body: `${nameOf(w).replace(/^the/, "The")} has ${workText(work, at)}. Fewer slots or a second PM would help.`,
      tags: ["warning"],
      priority: "high",
      thread: linkOf(good, w.thread),
    });
    await step({ ...was, on: true });
  };

  return async ({ root, good }, at, warn) => {
    if (at.getTime() - cleaned >= DAY_MS) {
      cleaned = at.getTime();
      await store.clean(at).catch((error: unknown) => warn(`the worklists couldn't be cleaned (${why(error)})`, "clean worklists"));
    }
    const client = o.mcp();
    const view = client === null ? null : o.queue(true);
    if (client === null || view === null) {
      return;
    }
    const { limit, source } = readThreshold(store.home);
    if (source === "damaged") {
      warn("~/.braid/worklist.json can't be read: no message is moved to a worklist until braid worklist threshold <n> sets it again", "worklist threshold");
    }
    const all = watched(good.board, good.t3, good.sig, null);
    const seen = new Set(all.map((w) => w.thread));
    for (const w of [...all, ...[...unfinished.values()].filter((u) => u.root === root && !seen.has(u.w.thread)).map((u) => u.w)]) {
      const say = (line: string, once: string): void => warn(`${nameOf(w)}: ${line}`, `sweep ${w.thread} ${once}`);
      try {
        await one(root, w, good, client, waitingIn(view, w.thread), limit, at, say);
      } catch (error) {
        say(`the worklist couldn't be written (${why(error)}); trying again at each refresh`, "write");
      }
    }
  };
}

/** The board with each swamped thread's card or programme marked, beside the long thread's mark; a programme with its line (0196/D) instead. */
export function markSwamped(board: BoardData, t3: T3, sig: Signals, markOf: (thread: string) => ThreadMarks): BoardData {
  const marks = new Map<string, ThreadMarks>();
  for (const w of watched(board, t3, sig, null)) {
    const mark = markOf(w.thread);
    if (mark.swamped !== null || (w.kind === "pm" && mark.mail !== null)) {
      marks.set(`${w.kind} ${w.who}`, mark);
    }
  }
  if (marks.size === 0) {
    return board;
  }
  return {
    ...board,
    braids: board.braids.map((b) => {
      const mark = marks.get(`coordinator ${b.id}`);
      return mark === undefined ? b : { ...b, swamped: mark.swamped };
    }),
    programmes: board.programmes.map((p) => {
      const mark = marks.get(`pm ${p.slug}`);
      return mark === undefined ? p : { ...p, ...(mark.mail === null ? { swamped: mark.swamped } : { mail: mark.mail }) };
    }),
  };
}
