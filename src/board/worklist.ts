// A thread's worklist (0196/B, docs/braids-format.md "The worklists"): the agents' messages the board took from a PM's or
// coordinator's queue, in `~/.braid/worklists/<thread>.jsonl`. Lines are only added, under the file's lock and flushed to disk, and
// the order of the lines is what says whether something came before or after a look: no clock decides it. The board's sweep
// (src/board/sweep-queue.ts) and `braid worklist` (src/commands/worklist.ts) write it. Local, never committed: it holds private text.
// Beside it `<thread>.cancelled.jsonl`, which only the sweep writes: the ids it is about to cancel, written before the cancel, so a
// lost or damaged worklist file can be filled again from T3's database.
import { createHash, randomUUID } from "node:crypto";
import { closeSync, existsSync, fstatSync, fsyncSync, ftruncateSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, writeFileSync, writeSync } from "node:fs";
import { basename, join } from "node:path";
import { checkHeld, locked, lockedAsync, LockError, renameRetry } from "../braids/state.js";
import { braidHome } from "../notify/config.js";
import type { CardMail } from "./programme.js";
import type { ThreadQueue, WaitingMessage } from "../usage/t3queue.js";
import { stable } from "../usage/t3db.js";
import { clock } from "./time.js";

/** `taking`: saved, its message not yet known to be gone from the queue; `delivered`: the agent got the message itself; `withdrawn`: its sender cancelled it. */
export type EntryState = "taking" | "open" | "delivered" | "withdrawn" | "done";
const STATES: ReadonlySet<unknown> = new Set<EntryState>(["taking", "open", "delivered", "withdrawn", "done"]);

/**
 * What makes an entry news (0196/C), which needs no answer: a newer one with the same `about` replaces it; `since`: when news
 * about it first waited unnamed.
 */
export interface News {
  readonly about: string;
  readonly since: string;
}

/** The lines of the file. */
export type Line =
  | { readonly kind: "entry"; readonly run: string; readonly thread: string | null; readonly braid: string | null; readonly sent: string; readonly at: string; readonly text: string; readonly state: EntryState; readonly restored?: true; readonly news?: News }
  /** A change of state; `text` when the message was edited after it was saved. */
  | { readonly kind: "state"; readonly run: string; readonly state: EntryState; readonly at: string; readonly text?: string }
  /** A worklist message of the board's to the thread. `told`: sent for entries already open; `again`: the one reminder of entries it had seen. */
  | { readonly kind: "note"; readonly run: string | null; readonly at: string; readonly role: "coordinator" | "pm"; readonly who: string; readonly told?: true; readonly again?: true }
  /** The board named these news entries to the thread. */
  | { readonly kind: "named"; readonly runs: readonly string[]; readonly at: string }
  /** A worklist message still waited after everything above was open: reading it, the agent finds all of it. */
  | { readonly kind: "told"; readonly at: string }
  /** The agent ran `braid worklist`. */
  | { readonly kind: "seen"; readonly at: string }
  /** The alarm: since when the open work is above the threshold, how much it was then, and whether the user was told. */
  | { readonly kind: "alarm"; readonly since: string | null; readonly from: number; readonly on: boolean };

export interface Entry {
  readonly run: string;
  /** The id `braid worklist` prints and `done` takes. */
  readonly id: string;
  /** The sender's thread. */
  readonly thread: string | null;
  readonly braid: string | null;
  /** When it was sent, and when the board took it (ISO). */
  readonly sent: string;
  readonly taken: string;
  readonly text: string;
  readonly state: EntryState;
  /** When it got this state. */
  readonly at: string;
  /** The line it last opened at; -1: never. */
  readonly opened: number;
  /** Written again after the file was lost or damaged. */
  readonly restored: boolean;
  readonly news: News | null;
}

/** A line number and its time; `NEVER` for none. */
interface Mark {
  readonly line: number;
  readonly at: string | null;
}
const NEVER: Mark = { line: -1, at: null };

export interface Worklist {
  readonly entries: ReadonlyMap<string, Entry>;
  /** The run ids of the board's worklist messages. */
  readonly notes: ReadonlySet<string>;
  /** Whose thread it is, from the board's last message. */
  readonly who: { readonly role: "coordinator" | "pm"; readonly who: string } | null;
  readonly seen: Mark;
  readonly told: Mark;
  readonly again: Mark;
  readonly alarm: { readonly since: string | null; readonly from: number; readonly on: boolean };
  /** The news the board has named to the thread. */
  readonly named: ReadonlySet<string>;
  /** The numbers of the lines that can't be read. */
  readonly broken: readonly number[];
}

