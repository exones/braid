// What the lanes need besides GitHub and T3: the open requests (read through src/braids/requests.ts from the local refs, never
// written here; the wake step writes them), the paused braids (src/braids/pauses.ts, read only) and the broke alarms' clock: when each condition was first seen, kept in `.braid/broke.json`
// of the main checkout, so `braid status`, the board and a restart agree.
import { renameRetry } from "../braids/state.js";
import { primeHolds } from "../braids/holdrecord.js";
import { loadSnoozes, primeSnoozes } from "../braids/snoozes.js";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Github } from "./github.js";
import { doneDate, headOf, prefetchDoneDates } from "./done.js";
import { gitAsync } from "../braids/gitio.js";
import type { Braid } from "../braids/store.js";
import { BROKE_MS, type Alarm, type BrokeReason, type Signals } from "./model.js";
import { STATE_VERSION } from "./alarms.js";
import { climbOf, isLeft, leftKey, type Climb, type Fault, type Role } from "./climb.js";
import { escalatedKey, nudgedKey } from "./alarms.js";
import { loadLifecycle, loadLifecycleAsync, type Lifecycle } from "../braids/lifecycle.js";
import { askerOf, conditionEnding, ensureStateDir, loadRecord, loadRecordAsync, mainCheckout, programmeOf, type PrNow, type Request } from "../braids/requests.js";
import { toBraid } from "./record.js";
import { factsIn, type HoldFacts } from "../braids/holds.js";
import { lastActivity } from "../braids/stale.js";
import { loadPauses, type Pause } from "../braids/pauses.js";
import { loadLongRuns, type LongRun } from "../braids/longruns.js";

export interface ReadSignals extends Signals {
  /** The alarms whose next agent is due now (the board's step tells them, src/board/nudge.ts). */
  readonly nudges?: { readonly due: () => readonly Tell[] };
  /** The step after a derivation: starts, keeps or drops the first-seen times for the conditions it saw (`alarms`), then writes them if they changed. */
  commit(alarms: readonly Alarm[]): void;
  /** Reads the Done dates of the Done items of these braids in one batch, without blocking; `doneAt` then answers from them. */
  prepare?(braids: readonly Braid[]): Promise<void>;
}

/** What GitHub says of the PR with this number, in the shape the requests store compares; null when it isn't known. */
export function prOf(github: Github, number: number): PrNow {
  if (github.status.state !== "ok") {
    return null;
  }
  for (const pr of github.prs.values()) {
    if (pr.number === number && pr.head !== undefined) {
      return { state: pr.state, headRefOid: pr.head };
    }
  }
  return null;
}

/**
 * A request whose "done when" holds now (its PR merged or closed, a review's head moved, its time reached), as
 * the running board will record it: met or withdrawn by the board. Others unchanged. A `braid:` condition
 * needs main, so it shows once the board has recorded it.
 */
export function ended(r: Request, now: Date, pr: (number: number) => PrNow): Request {
  const e = r.state === "open" ? conditionEnding(r, { pr, now }) : null;
  if (e === null) {
    return r;
  }
  return { ...r, state: e.state, events: [...r.events, { event: e.state, at: now.toISOString(), by: e.who, ...(e.text === undefined ? {} : { text: e.text }) }] };
}

/** An alarm whose next agent is due: what it is, who, and how far it had come. */
export interface Tell {
  readonly fault: Fault;
  readonly role: Role;
  readonly thread: string;
  readonly climb: Climb;
}

const TURN_KEEP_MS = 7 * 24 * 60 * 60_000;

export { escalatedKey, nudgedKey };
/** What the programme looked like when it was nudged (`Alarm.state`). */
const stateKey = (id: string): string => `${id} stalled state`;
/** Set when a nudged programme's stall ended with nothing changed (a PM turn): it doesn't show again until the programme changes. */
const quietKey = (id: string): string => `${id} stalled quiet`;

