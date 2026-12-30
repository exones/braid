// The board's notifier: after each refresh that read GitHub and T3, it compares the snapshot's pushes with
// the keys already sent, kept in `.braid/notified.json` of the main checkout (written like `broke.json`: a
// temp file, then a rename), and sends the new ones without waiting for them. A key is stored only once its
// send succeeded, so a failed send is retried at the next refresh; keys whose need is gone are dropped, so a
// need that comes back is sent again.
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { BoardData } from "../board/model.js";
import { ensureStateDir } from "../braids/requests.js";
import { readConfig, tokenOf, type NotifyConfig } from "./config.js";
import { LONG_KEY, pushesOf, sequenceOf, shrankFrom, type Push } from "./message.js";
import { LIMIT_KEY, type LimitPush } from "../board/steer.js";
import { ntfyClearer, ntfySender, SEND_TIMEOUT_MS, type Clearer, type Sender } from "./sender.js";

/**
 * The key a limit push leaves in a file the notifier hasn't written yet (0190/B): the file exists, but no board has recorded its
 * Done braids, so the notifier's next refresh is still its first run. Never among `SentState.keys`; the notifier's write drops it.
 */
const FIRST_RUN_DUE = "first-run-due";

export interface SentState {
  /** The sent keys and the item each is about. */
  readonly keys: Record<string, string>;
  /** True when there was no readable file, or only limit pushes wrote it: this is the first run, and Done braids are recorded without a push. */
  readonly fresh: boolean;
  /** Limit pushes whose send failed, by key: sent again by the acting board at each refresh, across board restarts (0074/B). */
  readonly pending: Record<string, LimitPush>;
}

const pushOf = (v: unknown): LimitPush | null => {
  const o = typeof v === "object" && v !== null ? (v as Record<string, unknown>) : null;
  return o !== null && typeof o["key"] === "string" && typeof o["title"] === "string" && typeof o["body"] === "string" && Array.isArray(o["tags"]) && typeof o["priority"] === "string"
    ? { key: o["key"], title: o["title"], body: o["body"], tags: o["tags"].filter((t): t is string => typeof t === "string"), priority: o["priority"] === "high" || o["priority"] === "low" ? o["priority"] : "default", thread: typeof o["thread"] === "string" ? o["thread"] : null }
    : null;
};

export function readSent(file: string): SentState {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    const keys = typeof parsed === "object" && parsed !== null ? (parsed as { keys?: unknown }).keys : undefined;
    const waiting = typeof parsed === "object" && parsed !== null ? (parsed as { pending?: unknown }).pending : undefined;
    const pending = Object.fromEntries(
      Object.values(typeof waiting === "object" && waiting !== null && !Array.isArray(waiting) ? waiting : {}).flatMap((v) => {
        const p = pushOf(v);
        return p === null ? [] : [[p.key, p] as const];
      }),
    );
    if (typeof keys !== "object" || keys === null || Array.isArray(keys)) {
      return { keys: {}, fresh: true, pending };
    }
    return { keys: Object.fromEntries(Object.entries(keys).filter((e): e is [string, string] => typeof e[1] === "string" && e[0] !== FIRST_RUN_DUE)), fresh: FIRST_RUN_DUE in keys, pending };
  } catch {
    return { keys: {}, fresh: true, pending: {} };
  }
}