export const shortId = (run: string): string => createHash("sha1").update(run).digest("hex").slice(0, 6);

const str = (v: unknown): v is string => typeof v === "string";
const textOrNull = (v: unknown): string | null => (str(v) ? v : null);

const newsField = (v: unknown): { news?: News } => {
  const n = v as Partial<News> | null | undefined;
  return str(n?.about) && str(n?.since) ? { news: { about: n.about, since: n.since } } : {};
};

/** One line; null when it can't be read, undefined for a kind this braid doesn't know. */
function lineOf(text: string): Line | null | undefined {
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (typeof v !== "object" || v === null || !str(v["kind"])) {
    return null;
  }
  switch (v["kind"]) {
    case "entry":
      return str(v["run"]) && str(v["sent"]) && str(v["at"]) && str(v["text"]) && STATES.has(v["state"])
        ? { kind: "entry", run: v["run"], thread: textOrNull(v["thread"]), braid: textOrNull(v["braid"]), sent: v["sent"], at: v["at"], text: v["text"], state: v["state"] as EntryState, ...(v["restored"] === true ? { restored: true as const } : {}), ...newsField(v["news"]) }
        : null;
    case "state":
      return str(v["run"]) && str(v["at"]) && STATES.has(v["state"]) ? { kind: "state", run: v["run"], state: v["state"] as EntryState, at: v["at"], ...(str(v["text"]) ? { text: v["text"] } : {}) } : null;
    case "note":
      return str(v["at"]) && (v["role"] === "coordinator" || v["role"] === "pm") && str(v["who"])
        ? { kind: "note", run: textOrNull(v["run"]), at: v["at"], role: v["role"], who: v["who"], ...(v["told"] === true ? { told: true as const } : {}), ...(v["again"] === true ? { again: true as const } : {}) }
        : null;
    case "named":
      return str(v["at"]) && Array.isArray(v["runs"]) ? { kind: "named", runs: v["runs"].filter(str), at: v["at"] } : null;
    case "told":
    case "seen":
      return str(v["at"]) ? { kind: v["kind"], at: v["at"] } : null;
    case "alarm":
      return typeof v["from"] === "number" ? { kind: "alarm", since: textOrNull(v["since"]), from: v["from"], on: v["on"] === true } : null;
    default:
      return undefined;
  }
}

/** The file's text as a worklist: later lines change what earlier ones say; a line that can't be read is skipped and named. */
export function parseWorklist(text: string): Worklist {
  const entries = new Map<string, Entry>();
  const notes = new Set<string>();
  const broken: number[] = [];
  const named = new Set<string>();
  let who: Worklist["who"] = null;
  let [seen, told, again] = [NEVER, NEVER, NEVER];
  let alarm: Worklist["alarm"] = { since: null, from: 0, on: false };
  text.split("\n").forEach((raw, i) => {
    if (raw.trim() === "") {
      return;
    }
    const l = lineOf(raw);
    if (l === null) {
      broken.push(i + 1);
    } else if (l?.kind === "entry" && !entries.has(l.run)) {
      entries.set(l.run, { run: l.run, id: shortId(l.run), thread: l.thread, braid: l.braid, sent: l.sent, taken: l.at, text: l.text, state: l.state, at: l.at, opened: l.state === "open" ? i : -1, restored: l.restored === true, news: l.news ?? null });
    } else if (l?.kind === "state") {
      const e = entries.get(l.run);
      if (e !== undefined) {
        entries.set(l.run, { ...e, state: l.state, at: l.at, text: l.text ?? e.text, ...(l.state === "taking" ? { taken: l.at } : {}), ...(l.state === "open" ? { opened: i } : {}) });
      }
    } else if (l?.kind === "note") {
      who = { role: l.role, who: l.who };
      if (l.run !== null) {
        notes.add(l.run);
      }
      if (l.told === true) {
        told = { line: i, at: l.at };
      }
      if (l.again === true) {
        again = { line: i, at: l.at };
      }
    } else if (l?.kind === "named") {
      l.runs.forEach((r) => named.add(r));
    } else if (l?.kind === "told") {
      told = { line: i, at: l.at };
    } else if (l?.kind === "seen") {
      seen = { line: i, at: l.at };
    } else if (l?.kind === "alarm") {
      alarm = { since: l.since, from: l.from, on: l.on };
    }
  });
  return { entries, notes, who, seen, told, again, alarm, named, broken };
}

