// Pauses: braids held back for a provider's usage limit, kept in `.braid/pauses.json` of the main checkout
// (found from any worktree), one record per braid. `braid pause` and `braid resume` write it, and the running board
// for provider limits (`by: board`, 0064 and 0074/C: `claimPauses`, `patchPauses`, `clearPause`); the board and `braid status` read it. A missing file is no pauses. A damaged or unreadable one reads as no pauses with a note, for display
// only: what decides a go text or a release reads `knownPauses` (the answer is then "unknown"), and no write ever overwrites such a file.
// Holds (0162/C) live on the record branch `braid-records` (src/braids/holdrecord.ts), so every checkout and machine reads them;
// what the board did for a hold on this machine (`targets`, `replies`, `stop`, `live`) stays in `.braid/hold-delivery.json`, and a
// limit pause under a hold stays the braid's record in `.braid/pauses.json`. Every reader and writer here works on one view of the
// three, one record per braid as before, and each write splits it again. A hold in `.braid/pauses.json` from before the upgrade
// still reads (marked `local` in memory) and stays there until it is released or replaced: its words never go to the public branch.
import { tmpOf } from "./tmp.js";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { threadId } from "node:worker_threads";
import { lockedBranch, writeBranchUnlocked } from "./gitbranch.js";
import { holdChanges, loadPublicHolds, noteHolds, pauseOfPublic, publicOf, samePublic, viewHolds, writtenHolds, type HoldsRead, type PublicHold, type SwitchChange } from "./holdrecord.js";
import { locked, mainCheckout, REQUESTS } from "./requests.js";
import { LockError, renameRetry } from "./state.js";

export const PAUSERS = ["coordinator", "pm", "board"] as const;
export type Pauser = (typeof PAUSERS)[number];

/** Who held a braid (a hold's optional `who`): the user, the PM or a coordinator. Older records have none: `by` says it. */
export const HOLDERS = ["user", "pm", "coordinator"] as const;
export type Holder = (typeof HOLDERS)[number];

export const REASONS = ["limit", "hold"] as const;
export type Reason = (typeof REASONS)[number];

/** A thread the board's pause reached: a coordinator, worker, reviewer (any recorded thread) or PM thread from the snapshot; `child` only in older records. */
export interface PauseTarget {
  readonly thread: string;
  readonly kind: "coordinator" | "worker" | "reviewer" | "researcher" | "pm" | "child";
  /** The item (`0064/C`) of a worker or reviewer, the braid of a coordinator, the braids (`0064,0065`) of a PM; a child's parent item. */
  readonly item: string;
  /** The project (T3's folder) the thread is in, for `t3 thread send`. */
  readonly project?: string;
  /** The thread's T3 link, when the snapshot had one. */
  readonly link?: string | null;
}

/** A target without its `Paused:` line when the count ended: still working, stopped without the line, its send failed, or T3 couldn't show it. */
export interface NoAnswer {
  readonly item: string;
  readonly thread: string;
  readonly link: string | null;
  readonly why: "working" | "no line" | "send failed" | "unread";
}

/** What came of the board's pause texts (0074/C): sent by code, the replies counted from the threads. */
export interface Replies {
  /** When the board sent the texts (ISO). */
  readonly sent: string;
  /** `pausing` while the board counts (up to 10 min); `paused` (every target answered), `partial` (some didn't) or `failed` (none could be sent). */
  readonly outcome: "pausing" | "paused" | "partial" | "failed";
  /** Targets that answered, and the number counted (the PM is told, not counted). */
  readonly answered: number;
  readonly total: number;
  /** The threads whose `Paused:` line came. */
  readonly got: readonly string[];
  /** The threads whose send failed twice. */
  readonly failed: readonly string[];
  readonly noAnswer: readonly NoAnswer[];
  /** Why it failed; null otherwise. */
  readonly reason: string | null;
  /** A hold: the board is sending its texts right now, so not every thread is told yet (0086/F). */
  readonly sending?: boolean;
}

/**
 * A resume under way (0074/D): asked for (the Resume now button, `braid resume --limit`, the timer, early resume), tried, and
 * kept while a send fails, so the acting board retries it at each refresh until it is delivered.
 */
export interface Resuming {
  /** Why: `timer` (the resume time came), `early` (a fresh reading shows the window's share left back above the threshold), `gone` (the window no longer applies), `now` (the user's button), `cli`. */
  readonly why: string;
  /** When the resume began (ISO). */
  readonly at: string;
  /** True: the board sends each agent its resume text and clears the record. False: it asks the PM (or the pausing thread), who resumes. */
  readonly direct: boolean;
  /** When the PM (or the pausing thread) got the ask; null until then. */
  readonly askedAt: string | null;
  /** Since when a send has failed; null while none has. While set, the acting board retries at each refresh. */
  readonly failedSince: string | null;
  /** The last try (ISO); null: asked for and not tried yet. */
  readonly lastTry: string | null;
  /** The last failure's first line; null when none. */
  readonly error: string | null;
}

/** An older record's 🚦 steering part (0064), read into `replies`. */
interface OldSteering {
  readonly started: string;
  readonly outcome: Replies["outcome"];
  readonly answered?: number | null;
  readonly total?: number;
  readonly noAnswer?: readonly string[];
  readonly reason?: string | null;
}