/** Writes the sent keys; the pending limit pushes are kept as the file has them unless given. */
function writeSent(file: string, keys: Readonly<Record<string, string>>, pending: Readonly<Record<string, LimitPush>> = readSent(file).pending): void {
  ensureStateDir(dirname(file));
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(Object.keys(pending).length === 0 ? { keys } : { keys, pending }, null, 2)}\n`);
  renameSync(tmp, file);
}

export interface NotifierOptions {
  /** `.braid/notified.json` of the main checkout. */
  readonly file: string;
  /** The settings, read at each refresh so `braid notify off` takes effect without a restart. */
  readonly config?: () => NotifyConfig | null;
  readonly send?: Sender;
  /** Clears a push whose need is gone; replaced in tests. */
  readonly clear?: Clearer;
  readonly token?: () => string | null;
  /** Where a failed send is reported: the board's standard error. */
  readonly warn?: (line: string) => void;
  /** A send that hasn't settled by then counts as failed (the sender has its own 10 s timeout too). */
  readonly timeoutMs?: number;
}

/** How long something may be on its way out before the phone hears of it (the user, 2026-12-26). */
export const OUTGOING_PUSH_MS = 10 * 60_000;
/** The key of the outgoing push in `notified.json`: one per spell, until the list is empty. */
const OUTGOING_KEY = "outgoing";

export interface Notifier {
  /** Hands a snapshot to the notifier; returns at once, the sends run on their own. */
  (board: BoardData): void;
  /**
   * The clicks on their way out, by the time each was made (0204/B). Ten minutes after the oldest it pushes the project and how many, never
   * a text; one push until the list is empty, which takes it off the phone.
   */
  outgoing(repo: string, at: readonly string[], now?: number): void;
  /** Resolves when every send started so far has settled (tests). */
  idle(): Promise<void>;
}

export function notifier(opts: NotifierOptions): Notifier {
  const config = opts.config ?? (() => readConfig());
  const send = opts.send ?? ntfySender();
  const clear = opts.clear ?? ntfyClearer();
  const token = opts.token ?? (() => tokenOf());
  const warn = opts.warn ?? ((line: string) => void process.stderr.write(`${line}\n`));
  const timeoutMs = opts.timeoutMs ?? SEND_TIMEOUT_MS + 1_000;
  const flying = new Map<string, Promise<void>>();
  /** The keys the latest snapshot calls for; a stored key outside them is dropped on the next write. */
  let current = new Set<string>();
  let failing = false;

  /**
   * Whether a stored key stays: the latest snapshot still calls for it; or it is the merges group the phone shows while the
   * shrunk one isn't sent yet, so a retry after a failed send is quiet too; or it is an event's key, a long turn's or a pause's
   * (kept until it is 8 days old, so the same one is never pushed again); or it is a row T3 can't say now.
   */
  const kept = (key: string, value: string, keys: Readonly<Record<string, string>>): boolean =>
    key === OUTGOING_KEY || current.has(key) || [...current].some((c) => !(c in keys) && shrankFrom(c, key)) || eventKeyKept(key, value) || isUnsure(shownItem(key, value));

  /** What the latest snapshot can't say (src/board/rows.ts): braid numbers, pause rows and `pm/<slug>`. */
  let unsure = new Set<string>();
  const isUnsure = (item: string | null): boolean => item !== null && (unsure.has(item) || (ROW_NAME.test(item) && unsure.has(item.slice(0, 4))));

  /** Re-reads the file before writing, so a second board on the same repository loses nothing. */
  const update = (add: Readonly<Record<string, string>>): void => {
    try {
      // Only keys `kept`: a send that succeeds after its need left is not recorded, so the need's return is sent again.
      const all = { ...readSent(opts.file).keys, ...add };
      const keys = Object.fromEntries(Object.entries(all).filter(([k, v]) => kept(k, v, all)));
      writeSent(opts.file, keys);
    } catch (e) {
      warn(`braid notify: can't write ${opts.file} (${e instanceof Error ? e.message : "failed"})`);
    }
  };

  const start = (cfg: NotifyConfig, push: Pick<Push, "key" | "also" | "item" | "kind" | "title" | "body" | "tags" | "priority" | "thread" | "sequence">): void => {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, fail) => {
      timer = setTimeout(() => fail(new Error(`${new URL(cfg.server).host} did not answer in time`)), timeoutMs);
      timer.unref();
    });
    const run = Promise.race([Promise.resolve().then(() => send(cfg, { title: push.title, body: push.body, tags: push.tags, priority: push.priority, thread: push.thread, sequence: push.sequence }, token())), late])
      .then(
        () => {
          if (failing) {
            failing = false;
            warn("braid notify: sending again");
          }
          const value = isEvent(push.key) ? `${new Date().toISOString()} ${push.item}` : push.item;
          update(Object.fromEntries([push.key, ...(push.also ?? [])].map((k) => [k, value])));
        },
        (e: unknown) => {
          if (!failing) {
            failing = true;
            warn(`braid notify: a push failed (${e instanceof Error ? e.message : "failed"}); retrying at each refresh`);
          }
        },
      )
      .finally(() => {
        clearTimeout(timer);
        flying.delete(push.key);
      });
    flying.set(push.key, run);
  };

  const notify = ((board: BoardData): void => {
    // A source that couldn't be read can make a lane look changed: no push, and the sent keys stay as they are.
    if (board.github.state !== "ok" || board.t3.state !== "ok") {
      return;
    }
    const cfg = config();
    if (cfg === null || !cfg.enabled) {
      return;
    }
    const pushes = pushesOf(board);
    const previous = current;
    current = new Set(pushes.flatMap((p) => [p.key, ...(p.also ?? [])]));
    unsure = new Set(board.unsure ?? []);
    const stored = readSent(opts.file);
    const quiet: Record<string, string> = {};
    for (const push of pushes) {
      const names = [push.key, ...(push.also ?? [])];
      const sent = names.find((k) => k in stored.keys);
      if (sent !== undefined) {
        // One row under several keys (two weekly windows of a provider): all are kept, so whichever leads later is known.
        for (const k of names) {
          if (!(k in stored.keys)) {
            quiet[k] = stored.keys[sent] ?? "";
          }
        }
        continue;
      }
      if (flying.has(push.key) || (push.settle === true && !previous.has(push.key))) {
        continue;
      }
      if (push.kind === "done" && stored.fresh) {
        quiet[push.key] = push.item; // history, not news: the first run records Done braids without a push
        continue;
      }
      // A merges group that only lost merges replaces the earlier push without a sound.
      start(cfg, Object.keys(stored.keys).some((k) => shrankFrom(push.key, k)) ? { ...push, priority: "low" } : push);
    }
    // A need that is gone (its request answered or closed) takes its push off the phone: clear it by its sequence ID,
    // unless a push now carries that same sequence ID (it replaced the old one). Another push of the item (a Done push has
    // no sequence ID) doesn't hold it back. A failed clear is reported, not retried.
    const live = new Set(pushes.flatMap((p) => (p.sequence === null ? [] : [p.sequence])));
    const gone = new Set<string>();
    for (const [k, value] of Object.entries(stored.keys)) {
      const item = shownItem(k, value);
      if (k === OUTGOING_KEY || current.has(k) || k.endsWith("|done") || item === null || isUnsure(item)) {
        continue;
      }
      if (isEvent(k)) {
        quiet[k] = sentAtOf(value); // off the phone, the key stays: the same turn or pause isn't pushed again
      }
      if (!live.has(sequenceOf(board.repo, item))) {
        gone.add(item);
      }
    }
    for (const item of gone) {
      const name = `clear ${item}`;
      if (!flying.has(name)) {
        flying.set(
          name,
          Promise.resolve()
            .then(() => clear(cfg, sequenceOf(board.repo, item), token()))
            .catch((e: unknown) => warn(`braid notify: can't clear the push of ${item} (${e instanceof Error ? e.message : "failed"})`))
            .finally(() => flying.delete(name)),
        );
      }
    }
    const dropped = Object.entries(stored.keys).some(([k, v]) => !kept(k, v, stored.keys));
    if (stored.fresh || dropped || Object.keys(quiet).length > 0) {
      update(quiet);
    }
  }) as Notifier;
  notify.outgoing = (repo: string, at: readonly string[], now: number = Date.now()): void => {
    const cfg = config();
    if (cfg === null || !cfg.enabled) {
      return;
    }
    const stored = readSent(opts.file);
    const sequence = sequenceOf(repo, OUTGOING_KEY);
    if (at.length === 0) {
      if (stored.keys[OUTGOING_KEY] !== undefined && !flying.has("clear outgoing")) {
        const { [OUTGOING_KEY]: _gone, ...rest } = stored.keys;
        writeSent(opts.file, rest);
        flying.set(
          "clear outgoing",
          Promise.resolve()
            .then(() => clear(cfg, sequence, token()))
            .catch((e: unknown) => warn(`braid notify: can't clear the outgoing push (${e instanceof Error ? e.message : "failed"})`))
            .finally(() => flying.delete("clear outgoing")),
        );
      }
      return;
    }
    if (stored.keys[OUTGOING_KEY] !== undefined || flying.has(OUTGOING_KEY) || now - Math.min(...at.map((a) => Date.parse(a))) < OUTGOING_PUSH_MS) {
      return;
    }
    const n = at.length;
    start(cfg, {
      key: OUTGOING_KEY,
      item: OUTGOING_KEY,
      kind: "need",
      title: `${repo}: ${n === 1 ? "a click hasn't" : `${n} clicks haven't`} gone out`,
      body: `Outgoing for over 10 minutes: ${n}. Open the board.`,
      tags: ["warning"],
      priority: "high",
      thread: null,
      sequence,
    });
  };
  notify.idle = async () => {
    while (flying.size > 0) {
      await Promise.allSettled([...flying.values()]);
    }
  };
  return notify;
}