export const inState = (w: Worklist, state: EntryState): Entry[] => [...w.entries.values()].filter((e) => e.state === state);

/** The entries in this state that are messages, not news: the open work. */
export const messagesIn = (w: Worklist, state: EntryState): Entry[] => inState(w, state).filter((e) => e.news === null);
export const openNews = (w: Worklist): Entry[] => inState(w, "open").filter((e) => e.news !== null);
/** Open news the thread has neither looked at nor been told of. */
export const unnamedNews = (w: Worklist): Entry[] => openNews(w).filter((e) => e.opened > w.seen.line && !w.named.has(e.run));

/** The lines that leave one news entry: older open news about the same are done, and their wait goes on. */
export function newsLines(w: Worklist, news: { readonly thread: string | null; readonly braid: string | null; readonly about: string; readonly text: string }, now: Date): Line[] {
  const at = now.toISOString();
  const older = openNews(w).filter((e) => e.news?.about === news.about);
  const unnamed = new Set(unnamedNews(w).map((e) => e.run));
  const since = older.flatMap((e) => (unnamed.has(e.run) && e.news !== null ? [e.news.since] : [])).sort()[0] ?? at;
  return [
    ...older.map((e): Line => ({ kind: "state", run: e.run, state: "done", at })),
    { kind: "entry", run: `news:${randomUUID()}`, thread: news.thread, braid: news.braid, sent: at, at, text: news.text, state: "open", news: { about: news.about, since } },
  ];
}

/** The file name of a thread: its id with every character a file name can't hold written as `%xx`; a very long one is cut and told apart by a hash. */
export function threadFile(thread: string): string {
  const id = stable(thread);
  const name = id.replace(/[^A-Za-z0-9._-]/g, (c) => `%${(c.codePointAt(0) ?? 0).toString(16)}`);
  return name.length <= 160 ? name : `${name.slice(0, 140)}-${createHash("sha1").update(id).digest("hex").slice(0, 16)}`;
}

/** Entries over for this long are removed by `clean`. */
const KEEP_MS = 7 * 24 * 60 * 60_000;
/** How long the board waits for the lock before it leaves the thread to the next refresh. */
const BOARD_WAIT_MS = 2_000;
const WHAT = "the worklist";
const CANCELLED = ".cancelled.jsonl";

const readText = (file: string): string => {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return "";
    }
    throw error;
  }
};

/** The ids the sweep has cancelled or was about to; `settled`: those the file needn't hold (never taken after all, or lost for good and told). */
export interface Cancelled {
  readonly runs: ReadonlySet<string>;
  readonly settled: ReadonlySet<string>;
  /** False when there is no file: what it held isn't known. */
  readonly known: boolean;
}

function parseCancelled(file: string): Cancelled {
  const runs = new Set<string>();
  const settled = new Set<string>();
  for (const raw of readText(file).split("\n")) {
    try {
      const v = JSON.parse(raw) as { run?: unknown; settled?: unknown } | null;
      if (str(v?.run)) {
        (v.settled === true ? settled : runs).add(v.run);
      }
    } catch {
      // an empty or torn line
    }
  }
  return { runs, settled, known: existsSync(file) };
}

export interface StoreOptions {
  /** `~/.braid` unless given. */
  readonly home?: string;
  /** Writes to the open file and answers how many bytes went; replaced in tests (a full disk). */
  readonly write?: (fd: number, data: Buffer, offset: number, length: number, position: number) => number;
  readonly waitMs?: number;
}