export interface Pause {
  /** The braid number: `0061`. */
  readonly braid: string;
  /** `limit`: a provider's usage window (0061); `hold`: the user's or the PM's deliberate pause. A record without it is a limit. */
  readonly reason?: Reason;
  /** A hold's words (the user's own); null or absent for a limit. */
  readonly words?: string | null;
  /** The provider instance (`Claude_Everix`), as `BRAID.md` `models` and T3's caches name it; null for a hold. */
  readonly provider: string | null;
  /** The window down to its threshold (`five_hour`) and its label (`Session`); null when not known (`--until` without a reading). */
  readonly window: string | null;
  readonly label: string | null;
  /** The window's usage when paused, 0 to 100; null when not known. */
  readonly usedPercent: number | null;
  /** When the window resets (ISO); null when not known. */
  readonly resetsAt: string | null;
  /** When work resumes (ISO): the reset plus the buffer, or `--until`. */
  readonly resumeAt: string | null;
  /** The scheduled resume task's id (T3 `schedule_task`); null when none was given. */
  readonly task: string | null;
  /** The pausing thread: the coordinator's or the PM's, which the resume task wakes. */
  readonly thread: string;
  /** The kind of thread that recorded it; always one of today's `PAUSERS`, so an older `braid` keeps reading the record (0086/C). */
  readonly by: Pauser;
  /** A hold: who held it (`user`, `pm`, `coordinator`); absent in older records, where `by` says it. */
  readonly who?: Holder;
  /** A hold: what it waits for ("the T3 restart", "the user's go"); absent or null when not said. */
  readonly waitsFor?: string | null;
  /** A hold made for a programme (`braid pause --programme <slug>`): its slug; `braid resume --programme` clears only these. */
  readonly programme?: string;
  /** A hold made by Hold all (0086/F): when it was pressed (ISO). Go all releases these and no other record. */
  readonly all?: string;
  /**
   * The second holder of a braid that Hold all also holds (0086/F): who and why only. The record's own fields are the first holder;
   * `targets`, `replies`, `stop`, `live` and `limit` belong to the braid, whoever holds it. Lifting one holder leaves the other.
   */
  readonly heldAll?: Pause;
  /** A Hold all hold: the board's last look at T3's live list (signed in): its threads and their delegated children still running. */
  readonly live?: { readonly at: string; readonly still: readonly StopThread[] };
  /** When it was paused (ISO). */
  readonly at: string;
  /** `by: board`: the threads it paused (the resume sends to each). */
  readonly targets?: readonly PauseTarget[];
  /** `by: board`: the pause texts' replies (an older record's `steering` part is read into it). */
  readonly replies?: Replies;
  /** `by: board`: the threads already sent their resume message (a failed send is retried for the others only). */
  readonly resumed?: readonly string[];
  /** A resume under way (0074/D); absent while none is. */
  readonly resuming?: Resuming;
  /** The board's stop of the braid's working threads through T3's MCP (0080/E); absent when it stopped nothing (signed out). */
  readonly stop?: Stop;
  /** A hold placed over a limit pause (0086/E): that limit record, kept under the hold and put back by its Go. */
  readonly limit?: Pause;
  /**
   * In memory only (`holdsOf`, 0180): the braid is held by a switch above it, its programme's hold or Hold all, not by a hold of its
   * own. Such a braid keeps its lane and its place; only a hold of its own (no `via`) puts it in Held.
   */
  readonly via?: "programme" | "all";
  /** In memory only: the run of a switch's hold with no record of the braid's own: where the board keeps whom it told (`patchTold`). */
  readonly run?: string;
  /** In memory only: a programme's hold the board tells nobody of: a line the PM wrote by hand, or a plan that can't be read. */
  readonly fromPlan?: true;
  /** In memory only: a hold kept in `.braid/pauses.json` from before 0162/C, not on the record branch; it stays there until released. */
  readonly local?: true;
}

/** A thread of a braid as the stop names it on the card. */
export interface StopThread {
  readonly item: string;
  readonly thread: string;
  /** Why T3 refused the stop (refused only). */
  readonly why?: string;
}

/**
 * The board's stop (0080/E): the working top-level threads it interrupted with `stop: true` before its texts (children stop with their
 * parent), those T3 refused and why, and the threads of the braid still running at the last live list after it.
 */
export interface Stop {
  /** When the board stopped them (ISO). */
  readonly at: string;
  readonly stopped: readonly string[];
  readonly refused: readonly StopThread[];
  readonly still: readonly StopThread[];
  /** Whether the "still working" push went (once, 2 minutes after the stop). */
  readonly pushed: boolean;
}

export interface PausesRead {
  readonly pauses: readonly Pause[];
  /** Why the file was read as no pauses (or some records were left out); null when it read cleanly or is missing. */
  readonly note: string | null;
}

export function pausesFile(root: string): string {
  return join(mainCheckout(root), ".braid", "pauses.json");
}

/** The run of a hold that says no time: `since` is then when it is read, so it can't name the run. */
export const NO_TIME = "no time";

/** A pause's reason; a record without one is a limit. */
export const reasonOf = (p: Pick<Pause, "reason">): Reason => p.reason ?? "limit";

