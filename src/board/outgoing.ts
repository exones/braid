// The outgoing list (0204/A, docs/board.md "Outgoing clicks"): a click on the board is saved on this computer before the page gets its
// reply, one file per click in the main checkout's `.braid/outgoing/`, and this board's runner then gets it on the record, pushed and
// told, one after another. The file is deleted once all three are done; nothing is kept of a sent click.
//
// A click is done once: the commit that records it names its id (`Braid-Click:`), and the runner looks for that line before it writes.
// How far a click is comes from the record, origin and the marks of who was told, never from the file: a board that was killed at any
// step goes on from what it finds there.
import { randomBytes } from "node:crypto";
import { closeSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clickAnywhere, clickOn, fetchBranchAsync, type FetchResult, lockedBranchAsync, pushBranchUnlockedAsync } from "../braids/gitbranch.js";
import { PublicTextError } from "../braids/private-text.js";
import { mainCheckoutOf, mainCheckoutOfAsync } from "../braids/repo.js";
import { REQUESTS } from "../braids/requests.js";
import { ensureStateDir, locked, LockError, lockedAsync, renameRetry } from "../braids/state.js";
import { NotNow, UsageError } from "../commands/usage-error.js";
import type { Good } from "./feed.js";
import { bareRefusal } from "./sends.js";
import type { ReadSignals } from "./signals.js";

/** One saved click, as its file has it. `state`: `refused` came back and waits for the user, `failing` is tried again but late. */
export interface Click {
  readonly version: 1;
  readonly id: string;
  readonly at: string;
  readonly action: string;
  readonly body: Readonly<Record<string, unknown>>;
  /** What it is, for the page: `Answer to 0412: A, keep both`. */
  readonly label: string;
  readonly tries: number;
  readonly lastTry: string | null;
  /** Why the last try didn't finish it; null before the first try and while one runs. */
  readonly error: string | null;
  /** `noted`: it is out, and stays on the list until the user has read what its action said (`note`). */
  readonly state: "waiting" | "refused" | "failing" | "noted";
  readonly note?: string;
  /** The later Holds that passed it (0204/C), by click id and card (`0412`, `pm/<slug>`, `all`): when it goes out, it leaves what they hold. */
  readonly passed?: readonly { readonly by: string; readonly card: string }[];
  /** A Hold that passed a click which would have ended the hold still there. */
  readonly over?: Over;
  /** A Hold that is made: the time its hold has on the record. */
  readonly made?: string;
  /** On a click that may end a hold: the holds on the record that this board knows the press of, and those the click is about. */
  readonly holds?: readonly KnownHold[];
  /** Start and Merge (0204/D): what is, or was, asked of T3; written before it is asked. */
  readonly ask?: Ask;
  /** The reply got lost and the look-up can't tell whether T3 took it: never sent again by itself. */
  readonly unsure?: true;
  /** The user pressed Retry on an `unsure` one: it is looked up once more, then asked again. */
  readonly retried?: true;
}

/** What a Start or a Merge asks T3 for: the branch of the thread to make, or the thread and the message. */
export interface Ask {
  readonly branch?: string;
  /** The title the launched thread gets. */
  readonly title?: string;
  /** The runs whose user message already said the same before a Merge was asked: not this ask's. */
  readonly had?: readonly string[];
  readonly base?: string;
  readonly planned?: boolean;
  readonly thread?: string | null;
  readonly link?: string | null;
  readonly message?: string;
  readonly pr?: number;
  /** T3 has it: from then on the board only waits to see it happen. */
  readonly sent?: true;
  /** When T3 took it. */
  readonly at?: string;
}

/** What came of asking: T3 took it, refused it, or no reply came. */
export type Answer = { readonly state: "sent"; readonly thread: string | null; readonly link: string | null; readonly warning: string | null } | { readonly state: "refused"; readonly why: string } | { readonly state: "lost" };
export type Sent = Extract<Answer, { state: "sent" }>;

/** A click that asks T3 for something once (0204/D): Start launches a thread, Merge sends a message. Nothing is written to the record. */
export interface Once {
  /** Today's checks on fresh reads, right before. A `UsageError` is the refusal; a `NotNow` or a fault leaves nothing sent and is tried again. */
  readonly prepare: (click: Click, good: Good | undefined, holds: () => readonly Click[], known: () => readonly KnownHold[]) => Promise<Ask>;
  readonly send: (click: Click, ask: Ask) => Promise<Answer>;
  /** Looks for the thread or the message of a try whose reply got lost; null when it isn't there, `unread` when T3 couldn't be read. */
  readonly find: (click: Click, ask: Ask) => Promise<Sent | "unread" | null>;
  /** True once this read shows it happened; a string: why it can't any more; false: not yet. */
  readonly done: (click: Click, good: Good) => boolean | string;
}

/** A hold on the record: of which card, its time there, and when the user pressed for it; of one a new click is about, when that click came. */
export interface KnownHold {
  readonly card: string;
  readonly made: string;
  readonly pressed: string;
}
/** When the user pressed: a click that waited in a browser is older than its arrival. */
export const pressedAt = (c: Pick<Click, "at" | "body">): string => (typeof c.body["clicked"] === "string" ? c.body["clicked"] : c.at);
/** What a try of a click of several writes gives: what its card still tells the user, and of a Hold `Click.made`. */
export interface Made {
  readonly note: string | null;
  readonly made?: string | undefined;
}

/**
 * A Hold made over a hold that an earlier click would have ended: a new hold, as if that click had been made. `first`: the braid that click
 * puts first in the line; `only`: it lets the braid run despite the switches over it, but for these, which are on by a later Hold.
 */
export interface Over {
  readonly first?: string;
  readonly only?: readonly string[];
}
/** Whether a click has ended: only its card and the list still show it. */
export const ended = (c: Pick<Click, "state">): boolean => c.state === "refused" || c.state === "noted";
/** The cards of the later Holds that passed a click. */
export const laterHolds = (c: Pick<Click, "passed">): ReadonlySet<string> => new Set((c.passed ?? []).map((p) => p.card));

/** How far a click is, worked out from the record, origin and the marks of who was told. */
export interface Steps {
  readonly recorded: boolean;
  readonly pushed: boolean;
  readonly told: boolean;
}

/** A click as the page reads it; `unread`: a file this version can't read, kept and named in `label`. */
export type OutgoingRow = Omit<Click, "version"> & { readonly steps: Steps; /** Its question or card is open again: it was refused, or isn't recorded a minute after the click. */ readonly back: boolean; readonly unread?: true };

/** What a save's check may know beside the signals: the board as shown, and the clicks on their way. */
export interface Shown {
  readonly good: Good | undefined;
  readonly going: readonly Click[];
  /** Those that are out, as far as this board remembers. */
  readonly out: readonly Click[];
}

