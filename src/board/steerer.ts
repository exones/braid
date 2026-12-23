// The board's pause for provider limits (0064, 0074/C, docs/board.md "Provider limits"): the one exception to the board's click-only
// rule. Every served project's feed hands its good snapshot to one board-wide steerer, which runs a tick at a time:
//   0. done (0074/H): a board record of a braid that is Done (as the board reads it) is cleared, with no send;
//   1. count: for 10 minutes after a pause's sends, read each target's thread for its `Paused:` line, then settle the record;
//   2. resume (0074/D, src/board/resume.ts): a record whose resume time has passed is re-checked; one whose fresh reading shows the
//      share left above the threshold again (or no longer has its window) resumes early; one asked for (Resume now) or pending (a failed send) is tried
//      again. A braid without a PM: each thread its resume text by code; a PM-run braid: one message to the PM;
//   3. pause: per provider with a window down to its threshold, claim a record per braid with a working agent under the lock, then send each target
//      its text by code (`t3 thread send`, ids from T3's own output) and each PM one summary;
//   4. wake: each project's open requests whose "done when" holds are closed and their askers woken (src/board/wake.ts).
// Signed in to T3 (0080/E, src/board/stop.ts), step 3 and the hold step (a hold record the board hasn't acted on: its texts, counted
// as a pause's) first stop the braid's working top-level threads with `stop: true`, and for 10 minutes after a stop the card shows the
// threads still working (one push at 2 minutes): one live-only MCP list per tick, one interrupt per working top-level thread.
// No LLM sits in the path and no thread is started (0074/C). With several boards on one machine, a tick acts only for the keys whose
// lease this board holds (src/board/acting.ts, 0074/B): steps 1-3 and the blind push per provider account, step 4 and the pending limit pushes per
// repository. A board that holds none still reads and shows. Only `.braid/pauses.json`, `notified.json` and (the wake)
// `braid-requests` are written, and only `t3 thread show` is called here; every text goes through the seam (src/board/deliver.ts).
import { existsSync } from "node:fs";
import { finished } from "../braids/brief.js";
import { livePm } from "./programme.js";
import { join } from "node:path";
import { percent } from "../braids/percent.js";
import { providerKey, repoLease, type ActingBoard } from "./acting.js";
import { DEFAULT_LIMITS, LimitsError, readLimits, readModelLines, readProvider, t3Home, type ModelLine, type ProviderReading } from "../braids/limits.js";
import { limitsHere } from "../braids/machine-limits.js";
import { factsIn, holdsOf } from "../braids/holds.js";
import { planRuns } from "../braids/sprinters.js";
import { loadPublicHolds, primeHolds } from "../braids/holdrecord.js";
import { lastMove, loadLifecycleAsync, withStatuses, type Lifecycle } from "../braids/lifecycle.js";
import { idleOf } from "./switch.js";
import { readPlans } from "./plans.js";
import { byBoard, claimPauses, clearPause, holderOf, knownPauses, loadPauses, patchPauses, patchTold, reasonOf, resumedAt, toldIn, type NoAnswer, type Pause, type PauseTarget, type Replies, type Stop } from "../braids/pauses.js";
import { recordEventRow } from "../trace/events.js";
import { deliver, DELIVER_TRIES } from "./deliver.js";
import { limitReaches } from "./holding.js";
import type { McpClient } from "../t3mcp/client.js";
import { failureOf } from "./failure.js";
import type { Good } from "./feed.js";
import { blindReason } from "./limits-view.js";
import { clock } from "./pause.js";
import { resumePauses } from "./resume.js";
import { backlogText, blindPush, coordinatorPause, escalation, heldLine, HOLD_HEAD, holdTargets, holdText, limitPush, overWindow, pausedLine, goLineText, goText, goUnstartedText, pmBacklogText, pmGoText, pmHoldText, pmsOf, pmSummary, targetsOf, weeklyPause, workerPause, type HoldWords, type LimitEvent, type LimitPush, type PmThread } from "./steer.js";
import { STILL_PUSH_MS, stillPush, stillWorking, stopTargets, tickMcp, type TickMcp } from "./stop.js";
import { sureOf, working, type T3Runner } from "./t3.js";
import type { Waker } from "./wake.js";

/** How long the board counts the replies after its sends; a target without its `Paused:` line by then is no answer. */
export const COUNT_MS = 10 * 60_000;
/** A resume this late is reported as missed ("was due …"): no board ran at the time. */
export const MISSED_MS = 5 * 60_000;
/** A pause text is sent at most this many times to one thread in one refresh; failing them all is a failed send (0074/C). */
export const PAUSE_TRIES = DELIVER_TRIES;

/** One served project as the steerer sees it. */
export interface SteerProject {
  readonly name: string;
  /** The repository folder (`.braid/` and BRAID.md are read from its main checkout). */
  readonly root: string;
  /** The repository name for titles. */
  readonly repo: string;
  /** T3's project folder (the main checkout). */
  readonly folder: () => string;
}

export interface SteererOptions {
  readonly t3: T3Runner;
  /** The read of the holds before each check around a hold send (`primeHolds`); tests make it fail. */
  readonly prime?: (root: string) => Promise<void>;
  /** The runner for notices (the limit resume, the wake, reminders, nudges): the notice gate's (src/board/notices.ts); absent: `t3`. */
  readonly notices?: T3Runner;
  /** Sends what the notice gate queued; called at the end of each tick. */
  readonly flush?: (at: Date) => Promise<void>;
  readonly now?: () => Date;
  /** T3's caches folder; `$T3CODE_HOME/caches` unless given. */
  readonly caches?: string;
  /** Sends a limit push once per key, through a project's `notified.json`; absent: none. */
  readonly push?: (root: string, push: LimitPush) => void;
  /** Sends again the limit pushes of a project (its `notified.json`'s pending) whose send failed; called at the start of each tick for each project this board acts for. */
  readonly retry?: (root: string) => void;
  /** Where the steerer reports what it couldn't do: the board's standard error. */
  readonly warn?: (line: string) => void;
  /** The wake step, run for each project after the pause steps; absent: nothing is woken. */
  readonly wake?: Waker;
  /** The leases of this board (0074/B); absent: it acts for every key (a single board, tests). */
  readonly acting?: ActingBoard;
  /**
   * The T3 sign-in's MCP client (0080/E), asked once per tick: while it gives one, the pause and the hold stop the braid's working
   * threads before their texts. Absent or null: today's CLI path only: the texts go without a stop.
   */
  readonly mcp?: () => McpClient | null;
  /** The board's shared live thread list (0080/F); absent: the tick lists the live threads itself. */
  readonly live?: () => Promise<readonly Record<string, unknown>[]>;
  /** Where the machine thresholds are read (`~/.braid` unless given). */
  readonly home?: string;
  /** The pace (0135, src/pace/tick.ts): run once per tick after the pause steps with the snapshots and the providers this board acts for; absent: none. */
  readonly pace?: (projects: readonly { readonly root: string; readonly good: Good }[], at: Date, acts: (provider: string | null) => boolean) => Promise<void> | void;
}