/** Who held a hold: its `who`, else the thread kind that recorded it. */
export const holderOf = (p: Pick<Pause, "who" | "by">): Holder | "board" => p.who ?? p.by;

const isIso = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
const strOrNull = (v: unknown): v is string | null => v === null || typeof v === "string";

function valid(v: unknown): v is Pause {
  if (typeof v !== "object" || v === null) {
    return false;
  }
  const p = v as Record<string, unknown>;
  return (
    typeof p.braid === "string" &&
    /^\d{4}$/.test(p.braid) &&
    (p.reason === undefined || (REASONS as readonly unknown[]).includes(p.reason)) &&
    (p.reason === "hold" ? p.provider === null && p.resumeAt === null && typeof p.words === "string" && p.words !== "" : typeof p.provider === "string" && p.provider !== "" && isIso(p.resumeAt)) &&
    strOrNull(p.window) &&
    strOrNull(p.label) &&
    (p.usedPercent === null || typeof p.usedPercent === "number") &&
    (p.resetsAt === null || isIso(p.resetsAt)) &&
    strOrNull(p.task) &&
    typeof p.thread === "string" &&
    (PAUSERS as readonly unknown[]).includes(p.by) &&
    isIso(p.at) &&
    (p.waitsFor === undefined || strOrNull(p.waitsFor)) &&
    (p.programme === undefined || (typeof p.programme === "string" && p.programme !== "")) &&
    (p.all === undefined || isIso(p.all)) &&
    (p.heldAll === undefined || valid(p.heldAll)) &&
    (p.targets === undefined || (Array.isArray(p.targets) && p.targets.every((t: unknown) => typeof t === "object" && t !== null && typeof (t as PauseTarget).thread === "string" && typeof (t as PauseTarget).item === "string"))) &&
    (p.steering === undefined || (typeof p.steering === "object" && p.steering !== null && typeof (p.steering as OldSteering).outcome === "string" && isIso((p.steering as OldSteering).started))) &&
    (p.replies === undefined || (typeof p.replies === "object" && p.replies !== null && typeof (p.replies as Replies).outcome === "string" && isIso((p.replies as Replies).sent)))
  );
}

/** A record as stored: an older one's `steering` part becomes `replies` (its counts and its no-answer names); a `who` this version doesn't know is dropped, not the record. */
function upgrade(p: Pause & { readonly steering?: OldSteering }): Pause {
  const { steering, ...all } = p;
  const rest: Pause = all.who === undefined || (HOLDERS as readonly unknown[]).includes(all.who) ? all : (({ who: _who, ...r }) => r)(all);
  if (steering === undefined || rest.replies !== undefined) {
    return rest;
  }
  const noAnswer = (steering.noAnswer ?? []).map((item): NoAnswer => ({ item, thread: "", link: null, why: "working" }));
  return { ...rest, replies: { sent: steering.started, outcome: steering.outcome, answered: steering.answered ?? 0, total: steering.total ?? 0, got: [], failed: [], noAnswer, reason: steering.reason ?? null } };
}

/** Reads the file: missing is no pauses; unreadable JSON or not a list is no pauses with a note; bad records are left out with a note. */
export function readPausesFile(file: string): PausesRead {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    return { pauses: [], note: (error as NodeJS.ErrnoException).code === "ENOENT" ? null : `${file} could not be read` };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { pauses: [], note: `${file} is not valid JSON (${(error as Error).message})` };
  }
  if (!Array.isArray(parsed)) {
    return { pauses: [], note: `${file} is not a list of pauses` };
  }
  const pauses = parsed.filter(valid).map(upgrade);
  const bad = parsed.length - pauses.length;
  return { pauses, note: bad === 0 ? null : `${file}: ${bad} record${bad === 1 ? "" : "s"} not readable, left out` };
}

/** The hold file can't be read or parsed (0086/F): nothing is released or overwritten. A `LockError`, so every command and action says it. */
export class PausesError extends LockError {
  constructor(note: string) {
    super(`the hold file is unreadable, so nothing changed: ${note}. Repair the file, then try again`);
  }
}

// ---- The view (0162/C): the public holds, this machine's delivery state for them, and `.braid/pauses.json`.

/**
 * `.braid/hold-delivery.json`: what the board did for each braid's hold on this machine (its targets, replies, stop and live list),
 * with the run of the hold it was done for (`run`, src/braids/holdrecord.ts). A hold released and held again (from any checkout)
 * is a new run: what was done for the old one no longer reads, so its targets, replies and stop are never inherited.
 */
export function deliveryFile(root: string): string {
  return join(mainCheckout(root), ".braid", "hold-delivery.json");
}

type Delivery = Readonly<Record<string, Partial<Pause> & { readonly run?: string }>>;

/** The delivery file; missing or damaged reads as none (it is only what the board did, and the board redoes what is missing). */
function readDelivery(root: string): Delivery {
  try {
    const parsed: unknown = JSON.parse(readFileSync(deliveryFile(root), "utf8"));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Delivery) : {};
  } catch {
    return {};
  }
}