/** What a move, a Hold or a Go needs of the runner (0204/C): its action may write several times, on plans' branches too. */
export interface Several {
  /** What it is of: a new click takes the place of one of the same thing that came back. */
  readonly thing: (body: Click["body"]) => string;
  /** The last word of origin on the branches it writes. */
  readonly fetch: (click: Click, good: Good) => Promise<FetchResult>;
  /** Whether it writes a plan's branch, which is only written where it can be pushed: then it isn't begun while origin can't be asked. */
  readonly plan: (click: Click) => boolean;
  /** A Hold: a click behind it waits until its agents were told, or one couldn't be, so that they hear both in order. */
  readonly heardFirst: boolean;
  /**
   * For a Hold, which passes the earlier clicks that aren't recorded. `wait`: it stays behind this one; `Over`: this one would end the hold it
   * is of, so it is made anew over that; `later`: this one has to know of the Hold when it goes out; null: neither matters to the other.
   * Absent: this click passes none.
   */
  readonly passes?: (hold: Pick<Click, "action" | "body">, earlier: Pick<Click, "action" | "body" | "passed">) => Over | "wait" | "later" | null;
  /** The card it stands on, as `passed` names it. */
  readonly card: (body: Click["body"]) => string;
  /** The holds a click pressed now is about: those of the board's last read. */
  readonly about?: (body: Click["body"], good: Good, at: Date) => readonly KnownHold[];
}

/** One kind of click: what is checked before it is saved, and how it is done. */
export interface ClickKind {
  /**
   * The body as it is saved, checked against what the board already knows; throws the refusal. No `git`, `gh` or `t3`. `known`: the signals
   * with the clicks that are out and the read doesn't have yet, or (`going`) also with those still on their way.
   */
  readonly checked: (body: unknown, at: Date, known: (going: boolean) => ReadSignals | undefined, shown: Shown) => Readonly<Record<string, unknown>>;
  /** `good`: the last read, its signals with the clicks before this one. */
  readonly label: (body: Click["body"], good: Good | undefined) => string;
  /** What it is of: clicks of one key are recorded in the order they were made (`LINE_ALL`: with those of every line). */
  readonly key: (body: Click["body"]) => string;
  readonly several?: Several;
  /** Start and Merge: `record`, `tell`, `apply` and `recorded` are then not used. */
  readonly once?: Once;
  readonly name: (body: Click["body"]) => string;
  /** The answer a saved click must come after: its time is later (a change of an answer); null: none. */
  readonly after?: (body: Click["body"]) => string | null;
  /** A second click while the first is on its way replaces it when nothing of it can be on the record, else is refused with these words; absent: both go, in order. */
  readonly again?: (first: Click) => string;
  /**
   * Writes the record, with the click's id and time, and pushes it; the warning when it stayed local. A `UsageError` is the record's refusal.
   * Of a click of several writes: `Made`.
   */
  readonly record: (click: Click, good: Good | undefined) => Promise<string | null | Made>;
  /** Whether a click the record refused has nothing left to say, so it ends by itself: the user's same answer is on the record (0222). */
  readonly moot?: (click: Click) => Promise<boolean>;
  /** Why the click that `commit` records doesn't count, when somebody's later one was on origin before it got there; null when it does. */
  readonly beaten?: (click: Click, commit: string) => Promise<string | null>;
  /** Tells the agents that wait for it; why one that can be told still isn't, null when nothing is left to do here. `queued`: it goes in a moment by itself. */
  readonly tell: (click: Click, good: Good | undefined) => Promise<string | null | "queued">;
  /** The signals with the click done; null when they have it already, or can't take it. */
  readonly apply: (sig: ReadSignals, click: Click) => ReadSignals | null;
  /** Whether these signals have the click recorded. */
  readonly recorded: (sig: ReadSignals, click: Click) => boolean;
}

/** What the runner asks of its board. */
export interface Hooks {
  /** The list changed: the open pages read again. */
  readonly changed: () => void;
  /** Something was recorded or told: the project is read again. */
  readonly refresh: () => void;
  readonly good: () => Good | undefined;
}

export interface OutgoingOptions {
  readonly now?: () => Date;
  /** The waits between two tries (ms); the last one goes on for ever. */
  readonly waits?: readonly number[];
  /** How long a click behind a Hold waits for its texts (ms). */
  readonly heardMs?: number;
  readonly log?: (line: string) => void;
}

export interface Outgoing {
  /**
   * Checks and saves a click; its id. The same id twice is saved once. Rejects with the refusal, also when it can't be saved. Only a second
   * answer after failed tries of the first asks `git`, for a limited time, whether the first is recorded.
   */
  save(action: string, body: unknown, id: unknown): Promise<string>;
  rows(good: Good | undefined): OutgoingRow[];
  /** The read with the clicks it doesn't have yet taken as done. The one place that decides it, for every page, count and push. */
  over(good: Good): Good;
  /** The clicks of an action on their way, oldest first; a refused one isn't. */
  going(action: string): Click[];
  /** The Holds that are out, that no later click ended and that this read doesn't have yet: their cards keep a mark until a read does. */
  landed(good: Good): Click[];
  /** Tries again now, a refused one too. */
  retry(id: string): Promise<void>;
  takeBack(id: string): Promise<void>;
  /** Closes a refused one, or one whose note is read. */
  close(id: string): Promise<void>;
  start(hooks: Hooks): void;
  /** No further step starts; resolves once the running one has ended, or after `ms`. */
  stop(ms?: number): Promise<void>;
}

/** The waits between two tries of a click. */
export const WAITS_MS = [5_000, 15_000, 60_000, 300_000] as const;
/** A click not recorded this long after it was made: its question is open again, while the board goes on trying. */
export const BACK_AFTER_MS = 60_000;
/** How long a stopping board waits for the step that runs. */
export const STOP_WAIT_MS = 10_000;
/** How long a save waits for another board's change of a file; the page waits with it. */
const EDIT_WAIT_MS = 1_000;
/** How long a click whose tries failed is looked up on the record, before it is taken back or replaced; without an answer it is neither. */
const LOOKUP_MS = 10_000;
/** How often the folder is looked at for clicks another board saved, or left behind. */
const LOOK_MS = 5_000;
/** How many finished clicks are remembered, so that one sent twice is known. */
const DONE_KEPT = 500;

/** How long a click behind a Hold waits for the Hold's texts (`Several.heardFirst`). */
export const HEARD_MS = 30_000;

/** The keys of programmes' lines start so; `LINE_ALL` is of all of them (Hold all, or a click whose programme isn't known). */
export const LINE = "line:";
export const LINE_ALL = `${LINE}*`;
const clash = (a: string, b: string): boolean => a === b || (a === LINE_ALL && b.startsWith(LINE)) || (b === LINE_ALL && a.startsWith(LINE));

const ID = /^c-[0-9a-f]{12}$/;
const SENT = "It was already sent, so it can't be taken back; change the answer or bring the question back instead";
const NONE: Steps = { recorded: false, pushed: false, told: false };
/** Whether T3 was asked for a Start or a Merge, or may have been: a Retry of one that may have says so until its `ask` is written again. */
const askedOnce = (c: Pick<Click, "ask" | "retried">): boolean => c.ask !== undefined || c.retried === true;
/** Why such a one can't be taken back; a Start and a Merge write no record. */
function askedWords(c: Click): string {
  if (c.unsure === true || c.retried === true) {
    return "It may have been asked already, so it can't be taken back; look in T3";
  }
  const sent = c.ask?.sent === true;
  if (c.action === "start") {
    return `${sent ? "Its coordinator was launched" : "Its coordinator is being launched"} already, so it can't be taken back`;
  }
  return `The coordinator ${sent ? "was" : "is being"} asked to merge already, so it can't be taken back`;
}
const HAPPENED = "It has happened already, so it can't be taken back";