/** The keys of the marks a condition that ended leaves behind: who was told, and who couldn't be. */
const marksOf = (key: string): string[] => [...(["coordinator", "pm"] as const).flatMap((role) => [`${key} told ${role}`, `${key} lost ${role}`]), `${key} held`, `${key} resumed`, `${key} owed`, `${key} left`];

/**
 * The first-seen times of the broke conditions, in memory. `alarm` only reads them (what an alarm shows now); `settle` is the step after a
 * derivation: it starts, keeps or drops the times for the conditions the derivation saw, and notes the agents now due to be told.
 * `changed` says when the times should be written. Who was told when is kept here too (src/board/climb.ts).
 */
export function brokeClock(initial: Readonly<Record<string, string>>, now: Date): { redSince: (key: string, name: string) => string; turnSeen: (thread: string, run: string) => string | null; waitSeen: (thread: string) => string | null; alarm: Signals["alarm"]; climb: (fault: Fault) => Climb | null; silenced: (id: string) => boolean; left: (fault: Fault) => boolean; leftAt: (fault: Fault) => string | null; settle: (alarms: readonly Alarm[]) => void; nudged: (id: string) => boolean; due: () => readonly Tell[]; seen: () => Record<string, string>; changed: () => boolean } {
  const seen: Record<string, string> = { ...initial };
  const due: Tell[] = [];
  let dirty = false;
  const ago = (iso: string): number => now.getTime() - new Date(iso).getTime();
  const climb = (fault: Fault): Climb | null => climbOf(fault, seen, now);
  /** How far an alarm has come on the card: not held ten minutes (off), a stall still with its first agent (wait), or shown. */
  const stage = (id: string, reason: BrokeReason, holds: boolean | null, fault?: Fault): "off" | "wait" | "shown" => {
    const since = seen[`${id} ${reason}`];
    if (holds !== true || since === undefined || ago(since) < BROKE_MS || (reason === "stalled" && quietKey(id) in seen)) {
      return "off";
    }
    return reason !== "stalled" || fault === undefined || climb(fault)?.past !== false ? "shown" : "wait";
  };
  const alarm: Signals["alarm"] = (id, reason, holds, fault) => (stage(id, reason, holds, fault) === "shown" ? (seen[`${id} ${reason}`] ?? null) : null);
  // A turn's first sighting is `<thread> turn`: `<run> <ISO>`, replaced by the thread's next run.
  const turnSeen = (thread: string, run: string): string | null => {
    const [was, at] = seen[`${thread} turn`]?.split(" ") ?? [];
    return was === run ? (at ?? null) : null;
  };
  const sawTurn = (thread: string, run: string): void => {
    if (turnSeen(thread, run) !== null) {
      return;
    }
    // A week-old sighting is of a turn long over.
    for (const [k, v] of Object.entries(seen)) {
      if (k.endsWith(" turn") && ago(v.split(" ")[1] ?? "") > TURN_KEEP_MS) {
        delete seen[k];
      }
    }
    seen[`${thread} turn`] = `${run} ${now.toISOString()}`;
    dirty = true;
  };
  // `<item> red`: when each check of its PR was first seen failing, as JSON by name; kept until that check passes or the PR is gone (0221).
  const redRecord = (key: string): Record<string, string> | null => {
    try {
      return JSON.parse(seen[`${key} red`] ?? "null") as Record<string, string> | null;
    } catch {
      return null;
    }
  };
  // With no record yet (a file of before), the checks alarm's first sighting stands for every check.
  const redSince = (key: string, name: string): string => {
    const record = redRecord(key);
    return (record === null ? seen[`${key} checks failed`] : record[name]) ?? now.toISOString();
  };
  const sawRed = (key: string, holds: boolean | null, names: readonly string[], passed: readonly string[]): void => {
    if (holds === false) {
      if (`${key} red` in seen) {
        delete seen[`${key} red`];
        dirty = true;
      }
      return;
    }
    const was = redRecord(key);
    if (holds !== true && was === null) {
      return;
    }
    const now = holds === true ? (names.length > 0 ? names : [""]) : [];
    const kept = Object.entries(was ?? {}).filter(([name]) => !passed.includes(name));
    const value = JSON.stringify(Object.fromEntries([...kept, ...now.map((name) => [name, redSince(key, name)])]));
    if (seen[`${key} red`] !== value) {
      seen[`${key} red`] = value;
      dirty = true;
    }
  };
  const settle = (alarms: readonly Alarm[]): void => {
    for (const { id, reason, holds, fault, run, state, quiet, live, passed } of alarms) {
      if (reason === "turns") {
        const under = new Set(live);
        for (const k of Object.keys(seen)) {
          const turn = /^(\S+@\S+) long( |$)/.exec(k)?.[1];
          if (turn !== undefined && !under.has(turn)) {
            delete seen[k];
            dirty = true;
          }
        }
        continue;
      }
      if (reason === "waits") {
        const waiting = new Set((live ?? []).map((thread) => `${thread} waits`));
        for (const k of Object.keys(seen)) {
          // `holds` null: T3 couldn't say every braid's threads, so nothing is taken as ended.
          if (holds === true && k.endsWith(" waits") && !waiting.has(k)) {
            delete seen[k];
            dirty = true;
          }
        }
        for (const k of waiting) {
          if (!(k in seen)) {
            seen[k] = now.toISOString();
            dirty = true;
          }
        }
        continue;
      }
      if (reason === "red") {
        sawRed(id, holds, live ?? [], passed ?? []);
        continue;
      }
      if (reason === "turn") {
        sawTurn(id, run ?? "");
        continue;
      }
      const key = `${id} ${reason}`;
      const drop = (...keys: string[]): void => {
        for (const k of keys) {
          if (k in seen) {
            delete seen[k];
            dirty = true;
          }
        }
      };
      const keep = (k: string, value: string): void => {
        if (seen[k] !== value) {
          seen[k] = value;
          dirty = true;
        }
      };
      const stalled = reason === "stalled";
      // A nudged programme that changed since is nudged again, its ten minutes counted anew.
      if (state !== undefined && nudgedKey(id) in seen) {
        if (stateKey(id) in seen && seen[stateKey(id)] !== state && seen[stateKey(id)]?.startsWith(STATE_VERSION) === true) {
          drop(key, nudgedKey(id), escalatedKey(id), stateKey(id), quietKey(id), ...marksOf(key));
        } else {
          keep(stateKey(id), state);
        }
      }
      if (holds === false) {
        // With a state, the nudge's memory outlives the stall's end: a PM turn alone re-arms neither the nudge nor the stall.
        if (state !== undefined && nudgedKey(id) in seen) {
          keep(quietKey(id), "yes");
          drop(key);
        } else {
          drop(key, ...marksOf(key), ...(stalled && state === undefined ? [nudgedKey(id), escalatedKey(id)] : []));
        }
      } else if (holds === true && !(key in seen)) {
        seen[key] = now.toISOString();
        dirty = true;
      }
      // A hush stops the sends, not the memory; what ran before it isn't counted against the agent after it.
      if (quiet === true) {
        if (key in seen) {
          keep(`${key} held`, "yes");
        }
        continue;
      }
      if (`${key} held` in seen) {
        drop(`${key} held`);
        keep(`${key} resumed`, now.toISOString());
      }
      if (holds !== true || fault === undefined || (stalled && quietKey(id) in seen)) {
        continue;
      }
      const at = climb(fault);
      if (at?.next != null && Date.parse(at.next.at) <= now.getTime() && !due.some((d) => d.fault.key === fault.key)) {
        if (state !== undefined) {
          keep(stateKey(id), state);
        }
        due.push({ fault, role: at.next.role, thread: at.next.thread, climb: at });
      }
    }
  };
  const waitSeen = (thread: string): string | null => seen[`${thread} waits`] ?? null;
  return { redSince, turnSeen, waitSeen, alarm, climb, silenced: (id) => quietKey(id) in seen, left: (fault) => isLeft(fault, seen), leftAt: (fault) => (isLeft(fault, seen) ? (seen[leftKey(fault)] ?? null) : null), settle, nudged: (id) => nudgedKey(id) in seen, due: () => due, seen: () => seen, changed: () => dirty };
}