/** The fields of a hold record that are public (on the record branch) or the view's own: the rest is the board's delivery state. */
const NOT_DELIVERY: ReadonlySet<string> = new Set(["braid", "reason", "words", "provider", "window", "label", "usedPercent", "resetsAt", "resumeAt", "task", "thread", "by", "who", "waitsFor", "programme", "all", "heldAll", "at", "limit", "local", "fromPlan", "via", "run"]);

const deliveryOf = (p: Pause): Partial<Pause> => Object.fromEntries(Object.entries(p).filter(([k]) => !NOT_DELIVERY.has(k))) as Partial<Pause>;

/** A hold from before the upgrade, marked so a write keeps it in `.braid/pauses.json` (its Hold all holder too). */
const markLocal = (p: Pause): Pause => ({ ...p, local: true, ...(p.heldAll === undefined ? {} : { heldAll: { ...p.heldAll, local: true } }) });

/** A record as `.braid/pauses.json` stores it: without the view's in-memory marks. */
function unmarked(p: Pause): Pause {
  const { local: _local, ...rest } = p;
  return rest.heldAll === undefined ? rest : { ...rest, heldAll: unmarked(rest.heldAll) };
}

/** This machine's delivery state for a braid's hold, when it was done for the hold's run now. */
function deliveryFor(delivery: Delivery, read: HoldsRead, braid: string): Partial<Pause> {
  const d = delivery[braid];
  if (d === undefined || d.run === undefined || d.run !== read.runs.get(braid)) {
    return {};
  }
  const { run: _run, ...rest } = d;
  return rest;
}

// Whom the board told of a switch's hold (0180), in the same file: one entry per switch and braid, as nothing of it is on the braid.
/** The entry's key, `programme:<slug>/0162` or `all/0162`: no braid number, so it is never taken for a braid's own hold. */
const toldKey = (p: Pick<Pause, "via" | "programme" | "braid">): string => `${p.via === "programme" ? `programme:${p.programme ?? ""}` : "all"}/${p.braid}`;
const isToldKey = (key: string): boolean => key.includes("/");

/** What the board did for a switch's hold on this machine, when it did it for this hold (`run`, its time). */
export type ToldOf = (p: Pick<Pause, "via" | "programme" | "braid" | "run">) => Partial<Pause>;

/** `ToldOf` over the delivery file, read once. */
export function toldIn(root: string): ToldOf {
  let file: Delivery | null = null;
  return (p) => {
    file ??= readDelivery(root);
    const d = file[toldKey(p)];
    if (d === undefined || d.run === undefined || d.run !== p.run) {
      return {};
    }
    const { run: _run, ...rest } = d;
    return rest;
  };
}

// The go texts still owed (0190/L), in the same file under `owed/<braid>/<thread>`: a thread the board sent a hold text to, until a go
// (or backlog) text reaches it, so a go lost with a killed process is sent by the restarted board or a second release. Local only, and
// an older braid keeps these entries as it keeps a switch's.

/** A process working on an owed entry: `flight`, a board's hold text on its way to the thread; `claim`, a release about to send the go. */
interface Busy {
  readonly pid: number;
  /** The thread of that process that marked it; absent: written before 0097/E, its main thread's. */
  readonly tid?: number;
  readonly at: string;
}

export interface Owed {
  readonly braid: string;
  readonly thread: string;
  readonly kind: PauseTarget["kind"];
  readonly item: string;
  readonly flight?: Busy;
  readonly claim?: Busy;
}

const owedKey = (o: Pick<Owed, "braid" | "thread">): string => `owed/${o.braid}/${o.thread}`;
/** How long another process's mark counts: past it, its pid may be another program's. */
const BUSY_MS = 10 * 60_000;
/**
 * How long a write of the owed entries waits for the lock: longer than a killed holder's lock takes to read as stale (30 s), so a
 * lost process costs no entry (a lost `settleOwed` is a second go, a lost `oweGo` no memory of one).
 */
const OWED_WAIT_MS = 45_000;
/** The marks this process holds now. */
const marks = new Set<string>();
const markKey = (file: string, o: Owed, field: "flight" | "claim"): string => `${file}\n${owedKey(o)}\n${field}`;

function busy(file: string, o: Owed, field: "flight" | "claim"): boolean {
  const b = o[field];
  if (b === undefined) {
    return false;
  }
  // The board runs an action in a thread of this process (src/board/action-thread.ts), whose marks are its own: its mark counts as
  // another process's does, for BUSY_MS.
  if (b.pid === process.pid) {
    return (b.tid ?? threadId) === threadId ? marks.has(markKey(file, o, field)) : Date.now() - Date.parse(b.at) < BUSY_MS;
  }
  try {
    process.kill(b.pid, 0);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EPERM") {
      return false;
    }
  }
  return Date.now() - Date.parse(b.at) < BUSY_MS;
}

const marked = (file: string, o: Owed, field: "flight" | "claim"): Owed => {
  marks.add(markKey(file, o, field));
  return { ...o, [field]: { pid: process.pid, tid: threadId, at: new Date().toISOString() } };
};
const released = (file: string, o: Owed, field: "flight" | "claim"): Owed => {
  marks.delete(markKey(file, o, field));
  const { [field]: _gone, ...rest } = o;
  return rest;
};

const owedIn = (delivery: Readonly<Record<string, unknown>>): Owed[] => Object.entries(delivery).flatMap(([k, v]) => (k.startsWith("owed/") ? [v as Owed] : []));