export interface WorklistStore {
  readonly home: string;
  read(thread: string): Worklist;
  /** Adds the lines `fn` gives for the file as it is now, under its lock and flushed; the worklist after it. Nothing is added when it throws. */
  change(thread: string, fn: (now: Worklist) => readonly Line[]): Promise<Worklist>;
  /** `change` for a command, which may wait for the lock. */
  changeNow(thread: string, fn: (now: Worklist) => readonly Line[]): Worklist;
  cancelled(thread: string): Cancelled;
  /** Notes ids in the second file, flushed. */
  noteCancelled(thread: string, runs: readonly string[], settled?: boolean): Promise<void>;
  /**
   * Runs one board's whole sweep of a thread under a lock of its own, taken without waiting: false when another board sweeps it now.
   * A dead holder's lock is taken over as stale. `mine` throws once this one was (the machine slept): then nothing more may be cancelled or judged.
   */
  sweeping(thread: string, fn: (mine: () => void) => Promise<void>): Promise<boolean>;
  /** Removes entries done, delivered or withdrawn over 7 days ago from every file, and their ids from the second file. */
  clean(now: Date): Promise<void>;
}

export function worklistStore(o: StoreOptions = {}): WorklistStore {
  const home = o.home ?? braidHome();
  const dir = join(home, "worklists");
  const write = o.write ?? writeSync;
  const fileOf = (thread: string): string => join(dir, `${threadFile(thread)}.jsonl`);
  const secondOf = (thread: string): string => join(dir, `${threadFile(thread)}${CANCELLED}`);
  const makeDir = (d: string): void => void mkdirSync(d, { recursive: true, mode: 0o700 });

  /** Adds lines at the end, flushed. A torn last line is closed first, so it spoils no other; a write that fails is taken back. */
  const append = (file: string, lines: readonly unknown[]): void => {
    const fd = openSync(file, existsSync(file) ? "r+" : "wx+", 0o600);
    try {
      const size = fstatSync(fd).size;
      const last = Buffer.alloc(1);
      const torn = size > 0 && readSync(fd, last, 0, 1, size - 1) === 1 && last.toString() !== "\n";
      const data = Buffer.from(`${torn ? "\n" : ""}${lines.map((l) => `${JSON.stringify(l)}\n`).join("")}`);
      try {
        for (let done = 0; done < data.length; ) {
          const n = write(fd, data, done, data.length - done, size + done);
          if (n <= 0) {
            throw new Error(`nothing could be written to ${basename(file)}`);
          }
          done += n;
        }
        fsyncSync(fd);
      } catch (error) {
        try {
          ftruncateSync(fd, size);
        } catch {
          // The torn line is skipped when read.
        }
        throw error;
      }
    } finally {
      closeSync(fd);
    }
  };

  const changed = (thread: string, fn: (now: Worklist) => readonly Line[]): Worklist => {
    const file = fileOf(thread);
    const before = parseWorklist(readText(file));
    const lines = fn(before);
    if (lines.length === 0) {
      return before;
    }
    checkHeld(`${basename(file)}.lock`);
    // From the first entry on the second file is there: one that is missing later was lost, and says nothing about who cancelled.
    if (before.entries.size === 0 && !existsSync(secondOf(thread))) {
      writeFileSync(secondOf(thread), "", { mode: 0o600 });
    }
    append(file, lines);
    return parseWorklist(readText(file));
  };

  const replace = (file: string, lines: readonly string[]): void => {
    const tmp = `${file}.${process.pid}.tmp`;
    const fd = openSync(tmp, "w", 0o600);
    try {
      writeFileSync(fd, lines.map((l) => `${l}\n`).join(""));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameRetry(tmp, file);
  };

  const cleanFile = (file: string, now: Date): void => {
    const lines = readText(file).split("\n").filter((l) => l.trim() !== "");
    const list = parseWorklist(lines.join("\n"));
    const over = new Set([...list.entries.values()].filter((e) => e.state !== "open" && e.state !== "taking" && now.getTime() - Date.parse(e.at) > KEEP_MS).map((e) => e.run));
    if (over.size === 0) {
      return;
    }
    const read = lines.map(lineOf);
    const lastOf = (kind: string): number => read.findLastIndex((l) => l?.kind === kind);
    const last = new Set([lastOf("seen"), lastOf("alarm"), lastOf("note"), lastOf("told"), read.findLastIndex((l) => l?.kind === "note" && l.told === true), read.findLastIndex((l) => l?.kind === "note" && l.again === true)]);
    const keep = lines.filter((_, i) => {
      const l = read[i];
      // A line that can't be read goes: what the board cancelled is in the second file.
      return l === undefined ? true : l === null ? false : l.kind === "named" ? l.runs.some((r) => !over.has(r)) : l.kind === "entry" || l.kind === "state" ? !over.has(l.run) : last.has(i) || (l.kind === "note" && now.getTime() - Date.parse(l.at) <= KEEP_MS);
    });
    checkHeld(`${basename(file)}.lock`);
    // The second file first: an id there without an entry would bring the entry back.
    const second = file.replace(/\.jsonl$/, CANCELLED);
    const { runs, settled, known } = parseCancelled(second);
    if (known) {
      replace(second, [...runs].filter((r) => !over.has(r) && !settled.has(r)).map((run) => JSON.stringify({ run })));
    }
    replace(file, keep);
  };

  return {
    home,
    read: (thread) => parseWorklist(readText(fileOf(thread))),
    change: (thread, fn) => lockedAsync(fileOf(thread), () => Promise.resolve().then(() => changed(thread, fn)), WHAT, makeDir, o.waitMs ?? BOARD_WAIT_MS),
    changeNow: (thread, fn) => locked(fileOf(thread), () => changed(thread, fn), WHAT, makeDir),
    cancelled: (thread) => parseCancelled(secondOf(thread)),
    noteCancelled: (thread, runs, settled = false) =>
      lockedAsync(
        fileOf(thread),
        () =>
          Promise.resolve().then(() => {
            const before = parseCancelled(secondOf(thread));
            const fresh = runs.filter((r) => !(settled ? before.settled : before.runs).has(r));
            if (fresh.length > 0) {
              checkHeld(`${threadFile(thread)}.jsonl.lock`);
              append(secondOf(thread), fresh.map((run) => (settled ? { run, settled } : { run })));
            }
          }),
        WHAT,
        makeDir,
        o.waitMs ?? BOARD_WAIT_MS,
      ),
    async sweeping(thread, fn) {
      const file = `${fileOf(thread)}.sweep`;
      let entered = false;
      try {
        await lockedAsync(file, () => ((entered = true), fn(() => checkHeld(`${basename(file)}.lock`))), "the sweep", makeDir, 0);
      } catch (error) {
        if (entered || !(error instanceof LockError)) {
          throw error;
        }
      }
      return entered;
    },
    async clean(now) {
      const names = existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith(".jsonl") && !n.endsWith(CANCELLED)) : [];
      for (const name of names) {
        const file = join(dir, name);
        await lockedAsync(file, () => Promise.resolve().then(() => cleanFile(file, now)), WHAT, makeDir, o.waitMs ?? BOARD_WAIT_MS);
      }
    },
  };
}