export interface Steerer {
  /** Hands a project's good snapshot over and queues a tick; returns at once. */
  observe(project: SteerProject, good: Good): void;
  /** Queues a tick on the snapshots it has (the Resume now button: a resume asked for goes out now, not at the next refresh). */
  poke(): void;
  /** Resolves when no tick runs or is queued. */
  idle(): Promise<void>;
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const jsonOf = (text: string): Json | null => {
  try {
    return obj(JSON.parse(text));
  } catch {
    return null;
  }
};

interface Seen {
  readonly project: SteerProject;
  readonly good: Good;
}

/** A record and the project whose `pauses.json` holds it. */
interface Held {
  readonly at: Seen;
  readonly pause: Pause;
}

/**
 * Why a board pause resumes before its resume time (0074/D), from a reading checked after the pause began: `gone` when its window is no
 * longer in the reading (gone from the cache, or no longer applying to the provider's models), `early` when its share left is back above the threshold
 * and nothing else is over. Null otherwise (no fresh reading, still over, or the provider over on another window).
 */
export function earlyWhy(p: Pause, reading: ProviderReading | null): "early" | "gone" | null {
  if (reading === null || reading.checkedAt === null || reading.verdict === "unknown" || Date.parse(reading.checkedAt) <= Date.parse(p.at) || p.window === null) {
    return null;
  }
  const w = reading.windows.find((x) => x.id === p.window);
  if (w === undefined) {
    return reading.verdict === "pause" ? null : "gone";
  }
  return reading.verdict === "ok" && !w.over ? "early" : null;
}

export function steerer(opts: SteererOptions): Steerer {
  const now = opts.now ?? (() => new Date());
  const caches = opts.caches ?? join(t3Home(), "caches");
  const warned = new Set<string>();
  const warn = (line: string, once = line): void => {
    if (!warned.has(once)) {
      warned.add(once);
      (opts.warn ?? ((l: string) => void process.stderr.write(`${l}\n`)))(`braid board: ${line}`);
    }
  };
  const push = (root: string, event: LimitEvent, records: readonly Pause[], at: Date, extra: Parameters<typeof limitPush>[3] = {}): void => {
    const p = limitPush(event, records, at, extra);
    if (p !== null && opts.push !== undefined) {
      try {
        opts.push(root, p);
      } catch {
        // a push never stops the pause
      }
    }
  };
  const latest = new Map<string, Seen>();
  /** When the last staggered resume went out (this board's life: after a restart the next one is not delayed). */
  let lastResume: number | null = null;
  const resumeGapMs = (root: string): number => {
    try {
      // Plain readLimits: the resume gap is the project's own setting; only the session and weekly thresholds are machine-wide (0135).
      return readLimits(root).resumeGap * 60_000;
    } catch {
      return DEFAULT_LIMITS.resumeGap * 60_000;
    }
  };
  let running: Promise<void> = Promise.resolve();
  let pending = false;

  const linesOf = (root: string): { lines: ModelLine[]; limits: ReturnType<typeof readLimits> } | null => {
    try {
      // The thresholds are the machine's (0135, src/braids/machine-limits.ts); the other keys the project's.
      return { lines: readModelLines(root), limits: limitsHere(root, opts.home) };
    } catch (error) {
      // A project that can't be read has no lines; the pause step goes on for the others.
      if (!(error instanceof LimitsError)) {
        const why = error instanceof Error ? error.message : String(error);
        warn(`the limits pause skips ${root}: ${why}`, `skip ${root} ${why}`);
      }
      return null;
    }
  };
  const readingOf = (root: string, provider: string, at: Date): ProviderReading | null => {
    const read = linesOf(root);
    return read === null ? null : readProvider(caches, provider, read.lines.filter((l) => l.instanceId === provider), read.limits, at);
  };
  const boardRecords = (seen: readonly Seen[]): Held[] => seen.flatMap((s) => loadPauses(s.project.root).pauses.filter((p) => p.by === "board").map((pause) => ({ at: s, pause })));
  /** The holds (0080/E): the board adds its targets, replies and stop to them, as to its own records. */
  const isHold = (p: Pause): boolean => reasonOf(p) === "hold";
  const kindOf = (p: Pause): ((q: Pause) => boolean) => (isHold(p) ? isHold : byBoard);
  /** Applies `change` to these records (the board's, or holds), each in its own project's file. */
  const patch = (held: readonly Held[], change: (p: Pause) => Pause): Pause[] => {
    const byRoot = new Map<string, { root: string; braids: string[]; hold: boolean }>();
    // A hold with no record of its own (its programme's, Hold all's): what the board did for it is kept apart (0180).
    const ofSwitch = new Map<string, Pause[]>();
    for (const h of held) {
      if (h.pause.run !== undefined) {
        ofSwitch.set(h.at.project.root, [...(ofSwitch.get(h.at.project.root) ?? []), h.pause]);
        continue;
      }
      const key = `${h.at.project.root}\n${isHold(h.pause) ? "hold" : "board"}`;
      const e = byRoot.get(key) ?? { root: h.at.project.root, braids: [], hold: isHold(h.pause) };
      e.braids.push(h.pause.braid);
      byRoot.set(key, e);
    }
    return [...[...byRoot.values()].flatMap((e) => patchPauses(e.root, e.braids, change, e.hold ? isHold : byBoard)), ...[...ofSwitch].flatMap(([root, holds]) => patchTold(root, holds, change))];
  };
  /** The record as the file holds it now. */
  const fresh = (h: Held): Held => h.pause.run !== undefined ? { at: h.at, pause: { ...h.pause, ...toldIn(h.at.project.root)(h.pause) } } : ({ at: h.at, pause: loadPauses(h.at.project.root).pauses.find((p) => p.braid === h.pause.braid && kindOf(h.pause)(p)) ?? h.pause });

  /** Sends `text` to a thread through the one delivery seam (src/board/deliver.ts); whether it went through. */
  const send = async (root: string, thread: string, text: string): Promise<boolean> => {
    const out = await deliver(opts.t3, root, thread, text);
    if (!out.ok) {
      warn(`a send to ${thread.slice(0, 8)} failed (${out.reason})`, `send ${thread} ${out.reason}`);
    }
    return out.ok;
  };

  /** One target's thread as the count reads it: answered (stopped, with its `Paused:` line after the board's text), still working, stopped without the line, or unread. */
  const replyOf = async (root: string, thread: string): Promise<NoAnswer["why"] | "answered"> => {
    const shown = await opts.t3(root, ["thread", "show", thread, "--messages", "10", "--json"]);
    const out = shown.error === undefined && shown.status === 0 ? jsonOf(shown.stdout) : null;
    if (out === null) {
      return "unread";
    }
    const t = obj(out["thread"]) ?? {};
    if (working(t)) {
      return "working";
    }
    // The limit clash (0080/E): a thread whose last run failed on a usage limit counts as paused; only the resume reaches it.
    if (failureOf(str(out["error"]), { status: str(t["status"]) })?.kind === "limit") {
      return "answered";
    }
    const messages = (Array.isArray(out["messages"]) ? (out["messages"] as unknown[]) : []).map(obj).filter((m): m is Json => m !== null);
    // Only what came after the board's text counts: an older `Paused:` line (an earlier pause) is no answer to this one.
    const sentAt = messages.findLastIndex((m) => m["role"] === "user" && new RegExp(`^\\s*(?:Pause for |${HOLD_HEAD})`).test(str(m["text"]) ?? ""));
    const last = messages.slice(sentAt + 1).filter((m) => m["role"] !== "user").at(-1);
    const text = str(last?.["text"]) ?? "";
    return last !== undefined && (pausedLine(text) || heldLine(text)) ? "answered" : "no line";
  };

  /** A record's replies once counted: who answered, and why the others didn't. */
  const outcomeOf = (p: Pause, r: Replies, why: Map<string, NoAnswer["why"]>, reason: string | null): Replies => {
    const counted = (p.targets ?? []).filter((x) => x.kind !== "pm");
    const noAnswer = counted.filter((x) => !r.got.includes(x.thread)).map((x): NoAnswer => ({ item: x.item, thread: x.thread, link: x.link ?? null, why: r.failed.includes(x.thread) ? "send failed" : (why.get(x.thread) ?? "working") }));
    // A PM's failed send is kept in `failed` to show (0086/E), but the PM is told, not counted.
    const failed = counted.filter((x) => r.failed.includes(x.thread)).length;
    const outcome: Replies["outcome"] = noAnswer.length === 0 ? "paused" : r.got.length === 0 && failed === counted.length ? "failed" : "partial";
    return { ...r, outcome, answered: counted.length - noAnswer.length, total: counted.length, noAnswer, reason: outcome === "failed" ? (reason ?? "every send failed") : null };
  };

  /** Settles holds: their replies only. The card shows them; the still-working push (2 minutes after the stop) is a hold's alarm. */
  const settleHolds = (held: readonly Held[], why: Map<string, NoAnswer["why"]>, reason: string | null): void => {
    patch(held, (p) => (p.replies === undefined || p.replies.outcome !== "pausing" ? p : { ...p, replies: outcomeOf(p, p.replies, why, reason) }));
  };

  /** Settles these records (one pause of one provider): the push, and for a partial or failed one the PM's (else the coordinator's) message. */
  const settle = async (held: readonly Held[], at: Date, why: Map<string, NoAnswer["why"]>, reason: string | null): Promise<void> => {
    const moved = new Set<string>();
    const done = held.flatMap((h) =>
      patch([h], (p) => {
        const r = p.replies;
        if (r === undefined || r.outcome !== "pausing") {
          return p; // settled already (another tick): nothing twice
        }
        moved.add(p.braid);
        return { ...p, replies: outcomeOf(p, r, why, reason) };
      }),
    );
    const settled = done.filter((p) => moved.has(p.braid));
    if (settled.length === 0) {
      return;
    }
    const host = held[0]?.at.project.root ?? "";
    const bad = settled.filter((p) => p.replies?.outcome !== "paused");
    push(host, bad.length === 0 ? "paused" : "failed", bad.length === 0 ? settled : bad, at);
    // The safety net: one message per PM thread (a braid without a PM: its coordinator) with the braids that didn't pause fully.
    const to = new Map<string, { root: string; braids: string[]; records: Pause[] }>();
    for (const p of bad) {
      const h = held.find((x) => x.pause.braid === p.braid);
      const pms = (p.targets ?? []).filter((x) => x.kind === "pm");
      const coordinator = (p.targets ?? []).find((x) => x.kind === "coordinator");
      for (const x of pms.length > 0 ? pms : coordinator === undefined ? [] : [coordinator]) {
        const e = to.get(x.thread) ?? { root: h?.at.project.root ?? host, braids: [], records: [] };
        e.braids.push(p.braid);
        e.records.push(p);
        to.set(x.thread, e);
      }
    }
    for (const [thread, e] of to) {
      const all = e.records.flatMap((p) => (p.replies === undefined ? [] : [p.replies]));
      const merged: Replies | undefined = all.reduce<Replies | undefined>((a, r) => (a === undefined ? r : { ...a, outcome: a.outcome === "failed" && r.outcome === "failed" ? "failed" : "partial", answered: a.answered + r.answered, total: a.total + r.total, noAnswer: [...a.noAnswer, ...r.noAnswer] }), undefined);
      if (merged !== undefined && !(await send(e.root, thread, escalation(e.braids, e.records[0]?.provider ?? "", merged)))) {
        warn(`the pause's escalation to ${thread.slice(0, 8)} could not be sent`, `escalate ${thread} ${at.toISOString()}`);
      }
    }
  };

  /** The holds of the repositories this board acts for. */
  const holdRecords = (seen: readonly Seen[], repos: ReadonlySet<string>): Held[] =>
    seen.filter((s) => repos.has(s.project.root)).flatMap((s) => [...holdsHere(s).values()].filter((p) => p.fromPlan !== true).map((pause) => ({ at: s, pause })));

  /** Done (or Dropped) as the board reads it (a merged PR too), not only a stored Done. */
  const isDone = (s: Seen, b: Good["braids"][number]): boolean => {
    const c = s.good.board.braids.find((x) => x.id === b.number);
    return finished(b.brief.status) || (c !== undefined && finished(c.status));
  };

  /** Every hold of a project through the one reader (0180): the braids' own, their programmes' and Hold all. */
  const holdsHere = (s: Seen): Map<string, Pause> =>
    holdsOf(loadPauses(s.project.root).pauses, s.good.sig.plans ?? [], now(), factsIn(s.project.root, s.good.braids.filter((b) => !isDone(s, b)).map((b) => b.number)));

  /** 0. A Done braid has nothing left to pause or resume (0074/H): its board record goes, with no send, so no PM is asked to resume it. */
  const clearDone = (seen: readonly Seen[], acts: (provider: string | null) => boolean): void => {
    for (const s of seen) {
      const done = new Set(s.good.braids.filter((b) => isDone(s, b)).map((b) => b.number));
      for (const p of loadPauses(s.project.root).pauses.filter((x) => done.has(x.braid) && x.by === "board" && acts(x.provider))) {
        clearPause(s.project.root, p.braid, (q) => q.by === "board" && reasonOf(q) === "limit");
      }
    }
  };

  /** 1. Pauses still counting: read each target that hasn't answered; settle when all answered or failed, or at 10 minutes. */
  const count = async (seen: readonly Seen[], at: Date, acts: (provider: string | null) => boolean, repos: ReadonlySet<string>): Promise<void> => {
    const groups = new Map<string, Held[]>();
    // The board's limit records under the provider's lease, and holds the board stopped (0080/E) under the repository's.
    for (const h of [...boardRecords(seen).filter((x) => acts(x.pause.provider ?? null)), ...holdRecords(seen, repos)].filter((x) => x.pause.replies?.outcome === "pausing")) {
      const key = `${isHold(h.pause) ? "hold" : (h.pause.provider ?? "")} ${h.pause.replies?.sent ?? ""}`;
      groups.set(key, [...(groups.get(key) ?? []), h]);
    }
    for (const held of groups.values()) {
      const sent = held[0]?.pause.replies?.sent ?? at.toISOString();
      const over = at.getTime() - Date.parse(sent) >= COUNT_MS;
      const why = new Map<string, NoAnswer["why"]>();
      let open = 0;
      for (const h of held) {
        const r = h.pause.replies as Replies;
        const got: string[] = [];
        for (const x of (h.pause.targets ?? []).filter((y) => y.kind !== "pm" && !r.got.includes(y.thread) && !r.failed.includes(y.thread))) {
          const reply = await replyOf(h.at.project.root, x.thread);
          if (reply === "answered") {
            got.push(x.thread);
          } else {
            why.set(x.thread, reply);
            open++;
          }
        }
        if (got.length > 0) {
          patch([h], (p) => (p.replies === undefined || p.replies.outcome !== "pausing" ? p : { ...p, replies: { ...p.replies, got: [...new Set([...p.replies.got, ...got])] } }));
        }
      }
      if (open === 0 || over) {
        const now = held.map(fresh);
        if (now.every((h) => isHold(h.pause))) {
          settleHolds(now, why, null);
        } else {
          await settle(now, at, why, null);
        }
      }
    }
  };

  /**
   * 2. The resumes (0074/D), all through `resumePauses`: a record whose resume time has passed is re-checked (still over: kept with the
   * new time); one whose fresh reading (checked after the pause began) shows its window's share left back above the threshold, or no longer has it,
   * resumes early; one with a resume asked for (Resume now) or pending (a send failed) is tried again. Holds are never resumed.
   */
  const resume = async (seen: readonly Seen[], at: Date, acts: (provider: string | null) => boolean): Promise<void> => {
    const readings = new Map<string, ProviderReading | null>();
    const readingAt = (root: string, provider: string): ProviderReading | null => {
      const key = `${root}
${provider}`;
      if (!readings.has(key)) {
        readings.set(key, readingOf(root, provider, at));
      }
      return readings.get(key) ?? null;
    };
    // A limit record of a braid an older plan holds waits with the hold: a hold outlives a limit pause (D90, 0086/C).
    const all = seen.flatMap((s) => {
      const records = loadPauses(s.project.root).pauses;
      const holds = holdsHere(s);
      return records.filter((p) => reasonOf(p) === "limit" && p.provider !== null && acts(p.provider) && !holds.has(p.braid)).map((pause) => ({ at: s, pause }));
    });
    const go: { held: Held; why: string }[] = [];
    const over: Held[] = [];
    for (const h of all) {
      const p = h.pause;
      if (p.resuming !== undefined) {
        // Asked for and not tried, or a send pending: try (again) now. A PM that got its ask resumes it; nothing more here.
        if (p.resuming.lastTry === null || p.resuming.failedSince !== null) {
          go.push({ held: h, why: p.resuming.why });
        }
        continue;
      }
      if (p.by !== "board" || p.replies?.outcome === "pausing") {
        continue;
      }
      const reading = readingAt(h.at.project.root, p.provider ?? "");
      if (p.resumeAt !== null && Date.parse(p.resumeAt) <= at.getTime()) {
        if (reading?.verdict === "pause") {
          over.push(h);
        } else {
          go.push({ held: h, why: "timer" });
        }
        continue;
      }
      const early = earlyWhy(p, reading);
      if (early !== null) {
        go.push({ held: h, why: early });
      }
    }
    // Still over at the resume time: each project keeps its records with the new time (0074/B: each against its own BRAID.md).
    const byKey = new Map<string, Held[]>();
    for (const h of over) {
      const key = `${h.at.project.root}
${h.pause.provider ?? ""}`;
      byKey.set(key, [...(byKey.get(key) ?? []), h]);
    }
    for (const hs of byKey.values()) {
      const first = hs[0] as Held;
      const reading = readingAt(first.at.project.root, first.pause.provider ?? "") as ProviderReading;
      const w = overWindow(reading);
      const kept = patch(hs, (p) => ({ ...p, window: w?.id ?? p.window, label: w?.label ?? p.label, usedPercent: w?.usedPercent ?? p.usedPercent, resetsAt: w?.resetsAt ?? p.resetsAt, resumeAt: reading.resumeAt ?? p.resumeAt }));
      if (kept.length > 0) {
        push(first.at.project.root, "extended", kept, at);
      }
    }
    if (go.length === 0) {
      return;
    }
    const archived = (thread: string): boolean => seen.some((s) => s.good.t3.states?.get(thread) === "archived");
    const usageOf = (p: Pause, root: string): string | null => {
      const w = readingAt(root, p.provider ?? "")?.windows.find((x) => x.id === p.window);
      return w === undefined ? null : `${w.label} ${percent(w.leftPercent)}% left`;
    };
    // One call per reason, so the ask names it; within it one message per thread.
    // A timer, early or gone resume (the window reopened) is staggered: one record per limits.resumeGap across everything due, in the
    // records' order; the rest stay due and are taken at later refreshes. Not held back: a resume asked for by hand (Resume now,
    // braid resume --limit), and a send that failed (retried at each refresh, as before: it had its turn).
    const staggered = (g: { why: string; held: Held }): boolean => (g.why === "timer" || g.why === "early" || g.why === "gone") && g.held.pause.resuming?.failedSince == null;
    const gapMs = Math.max(...go.filter((g) => staggered(g)).map((g) => resumeGapMs(g.held.at.project.root)), 0);
    const order = go
      .filter((g) => staggered(g))
      .sort((a, b) => (a.held.pause.resumeAt ?? "").localeCompare(b.held.pause.resumeAt ?? "") || a.held.pause.braid.localeCompare(b.held.pause.braid));
    const turn = lastResume === null || at.getTime() - lastResume >= gapMs ? order.slice(0, 1) : [];
    const take = new Set([...go.filter((g) => !staggered(g)), ...turn]);
    go.splice(0, go.length, ...go.filter((g) => take.has(g)));
    const whys = [...new Set(go.map((g) => g.why))];
    for (const why of whys) {
      const batch = go.filter((g) => g.why === why);
      const out = await resumePauses(
        batch.map((g) => ({ root: g.held.at.project.root, pause: g.held.pause })),
        { t3: opts.notices ?? opts.t3, now: at, why, archived, usage: (p) => usageOf(p, batch.find((g) => g.held.pause.braid === p.braid)?.held.at.project.root ?? ""), warn: (l) => warn(l, l) },
      );
      if (turn.some((g) => batch.includes(g)) && out.queued.length < batch.length) {
        lastResume = at.getTime();
      }
      // The resumed push, per project and provider: late ones say when they were due.
      const groups = new Map<string, { root: string; records: Pause[] }>();
      for (const c of out.cleared) {
        const key = `${c.root}
${c.pause.provider ?? ""}`;
        const e = groups.get(key) ?? { root: c.root, records: [] };
        e.records.push(c.pause);
        groups.set(key, e);
      }
      for (const e of groups.values()) {
        const first = e.records[0] as Pause;
        const late = first.resumeAt === null ? 0 : at.getTime() - Date.parse(first.resumeAt);
        const w = readingAt(e.root, first.provider ?? "")?.windows.find((x) => x.id === first.window);
        push(e.root, "resumed", e.records, at, { due: why === "timer" && late >= MISSED_MS && first.resumeAt !== null ? clock(first.resumeAt, at) : null, usage: w === undefined ? null : `${w.label} at ${percent(w.leftPercent)}% left` });
      }
    }
  };

  /** 3. Providers with a window down to its threshold: a record per braid with a working agent on it and no record yet, then the texts, sent by code. */
  const pause = async (seen: readonly Seen[], at: Date, acts: (provider: string | null) => boolean, mcp: TickMcp): Promise<void> => {
    const over = new Set(seen.flatMap((s) => (s.good.board.limits?.providers ?? []).filter((p) => p.windows.some((w) => w.over) && acts(p.instanceId)).map((p) => p.instanceId)));
    for (const provider of over) {
      const wanted: { at: Seen; records: Pause[]; reading: ProviderReading }[] = [];
      for (const s of seen) {
        const reading = readingOf(s.project.root, provider, at);
        if (reading?.verdict !== "pause") {
          continue;
        }
        // After a resume by hand (Resume now, braid resume --limit), only a reading checked after it pauses again (0074/D).
        if (reading.checkedAt === null || Date.parse(reading.checkedAt) <= resumedAt(s.project.root, provider)) {
          continue;
        }
        // Any record leaves the braid alone; a hold set only in an older plan file holds it too (0086/C, yd2t).
        const stored = loadPauses(s.project.root).pauses;
        const held = new Set([...stored.map((p) => p.braid), ...holdsHere(s).keys()]);
        const pms: PmThread[] = s.good.board.programmes.flatMap((p) => (p.thread === null || !livePm(p) ? [] : [{ thread: p.thread, braids: p.braids }]));
        const w = overWindow(reading);
        const records = s.good.braids
          .filter((b) => !isDone(s, b) && !held.has(b.number) && sureOf(s.good.t3, s.project.root, b.number))
          .flatMap((b): Pause[] => {
            const targets = targetsOf(b.number, provider, s.good.t3, s.project.folder());
            if (targets.length === 0) {
              return [];
            }
            const all = [...targets, ...pmsOf(b.number, s.good.t3, pms, s.project.folder())];
            const replies: Replies = { sent: at.toISOString(), outcome: "pausing", answered: 0, total: targets.length, got: [], failed: [], noAnswer: [], reason: null };
            return [{ braid: b.number, reason: "limit", provider, window: w?.id ?? reading.pauseWindow, label: w?.label ?? null, usedPercent: w?.usedPercent ?? null, resetsAt: w?.resetsAt ?? null, resumeAt: reading.resumeAt ?? at.toISOString(), task: null, thread: "", by: "board", at: at.toISOString(), targets: all, replies }];
          });
        if (records.length > 0) {
          wanted.push({ at: s, records, reading });
        }
      }
      const claimed: Held[] = wanted.flatMap((x) => claimPauses(x.at.project.root, x.records).map((pause) => ({ at: x.at, pause })));
      for (const h of claimed) {
        // A board pause is a state change the CLI wrapper never sees (0132/D).
        recordEventRow(() => ({ at: Date.now(), kind: "pause", braid: h.pause.braid, actorThread: null, exitCode: 0 }));
      }
      const first = wanted.find((x) => claimed.some((h) => h.at === x.at));
      if (first === undefined || claimed.length === 0) {
        continue; // another board (or a race) holds them all
      }
      // From here on every way out leaves the claimed records counting: a send that fails is recorded, and anything that throws is
      // warned; the count settles them within 10 minutes either way.
      try {
        const w = overWindow(first.reading);
        const window = w?.label ?? first.reading.pauseWindow ?? "window";
        const resume = clock(first.reading.resumeAt ?? at.toISOString(), at);
        // Signed in (0080/E): the working threads are stopped first, so the text doesn't wait behind a busy turn.
        await stopAll(claimed, at, `braid board: pause for ${provider} ${window}`, mcp);
        const failed: string[] = [];
        const done = new Set<string>();
        for (const h of claimed) {
          for (const x of (h.pause.targets ?? []).filter((y) => y.kind !== "pm")) {
            if (done.has(x.thread)) {
              continue;
            }
            done.add(x.thread);
            const text = x.kind === "coordinator" ? coordinatorPause(x.item, provider, window, resume) : workerPause(provider, window, resume);
            if (!(await send(h.at.project.root, x.thread, text))) {
              failed.push(x.thread);
            }
          }
        }
        // Direct pause, tell the PM: one summary per PM thread with the braids it runs; it needs no reply.
        const pms = new Map<string, { root: string; braids: string[] }>();
        for (const h of claimed) {
          for (const x of (h.pause.targets ?? []).filter((y) => y.kind === "pm")) {
            const e = pms.get(x.thread) ?? { root: h.at.project.root, braids: [] };
            e.braids.push(h.pause.braid);
            pms.set(x.thread, e);
          }
        }
        for (const [thread, e] of pms) {
          if (!(await send(e.root, thread, pmSummary(e.braids, provider, window, resume)))) {
            warn(`the pause summary to the PM thread ${thread.slice(0, 8)} could not be sent`, `pm ${thread} ${at.toISOString()}`);
          }
        }
        if (failed.length > 0) {
          patch(claimed, (p) => (p.replies === undefined ? p : { ...p, replies: { ...p.replies, failed: (p.targets ?? []).filter((x) => failed.includes(x.thread)).map((x) => x.thread) } }));
        }
        const records = claimed.map((h) => h.pause);
        if (records.some(weeklyPause)) {
          push(first.at.project.root, "weekly", records, at, { roles: [...new Set(first.reading.roles.map((r) => r.split(".")[0] ?? r))].filter((r) => r !== "steering") });
        }
        // Every send failed: nothing to count, so it settles now (loudly).
        if (failed.length > 0 && claimed.every((h) => (h.pause.targets ?? []).filter((x) => x.kind !== "pm").every((x) => failed.includes(x.thread)))) {
          await settle(claimed.map(fresh), at, new Map(), "every send failed");
        }
      } catch (error) {
        warn(`the pause of ${provider} failed after its records were written (${error instanceof Error ? error.message : String(error)}); the count settles them`, `claimed ${provider} ${at.toISOString()}`);
      }
    }
  };

  /**
   * Signed in (0080/E): stops each record's working top-level targets with `stop: true` and records what came of it on the record.
   * Not known which threads are live (signed out, the list failed): nothing is stopped or recorded, and the texts go as today.
   */
  const stopAll = async (held: readonly Held[], at: Date, reason: string, mcp: TickMcp): Promise<string[]> => {
    const stopped: string[] = [];
    for (const h of held) {
      const out = await stopTargets(mcp, (h.pause.targets ?? []).filter((x) => x.kind !== "pm"), reason);
      if (out === null) {
        break;
      }
      stopped.push(...out.stopped);
      const stop: Stop = { at: at.toISOString(), stopped: out.stopped, refused: out.refused, still: [], pushed: false };
      patch([h], (p) => ({ ...p, stop }));
    }
    return stopped;
  };

  /** The PM a hold tells (0086/E): a programme's hold its programme's PM; a braid's hold the PM whose plan lists it (Q6). */
  const pmsOfHold = (s: Seen, p: Pause): PauseTarget[] => {
    const folder = s.project.folder();
    if (p.programme !== undefined) {
      const prog = s.good.board.programmes.find((x) => x.slug === p.programme && x.thread !== null);
      return prog === undefined || prog.thread === null || s.good.t3.states?.get(prog.thread) === "archived" ? [] : [{ thread: prog.thread, kind: "pm", item: p.braid, project: folder, link: prog.link ?? s.good.t3.links?.get(prog.thread) ?? null }];
    }
    const pms: PmThread[] = s.good.board.programmes.flatMap((x) => (x.thread === null || !livePm(x) ? [] : [{ thread: x.thread, braids: x.braids }]));
    return pmsOf(p.braid, s.good.t3, pms, folder).map((t) => ({ ...t, item: p.braid }));
  };

  /** The holds of these braids as they are now, the plans read again: after a Go no copy of a moment ago counts. */
  const holdsNow = async (root: string, records: readonly Pause[], braids: readonly string[]): Promise<Map<string, Pause>> => holdsOf(records, await readPlans(root).catch(() => []), now(), factsIn(root, braids));
  /** The holds again, not the tick's read: a release in another process (`braid release`) since counts at once. */
  const reread = async (root: string): Promise<void> => {
    const prime = (): Promise<void> => (opts.prime ?? primeHolds)(root).catch(() => undefined);
    await prime();
    // A failed read is tried once more: taken as unknown, a release at this moment would get no go after its hold text.
    if (loadPublicHolds(root).note !== null) {
      await prime();
    }
  };
  /**
   * The whole record as it is now, braids' and strands' entries (`braid backlog`, `braid drop` and `braid start` may run in another
   * process), over the tick's copy for what a failed read leaves out.
   */
  const lifeNow = async (root: string): Promise<ReadonlyMap<string, Lifecycle>> => {
    const fresh = await loadLifecycleAsync(root).catch(() => undefined);
    return new Map([...(seenOf(root)?.good.sig.lifecycle ?? []), ...(fresh ?? [])]);
  };
  const seenOf = (root: string): Seen | undefined => [...latest.values()].find((s) => s.project.root === root);
  /**
   * Whether this hold is still on as the board sent it (`sent`): a Go that cleared it, or a new hold, stops every further send.
   * An unreadable hold file is no Go (0086/F): the hold texts go on.
   */
  const stillHeld = async (root: string, braid: string, sent: string | null): Promise<boolean> => {
    await reread(root);
    const { pauses } = knownPauses(root);
    const p = pauses === null ? undefined : (await holdsNow(root, pauses, [braid])).get(braid);
    return pauses === null || (p !== undefined && (p.replies?.sent ?? null) === sent);
  };
  /** The records a go text is decided on; null while the hold file is unreadable: then no go text goes (0086/F). */
  const known = (root: string): readonly Pause[] | null => {
    const { pauses, note } = knownPauses(root);
    if (note !== null) {
      warn(`the hold file is unreadable, so no go text is sent (${note})`, `no go ${root} ${note}`);
    }
    return pauses;
  };

  /**
   * One rule after every hold send (0086/E): when it returns, the record is read again; if the braid has no hold any more (a Go came
   * while the send ran, or between its two tries), the thread gets its go text, so a hold text that arrived after the Go is never the
   * last word. A limit pause the Go put back keeps its own threads waiting (`limitReaches`). With a newer hold recorded, or an
   * unreadable hold file (unknown, 0086/F), nothing more. A braid the record now says is Dropped gets nothing, and one in the backlog
   * the backlog text, not a go: its release resumes nothing.
   */
  const goAfter = async (root: string, braid: string, t: PauseTarget): Promise<void> => {
    await reread(root);
    const all = known(root);
    const list = all?.filter((q) => q.braid === braid);
    if (all === null || list === undefined || (await holdsNow(root, all, [braid])).has(braid)) {
      return;
    }
    const limit = list.find((q) => reasonOf(q) === "limit");
    const waiting = limitReaches(limit).has(t.thread) ? (limit?.provider ?? null) : null;
    const life = await lifeNow(root);
    // The braid's own entry: only its move puts a braid in the backlog or drops it (`statusOf`).
    const moved = lastMove(life.get(braid))?.kind;
    if (moved === "dropped") {
      return;
    }
    if (moved === "backlog") {
      await send(root, t.thread, backlogText(braid, null));
      return;
    }
    // A braid back in its programme's line is told to start nothing (0171).
    const read = (await readPlans(root).catch(() => [])).find((r) => r.plan !== null && planRuns(r.plan) && r.plan.queue.some((e) => e.braid === braid));
    const line = read?.plan == null ? null : { braid, slug: read.slug, place: read.plan.queue.findIndex((e) => e.braid === braid) + 1, moved: false };
    // Never started as `sendGo` reads it (`live`, then `idleOf`): the whole record and the PRs over the stored words, strands too.
    const good = seenOf(root)?.good;
    const itsBraid = (good?.braids ?? []).filter((b) => b.number === braid).map((b) => withStatuses(b, life, good?.github?.prs ?? new Map()));
    const unstarted = t.kind === "coordinator" && waiting === null && idleOf(itsBraid).get(braid) === "unstarted";
    await send(root, t.thread, unstarted ? goUnstartedText(braid, "user") : line !== null && t.kind === "coordinator" && waiting === null ? goLineText(braid, line, "user") : goText(t, braid, "user", waiting));
  };
  /** A hold text to one thread through the seam, then the rule above; whether the hold text went through. */
  const holdSend = async (root: string, braid: string, t: PauseTarget, text: string): Promise<boolean> => {
    const ok = await send(root, t.thread, text);
    await goAfter(root, braid, t);
    return ok;
  };
  /** The PM's hold text for these braids, then the rule above: one go text naming the braids whose hold went meanwhile. */
  const pmHoldSend = async (root: string, thread: string, braids: readonly string[], text: string): Promise<boolean> => {
    const ok = await send(root, thread, text);
    await reread(root);
    const pauses = known(root);
    if (pauses === null) {
      return ok;
    }
    const holds = await holdsNow(root, pauses, braids);
    const released = braids.filter((b) => !holds.has(b));
    if (released.length > 0) {
      const limited = released.flatMap((b) => {
        const l = pauses.find((q) => q.braid === b && reasonOf(q) === "limit");
        return l?.provider == null ? [] : [{ braid: b, provider: l.provider }];
      });
      const life = await lifeNow(root);
      const moved = (kind: "backlog" | "dropped") => (b: string): boolean => lastMove(life.get(b))?.kind === kind;
      const backlog = released.filter(moved("backlog"));
      const go = released.filter((b) => !moved("backlog")(b) && !moved("dropped")(b));
      if (backlog.length > 0) {
        await send(root, thread, pmBacklogText(backlog, null));
      }
      if (go.length > 0) {
        await send(root, thread, pmGoText(go, null, "user", limited.filter((l) => go.includes(l.braid))));
      }
    }
    return ok;
  };

  /**
   * 1c. Hold all (0086/F): signed in, each refresh looks at T3's live list for the threads of its holds and their delegated children,
   * which only that list shows, however old the stop and whatever the replies say. "All held" is read from this look.
   */
  const look = async (seen: readonly Seen[], at: Date, repos: ReadonlySet<string>, mcp: TickMcp): Promise<void> => {
    const open = holdRecords(seen, repos).filter((x) => (x.pause.all !== undefined || x.pause.heldAll !== undefined) && x.pause.replies !== undefined);
    if (open.length === 0) {
      return;
    }
    const live = await mcp.live();
    if (live === null) {
      return;
    }
    for (const h of open) {
      const now = stillWorking(live, (h.pause.targets ?? []).filter((x) => x.kind !== "pm"), []);
      const was = h.pause.live;
      // An empty look unchanged needs no write; one with threads is dated again, so an unrenewed one reads as unknown.
      if (was === undefined || now.length > 0 || was.still.length > 0) {
        patch([h], (p) => ({ ...p, live: { at: at.toISOString(), still: now } }));
      }
    }
  };

  /**
   * 2b. Holds (0080/E, 0086/E): a hold the board hasn't acted on (no replies yet) in a repository it acts for gets its targets: the
   * braid's working threads on every provider and its coordinator even when idle, and its PM, told but not counted. The thread that
   * recorded the hold is left alone. Signed in, the working threads are stopped first; signed out, they get the texts only. Each gets
   * its hold text through the seam and the `Held:` replies are counted as a pause's; each PM gets one text for its braids. While T3
   * isn't read (down, the read failed, or one of the braid's threads wasn't asked about yet, or is left out for a remembered "no such thread": `sureOf`) a hold is left unacted: its targets aren't known, and it is acted on at a later refresh; one acted on already waits the same way with its retries and late threads.
   * Before each send the record is read again, so after a Go no hold text goes out. A send that fails is kept in `failed` (the card
   * says who wasn't told) and tried again at each refresh while the hold lasts; a counted thread reached late reopens the count. A
   * thread that starts on a held braid after its texts went (0086/F) joins its targets at the next refresh and gets the text the same way.
   */
  const hold = async (seen: readonly Seen[], at: Date, repos: ReadonlySet<string>, mcp: TickMcp): Promise<void> => {
    const t3ok = (x: Held): boolean => x.at.good.t3.status.state === "ok";
    const open = (x: Held): boolean => {
      const b = x.at.good.braids.find((y) => y.number === x.pause.braid);
      return b !== undefined && !isDone(x.at, b) && t3ok(x) && sureOf(x.at.good.t3, x.at.project.root, x.pause.braid);
    };
    const records = holdRecords(seen, repos).filter(open);
    const todo = records.filter((x) => x.pause.replies === undefined);
    // Signed in but the live threads not known (the list failed): tried at a later refresh, so the stop comes before the text.
    if (todo.length > 0 && mcp.signedIn() && (await mcp.live()) === null) {
      return;
    }
    const pmTexts = new Map<string, { at: Seen; thread: string; programme: string | null; words: HoldWords; held: Held[] }>();
    // The records whose texts go out now: marked `sending` until all of this refresh's hold sends returned (0086/F).
    const inFlight: Held[] = [];
    for (const h of todo) {
      const p = h.pause;
      const root = h.at.project.root;
      const targets = holdTargets(p.braid, h.at.good.t3, h.at.project.folder()).filter((t) => t.thread !== p.thread);
      const pms = pmsOfHold(h.at, p).filter((t) => t.thread !== p.thread);
      const replies: Replies = { sent: at.toISOString(), outcome: targets.length === 0 ? "paused" : "pausing", answered: 0, total: targets.length, got: [], failed: [], noAnswer: [], reason: null, ...(targets.length + pms.length === 0 ? {} : { sending: true }) };
      const mine = patch([h], (q) => (q.replies !== undefined ? q : { ...q, targets: [...targets, ...pms], replies })).find((q) => q.replies?.sent === replies.sent);
      if (mine === undefined) {
        continue;
      }
      const held: Held = { at: h.at, pause: mine };
      inFlight.push(held);
      const words: HoldWords = { who: holderOf(p), words: p.words ?? "", waitsFor: p.waitsFor };
      for (const pm of pms) {
        const key = `${root}\n${pm.thread}\n${p.programme ?? ""}`;
        const e = pmTexts.get(key) ?? { at: h.at, thread: pm.thread, programme: p.programme ?? null, words, held: [] };
        e.held.push(held);
        pmTexts.set(key, e);
      }
      if (targets.length === 0) {
        continue;
      }
      try {
        if (!(await stillHeld(root, p.braid, replies.sent))) {
          continue; // Go came already: nothing to stop or send
        }
        const stopped = new Set(await stopAll([held], at, `braid board: hold of braid ${p.braid}`, mcp));
        const failed: string[] = [];
        for (const [i, x] of targets.entries()) {
          if (!(await stillHeld(root, p.braid, replies.sent))) {
            // Go came: no hold text after it. A thread stopped for this hold may have been stopped after its go text: it gets one again.
            for (const y of targets.slice(i).filter((t) => stopped.has(t.thread))) {
              await goAfter(root, p.braid, y);
            }
            break;
          }
          if (!(await holdSend(root, p.braid, x, holdText(x, p.braid, words, stopped.has(x.thread))))) {
            failed.push(x.thread);
          }
        }
        if (failed.length > 0) {
          patch([held], (q) => (q.replies?.sent !== replies.sent ? q : { ...q, replies: { ...q.replies, failed: [...new Set([...q.replies.failed, ...failed])] } }));
        }
        if (failed.length === targets.length && await stillHeld(root, p.braid, replies.sent)) {
          settleHolds([fresh(held)], new Map(), "every send failed");
        }
      } catch (error) {
        // Some targets may be neither sent nor in `failed`: `sending` stays, so the next refresh sends to every unanswered one.
        inFlight.splice(inFlight.indexOf(held), 1);
        warn(`the hold of ${p.braid} failed after its record was written (${error instanceof Error ? error.message : String(error)}); the next refresh sends again`, `hold ${p.braid} ${at.toISOString()}`);
      }
    }
    // Each PM: one text for its braids still held (a programme's hold names the programme). A failed send shows on each card.
    for (const e of pmTexts.values()) {
      const root = e.at.project.root;
      const on = await Promise.all(e.held.map((h) => stillHeld(root, h.pause.braid, h.pause.replies?.sent ?? null)));
      const held = e.held.filter((_, i) => on[i]);
      if (held.length === 0) {
        continue;
      }
      if (!(await pmHoldSend(root, e.thread, held.map((h) => h.pause.braid).sort(), pmHoldText(held.map((h) => h.pause.braid).sort(), e.programme, e.words)))) {
        patch(held, (q) => (q.replies === undefined ? q : { ...q, replies: { ...q.replies, failed: [...new Set([...q.replies.failed, e.thread])] } }));
      }
    }
    // A thread that started on a held braid since its texts went (0086/F: a worker, any recorded thread, the coordinator) joins the
    // targets, counted, as one not reached yet: the retry below sends it its text. Once a target, it is never added again.
    const current = records.map((h): Held => {
      const p = h.pause;
      const r = p.replies;
      if (r === undefined) {
        return h;
      }
      const told = new Set((p.targets ?? []).map((t) => t.thread));
      // Where a second holder joined (0086/F), its PM is told the same way: the programme's, or the one whose plan lists the braid.
      const late = [...holdTargets(p.braid, h.at.good.t3, h.at.project.folder()), ...(p.heldAll === undefined ? [] : pmsOfHold(h.at, p))].filter((t) => t.thread !== p.thread && !told.has(t.thread));
      if (late.length === 0) {
        return h;
      }
      const counted = late.filter((t) => t.kind !== "pm").length;
      const [mine] = patch([h], (q) => (q.replies?.sent !== r.sent ? q : { ...q, targets: [...(q.targets ?? []), ...late], replies: { ...q.replies, total: q.replies.total + counted, failed: [...q.replies.failed, ...late.map((t) => t.thread)] } }));
      return mine === undefined ? h : { at: h.at, pause: mine };
    });
    // The sends that failed at an earlier refresh: tried again while the hold lasts (T3 down at the hold's refresh, an unknown thread).
    // A thread leaves `failed` as its retry goes and comes back only if the send fails, so a Go pressed meanwhile counts it as told
    // and sends it its go text. An archived one is dropped. The PM's retries are one text per PM thread, naming its braids, as the
    // first send. A send reported failed that did arrive is repeated at each refresh (accepted: a hold text twice is harmless).
    const acted = new Set(todo.map((h) => `${h.at.project.root}\n${h.pause.braid}`));
    const failedOf = (h: Held, sent: string, change: (failed: readonly string[]) => readonly string[]): void => {
      patch([h], (q) => (q.replies?.sent !== sent ? q : { ...q, replies: { ...q.replies, failed: [...new Set(change(q.replies.failed))] } }));
    };
    const pmRetries = new Map<string, { at: Seen; thread: string; programme: string | null; words: HoldWords; held: { h: Held; sent: string }[] }>();
    const reopen: { h: Held; sent: string }[] = [];
    // A `sending` left from an earlier refresh has no send running (the board stopped or a step threw mid-send, 0086/F): every target
    // that hasn't answered is sent again, as the failed ones are, and the mark goes.
    for (const h of current.filter((x) => ((x.pause.replies?.failed.length ?? 0) > 0 || x.pause.replies?.sending === true) && !acted.has(`${x.at.project.root}\n${x.pause.braid}`))) {
      const p = h.pause;
      const r = p.replies as Replies;
      const root = h.at.project.root;
      const words: HoldWords = { who: holderOf(p), words: p.words ?? "", waitsFor: p.waitsFor };
      const unfinished = r.sending === true ? (p.targets ?? []).map((t) => t.thread).filter((t) => !r.got.includes(t)) : [];
      const due = new Set([...r.failed, ...unfinished]);
      if (r.sending === true) {
        inFlight.push(h);
      }
      const gone = [...due].filter((x) => h.at.good.t3.states?.get(x) === "archived");
      if (gone.length > 0) {
        failedOf(h, r.sent, (f) => f.filter((x) => !gone.includes(x)));
      }
      const reached: string[] = [];
      for (const x of (p.targets ?? []).filter((y) => due.has(y.thread) && !gone.includes(y.thread))) {
        if (x.kind === "pm") {
          const key = `${root}\n${x.thread}\n${p.programme ?? ""}`;
          const e = pmRetries.get(key) ?? { at: h.at, thread: x.thread, programme: p.programme ?? null, words, held: [] };
          e.held.push({ h, sent: r.sent });
          pmRetries.set(key, e);
          continue;
        }
        if (!(await stillHeld(root, p.braid, r.sent))) {
          break;
        }
        inFlight.push(h);
        patch([h], (q) => (q.replies?.sent !== r.sent ? q : { ...q, replies: { ...q.replies, sending: true } }));
        failedOf(h, r.sent, (f) => f.filter((y) => y !== x.thread));
        if (await holdSend(root, p.braid, x, holdText(x, p.braid, words))) {
          reached.push(x.thread);
        } else {
          failedOf(h, r.sent, (f) => [...f, x.thread]);
        }
      }
      if (reached.length > 0) {
        reopen.push({ h, sent: r.sent });
      }
    }
    for (const e of pmRetries.values()) {
      const root = e.at.project.root;
      const on = await Promise.all(e.held.map((x) => stillHeld(root, x.h.pause.braid, x.sent)));
      const held = e.held.filter((_, i) => on[i]);
      if (held.length === 0) {
        continue;
      }
      for (const x of held) {
        inFlight.push(x.h);
        patch([x.h], (q) => (q.replies?.sent !== x.sent ? q : { ...q, replies: { ...q.replies, sending: true } }));
        failedOf(x.h, x.sent, (f) => f.filter((y) => y !== e.thread));
      }
      if (!(await pmHoldSend(root, e.thread, held.map((x) => x.h.pause.braid).sort(), pmHoldText(held.map((x) => x.h.pause.braid).sort(), e.programme, e.words)))) {
        for (const x of held) {
          failedOf(x.h, x.sent, (f) => [...f, e.thread]);
        }
      }
    }
    // A counted thread reached now is counted from now: the count opens again for 10 minutes (after the PM's retries, which match on it).
    for (const { h, sent } of reopen) {
      patch([h], (q) => (q.replies?.sent !== sent ? q : { ...q, replies: { ...q.replies, sent: at.toISOString(), outcome: "pausing" as const, reason: null } }));
    }
    for (const h of inFlight) {
      patch([h], (q) => {
        if (q.replies?.sending === undefined) {
          return q;
        }
        const { sending: _sent, ...replies } = q.replies;
        return { ...q, replies };
      });
    }
  };
  /**
   * 1b. After a stop (0080/E): for 10 minutes, while replies are counted or a thread still runs, the braid's threads still working,
   * from the tick's one live list (targets that haven't answered, and their live children). One push if any still work at 2 minutes.
   */
  const still = async (seen: readonly Seen[], at: Date, acts: (provider: string | null) => boolean, repos: ReadonlySet<string>, mcp: TickMcp): Promise<void> => {
    const open = [...boardRecords(seen).filter((x) => acts(x.pause.provider ?? null)), ...holdRecords(seen, repos)].filter((x) => {
      const s = x.pause.stop;
      return s !== undefined && at.getTime() - Date.parse(s.at) < COUNT_MS && (x.pause.replies?.outcome === "pausing" || s.still.length > 0);
    });
    if (open.length === 0) {
      return;
    }
    const live = await mcp.live();
    if (live === null) {
      return;
    }
    for (const h of open) {
      const s = h.pause.stop as Stop;
      const targets = (h.pause.targets ?? []).filter((x) => x.kind !== "pm");
      const now = stillWorking(live, targets, h.pause.replies?.got ?? []);
      const due = !s.pushed && now.length > 0 && at.getTime() - Date.parse(s.at) >= STILL_PUSH_MS;
      if (due) {
        try {
          opts.push?.(h.at.project.root, stillPush(h.pause.braid, isHold(h.pause), now, targets, s.at));
        } catch {
          // a push never stops the pause
        }
      }
      if (due || JSON.stringify(now) !== JSON.stringify(s.still)) {
        patch([h], (p) => (p.stop === undefined ? p : { ...p, stop: { ...p.stop, still: now, pushed: p.stop.pushed || due } }));
      }
    }
  };

  /**
   * 4. Blind providers (0074/E): one push per provider and blind spell (a spell is a cache's last update: a later spell is another one),
   * for a provider this board acts for whose chip reads `blind`. A reading that recovers ends the spell with no push. One push per
   * provider even when several projects show it; the pusher keeps the key, so a restart sends nothing twice.
   */
  const blind = (seen: readonly Seen[], at: Date, acts: (provider: string | null) => boolean): void => {
    const sent = new Set<string>();
    for (const s of seen) {
      for (const p of s.good.board.limits?.providers ?? []) {
        if (p.state !== "blind" || p.blindSince === null || !acts(p.instanceId) || sent.has(p.instanceId)) {
          continue;
        }
        sent.add(p.instanceId);
        const agents = p.agents.filter((a) => a.state === "running").map((a) => `${a.id} ${a.role}`);
        const out = blindPush(p.instanceId, p.blindSince, blindReason(p, at), agents, at);
        try {
          opts.push?.(s.project.root, out);
        } catch {
          // a push never stops the pause
        }
      }
    }
  };

  /** Takes or renews this board's leases: the repositories it acts for, and a test of the provider accounts it acts for. */
  const leases = (seen: readonly Seen[]): { repos: Set<string>; acts: (provider: string | null) => boolean } => {
    const acting = opts.acting;
    if (acting === undefined) {
      return { repos: new Set(seen.map((s) => s.project.root)), acts: () => true };
    }
    const repos = new Set(
      seen
        .filter((s) => {
          const l = repoLease(s.project.root);
          return acting.hold(l.key, l.label);
        })
        .map((s) => s.project.root),
    );
    const records = seen.flatMap((s): Held[] => {
      try {
        return boardRecords([s]);
      } catch {
        // a project that can't be read: its providers are taken when it reads again
        return [];
      }
    });
    const ids = new Set([...seen.flatMap((s) => (s.good.board.limits?.providers ?? []).map((p) => p.instanceId)), ...records.flatMap((h) => (h.pause.provider == null ? [] : [h.pause.provider]))]);
    const mine = new Set([...ids].filter((id) => acting.hold(providerKey(id), id)));
    return { repos, acts: (provider) => provider !== null && mine.has(provider) };
  };

  const tick = async (): Promise<void> => {
    pending = false;
    const seen = [...latest.values()];
    const { repos, acts } = leases(seen);
    for (const root of repos) {
      try {
        opts.retry?.(root);
      } catch {
        // a push never stops the pause
      }
    }
    // The holds of each project, read once without blocking (0162/C): every read of this tick answers from it.
    await Promise.all(seen.map((s) => primeHolds(s.project.root).catch(() => undefined)));
    const at = now();
    // A project whose hold file is unreadable is left alone this tick (0086/F): nothing there is resumed, released, paused, woken,
    // reminded or nudged, as any braid of it may be held. The next refresh that reads the file goes on as usual. So is a project
    // whose pauses can't be loaded at all (its folder is missing, 0135/I): left in, it would fail the steps of every project.
    const readable = seen.filter((s) => {
      let note: string | null = null;
      try {
        ({ note } = loadPauses(s.project.root));
      } catch (error) {
        // Git says nothing for a folder that isn't there: don't leave the reason empty.
        const said = (error instanceof Error ? error.message : String(error)).replace(/:\s*$/, "");
        const why = existsSync(s.project.root) ? said || "unknown error" : "its folder is missing";
        warn(`the project ${s.project.name} can't be read; it is left alone until it reads (${why})`, `load ${s.project.root} ${why}`);
        return false;
      }
      if (note !== null) {
        warn(`the hold file of ${s.project.name} is unreadable; the project is left alone until it reads (${note})`, `unreadable ${s.project.root} ${note}`);
      }
      return note === null;
    });
    // One MCP view per tick (0080/E): at most one live list, and a 401 turns the rest of the tick to the CLI.
    const mcp = tickMcp(opts.mcp?.() ?? null, warn, opts.live);
    try {
      clearDone(readable, acts);
      await count(readable, at, acts, repos);
      await still(readable, at, acts, repos, mcp);
      await look(readable, at, repos, mcp);
      await resume(readable, at, acts);
      await hold(readable, at, repos, mcp);
      await pause(readable, at, acts, mcp);
      blind(seen, at, acts);
    } catch (error) {
      warn(`the limits pause failed this refresh (${error instanceof Error ? error.message : String(error)})`, "tick");
    }
    try {
      await opts.pace?.(readable.map((s) => ({ root: s.project.root, good: s.good })), now(), acts);
    } catch (error) {
      warn(`the pace failed this refresh (${error instanceof Error ? error.message : String(error)})`, "pace");
    }
    for (const s of opts.wake === undefined ? [] : readable.filter((x) => repos.has(x.project.root))) {
      try {
        // Read the clock again: the steps above may have taken a while.
        await opts.wake?.({ root: s.project.root, good: s.good }, now(), warn);
      } catch (error) {
        warn(`the wake of ${s.project.name} failed this refresh (${error instanceof Error ? error.message : String(error)})`, `wake ${s.project.name}`);
      }
    }
    // The notices the steps queued go out now, one message per thread (src/board/notices.ts).
    await opts.flush?.(now()).catch((error: unknown) => warn(`the notices failed this refresh (${error instanceof Error ? error.message : String(error)})`, "notices"));
  };
  return {
    observe(project, good) {
      latest.set(project.name, { project, good });
      if (!pending) {
        pending = true;
        running = running.then(tick);
      }
    },
    poke() {
      if (!pending && latest.size > 0) {
        pending = true;
        running = running.then(tick);
      }
    },
    async idle() {
      let last: Promise<void> | undefined;
      while (last !== running) {
        last = running;
        await running;
      }
    },
  };
}