/** Every go still owed on this machine; a missing or damaged file reads as none. */
export function owedGoes(root: string): Owed[] {
  return owedIn(readDelivery(root));
}

/**
 * Changes the owed entries under the pauses lock: `change` returns an entry's new value, null to remove it, or the entry itself to
 * leave it. Never throws: a go or a hold text never stops for this memory.
 */
function editOwed(root: string, change: (o: Owed, file: string) => Owed | null, add: readonly Owed[] = []): void {
  try {
    locked(
      pausesFile(root),
      () => {
        const delivery = readDelivery(root);
        const next: Record<string, unknown> = { ...delivery };
        for (const o of add) {
          next[owedKey(o)] ??= o;
        }
        const file = deliveryFile(root);
        for (const o of owedIn(next)) {
          const n = change(o, file);
          if (n === null) {
            delete next[owedKey(o)];
          } else {
            next[owedKey(o)] = n;
          }
        }
        if (JSON.stringify(next) !== JSON.stringify(delivery)) {
          writeJson(file, next);
        }
      },
      "the pauses store",
      undefined,
      OWED_WAIT_MS,
    );
  } catch {
    // the lock or the disk: the send goes on; only the memory of it is lost
  }
}

/** A hold text goes to these threads: each is owed a go from now. `flight`: it is being sent this moment. */
export function oweGo(root: string, entries: readonly Owed[], flight: boolean): void {
  const keys = new Set(entries.map(owedKey));
  editOwed(root, (o, file) => (flight && keys.has(owedKey(o)) ? marked(file, o, "flight") : o), entries);
}

/** The hold text returned and the braid is still held: the entry stays, no longer in flight. */
export function landed(root: string, braid: string, thread: string): void {
  editOwed(root, (o, file) => (o.braid === braid && o.thread === thread ? released(file, o, "flight") : o));
}

/**
 * A go reached these braids' entries (of `thread`, or all), or its failure is reported: they are owed nothing more. One with a hold
 * text still in flight stays, as that text may land after the go, unless `own` (the sender of that hold text says it has returned).
 * `keep`: entries the caller knows are still owed.
 */
export function settleOwed(root: string, braids: readonly string[], thread: string | null = null, own = false, keep: (o: Owed) => boolean = () => false): void {
  editOwed(root, (o, file) => (!braids.includes(o.braid) || (thread !== null && o.thread !== thread) || (!own && busy(file, o, "flight")) || keep(o) ? o : null));
}

/**
 * Claims the owed entries of these braids (null: all) before their release and go texts, so the running board leaves them to this
 * process. `free`: only those with no hold text in flight either (sending an owed go). Returns those claimed and how to give them back.
 */
export function claimOwed(root: string, braids: readonly string[] | null, free = false): { readonly claimed: readonly Owed[]; readonly done: () => void } {
  const claimed: Owed[] = [];
  const mine = (o: Owed): boolean => braids === null || braids.includes(o.braid);
  if (owedGoes(root).some(mine)) {
    editOwed(root, (o, file) => {
      if (!mine(o) || busy(file, o, "claim") || (free && busy(file, o, "flight"))) {
        return o;
      }
      const n = marked(file, o, "claim");
      claimed.push(n);
      return n;
    });
  }
  const keys = new Set(claimed.map(owedKey));
  return { claimed, done: () => (keys.size === 0 ? undefined : editOwed(root, (o, file) => (keys.has(owedKey(o)) ? released(file, o, "claim") : o))) };
}

/** `patchPauses` for holds of a switch (`run` set): changes only what the board did for them, in the delivery file. Returns the new ones. */
export function patchTold(root: string, holds: readonly Pause[], change: (p: Pause) => Pause): Pause[] {
  if (holds.length === 0) {
    return [];
  }
  return locked(
    pausesFile(root),
    () => {
      const delivery = readDelivery(root);
      const told = toldIn(root);
      const next = { ...delivery };
      const out = holds.map((p) => {
        const bare = Object.fromEntries(Object.entries(p).filter(([k]) => NOT_DELIVERY.has(k))) as unknown as Pause;
        // No entry of its own yet: what it took over from the hold it joined.
        const mine = told(p);
        const n = change({ ...bare, ...(Object.keys(mine).length === 0 ? deliveryOf(p) : mine) });
        next[toldKey(p)] = { ...deliveryOf(n), ...(p.run === undefined ? {} : { run: p.run }) };
        return n;
      });
      writeJson(deliveryFile(root), next);
      return out;
    },
    "the pauses store",
  );
}

/** The view: one record per braid. A public hold carries this machine's delivery state for its run and the braid's limit record under it. */
function compose(local: readonly Pause[], delivery: Delivery, read: HoldsRead): Pause[] {
  const pub = read.holds;
  const out: Pause[] = [];
  for (const p of local) {
    const h = pub.get(p.braid);
    if (h === undefined) {
      out.push(reasonOf(p) === "hold" ? markLocal(p) : p);
      continue;
    }
    // A public hold wins over a local record of the braid; a limit pause (or one an older hold kept) stays under it.
    const limit = reasonOf(p) === "limit" ? p : p.limit;
    out.push({ ...pauseOfPublic(p.braid, h), ...deliveryFor(delivery, read, p.braid), ...(limit === undefined ? {} : { limit }) });
  }
  for (const [braid, h] of pub) {
    if (!local.some((p) => p.braid === braid)) {
      out.push({ ...pauseOfPublic(braid, h), ...deliveryFor(delivery, read, braid) });
    }
  }
  return out;
}