/** How long a limit push's key is kept: past it, the same event can't come again (its key names the reset it waited for). */
export const LIMIT_KEEP_MS = 8 * 24 * 60 * 60_000;

/** A panel row's name begins with its braid's number (`0004-B-checks`). */
const ROW_NAME = /^\d{4}(-[A-Z]+)?-/;

/**
 * A limit event's key (`pause:…`) or a long turn's (`long:…`). Its value is when it was sent, followed by ` <item>` while its push
 * is on the phone and a panel row stands for it, so it can be cleared once; the time alone once it is cleared, or for a limit event.
 */
const isEvent = (key: string): boolean => key.startsWith(LIMIT_KEY) || key.startsWith(LONG_KEY);

const sentAtOf = (value: string): string => value.split(" ")[0] ?? "";

/** The item of the push a stored key has on the phone; null for none. */
const shownItem = (key: string, value: string): string | null => (isEvent(key) ? (value.split(" ")[1] ?? null) : value);

/** An event's key is kept while it was sent within `LIMIT_KEEP_MS`. */
function eventKeyKept(key: string, value: string, now: number = Date.now()): boolean {
  return isEvent(key) && now - Date.parse(sentAtOf(value)) < LIMIT_KEEP_MS;
}

/**
 * The limit pusher of the board's pause (0064): sends each limit push once, keyed in the same `notified.json` (the key's value is
 * when it was sent). A limit push is an event the board raises once, so a failed send is kept in the file's `pending` (0074/B) and
 * `retry()` (called by the repository's acting board at each refresh) sends it again, also after a board restart; its key is stored
 * only once a send succeeded. The settings are read at each send.
 */