type Read = { readonly click: Click } | { readonly unread: string };

function parsed(text: string): Read {
  let v: Partial<Record<keyof Click, unknown>>;
  try {
    v = JSON.parse(text) as typeof v;
  } catch {
    return { unread: "it is damaged" };
  }
  if (typeof v !== "object" || v === null) {
    return { unread: "it is damaged" };
  }
  if (v.version !== 1) {
    return { unread: typeof v.version === "number" ? `a newer braid wrote it (version ${v.version})` : "it is damaged" };
  }
  const str = (x: unknown): boolean => typeof x === "string";
  const ok = str(v.id) && ID.test(v.id as string) && str(v.at) && !Number.isNaN(Date.parse(v.at as string)) && str(v.action) && typeof v.body === "object" && v.body !== null && str(v.label)
    && Number.isInteger(v.tries) && (v.lastTry === null || str(v.lastTry)) && (v.error === null || str(v.error)) && ["waiting", "refused", "failing", "noted"].includes(v.state as string) && (v.passed === undefined || Array.isArray(v.passed)) && (v.holds === undefined || Array.isArray(v.holds));
  return ok ? { click: v as Click } : { unread: "it is damaged" };
}

/** Writes the file whole or not at all: beside it, flushed to the disk, then renamed over it. */
function writeWhole(dir: string, name: string, click: Click): void {
  const tmp = join(dir, `.${name}.${process.pid}.tmp`);
  try {
    const fd = openSync(tmp, "w");
    try {
      writeFileSync(fd, `${JSON.stringify(click, null, 2)}\n`);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameRetry(tmp, join(dir, name), renameSync);
  } catch (error) {
    try {
      unlinkSync(tmp);
    } catch {
      // never made
    }
    throw error;
  }
}

const words = (error: unknown): string => (error instanceof Error ? error.message : String(error)).split("\n")[0] ?? "";
/** A write's warning without the advice for a command's user: the board pushes it itself. */
const reason = (warning: string): string => warning.split(/; the \w+ is committed to the local /)[0] ?? warning;
export const noRemote = (warning: string): boolean => warning.startsWith("no remote ");

export function outgoing(root: string, kinds: Readonly<Record<string, ClickKind>>, o: OutgoingOptions = {}): Outgoing {
  const now = o.now ?? (() => new Date());
  const waits = o.waits ?? WAITS_MS;
  const heardMs = o.heardMs ?? HEARD_MS;
  const log = o.log ?? ((line: string) => void process.stderr.write(`braid board: ${new Date().toISOString()} ${line}\n`));
  let braid = "";
  let dir = "";
  /** Whether the project's main checkout is known. One that can't be read (no repository) has no list: its clicks are refused, and it is asked again. */
  const placed = (main: string | null): boolean => {
    if (main !== null) {
      braid = join(main, ".braid");
      dir = join(braid, "outgoing");
    }
    return main !== null;
  };
  placed(mainCheckoutOf(root));

  /**
   * What this board saw beside the files: how far each click is, when it is tried next, its last error while a try runs. Another board may have
   * gone further since, so it serves what is shown and the order of the tries, never whether a click may be removed (`begun`).
   */
  const steps = new Map<string, Steps>();
  const due = new Map<string, number>();
  const lastError = new Map<string, string>();
  /**
   * Clicks whose file is gone because they are out, with when: a read that began before that doesn't show them yet. Not `sure`: it went
   * without this board's doing, and the record is being asked whether it is out or was taken back.
   */
  const done = new Map<string, { readonly click: Click; readonly at: number; readonly sure: boolean }>();
  /** The files as last read, by name. */
  let files = new Map<string, { readonly stamp: string; readonly read: Read }>();
  let hooks: Hooks | null = null;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> | null = null;
  let stopping = false;

  /** When this board recorded a click of several writes: a read that began later has it. */
  const recordedAt = new Map<string, number>();
  /** The Holds whose texts went out or failed. */
  const heard = new Set<string>();
  const onRecord = (c: Click): Promise<{ readonly commit: string | null; readonly pushed: boolean }> => (kinds[c.action]?.several === undefined ? clickOn(root, REQUESTS, c.id) : clickAnywhere(root, c.id));
  const fetchFor = (c: Click): Promise<FetchResult> => {
    const good = hooks?.good();
    const several = kinds[c.action]?.several;
    return several === undefined || good === undefined ? fetchBranchAsync(root, REQUESTS) : several.fetch(c, good);
  };

  const forget = (id: string): void => {
    heard.delete(id);
    for (const m of [steps, due, lastError]) {
      m.delete(id);
    }
  };
  const finished = (click: Click, sure = true): void => {
    done.set(click.id, { click, at: Date.now(), sure });
    forget(click.id);
    for (const id of [...done.keys()].slice(0, Math.max(0, done.size - DONE_KEPT))) {
      done.delete(id);
      recordedAt.delete(id);
    }
  };
  /** Asks the record of a click whose file another board removed. */
  const settle = async (click: Click): Promise<void> => {
    const on = await onRecord(click).catch(() => null);
    const had = done.get(click.id);
    if (on === null || had === undefined || had.sure) {
      return;
    }
    if (on.commit === null) {
      done.delete(click.id);
    } else {
      done.set(click.id, { ...had, sure: true });
    }
    hooks?.changed();
  };
  /** The files now, in the order of the clicks. */
  const look = (): (readonly [string, Read])[] => {
    let names: string[];
    if (dir === "") {
      return [];
    }
    try {
      names = readdirSync(dir).filter((n) => n.endsWith(".json") && !n.startsWith(".")).sort();
    } catch {
      names = [];
    }
    const next = new Map<string, { readonly stamp: string; readonly read: Read }>();
    for (const name of names) {
      const path = join(dir, name);
      try {
        const s = statSync(path);
        const stamp = `${s.ino} ${s.size} ${s.mtimeMs}`;
        const had = files.get(name);
        next.set(name, had?.stamp === stamp ? had : { stamp, read: parsed(readFileSync(path, "utf8")) });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
          next.set(name, files.get(name) ?? { stamp: "", read: { unread: words(error) } });
        }
      }
    }
    for (const [name, { read }] of files) {
      if (!next.has(name) && "click" in read && !ended(read.click)) {
        finished(read.click, false);
        void settle(read.click);
      }
    }
    files = next;
    return [...files].map(([name, { read }]) => [name, read] as const);
  };
  const clicks = (): Click[] => look().flatMap(([, read]) => ("click" in read ? [read.click] : []));
  const nameOf = (click: Click): string => `${click.at.replaceAll(":", "-")}-${click.id}.json`;
  /** The click's file: its name is the click's, unless giving it that name failed (`replace`). */
  const fileOf = (click: Click): string => [...files].find(([, { read }]) => "click" in read && read.click.id === click.id)?.[0] ?? nameOf(click);
  const remove = (click: Click): void => {
    const name = fileOf(click);
    unlinkSync(join(dir, name));
    files.delete(name);
  };
  const put = (click: Click): void => {
    writeWhole(dir, fileOf(click), click);
    look();
  };
  /** One change of a click's file at a time, across the boards of this computer; null when the click is gone. */
  const edit = (id: string, change: (click: Click) => Click | null): Promise<Click | null> =>
    lockedAsync(join(braid, "outgoing-edit"), async () => {
      const click = clicks().find((c) => c.id === id);
      const next = click === undefined ? null : change(click);
      if (next !== null) {
        put(next);
      }
      return next;
    }, "the outgoing list");
  const kindOf = (click: Click): ClickKind => {
    const kind = kinds[click.action];
    if (kind === undefined) {
      throw new Error(`this braid has no click ${click.action}`);
    }
    return kind;
  };
  const keyOf = (click: Click): string => kinds[click.action]?.key(click.body) ?? click.id;
  const thingOf = (kind: ClickKind | undefined, body: Click["body"]): string => kind?.several?.thing(body) ?? kind?.key(body) ?? "";

  /** The holds these clicks made. */
  const knownHolds = (list: readonly Click[]): KnownHold[] => list.flatMap((c) => (c.made === undefined ? [] : [{ card: kinds[c.action]?.several?.card(c.body) ?? "", made: c.made, pressed: pressedAt(c) }]));

  const isRecorded = (c: Click): boolean => steps.get(c.id)?.recorded === true;
  const isOnce = (c: Pick<Click, "action">): boolean => kinds[c.action]?.once !== undefined;
  const recordedIn = (good: Good | undefined, c: Click): boolean => c.ask?.sent === true || steps.get(c.id)?.recorded === true || (good !== undefined && kinds[c.action]?.recorded((good.read ?? good).sig, c) === true);
  /** Whether click `x`, made after the Hold `hold`, ended its hold: by `Several.passes`, when it would have it made anew over `x`. */
  const lifted = (x: Click, hold: Click): boolean => {
    const how = kinds[hold.action]?.several?.passes?.(hold, x) ?? null;
    return how !== null && typeof how === "object";
  };
  /** Finished clicks the read doesn't have yet. */
  const ahead = (good: Good, sure = false): Click[] => [...done.values()].filter((d) => d.at >= (good.began ?? 0) && (d.sure || !sure)).map((d) => d.click);
  const going = (action?: string): Click[] => clicks().filter((c) => !ended(c) && (action === undefined || c.action === action));
  /** A click of several writes that this read has: laid over it again, it would hide what was changed since. */
  const inRead = (good: Good, c: Click): boolean => kinds[c.action]?.several !== undefined && (recordedAt.get(c.id) ?? Number.POSITIVE_INFINITY) < (good.began ?? 0);
  const applied = (good: Good, list: readonly Click[]): ReadSignals => list.filter((c) => !inRead(good, c)).sort((a, b) => a.at.localeCompare(b.at)).reduce((s, c) => kinds[c.action]?.apply(s, c) ?? s, good.sig);
  const isBack = (good: Good | undefined, c: Click): boolean => c.state === "refused" || (c.state !== "noted" && now().getTime() - Date.parse(c.at) >= BACK_AFTER_MS && !recordedIn(good, c));
  /**
   * Whether something of the click is or may be on the record: whether it can no longer be removed. Its file says whether a try began and
   * whether one runs (or was cut off), the record how the tries ended, whichever board made them. `unknown`: origin may have it and can't be asked.
   */
  const begun = async (c: Click): Promise<"yes" | "no" | "unknown"> => {
    // A Start or a Merge is begun once its `ask` is written; a try that runs before that reads the list again before it asks.
    if (isOnce(c)) {
      return askedOnce(c) ? "yes" : "no";
    }
    if (c.tries === 0) {
      return "no";
    }
    if (c.error === null) {
      return "yes";
    }
    const asked = (async (): Promise<"yes" | "no" | "unknown"> => {
      if ((await onRecord(c)).commit !== null) {
        return "yes";
      }
      const f = await fetchFor(c);
      if ((await onRecord(c)).commit !== null) {
        return "yes";
      }
      return f.state === "offline" && !noRemote(f.why) ? "unknown" : "no";
    })().catch(() => "unknown" as const);
    let late: NodeJS.Timeout | undefined;
    const out = await Promise.race([asked, new Promise<"unknown">((end) => (late = setTimeout(() => end("unknown"), LOOKUP_MS)))]);
    clearTimeout(late);
    return out;
  };
  /** Whether no board has touched the click's file since it read `c`: what `begun` said of `c` then still holds. Asked under the list's lock. */
  const untouched = (c: Click, then: Click | undefined): boolean => then !== undefined && then.tries === c.tries && then.lastTry === c.lastTry && then.error === c.error && then.state === c.state && askedOnce(then) === askedOnce(c);

  const MOMENT = "Not saved: the first click of this request is being worked on; try again in a moment";
  /** Puts `click` in the place of `old` (`seen`: the list as the save read it, to tell what came since), under the list's lock. One rename decides it, so never both of two answers go out, and none is lost. */
  const replace = (old: readonly Click[], click: Click, seen: readonly Click[]): void => {
    const all = clicks();
    if (all.some((c) => c.id === click.id)) {
      return; // sent twice at once
    }
    const newer = all.some((c) => c.action === click.action && thingOf(kinds[c.action], c.body) === thingOf(kinds[click.action], click.body) && !seen.some((x) => x.id === c.id));
    if (newer || old.some((c) => !untouched(c, all.find((x) => x.id === c.id)))) {
      throw new UsageError(MOMENT);
    }
    const [first] = old.filter((c) => !ended(c));
    if (first === undefined) {
      put(click);
    } else {
      const name = fileOf(first);
      writeWhole(dir, name, click);
      files.delete(name);
      try {
        renameRetry(join(dir, name), join(dir, nameOf(click)), renameSync);
      } catch {
        // it goes out under the first one's name
      }
    }
    for (const c of old) {
      forget(c.id);
      if (c !== first) {
        try {
          remove(c);
        } catch {
          // A refused one stays shown; a change of the replaced answer is refused by the record.
        }
      }
    }
    look();
  };

  const save: Outgoing["save"] = async (action, body, given) => {
    if (given !== undefined && (typeof given !== "string" || !ID.test(given))) {
      throw new UsageError("a click's id is c- and 12 hex digits");
    }
    const kind = kinds[action];
    if (kind === undefined) {
      throw new UsageError(`no click ${action}`);
    }
    if (dir === "" && !placed(mainCheckoutOf(root))) {
      throw new UsageError("Not saved: the board can't read this project's folder as a Git repository; nothing was sent");
    }
    const id = typeof given === "string" ? given : `c-${randomBytes(6).toString("hex")}`;
    const all = clicks();
    if (done.get(id)?.sure === true || all.some((c) => c.id === id)) {
      return id;
    }
    const good = hooks?.good();
    const plain = good?.read ?? good;
    const known = (all: boolean): ReadSignals | undefined => (plain === undefined ? undefined : applied(plain, [...ahead(plain, true), ...(all ? going() : [])]));
    const out = [...all.filter((c) => c.state === "noted"), ...[...done.values()].flatMap((d) => (d.sure ? [d.click] : []))];
    const came = now();
    const kept = kind.checked(body, came, known, { good, going: going(), out });
    // A Merge (0204/G) is stopped by a later press, so it needs the presses too.
    const holds = kind.several?.about === undefined && action !== "merge" ? [] : [...knownHolds([...out, ...going()]), ...(plain === undefined ? [] : (kind.several?.about?.(kept, plain, came) ?? []))];
    const same = all.filter((c) => c.action === action && thingOf(kind, c.body) === thingOf(kind, kept));
    const first = kind.after?.(kept) == null && kind.again !== undefined ? same.filter((c) => !ended(c)) : [];
    for (const c of first) {
      const state = await begun(c);
      if (state !== "no") {
        throw new UsageError(state === "yes" ? kind.again?.(c) : "Not saved: the board can't tell yet whether your first answer is recorded, because origin doesn't answer; the first one is still going out");
      }
    }
    // After the click it changes and after the last one of the same thing, also on a clock that was set back; a name of its own.
    const after = [kind.after?.(kept) ?? null, ...same.map((c) => c.at), ...all.filter((c) => kind.several !== undefined && clash(keyOf(c), kind.key(kept))).map((c) => c.at)].flatMap((at) => (at === null ? [] : [Date.parse(at) + 1]));
    let at = Math.max(now().getTime(), ...after);
    while (all.some((c) => Date.parse(c.at) === at)) {
      at++;
    }
    const click: Click = { version: 1, id, at: new Date(at).toISOString(), action, body: kept, label: kind.label(kept, good === undefined ? good : { ...good, sig: known(true) ?? good.sig }), tries: 0, lastTry: null, error: null, state: "waiting", ...(holds.length === 0 ? {} : { holds }) };
    // The new click takes the place of what came back of the same thing, and of one nothing has begun.
    const old = [...first, ...same.filter(ended)];
    try {
      ensureStateDir(braid);
      mkdirSync(dir, { recursive: true });
      if (old.length === 0) {
        put(click);
      } else {
        // Another board may be about to begin one of them: that is a change of its file, so both hold the list's lock.
        locked(join(braid, "outgoing-edit"), () => replace(old, click, all), "the outgoing list", ensureStateDir, EDIT_WAIT_MS);
      }
    } catch (error) {
      if (error instanceof UsageError) {
        throw error;
      }
      if (error instanceof LockError) {
        throw new UsageError(MOMENT);
      }
      throw new UsageError(`Not saved: the board can't write to .braid/outgoing on its computer (${(error as NodeJS.ErrnoException).code ?? "unknown error"}); ${first.length === 0 ? "nothing was sent" : "your first answer is still going out"}`);
    }
    hooks?.changed();
    poke();
    return id;
  };

  /**
   * The writes of a move, a Hold or a Go: its action, which goes on after the steps an earlier try made. On origin's last word, and with no
   * plan's branch begun while origin can't be asked: until then the click is only saved here.
   */
  const act = async (c: Click, kind: ClickKind, several: Several): Promise<"later" | Made> => {
    const good = hooks?.good();
    if (good === undefined) {
      return "later"; // what it holds or releases is read from the board's first read
    }
    const f = await fetchFor(c);
    if (f.state === "offline" && !noRemote(f.why) && several.plan(c)) {
      throw new NotNow(f.why);
    }
    if (stopping) {
      return "later";
    }
    const made = await kind.record(c, good.read ?? good);
    recordedAt.set(c.id, Date.now());
    return typeof made === "object" && made !== null ? made : { note: made };
  };

  /** One click as far as it goes now: null when it is out. Throws a refusal, or what failed. */
  const attempt = async (c: Click, firstTry: boolean): Promise<string | null | "later"> => {
    const kind = kindOf(c);
    const set = (s: Partial<Steps>): void => void steps.set(c.id, { ...(steps.get(c.id) ?? NONE), ...s });
    const several = kind.several;
    let on = several === undefined ? await clickOn(root, REQUESTS, c.id) : { commit: null, pushed: false };
    if (several !== undefined) {
      if (steps.get(c.id)?.recorded !== true) {
        const made = await act(c, kind, several);
        if (made === "later") {
          return "later";
        }
        const { note, made: at } = made;
        if (note !== null || at !== undefined) {
          await edit(c.id, (x) => {
            const next = { ...x, ...(note === null ? {} : { note }), ...(at === undefined ? {} : { made: at }) };
            // Those that may end a hold learn of it in their files: they may go out after a restart.
            for (const y of at === undefined ? [] : going().filter((y) => (kinds[y.action]?.several?.about !== undefined || y.action === "merge") && y.id !== x.id)) {
              put({ ...y, holds: [...(y.holds ?? []), ...knownHolds([next])] });
            }
            return next;
          });
        }
        // The page and the acting board's texts follow the record, before anyone is told.
        hooks?.refresh();
      }
      on = await clickAnywhere(root, c.id);
      // With nothing to write (it was so already) there is nothing to push.
      on = { ...on, pushed: on.pushed || on.commit === null };
    } else if (on.commit === null && !firstTry) {
      // A push cut off before this board, or the one before it, knew: only origin can say.
      await fetchBranchAsync(root, REQUESTS);
      on = await clickOn(root, REQUESTS, c.id);
    }
    set({ recorded: several !== undefined || on.commit !== null, pushed: on.pushed });
    if (stopping) {
      return "later";
    }
    let failed: string | null = null;
    if (several === undefined && on.commit === null) {
      const said = await kind.record(c, undefined);
      const warning = typeof said === "string" ? said : null;
      on = await clickOn(root, REQUESTS, c.id);
      if (!on.pushed && warning !== null && !noRemote(warning)) {
        failed = reason(warning);
      }
      const pushed = on.pushed || (warning !== null && noRemote(warning));
      set({ recorded: true, pushed });
    } else if (!on.pushed) {
      const w = await lockedBranchAsync(root, REQUESTS, () => pushBranchUnlockedAsync(root, REQUESTS));
      const pushed = w.pushed || (w.warning !== null && noRemote(w.warning));
      failed = pushed ? null : reason(w.warning ?? "the push failed");
      set({ pushed });
      on = await onRecord(c);
    }
    // A click that waited here for origin was put behind what others had recorded there meanwhile, which can be a later answer. The commit
    // says so whoever pushed it, also after a restart.
    const beaten = on.pushed && on.commit !== null ? ((await kind.beaten?.(c, on.commit)) ?? null) : null;
    if (beaten !== null) {
      throw new UsageError(beaten);
    }
    if (stopping) {
      return "later";
    }
    const untold = await kind.tell(c, hooks?.good());
    set({ told: untold === null });
    if (untold !== "queued") {
      heard.add(c.id);
    }
    return failed ?? (untold === "queued" ? "later" : untold);
  };

  /** Whether an error is the record's word, not a fault: the click comes back and isn't tried again. */
  const refuses = async (error: unknown, c: Click): Promise<boolean> => {
    if (error instanceof PublicTextError) {
      return true;
    }
    if (!(error instanceof UsageError) || error instanceof NotNow) {
      return false;
    }
    if (kinds[c.action]?.several !== undefined) {
      // What an old copy of the line or of the record says isn't the last word.
      const f = await fetchFor(c);
      return !/ \(as of the last fetch: /.test(error.message) && (f.state !== "offline" || noRemote(f.why));
    }
    // "No such request" from an old copy of the record says nothing: it may be on origin.
    if (/: no request /.test(error.message)) {
      const f = await fetchBranchAsync(root, REQUESTS);
      return f.state !== "offline" || noRemote(f.why);
    }
    return true;
  };

  /** The unrecorded clicks before a Hold that touch what it holds learn of it in their files: also after a restart, whenever they go out. */
  const passedBy = (hold: Click): Over | undefined => {
    const several = kinds[hold.action]?.several;
    // One it passed at an earlier try and that was taken back since: the hold it would have ended is still there.
    let over: Over | undefined = hold.over === undefined ? undefined : {};
    for (const x of several?.passes === undefined ? [] : going().filter((x) => x.at < hold.at && !isRecorded(x))) {
      const how = several?.passes?.(hold, x) ?? null;
      if (several === undefined || how === null || how === "wait") {
        continue;
      }
      over = how === "later" ? over : { ...over, ...how };
      if (x.passed?.some((p) => p.by === hold.id) !== true) {
        put({ ...x, passed: [...(x.passed ?? []), { by: hold.id, card: several.card(hold.body) }] });
      }
    }
    return over;
  };
  /** A Hold that isn't made after all: the clicks it passed do again what they were made for. Under the list's lock. */
  const unpass = (id: string): void => {
    for (const x of clicks()) {
      if (x.passed?.some((p) => p.by === id) === true) {
        put({ ...x, passed: x.passed.filter((p) => p.by !== id) });
      }
    }
  };

  const work = async (c: Click): Promise<void> => {
    const mine = await edit(c.id, (x) => {
      if (ended(x)) {
        return null;
      }
      const over = passedBy(x);
      return { ...x, ...(over === undefined ? {} : { over }), tries: x.tries + 1, lastTry: now().toISOString(), error: null };
    });
    if (mine === null) {
      return;
    }
    if (c.error !== null) {
      lastError.set(c.id, c.error);
    }
    const said = (what: string): void => log(`${c.action} ${kinds[c.action]?.name(c.body) ?? ""}: ${what} ${((Date.now() - Date.parse(c.at)) / 1000).toFixed(1)} s after the click`);
    let why: string;
    let refused = false;
    try {
      const out = await attempt(mine, mine.tries === 1);
      if (out === null) {
        const last = clicks().find((x) => x.id === mine.id) ?? mine;
        // What its action said stays on the card until it is read.
        if ((await edit(c.id, (x) => (x.note === undefined ? null : { ...x, error: null, state: "noted" }))) === null) {
          remove(mine);
        }
        finished(last);
        said("out");
        hooks?.refresh();
        return;
      }
      if (out === "later") {
        lastError.delete(c.id);
        due.set(c.id, Date.now() + (waits[0] ?? 0));
        return;
      }
      why = out;
    } catch (error) {
      refused = await refuses(error, c);
      why = bareRefusal(words(error));
      // The write can have failed after its commit: only the record says whether nothing of the click is on it.
      // Of a click of several writes some may be made; it is recorded once its action came through.
      const on = kinds[c.action]?.several === undefined ? await clickOn(root, REQUESTS, c.id).catch(() => null) : { commit: null, pushed: steps.get(c.id)?.pushed ?? false };
      if (on === null) {
        steps.delete(c.id);
      } else {
        steps.set(c.id, { ...(steps.get(c.id) ?? NONE), recorded: on.commit !== null || steps.get(c.id)?.recorded === true, pushed: on.pushed });
      }
    }
    if (refused && (await kinds[c.action]?.moot?.(c).catch(() => false))) {
      remove(mine);
      lastError.delete(c.id);
      said("on the record already");
      hooks?.refresh();
      return;
    }
    const old = now().getTime() - Date.parse(c.at) >= BACK_AFTER_MS;
    due.set(c.id, Date.now() + (waits[Math.min(mine.tries, waits.length) - 1] ?? 0));
    await edit(c.id, (x) => {
      if (refused) {
        unpass(x.id);
      }
      return { ...x, error: why, state: refused ? "refused" : old ? "failing" : "waiting" };
    });
    if (refused) {
      // Its words can quote an answer: they are on the page, not in the log.
      said("refused by the record");
    } else if (why !== lastError.get(c.id)) {
      said(`failed (${why.slice(0, 200)}), tried again;`);
    }
    lastError.delete(c.id);
    hooks?.refresh();
  };

  const waitFor = (c: Click, ms: number): void => void due.set(c.id, Date.now() + ms);
  /** The later look-ups of a lost reply: how many there were and when the next is, as the tries of a click are spaced. */
  const looks = new Map<string, { readonly n: number; readonly next: number }>();
  const lookedAt = (id: string): void => {
    const n = (looks.get(id)?.n ?? 0) + 1;
    looks.set(id, { n, next: Date.now() + (waits[Math.min(n, waits.length) - 1] ?? 0) });
  };
  /** The Holds saved here that the record doesn't have yet. */
  const holdsGoing = (): readonly Click[] => going("hold").filter((c) => !isRecorded(c));
  /** A Start or a Merge as far as it goes now: asked, looked up, or seen to have happened. */
  const workOnce = async (c: Click): Promise<void> => {
    const once = kindOf(c).once as Once;
    const said = (what: string): void => log(`${c.action} ${kinds[c.action]?.name(c.body) ?? ""}: ${what} ${((Date.now() - Date.parse(c.at)) / 1000).toFixed(1)} s after the click`);
    /** `again`: the user's Retry of one that may have been asked: its card doesn't claim it never was. */
    const over = async (why: string, again = false): Promise<void> => {
      const gone = (await edit(c.id, (x) => {
        const { ask: _ask, unsure: _unsure, retried: _retried, ...rest } = x;
        return { ...rest, ...(again ? { retried: true as const } : {}), error: why, state: "refused" };
      })) === null;
      if (gone) {
        return; // taken back while this try ran
      }
      said("refused");
      hooks?.refresh();
    };
    /** Whether the read shows it happened, or that it can't any more; then it leaves the list. */
    const happened = async (x: Click): Promise<boolean> => {
      const good = hooks?.good();
      const now_ = good === undefined ? false : once.done(x, good.read ?? good);
      if (now_ === false) {
        return false;
      }
      if (typeof now_ === "string") {
        await over(now_);
        return true;
      }
      // What it said on the way, as a model warning, stays on the card until it is read.
      if ((await edit(x.id, (y) => (y.note === undefined ? null : { ...y, error: null, state: "noted" }))) === null) {
        remove(x);
      }
      finished(x);
      said("happened");
      hooks?.refresh();
      return true;
    };
    if (c.ask?.sent === true || c.unsure === true) {
      if (await happened(c)) {
        looks.delete(c.id);
        return;
      }
      waitFor(c, waits[0] ?? 0);
      // A lost one is looked up again, read only, so that it settles by itself once T3 answers. It asks nothing.
      if (c.unsure === true && c.ask !== undefined && (looks.get(c.id)?.next ?? 0) <= Date.now()) {
        const seen = await once.find(c, c.ask).catch(() => "unread" as const);
        lookedAt(c.id);
        const next = seen === null || seen === "unread" ? null : await edit(c.id, (x) => (x.unsure !== true || x.retried === true ? null : took(x, seen)));
        if (next !== null) {
          said("found, sent");
          hooks?.refresh();
          await happened(next);
        }
      }
      return;
    }
    let mine = await edit(c.id, (x) => (ended(x) ? null : { ...x, tries: x.tries + 1, lastTry: now().toISOString(), error: null }));
    if (mine === null) {
      return;
    }
    const again = mine.retried === true;
    try {
      let ask = mine.ask;
      let sent = ask === undefined ? null : await once.find(mine, ask);
      if (ask === undefined || (sent === null && mine.retried === true)) {
        // Read from the file as it is now: a Hold made meanwhile adds its press there.
        const prepared = await once.prepare(mine, hooks?.good(), holdsGoing, () => clicks().find((x) => x.id === c.id)?.holds ?? []);
        // Written before T3 is asked: a board killed from here on looks for it, and never asks a second time by itself.
        mine = stopping ? null : await edit(c.id, (x) => {
          const { retried: _retried, ...rest } = x;
          return { ...rest, ask: prepared };
        });
        if (mine === null) {
          return;
        }
        ask = prepared;
        const answer = await once.send(mine, ask);
        if (answer.state === "refused") {
          await over(answer.why, again);
          return;
        }
        sent = answer.state === "sent" ? answer : await once.find(mine, ask);
      }
      // A Retry doesn't ask again while T3 can't say whether the first try got there.
      if (sent === null || sent === "unread") {
        await edit(c.id, (x) => {
          const { retried: _retried, ...rest } = x;
          return { ...rest, unsure: true, error: null, state: "waiting" };
        });
        lookedAt(c.id);
        said("may have been sent, not sent again;");
        waitFor(c, waits[0] ?? 0);
        hooks?.refresh();
        return;
      }
      const found = sent;
      const next = await edit(c.id, (x) => took(x, found));
      said("sent");
      waitFor(c, waits[0] ?? 0);
      hooks?.refresh();
      if (next !== null) {
        await happened(next);
      }
    } catch (error) {
      if (error instanceof UsageError && !(error instanceof NotNow)) {
        await over(bareRefusal(words(error)), again);
        return;
      }
      const why = bareRefusal(words(error));
      const old = now().getTime() - Date.parse(c.at) >= BACK_AFTER_MS;
      waitFor(c, waits[Math.min(c.tries + 1, waits.length) - 1] ?? 0);
      if ((await edit(c.id, (x) => ({ ...x, error: why, state: old ? "failing" : "waiting" }))) === null) {
        return; // taken back while this try ran
      }
      said(`failed (${why.slice(0, 200)}), tried again;`);
      hooks?.refresh();
    }
  };

  /** The click as its file has it once T3 took it. */
  const took = (x: Click, { thread, link, warning }: Sent): Click => {
    const { retried: _retried, unsure: _unsure, ...rest } = x;
    return { ...rest, ask: { ...x.ask, thread, link, sent: true, at: now().toISOString() }, error: null, state: "waiting", ...(warning === null ? {} : { note: warning }) };
  };

  const dueAt = (c: Click): number => {
    const known = due.get(c.id);
    if (known !== undefined) {
      return known;
    }
    // Left by an earlier board: one whose try was cut off, or that was asked for again, goes at once.
    return c.error === null || c.lastTry === null ? 0 : Date.parse(c.lastTry) + (waits[Math.min(Math.max(c.tries, 1), waits.length) - 1] ?? 0);
  };
  /**
   * The clicks that may be tried, in the order they were made: one of the same request or programme as an earlier one waits until that is
   * recorded, and no longer: offline, both are on this computer's record. A Hold waits for no click that can't go out: it passes them, once
   * one that ends a hold it covers had its first try. What it passed so waits for it.
   */
  const open = (): Click[] => {
    const seen = new Set<string>();
    const before: { readonly click: Click; readonly free: boolean }[] = [];
    /** A Hold on the record whose agents hear of it in a moment. */
    const unheard = (c: Click): boolean => kinds[c.action]?.several?.heardFirst === true && !heard.has(c.id) && Date.now() - (recordedAt.get(c.id) ?? 0) < heardMs;
    // A Start or a Merge is in no order with anything: it has its own run (`onceDue`).
    const all = clicks().filter((c) => !ended(c) && !isOnce(c));
    return all.filter((c) => {
      const passes = kinds[c.action]?.several?.passes;
      const free = passes === undefined
        ? ![...seen].some((k) => clash(k, keyOf(c))) && !all.some((h) => c.passed?.some((p) => p.by === h.id) === true && !isRecorded(h))
        : !before.some((b) => {
            const how = passes(c, b.click);
            return how === "wait" || (how !== null && b.free && b.click.tries === 0);
          });
      if (!isRecorded(c) || unheard(c)) {
        seen.add(keyOf(c));
      }
      if (!isRecorded(c)) {
        before.push({ click: c, free });
      }
      return free;
    });
  };
  /** A Hold first; else the one that waited longest for its try, so that slow failures of the first clicks don't keep the others from theirs. */
  const next = (): Click | undefined => {
    const late = (c: Click): number => (kinds[c.action]?.several?.passes === undefined ? 1 : 0);
    return open()
      .filter((c) => dueAt(c) <= Date.now())
      .sort((a, b) => late(a) - late(b) || dueAt(a) - dueAt(b))[0];
  };

  const pass = async (): Promise<void> => {
    if (dir === "" && !placed(await mainCheckoutOfAsync(root))) {
      return;
    }
    if (next() === undefined) {
      return;
    }
    try {
      // Held by another board of this computer: it does the work, and this one looks again in a while.
      await lockedAsync(join(braid, "outgoing"), async () => {
        for (let c = next(); c !== undefined && !stopping; c = next()) {
          await work(c);
          hooks?.changed();
        }
      }, "the outgoing list", ensureStateDir, 0);
    } catch (error) {
      if (!(error instanceof LockError)) {
        throw error;
      }
    }
  };
  const onceList = (): Click[] => clicks().filter((c) => !ended(c) && isOnce(c));
  const onceDue = (): Click | undefined => onceList().find((c) => dueAt(c) <= Date.now());
  /** Starts and Merges go beside the other clicks, under their own lock: a launch takes long, and no answer waits for it. */
  let asking: Promise<void> | null = null;
  const askOnce = (): void => {
    if (asking !== null || dir === "" || onceDue() === undefined) {
      return;
    }
    asking = lockedAsync(join(braid, "outgoing-once"), async () => {
      for (let c = onceDue(); c !== undefined && !stopping; c = onceDue()) {
        const before = JSON.stringify(c);
        await workOnce(c);
        // A pass that only looked, as at a Merge that waits, makes no open page read again.
        if (JSON.stringify(clicks().find((x) => x.id === c.id)) !== before) {
          hooks?.changed();
        }
      }
    }, "the outgoing list", ensureStateDir, 0)
      .catch((error: unknown) => {
        if (!(error instanceof LockError)) {
          log(`a Start or a Merge couldn't be worked on (${words(error)}); trying again`);
        }
      })
      .finally(() => void (asking = null));
  };
  let again = false;
  const poke = (): void => {
    if (hooks === null || stopping) {
      return;
    }
    clearTimeout(timer);
    askOnce();
    if (running !== null) {
      again = true;
      return;
    }
    again = false;
    running = pass()
      .catch((error: unknown) => log(`the outgoing clicks couldn't be worked on (${words(error)}); trying again`))
      .finally(() => {
        running = null;
        if (stopping) {
          return;
        }
        if (again) {
          poke();
          return;
        }
        const soonest = Math.min(dir === "" ? BACK_AFTER_MS : LOOK_MS, ...[...open(), ...onceList()].map((c) => dueAt(c) - Date.now()).filter((ms) => ms > 0));
        timer = setTimeout(poke, soonest);
        timer.unref();
      });
  };

  const found = (id: string): Click => {
    const c = clicks().find((x) => x.id === id);
    if (c === undefined) {
      throw new UsageError("This click is no longer on the outgoing list");
    }
    return c;
  };

  let shown: { readonly good: Good; readonly key: string; readonly over: Good } | undefined;
  return {
    save,
    rows: (good) =>
      look().map(([name, read]): OutgoingRow => {
        if ("unread" in read) {
          return { id: name, at: "", action: "", body: {}, label: `The file ${name} in .braid/outgoing`, tries: 0, lastTry: null, error: `it can't be read: ${read.unread}. It is kept as it is`, state: "failing", steps: NONE, back: true, unread: true };
        }
        const { version: _version, ...c } = read.click;
        const at = c.ask?.sent === true ? { recorded: true, pushed: true, told: true } : { ...(steps.get(c.id) ?? NONE), recorded: recordedIn(good, read.click) };
        return { ...c, error: c.error ?? lastError.get(c.id) ?? null, steps: at, back: isBack(good, read.click) };
      }),
    over: (good) => {
      const waiting = going().filter((c) => !isBack(good, c));
      const all = [...ahead(good), ...waiting];
      const key = all.map((c) => c.id).join(" ");
      if (key === "" || good.derive === undefined) {
        return good;
      }
      if (shown?.good !== good || shown.key !== key) {
        const sig = applied(good, all);
        shown = { good, key, over: sig === good.sig ? good : { ...good, sig, board: good.derive(sig), read: good } };
      }
      return shown.over;
    },
    going,
    // Without those a later click ended, or their mark would come back after the Release is out.
    landed: (good) => {
      const out = [...done.values()].flatMap((d) => (d.sure ? [d.click] : []));
      return ahead(good, true).filter((c) => c.action === "hold" && !out.some((x) => x.at > c.at && lifted(x, c)));
    },
    retry: async (id) => {
      found(id);
      await edit(id, (c) => {
        if (c.state === "noted") {
          return null;
        }
        const { unsure, ...rest } = c;
        return { ...rest, lastTry: null, state: c.state === "refused" ? "waiting" : c.state, ...(unsure === true ? { retried: true } : {}) };
      });
      due.delete(id);
      looks.delete(id);
      hooks?.changed();
      poke();
    },
    takeBack: async (id) => {
      // One that left before the press is gone from the list: the record says whether it was sent.
      const out = done.get(id);
      if (!clicks().some((c) => c.id === id) && (out?.sure === true || (await clickAnywhere(root, id).catch(() => null))?.commit != null)) {
        throw new UsageError(out !== undefined && isOnce(out.click) ? HAPPENED : SENT);
      }
      const was = found(id);
      if (was.state === "noted") {
        throw new UsageError(isOnce(was) ? HAPPENED : SENT);
      }
      // A Start or a Merge: under the list's lock either this comes first and T3 is never asked, or the running try wrote `ask` first.
      if (isOnce(was)) {
        let removed = false;
        await edit(id, (c) => {
          // By the file as it is now: it may have turned `noted` since `found`, which is after T3 was asked.
          if (c.state === "noted") {
            throw new UsageError(HAPPENED);
          }
          if (c.state !== "refused" && askedOnce(c)) {
            throw new UsageError(askedWords(c));
          }
          remove(c);
          removed = true;
          forget(id);
          return null;
        });
        hooks?.changed();
        if (!removed) {
          throw new UsageError("This click is no longer on the outgoing list");
        }
        return;
      }
      const state = was.state === "refused" ? "no" : await begun(was);
      if (state !== "no") {
        throw new UsageError(state === "yes" ? "Its record write has begun, so it can't be taken back; change the answer or bring the question back instead" : "The board can't tell yet whether it is recorded, because origin doesn't answer, so it can't be taken back now");
      }
      let taken = false;
      await edit(id, (c) => {
        if (!untouched(was, c)) {
          throw new UsageError("It is being worked on; try again in a moment");
        }
        remove(c);
        unpass(id);
        taken = true;
        forget(id);
        return null;
      });
      hooks?.changed();
      if (!taken) {
        const sent = (await onRecord(was)).commit !== null;
        throw new UsageError(sent ? SENT : "This click is no longer on the outgoing list");
      }
    },
    close: async (id) => {
      found(id);
      await edit(id, (c) => {
        // A Start or a Merge that is asked, or may be, can be read and put away.
        if (!ended(c) && c.ask?.sent !== true && c.unsure !== true) {
          throw new UsageError("Only a click that came back can be closed; this one is still going out");
        }
        remove(c);
        forget(id);
        return null;
      });
      hooks?.changed();
    },
    start: (h) => {
      hooks = h;
      stopping = false;
      poke();
    },
    stop: async (ms = STOP_WAIT_MS) => {
      if (hooks === null) {
        return;
      }
      stopping = true;
      clearTimeout(timer);
      if (running !== null || asking !== null) {
        let late: NodeJS.Timeout | undefined;
        await Promise.race([Promise.all([running, asking]), new Promise<void>((end) => (late = setTimeout(end, ms)))]);
        clearTimeout(late);
      }
      hooks = null;
      const left = going().length;
      if (left > 0) {
        log(`${left} click${left === 1 ? " is" : "s are"} still outgoing: the board sends ${left === 1 ? "it" : "them"} when it runs again`);
      }
    },
  };
}