interface Parts {
  readonly local: Pause[];
  readonly delivery: Record<string, Partial<Pause> & { readonly run?: string }>;
  readonly pub: Map<string, PublicHold>;
}

/**
 * The view split again: limit records and older holds to the file, public holds to the branch, their delivery state to its file,
 * stamped with the run each hold has after the write (`runAfter`).
 */
function decompose(list: readonly Pause[], runAfter: (braid: string) => string | undefined = () => undefined): Parts {
  const local: Pause[] = [];
  const delivery: Record<string, Partial<Pause> & { readonly run?: string }> = {};
  const pub = new Map<string, PublicHold>();
  for (const p of list) {
    const h = publicOf(p);
    if (h === null) {
      local.push(unmarked(p));
      continue;
    }
    pub.set(p.braid, h);
    if (p.limit !== undefined) {
      local.push(unmarked(p.limit));
    }
    const d = deliveryOf(p);
    const run = runAfter(p.braid);
    if (Object.keys(d).length > 0 && run !== undefined) {
      delivery[p.braid] = { ...d, run };
    }
  }
  return { local, delivery, pub };
}

/** The braids whose public hold differs between two readings, with the new one (null: released). */
function pubChanges(before: ReadonlyMap<string, PublicHold>, after: ReadonlyMap<string, PublicHold>): Map<string, PublicHold | null> {
  const out = new Map<string, PublicHold | null>();
  for (const braid of new Set([...before.keys(), ...after.keys()])) {
    const next = after.get(braid) ?? null;
    if (!samePublic(before.get(braid) ?? null, next)) {
      out.set(braid, next);
    }
  }
  return out;
}

function writeJson(file: string, value: unknown): void {
  const tmp = tmpOf(file);
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  renameRetry(tmp, file);
}

function writeLocal(root: string, parts: Parts, local: readonly Pause[], delivery: Delivery): void {
  if (JSON.stringify(parts.local) !== JSON.stringify(local)) {
    writeJson(pausesFile(root), parts.local);
  }
  // A switch's entries aren't the view's: they stay as they are.
  const next = { ...Object.fromEntries(Object.entries(delivery).filter(([k]) => isToldKey(k))), ...parts.delivery };
  if (JSON.stringify(next) !== JSON.stringify(delivery)) {
    writeJson(deliveryFile(root), next);
  }
}

/** The public holds as read from the local refs (a Git failure is a note, never "no hold"). */
const publicHolds = (root: string): HoldsRead => loadPublicHolds(root);

/** The runs after a write: a hold that was there keeps its run; a new one starts its run at the write (`at`). */
const runsAfter =
  (before: HoldsRead, after: ReadonlyMap<string, PublicHold>, at: string | null) =>
  (braid: string): string | undefined =>
    !after.has(braid) ? undefined : before.holds.has(braid) ? before.runs.get(braid) : (at ?? undefined);

let warnings: string[] = [];

/** The warnings of the hold writes since the last call (a record write that stayed local: offline, a refused push), for a command to print. */
export function takeHoldWarnings(): string[] {
  const out = warnings;
  warnings = [];
  return out;
}

type Change<T> = (list: readonly Pause[], read: HoldsRead) => { readonly next: readonly Pause[] | null; readonly out: T; /** Hold all, or a braid let run despite a hold (0180), in the same commit. */ readonly also?: SwitchChange };

/**
 * One change of the view under the lock: `change` gets the records and returns the new list (null: leave everything alone) and what
 * to return; `unreadable` answers when `.braid/pauses.json` can't be read (throw `PausesError`, or return what the caller returns).
 * A change of the local parts only is written under the pauses lock with no fetch (the board's per-tick patches). One that changes a
 * public hold is made again inside the record's write, holding the record's lock and then the pauses lock, on the branch as fetched:
 * the hold files get one event each, then the local files are written from the same result.
 */