export function limitPusher(opts: Omit<NotifierOptions, "clear">): ((push: LimitPush) => void) & { retry(): void; idle(): Promise<void>; pending(): number } {
  const config = opts.config ?? (() => readConfig());
  const send = opts.send ?? ntfySender();
  const token = opts.token ?? (() => tokenOf());
  const warn = opts.warn ?? ((line: string) => void process.stderr.write(`${line}
`));
  const flying = new Map<string, Promise<void>>();
  let failing = false;
  /** Changes the file as it is now: a second board of the repository loses nothing. */
  const change = (fn: (s: SentState) => { keys: Record<string, string>; pending: Record<string, LimitPush> }): void => {
    try {
      const now = readSent(opts.file);
      const next = fn(now);
      writeSent(opts.file, now.fresh ? { ...next.keys, [FIRST_RUN_DUE]: "" } : next.keys, next.pending);
    } catch (e) {
      warn(`braid notify: can't write ${opts.file} (${e instanceof Error ? e.message : "failed"})`);
    }
  };
  const without = (pending: Record<string, LimitPush>, key: string): Record<string, LimitPush> => Object.fromEntries(Object.entries(pending).filter(([k]) => k !== key));
  const pushOne = (push: LimitPush): void => {
    const stored = readSent(opts.file);
    if (push.key in stored.keys) {
      if (push.key in stored.pending) {
        change((s) => ({ keys: s.keys, pending: without(s.pending, push.key) }));
      }
      return;
    }
    // A send in flight keeps its entry as it is: if it fails, it is kept pending and the next refresh sends it again.
    if (flying.has(push.key)) {
      return;
    }
    const cfg = config();
    if (cfg === null || !cfg.enabled) {
      return;
    }
    const run = Promise.resolve()
      .then(() => send(cfg, { title: push.title, body: push.body, tags: push.tags, priority: push.priority, thread: push.thread, sequence: null }, token()))
      .then(
        () => {
          if (failing) {
            failing = false;
            warn("braid notify: limit pushes sending again");
          }
          change((s) => ({ keys: { ...s.keys, [push.key]: new Date().toISOString() }, pending: without(s.pending, push.key) }));
        },
        (e: unknown) => {
          if (!failing) {
            failing = true;
            warn(`braid notify: a limit push failed (${e instanceof Error ? e.message : "failed"}); retrying at each refresh`);
          }
          change((s) => ({ keys: s.keys, pending: push.key in s.keys ? s.pending : { ...s.pending, [push.key]: push } }));
        },
      )
      .finally(() => flying.delete(push.key));
    flying.set(push.key, run);
  };
  return Object.assign(pushOne, {
    retry: () => {
      for (const push of Object.values(readSent(opts.file).pending)) {
        pushOne(push);
      }
    },
    pending: () => Object.keys(readSent(opts.file).pending).length,
    idle: async () => {
      while (flying.size > 0) {
        await Promise.allSettled([...flying.values()]);
      }
    },
  });
}