// The threshold, for the whole machine.

export const DEFAULT_THRESHOLD = 10;
const MAX_THRESHOLD = 1000;

export interface Threshold {
  /** More agents' messages than this waiting: they are moved. Null: off. */
  readonly limit: number | null;
  readonly source: "default" | "file" | "damaged";
}

export const thresholdFile = (home: string = braidHome()): string => join(home, "worklist.json");
const validThreshold = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= MAX_THRESHOLD;

/** 10 with no file; a file that can't be read counts as off, so a slip never moves messages. */
export function readThreshold(home: string = braidHome()): Threshold {
  try {
    const text = readText(thresholdFile(home));
    if (text === "" && !existsSync(thresholdFile(home))) {
      return { limit: DEFAULT_THRESHOLD, source: "default" };
    }
    const v = (JSON.parse(text.replace(/^\uFEFF/, "")) as { threshold?: unknown } | null)?.threshold;
    if (v === "off" || validThreshold(v)) {
      return { limit: v === "off" ? null : v, source: "file" };
    }
  } catch {
    // damaged
  }
  return { limit: null, source: "damaged" };
}

/** The word of `braid worklist threshold <n>|off` as a threshold; undefined when it is neither. */
export const parseThreshold = (word: string): number | null | undefined => (word === "off" ? null : /^\d+$/.test(word) && validThreshold(Number(word)) ? Number(word) : undefined);

export function writeThreshold(limit: number | null, home: string = braidHome()): void {
  const file = thresholdFile(home);
  locked(
    file,
    () => {
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, `${JSON.stringify({ threshold: limit ?? "off" }, null, 2)}\n`);
      renameRetry(tmp, file);
    },
    "the worklist threshold",
    (d) => void mkdirSync(d, { recursive: true }),
  );
}

/** "Short again": a third of the threshold, rounded down. */
export const shortAgain = (limit: number): number => Math.floor(limit / 3);