/** `file`'s content with what this read changed of `initial`: a key someone wrote since the read is kept. */
function merged(file: string, initial: Readonly<Record<string, string>>, seen: Readonly<Record<string, string>>): Record<string, string> {
  const next = readBroke(file);
  for (const key of new Set([...Object.keys(initial), ...Object.keys(seen)])) {
    const value = seen[key];
    if (value === initial[key]) {
      continue;
    }
    // A key another writer (`braid status`, the other board) started since this read keeps its time: no clock starts again.
    if (initial[key] === undefined && key in next) {
      continue;
    }
    if (value === undefined) {
      delete next[key];
    } else {
      next[key] = value;
    }
  }
  return next;
}

function brokeFile(root: string): string {
  return join(mainCheckout(root), ".braid", "broke.json");
}

/** The first-seen file's content, read now (a step re-reads it right before it sends); `null` when the repository has none to give. */
export function readBrokeNow(root: string): Record<string, string> {
  return readBroke(brokeFile(root));
}

/** Writes one key of the clock file at once, read-modify-write, so a nudge sent is remembered by every board of the project. */
export function writeBroke(root: string, key: string, value: string): void {
  const file = brokeFile(root);
  const next = { ...readBroke(file), [key]: value };
  ensureStateDir(dirname(file));
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(next, null, 2)}
`);
  renameRetry(tmp, file);
}

function readBroke(file: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/**
 * The signals of a repository now. Anything that can't be read (not a Git checkout, a broken file) gives
 * fewer signals, not an error: no requests, and alarms that start from this read.
 */
export function readSignals(root: string, github: Github, now: Date = new Date()): ReadSignals {
  let loaded: Loaded | null = null;
  try {
    loaded = { record: loadRecord(root), lifecycle: loadLifecycle(root) };
  } catch {
    // not a repository: no requests, and no place to keep the alarms' clock
  }
  return assemble(root, github, now, loaded);
}

/** `readSignals` for the board: the record and the lifecycle are read without blocking the process. */
export async function readSignalsAsync(root: string, github: Github, now: Date = new Date()): Promise<ReadSignals> {
  let loaded: Loaded | null = null;
  try {
    loaded = { record: await loadRecordAsync(root), lifecycle: await loadLifecycleAsync(root) };
    // The holds on the same record (0162/C): read here without blocking, so the view below starts no process.
    await primeHolds(root);
    // The snoozes too (0183/C): read once per refresh; whether each is over is told from the clock of the read.
    await primeSnoozes(root);
  } catch {
    // not a repository: no requests, and no place to keep the alarms' clock
  }
  return assemble(root, github, now, loaded);
}

interface Loaded {
  readonly record: { readonly requests: Request[] };
  readonly lifecycle: ReadonlyMap<string, Lifecycle>;
}

/** The open requests by who asks what, as the readers of the signals want them. */
const openParts = (requests: readonly Request[]): Pick<ReadSignals, "requests" | "asks" | "programmes" | "open"> => ({
  requests: new Map(requests.filter((r) => askerOf(r) === "coordinator" && programmeOf(r.id) === null).map((r) => [r.id, r])),
  asks: new Map(requests.filter((r) => askerOf(r) === "pm" && programmeOf(r.id) === null).map((r) => [r.id, r])),
  programmes: requests.filter((r) => programmeOf(r.id) !== null),
  open: requests.filter((r) => programmeOf(r.id) === null),
});

/** The signals with `r` closed, as a read that finds it closed on the record gives them (0204/A). */
export function withClosed(sig: ReadSignals, r: Request): ReadSignals {
  const open = [...(sig.open ?? []), ...(sig.programmes ?? [])].filter((x) => x.code !== r.code);
  return { ...sig, ...openParts(open), closed: [...(sig.closed ?? []).filter((x) => x.code !== r.code), r] };
}

function assemble(root: string, github: Github, now: Date, loaded: Loaded | null): ReadSignals {
  let requests: Request[] = [];
  let waits: Request[] = [];
  let closed: Request[] = [];
  let file: string | null = null;
  let pauses: readonly Pause[] = [];
  let pausesNote: string | null = null;
  let lifecycle: ReadonlyMap<string, Lifecycle> = new Map();
  let longRuns: ReadonlyMap<string, LongRun> = new Map();
  let holdFacts: HoldFacts | undefined;
  if (loaded !== null) {
    try {
      // A request whose PR just merged or closed, or whose time came, is closed for the board now; the board's wake step (src/board/wake.ts) records it.
      const record = loaded.record.requests.map((r) => ended(r, now, (n) => prOf(github, n)));
      closed = record.filter((r) => r.state !== "open");
      // A request to another braid's coordinator isn't the user's: no lane and no push (P6); the asking braid's card shows it. A timed wait (`to: self`) likewise.
      const open = record.filter((r) => r.state === "open");
      waits = open.filter(toBraid);
      requests = open.filter((r) => !toBraid(r));
      lifecycle = loaded.lifecycle;
      file = brokeFile(root);
      longRuns = loadLongRuns(root);
      ({ pauses, note: pausesNote } = loadPauses(root));
      holdFacts = factsIn(root, []);
    } catch {
      // no place to keep the alarms' clock
    }
  }
  let head: string | undefined;
  const initial = file === null ? {} : readBroke(file);
  const clock = brokeClock(initial, now);
  return {
    now,
    ...openParts(requests),
    waits,
    closed,
    pauses: new Map(pauses.map((p) => [p.braid, p])),
    pausesNote,
    ...(loaded === null ? {} : { snoozes: loadSnoozes(root).last }),
    ...(holdFacts === undefined ? {} : { holdFacts }),
    lifecycle,
    alarm: clock.alarm,
    redSince: clock.redSince,
    turnSeen: clock.turnSeen,
    waitSeen: clock.waitSeen,
    longRuns,
    nudged: clock.nudged,
    climb: clock.climb,
    silenced: clock.silenced,
    left: clock.left,
    leftAt: clock.leftAt,
    lastActivity: (braid) => lastActivity(root, braid, lifecycle),
    nudges: { due: clock.due },
    doneAt: (folder, source) => {
      head ??= headOf(root) ?? "";
      return doneDate(root, folder, source, undefined, head === "" ? null : head);
    },
    async prepare(braids) {
      if (head === undefined) {
        const r = await gitAsync(root, ["rev-parse", "--verify", "-q", "HEAD"]);
        head = r.status === 0 && /^[0-9a-f]{7,64}$/.test(r.stdout.trim()) ? r.stdout.trim() : "";
      }
      const done = braids.flatMap((b) => [b, ...b.strands]).filter((i) => i.brief.status === "Done");
      await prefetchDoneDates(root, done, head === "" ? null : head);
    },
    commit(alarms) {
      clock.settle(alarms);
      if (file === null || !clock.changed()) {
        return;
      }
      try {
        ensureStateDir(dirname(file));
        const tmp = `${file}.${process.pid}.tmp`;
        writeFileSync(tmp, `${JSON.stringify(merged(file, initial, clock.seen()), null, 2)}\n`);
        renameRetry(tmp, file);
      } catch {
        // the alarms start again from the next read
      }
    },
  };
}