function editView<T>(root: string, change: Change<T>, unreadable: (note: string) => T): T {
  const file = pausesFile(root);
  type First = { readonly done: true; readonly out: T } | { readonly done: false };
  const first = locked<First>(
    file,
    () => {
      const { pauses: local, note } = readPausesFile(file);
      if (note !== null) {
        return { done: true, out: unreadable(note) };
      }
      const pub = publicHolds(root);
      if (pub.note !== null) {
        return { done: true, out: unreadable(pub.note) };
      }
      const delivery = readDelivery(root);
      const r = change(compose(local, delivery, pub), pub);
      if (r.next === null) {
        return { done: true, out: r.out };
      }
      if (r.also !== undefined || pubChanges(pub.holds, decompose(r.next).pub).size > 0) {
        return { done: false };
      }
      const parts = decompose(r.next, runsAfter(pub, decompose(r.next).pub, null));
      writeLocal(root, parts, local, delivery);
      return { done: true, out: r.out };
    },
    "the pauses store",
  );
  if (first.done) {
    return first.out;
  }
  return lockedBranch(root, REQUESTS, () =>
    locked(
      file,
      () => {
        let result: { readonly out: T; readonly write: (() => void) | null } | null = null;
        const at = new Date().toISOString();
        const w = writeBranchUnlocked(root, REQUESTS, (view) => {
          const { pauses: local, note } = readPausesFile(file);
          if (note !== null) {
            result = { out: unreadable(note), write: null };
            return { files: new Map(), message: "" };
          }
          const pub = viewHolds(view);
          const delivery = readDelivery(root);
          const r = change(compose(local, delivery, pub), pub);
          if (r.next === null) {
            result = { out: r.out, write: null };
            return { files: new Map(), message: "" };
          }
          const after = decompose(r.next).pub;
          // A braid let run despite one hold starts a new run of what still holds it: its file says a release, then that hold.
          const free = r.also?.despite;
          const before = new Map([...pub.holds].filter(([braid]) => braid !== free?.braid));
          const changes = pubChanges(before, after);
          const parts = decompose(r.next, runsAfter({ ...pub, holds: before }, after, at));
          const files = holdChanges(view, changes, at, r.also);
          result = {
            out: r.out,
            write: () => {
              writeLocal(root, parts, local, delivery);
              noteHolds(root, writtenHolds(view, files));
            },
          };
          const said = [
            ...(r.also?.all === undefined ? [] : [`all ${r.also.all === null ? "released" : "held"}`]),
            ...(free === undefined ? [] : [`${free.braid} released despite ${[...(free.programme === null ? [] : [free.programme]), ...(free.all ? ["Hold all"] : [])].join(" and ")}`]),
            ...[...changes].filter(([braid, h]) => braid !== free?.braid || h !== null).map(([braid, h]) => `${braid} ${h === null ? "released" : "held"}`),
          ];
          return { files, message: `docs(record): hold ${said.join(", ")}` };
        });
        if (w.warning !== null) {
          warnings.push(w.warning);
        }
        const r = result as { readonly out: T; readonly write: (() => void) | null } | null;
        if (r === null) {
          throw new Error("the hold write ran no change");
        }
        r.write?.();
        return r.out;
      },
      "the pauses store",
    ),
  );
}

/** The view, read under the writers' lock; the note when `.braid/pauses.json` can't be read. */
function readView(root: string, lock: boolean): PausesRead {
  const file = pausesFile(root);
  const read = (): PausesRead => {
    const { pauses, note } = readPausesFile(file);
    const pub = publicHolds(root);
    return { pauses: compose(pauses, readDelivery(root), pub), note: note ?? pub.note };
  };
  return lock ? locked(file, read, "the pauses store") : read();
}

export type KnownPauses = { readonly pauses: readonly Pause[]; readonly note: null } | { readonly pauses: null; readonly note: string };

/**
 * The records, for a decision to send a go text or to release (0086/F): read under the writers' lock, so no write is half done, and
 * "unknown" (`pauses: null`, with why) when the file can't be read or parsed, in whole or in part. Never "no hold".
 */
export function knownPauses(root: string): KnownPauses {
  try {
    const { pauses, note } = readView(root, true);
    return note === null ? { pauses, note } : { pauses: null, note };
  } catch (error) {
    return { pauses: null, note: error instanceof Error ? error.message : String(error) };
  }
}

/** `knownPauses`, refusing (`PausesError`) when unknown. */
export function readablePauses(root: string): readonly Pause[] {
  const known = knownPauses(root);
  if (known.pauses === null) {
    throw new PausesError(known.note);
  }
  return known.pauses;
}

const refuse = (note: string): never => {
  throw new PausesError(note);
};

/**
 * Changes the whole list under the lock: `change` gets the records as stored and returns the new list (null: leave the file alone)
 * and what to return. For changes of several records at once (`holdProgramme`, `goProgramme`). A damaged file is left as it is (`PausesError`).
 */
export function editPauses<T>(root: string, change: Change<T>): T {
  return editView(root, change, refuse);
}

/** Every record (the view: limit pauses, the holds, older holds still in the file); a damaged file reads as none with a note. */
export function loadPauses(root: string): PausesRead {
  return readView(root, false);
}

/** The same pause apart from when it was recorded. */
function same(a: Pause, b: Pause): boolean {
  return JSON.stringify({ ...a, at: "" }) === JSON.stringify({ ...b, at: "" });
}

/**
 * Records a braid's pause, replacing an earlier one of the same braid. `unchanged`: the same pause was already
 * recorded (the file is left alone). A damaged file is left as it is (`PausesError`).
 */
export function setPause(root: string, pause: Pause): "recorded" | "updated" | "unchanged" {
  return editPauses(root, (list) => {
    const old = list.find((p) => p.braid === pause.braid);
    if (old !== undefined && same(old, pause)) {
      return { next: null, out: "unchanged" as const };
    }
    return { next: [...list.filter((p) => p.braid !== pause.braid), pause], out: old === undefined ? ("recorded" as const) : ("updated" as const) };
  });
}

/**
 * The board's claim (0064): adds each record whose braid has none yet, in one `locked()` call, and returns those it added. A braid
 * with any record (a hold, another board's or a coordinator's pause) is left alone, so a second board or a later refresh adds nothing.
 */