// The worklist message, and the open work.

const FIRST_LINE = "From the board: too many messages waited in your queue, so the board moves agents' messages to your worklist. Run: braid worklist";

/** The worklist message: true at any moment, also in the middle of a sweep, so it names no number and no time. */
export const WORKLIST_MESSAGE = `${FIRST_LINE}
First look for a hold or a Go in what it lists and follow the newest. Then handle the rest, newest state per braid first, and end your turn; what comes later is for your next turn. An older message never overrules a newer one: before a merge or an answer, check the PR's head or the request as it is now. Mark what you dealt with: braid worklist done <ids>`;

const NEWS_LINE = "From the board: something waits for you in your worklist. Run: braid worklist";
/** The message for news, with the same instructions and true of moved messages too: it may be the one that stays when a sweep comes. */
export const NEWS_MESSAGE = `${NEWS_LINE}${WORKLIST_MESSAGE.slice(FIRST_LINE.length)}`;

/** Whether a text is one of the worklist messages'. */
export const isWorklistText = (text: string): boolean => text.startsWith(FIRST_LINE) || text.startsWith(NEWS_LINE);

/** Whether a waiting message is the board's worklist message: by its run id, else by its first line. */
export const isNote = (m: WaitingMessage, w: Worklist): boolean => m.writer === "other" && m.lane === "message" && (w.notes.has(m.run) || isWorklistText(m.text));

export interface OpenWork {
  readonly open: number;
  /** Sent in the last hour; done or read from the queue by the agent in the last hour, as far as the file knows. */
  readonly added: number;
  readonly done: number;
  readonly oldest: string | null;
}

const HOUR = 60 * 60_000;

/** What waits in the queue plus what is open in the file, each message once. */
export function openWork(w: Worklist, queue: ThreadQueue | undefined, now: Date): OpenWork {
  const sent = new Map<string, string>((queue?.messages ?? []).filter((m) => !isNote(m, w)).map((m) => [m.run, m.at]));
  for (const e of [...messagesIn(w, "open"), ...messagesIn(w, "taking")]) {
    sent.set(e.run, e.sent);
  }
  const recent = (at: string): boolean => now.getTime() - Date.parse(at) < HOUR;
  const all = new Map<string, string>([...[...w.entries.values()].filter((e) => e.news === null).map((e) => [e.run, e.sent] as const), ...sent]);
  return {
    open: sent.size,
    added: [...all.values()].filter(recent).length,
    done: [...messagesIn(w, "done"), ...messagesIn(w, "delivered")].filter((e) => recent(e.at)).length,
    oldest: [...sent.values()].sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null,
  };
}

/** The mark's and the push's words. */
export const workText = (o: OpenWork, now: Date): string => `${o.open} open, ${o.added} new and ${o.done} done in the last hour${o.oldest === null ? "" : `, the oldest since ${clock(o.oldest, now)}`}`;

/** What the cards say of a thread's open work: the "too much for one thread" mark while the alarm is on, and a programme card's line. */
export interface ThreadMarks {
  readonly swamped: string | null;
  readonly mail: CardMail | null;
}

/**
 * Both from one read of the file, counted as the alarm counts (`openWork`). The line (0196/D) is there only above the threshold or
 * while the alarm is on; none with the threshold off or a line of the file that can't be read, where the count isn't known.
 */
export function threadMarks(store: WorklistStore, thread: string, queue: ThreadQueue | undefined, now: Date): ThreadMarks {
  const w = store.read(thread);
  const work = openWork(w, queue, now);
  const swamped = w.alarm.on ? `Too much for one thread: ${workText(work, now)}` : null;
  const { limit } = readThreshold(store.home);
  if (limit === null || w.broken.length > 0 || (!w.alarm.on && work.open <= limit)) {
    return { swamped, mail: null };
  }
  const waiting = (queue?.messages ?? []).filter((m) => !isNote(m, w)).length;
  return { swamped, mail: { waiting, todo: work.open - waiting, oldest: work.oldest, alarm: w.alarm.on ? { added: work.added, done: work.done } : null } };
}

/** The card's mark while the alarm is on; null otherwise. */
export const swampMark = (store: WorklistStore, thread: string, queue: ThreadQueue | undefined, now: Date): string | null => threadMarks(store, thread, queue, now).swamped;