export function claimPauses(root: string, records: readonly Pause[]): Pause[] {
  if (records.length === 0) {
    return [];
  }
  return editView(
    root,
    (list) => {
      const added = records.filter((r) => !list.some((p) => p.braid === r.braid));
      return { next: added.length === 0 ? null : [...list, ...added], out: added };
    },
    () => [],
  );
}

/** The board's own records: what `patchPauses` changes unless told otherwise. */
export const byBoard = (p: Pause): boolean => p.by === "board";

/** Changes the board's records of these braids under the lock (`change` gets each and returns the new one); records of others, or not `by: board` (`which`: a hold), stay. Returns the new records. */
export function patchPauses(root: string, braids: readonly string[], change: (p: Pause) => Pause, which: (p: Pause) => boolean = byBoard): Pause[] {
  return editView(
    root,
    (list) => {
      const out: Pause[] = [];
      const next = list.map((p) => {
        if (!which(p) || !braids.includes(p.braid)) {
          return p;
        }
        const n = change(p);
        out.push(n);
        return n;
      });
      return { next: out.length === 0 ? null : next, out };
    },
    () => [],
  );
}

/**
 * `.braid/resumed.json`: per provider, when a resume was asked for by hand (Resume now, `braid resume --limit`); and per programme
 * (`programme:<slug>` keys, 0086/C), when a Go from before 0180 let its hold go, after which an older plan's own hold no longer reads
 * (`programme-ended:<slug>`: what releases here ended, the times of the `hold:` lines and the texts of the copies they read).
 */
export function resumedFile(root: string): string {
  return join(mainCheckout(root), ".braid", "resumed.json");
}

/** When a resume of `provider` was last asked for by hand (ms), or 0. A file that can't be read is none. */
export function resumedAt(root: string, provider: string): number {
  try {
    const parsed: unknown = JSON.parse(readFileSync(resumedFile(root), "utf8"));
    const v = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>)[provider] : undefined;
    return typeof v === "string" && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : 0;
  } catch {
    return 0;
  }
}

/**
 * Records that a resume of these providers was asked for by hand at `at` (0074/D): the board pauses them again only on a reading
 * checked after it, so T3's cache from before a reset can't undo the click. A later time only moves it forward.
 */
export function markResumed(root: string, providers: readonly string[], at: Date): void {
  if (providers.length === 0) {
    return;
  }
  const file = resumedFile(root);
  locked(
    file,
    () => {
      let map: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
        map = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
      } catch {
        // missing or damaged: start over
      }
      for (const p of providers) {
        const old = typeof map[p] === "string" ? Date.parse(map[p]) : 0;
        if (!(old >= at.getTime())) {
          map[p] = at.toISOString();
        }
      }
      const tmp = tmpOf(file);
      writeFileSync(tmp, `${JSON.stringify(map, null, 2)}\n`);
      renameRetry(tmp, file);
    },
    "the pauses store",
  );
}

/** The value of `key` in `.braid/resumed.json`, or undefined; a file that can't be read is none. */
export function resumedValue(root: string, key: string): unknown {
  try {
    const parsed: unknown = JSON.parse(readFileSync(resumedFile(root), "utf8"));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>)[key] : undefined;
  } catch {
    return undefined;
  }
}

/** Sets `key` in `.braid/resumed.json` to what `change` makes of its value, under the file's lock; the other keys stay. */
export function editResumed(root: string, key: string, change: (old: unknown) => unknown): void {
  const file = resumedFile(root);
  locked(
    file,
    () => {
      let map: Record<string, unknown> = {};
      try {
        const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
        map = typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
      } catch {
        // missing or damaged: start over
      }
      map[key] = change(map[key]);
      const tmp = tmpOf(file);
      writeFileSync(tmp, `${JSON.stringify(map, null, 2)}\n`);
      renameRetry(tmp, file);
    },
    "the pauses store",
  );
}

/** Changes one braid's limit record of any pauser under the lock (`change` gets it and returns the new one); null when it has none (a hold is never changed). */
export function patchPause(root: string, braid: string, change: (p: Pause) => Pause): Pause | null {
  return editView(
    root,
    (list) => {
      const old = list.find((p) => p.braid === braid && reasonOf(p) === "limit");
      if (old === undefined) {
        return { next: null, out: null };
      }
      const next = change(old);
      return { next: list.map((p) => (p === old ? next : p)), out: next };
    },
    () => null,
  );
}

/**
 * Clears a braid's pause; returns the record cleared, or null when it wasn't paused (nothing is written). With `only`, a record
 * it rejects is left alone and null returned: the board and `braid resume --limit` clear a limit pause only, never a hold.
 */
export function clearPause(root: string, braid: string, only: (p: Pause) => boolean = () => true): Pause | null {
  if (!loadPauses(root).pauses.some((p) => p.braid === braid && only(p))) {
    return null;
  }
  return editView(
    root,
    (list) => {
      const found = list.find((p) => p.braid === braid) ?? null;
      const old = found !== null && only(found) ? found : null;
      return { next: old === null ? null : list.filter((p) => p.braid !== braid), out: old };
    },
    () => null,
  );
}
