// The board tidies braid's own T3 threads (0184, docs/board.md "Tidy threads"). Signed in to T3, at each full read (every
// `FULL_EVERY_MS`, or sooner when a braid's state changed) the acting board lists every unsettled thread once
// (`t3_thread_list {allProjects, includeSubagents, settled: false}`, shared by the projects of one refresh) and, per project:
// - settles every thread of a braid whose card is Done or Dropped: coordinator, workers, reviewers, researchers, sprinters, checkers;
// - snoozes, with no end date, the coordinator of a braid that is Not started (Planned), Queued or Held (not held for a usage limit).
// A thread is a braid's by its title (`<emoji> <repo> <n>[/<X>] <role>: …`, this repository's names), by a `.braid/reviews.json`
// record of `<n>` or a strand of it (titled threads only in this project's T3 project), or, for a PM checker (`🧭 <repo> pm check: …`), by its title naming `<n>`. Never touched: a
// pinned thread, one waiting for input or with a pending request, one whose braid has a request open to the user, a PM thread, a
// live thread (tried again at the next full read), any thread that isn't braid's. The board never un-snoozes or un-settles: a
// message to the thread does (measured at planning). The memory `.braid/t3-tidy.json` makes it act on a thread once per braid
// state, so a thread the user un-settled or un-snoozed by hand is left until its braid's state changes.
//
// At the same full read it archives, a batch at a time, the settled subagents of this project whose parent thread is deleted
// (0088/E, src/board/orphans.ts): T3 hides them from its lists and never archives them. Once per thread (the same memory). Which
// they are is read in a worker thread and the step doesn't wait for it (src/board/orphans-read.ts).
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { loadReviews, type ReviewRecord } from "../braids/reviews.js";
import { ensureStateDir, mainCheckout, renameRetry } from "../braids/state.js";
import { parseThreadTitle, titleRepoName } from "../braids/title.js";
import { repoNameOf } from "../braids/worktrees.js";
import { McpError, type McpClient } from "../t3mcp/client.js";
import type { BoardData, BraidCard } from "./model.js";
import { readOrphans } from "./orphans-read.js";
import { FULL_EVERY_MS, LIVE_STATUSES, listUnsettled, projectIdAt } from "./t3-mcp.js";
import { working, type Json, type WorkingContext } from "./t3.js";
import type { Waker } from "./wake.js";
import { needsSomeone } from "./question-list.js";

/** A braid's state as the tidy step reads it from its card; null: a state it leaves alone (Working, Needs you, Backlog). */
export type TidyState = "Done" | "Dropped" | "Planned" | "Queued" | "Held";
export type TidyAction = "settle" | "snooze";

/** What the decision knows of one braid. */
export interface BraidFacts {
  readonly state: TidyState | null;
  /** A request of the braid or one of its strands is open to the user. */
  readonly asks: boolean;
}

export interface TidyInput {
  /** The repository names braid titles carry for this project. */
  readonly repos: ReadonlySet<string>;
  /** Per braid number. */
  readonly braids: ReadonlyMap<string, BraidFacts>;
  /** `.braid/reviews.json`. */
  readonly records: readonly ReviewRecord[];
  /** Every programme's PM thread id. */
  readonly pms: ReadonlySet<string>;
  /**
   * T3's project id of this repository: a titled thread (or checker) of another project is not this project's, even when the other
   * project has the same repository name. Absent: not checked (tests of the other rules).
   */
  readonly projectId?: string;
  /** What says whether a pending background task still works (`working`): the listed threads and the PRs' checks. Absent: every task counts. */
  readonly work?: WorkingContext;
}

export interface TidyStep {
  readonly thread: string;
  readonly braid: string;
  readonly state: TidyState;
  readonly action: TidyAction;
}

/** One braid thread the list named, whatever the decision: the step drops the memory of a thread whose braid left the state it acted on. */
export interface TidySeen {
  readonly thread: string;
  readonly braid: string;
  readonly state: TidyState | null;
}

const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const LIVE: ReadonlySet<string> = new Set(LIVE_STATUSES);
const CHECK = /^(?:[^\x00-\x7F]+\s+)?(\S+) pm check: (.*)$/;

/** The card's state for the tidy rules: Done or Dropped; Not started only when Planned; Queued; Held unless for a usage limit. */
export function tidyState(card: Pick<BraidCard, "lane" | "dropped" | "section" | "heldByLimit" | "heldWith" | "need">): TidyState | null {
  if (card.lane === "Done") {
    return card.dropped === null ? "Done" : "Dropped";
  }
  if (card.lane === "Held") {
    // A pause that failed or is overdue still has threads to act on (0205/D: it sat in Needs You).
    return card.heldByLimit === null && card.need?.kind !== "limit" && card.need?.kind !== "stalled" ? "Held" : null;
  }
  if (card.heldWith !== undefined) {
    return "Held"; // held by its programme's hold or Hold all, in whatever lane it keeps
  }
  // A braid that needs someone keeps its threads, in whatever lane it is (0205/D).
  if (needsSomeone(card)) {
    return null;
  }
  if (card.lane === "Queued") {
    return "Queued";
  }
  return card.lane === "To Do" && card.section === "Planned" ? "Planned" : null;
}

/** The facts of each braid of the board. */
export function braidFacts(board: Pick<BoardData, "braids">): Map<string, BraidFacts> {
  return new Map(board.braids.map((c) => [c.id, { state: tidyState(c), asks: c.asks.length > 0 || c.strands.some((s) => s.asks.length > 0) }]));
}

/** The braids a thread belongs to and whether it is the braid's own coordinator; empty when it is no braid's. */
function ownersOf(row: Json, input: TidyInput): { readonly braids: readonly string[]; readonly coordinator: boolean } {
  const thread = str(row["threadId"]);
  const title = str(row["title"]) ?? "";
  const parsed = parseThreadTitle(title);
  const here = input.projectId === undefined || row["projectId"] === input.projectId;
  if (parsed !== null && input.repos.has(parsed.repo) && here) {
    const braid = parsed.id.slice(0, 4);
    return { braids: [braid], coordinator: parsed.role === "coordinator" && parsed.id === braid };
  }
  const recorded = input.records.find((r) => r.thread === thread && /^\d{4}(?:\/[A-Z]{1,2})?$/.test(r.id));
  if (recorded !== undefined) {
    return { braids: [recorded.id.slice(0, 4)], coordinator: false };
  }
  const check = CHECK.exec(title);
  if (check !== null && input.repos.has(check[1] ?? "") && here) {
    return { braids: [...new Set((check[2] ?? "").match(/\b\d{4}\b/g) ?? [])].filter((n) => input.braids.has(n)), coordinator: false };
  }
  return { braids: [], coordinator: false };
}

/** Whether a thread is never touched, whatever its braid's state. */
function untouchable(row: Json, input: TidyInput): boolean {
  const pending = row["pendingRequestCount"];
  return (
    row["pinned"] === true ||
    row["waitingForInput"] === true ||
    (typeof pending === "number" && pending > 0) ||
    input.pms.has(str(row["threadId"]) ?? "") ||
    LIVE.has(str(row["status"]) ?? "") ||
    // Work still under way though the status reads idle or completed: a live background task or a wait on another thread.
    working(row, input.work) ||
    row["archived"] === true
  );
}

/**
 * The decision: per T3 row, `settle`, `snooze` or nothing. Pure. A checker naming several braids is settled only once every one of
 * them is Done or Dropped. `seen` lists every braid thread named, for the memory.
 */
export function tidyPlan(rows: readonly Json[], input: TidyInput): { readonly steps: TidyStep[]; readonly seen: TidySeen[] } {
  const steps: TidyStep[] = [];
  const seen: TidySeen[] = [];
  for (const row of rows) {
    const thread = str(row["threadId"]);
    if (thread === null) {
      continue;
    }
    const owners = ownersOf(row, input);
    const facts = owners.braids.map((n) => input.braids.get(n));
    if (owners.braids.length === 0 || facts.some((f) => f === undefined)) {
      continue; // no braid's, or a braid this board doesn't show
    }
    const known = facts as BraidFacts[];
    const braid = owners.braids.join(",");
    const done = known.every((f) => f.state === "Done" || f.state === "Dropped");
    const state = known.length === 1 ? (known[0] as BraidFacts).state : done ? "Done" : null;
    seen.push({ thread, braid, state });
    if (state === null || untouchable(row, input) || known.some((f) => f.asks)) {
      continue;
    }
    if (state === "Done" || state === "Dropped") {
      if (row["settled"] !== true) {
        steps.push({ thread, braid, state, action: "settle" });
      }
    } else if (owners.coordinator && row["snoozed"] !== true && row["settled"] !== true) {
      steps.push({ thread, braid, state, action: "snooze" });
    }
  }
  return { steps, seen };
}

// The memory: what the board did to each thread, and for which braid state.

/** Settle and snooze entries are keyed by the thread id and name the braid state; an archive entry is keyed `archive:<id>`. */
export interface TidyMemoryEntry {
  readonly action: TidyAction | "archive";
  readonly state?: TidyState;
  readonly at: string;
}
export type TidyMemory = Readonly<Record<string, TidyMemoryEntry>>;

/** An entry is forgotten after this long: a thread that old is long settled or gone. */
const MEMORY_DAYS = 90;
const ARCHIVE_KEY = "archive:";
/** The archive entries, which the settle step keeps as the file has them: they are written while it waits for T3. */
const archivesOf = (memory: TidyMemory): TidyMemory => Object.fromEntries(Object.entries(memory).filter(([, e]) => e.action === "archive"));
const ACTIONS: readonly string[] = ["settle", "snooze"];
const STATES: readonly string[] = ["Done", "Dropped", "Planned", "Queued", "Held"];

export const tidyFile = (root: string): string => join(mainCheckout(root), ".braid", "t3-tidy.json");

/** The memory; empty when the file is missing or can't be read, and a broken entry is left out. */
export function readTidy(root: string): TidyMemory {
  try {
    const parsed: unknown = JSON.parse(readFileSync(tidyFile(root), "utf8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, TidyMemoryEntry> = {};
    for (const [thread, e] of Object.entries(parsed as Record<string, unknown>)) {
      const r = e as Partial<TidyMemoryEntry> | null;
      if (r === null || typeof r !== "object" || typeof r.at !== "string") {
        continue;
      }
      if (r.action === "archive" && thread.startsWith(ARCHIVE_KEY)) {
        out[thread] = { action: "archive", at: r.at };
      } else if (ACTIONS.includes(r.action as string) && STATES.includes(r.state as string)) {
        out[thread] = { action: r.action as TidyAction, state: r.state as TidyState, at: r.at };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function writeTidy(root: string, memory: TidyMemory): void {
  const file = tidyFile(root);
  ensureStateDir(dirname(file));
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(memory, null, 2)}\n`);
  renameRetry(tmp, file);
}

/** The steps the memory hasn't done yet: one per thread and braid state. */
export function notDone(steps: readonly TidyStep[], memory: TidyMemory): TidyStep[] {
  return steps.filter((s) => memory[s.thread]?.state !== s.state);
}

/**
 * The memory after a read: entries of threads whose braid is now in another state are dropped, and those past 90 days. An archive
 * entry stays: a thread is archived once, so one unarchived by hand is left.
 */
export function pruned(memory: TidyMemory, seen: readonly TidySeen[], now: Date): Record<string, TidyMemoryEntry> {
  const states = new Map(seen.map((s) => [s.thread, s.state]));
  const out: Record<string, TidyMemoryEntry> = {};
  for (const [thread, e] of Object.entries(memory)) {
    const was = states.get(thread);
    const old = now.getTime() - Date.parse(e.at) > MEMORY_DAYS * 86_400_000;
    if (e.action === "archive" || (!old && (was === undefined || was === e.state))) {
      out[thread] = e;
    }
  }
  return out;
}

// The step.

export interface TidyOptions {
  /** `BoardSignIn.client()`: null while signed out. */
  readonly mcp: () => McpClient | null;
  /** What the step did, one line per project when it acted; stderr unless given. */
  readonly log?: (line: string) => void;
  /** The repository names braid titles carry for a project; its title name and folder name unless given (tests). */
  readonly repos?: (root: string) => ReadonlySet<string>;
  /** T3's database; `t3StorePath()` unless given (tests). */
  readonly store?: () => string;
  /** The read's worker script and time limit (tests). */
  readonly worker?: URL;
  readonly limitMs?: number;
  /** Told of each read and archive left running behind the step, so a test can wait for it. */
  readonly background?: (work: Promise<void>) => void;
}

/** The most subagents of deleted threads one full read archives, per project: each is one call to T3. */
export const ARCHIVE_BATCH = 20;

/** The projects of one refresh ask for the list within this: one call serves them. */
const LIST_SHARE_MS = 60_000;

/** The board step: at each full read of a running board, settles and snoozes braid's threads as above. */
export function tidier(opts: TidyOptions): Waker {
  const log = opts.log ?? ((line: string) => void process.stderr.write(`braid board: ${line}\n`));
  const reposOf = opts.repos ?? ((root: string) => new Set([titleRepoName(root), repoNameOf(root) ?? basename(root)]));
  const last = new Map<string, { at: number; states: string }>();
  /** T3's project id per served root, once found. */
  const projects = new Map<string, string>();
  let shared: { at: number; list: Promise<Json[]> } | null = null;
  /** Threads T3 refused to archive: asked again only after the others, so they can't fill every batch. */
  const refused = new Set<string>();
  /** The projects whose read or archive calls are under way: none starts a second one. */
  const archiving = new Set<string>();
  /** Settles when the last worker has gone: one reads at a time, over every project. */
  let reader: Promise<void> = Promise.resolve();

  const archive = async (root: string, projectId: string, at: Date, warn: (line: string, once?: string) => void): Promise<void> => {
    const read = reader.then(() => readOrphans(projectId, { store: opts.store?.() ?? null, worker: opts.worker, limitMs: opts.limitMs }));
    reader = read.then((r) => r.ended);
    const orphans = await (await read).result;
    if ("unavailable" in orphans) {
      warn(`nothing to do for subagents of deleted threads, because ${orphans.unavailable}`, "tidy store");
      return;
    }
    const client = opts.mcp();
    if (client === null) {
      return;
    }
    const known = readTidy(root);
    const due = orphans.value.filter((thread) => known[`${ARCHIVE_KEY}${thread}`] === undefined);
    const batch = [...due.filter((t) => !refused.has(t)), ...due.filter((t) => refused.has(t))].slice(0, ARCHIVE_BATCH);
    const done: Record<string, TidyMemoryEntry> = {};
    for (const thread of batch) {
      try {
        await client.callTool("t3_thread_organize", { threadId: thread, action: "archive" });
      } catch (error) {
        const why = error instanceof Error ? error.message : String(error);
        warn(`T3 refused to archive a subagent of a deleted thread (${thread}: ${why}); trying again at the next full read`, "tidy archive");
        if (error instanceof McpError && error.kind !== "error") {
          break; // signed out or T3 doesn't answer: the rest would fail the same way
        }
        refused.add(thread);
        continue;
      }
      refused.delete(thread);
      done[`${ARCHIVE_KEY}${thread}`] = { action: "archive", at: at.toISOString() };
    }
    const archived = Object.keys(done).length;
    if (archived === 0) {
      return;
    }
    try {
      writeTidy(root, { ...readTidy(root), ...done });
    } catch (error) {
      warn(`the tidy memory (.braid/t3-tidy.json) can't be written (${error instanceof Error ? error.message : String(error)})`, "tidy memory");
    }
    log(`${basename(mainCheckout(root))}: tidied: archived ${archived}`);
  };

  return async ({ root, good }, at, warn) => {
    const client = opts.mcp();
    if (client === null) {
      warn("signed out of T3: the board doesn't tidy braid's threads (settle, snooze, archive) until it is signed in", "tidy signed out");
      return;
    }
    const braids = braidFacts(good.board);
    const states = JSON.stringify([...braids].map(([n, f]) => [n, f.state]));
    const had = last.get(root);
    if (had !== undefined && had.states === states && at.getTime() - had.at < FULL_EVERY_MS) {
      return;
    }
    if (shared === null || at.getTime() - shared.at > LIST_SHARE_MS) {
      const entry = { at: at.getTime(), list: listUnsettled(client) };
      shared = entry;
      entry.list.catch(() => {
        if (shared === entry) {
          shared = null;
        }
      });
    }
    let rows: Json[];
    try {
      rows = await shared.list;
    } catch (error) {
      warn(`T3's thread list can't be read for tidying (${error instanceof Error ? error.message : String(error)}); trying again at the next full read`, "tidy list");
      return;
    }
    let projectId = projects.get(root);
    if (projectId === undefined) {
      try {
        projectId = (await projectIdAt(client, root)) ?? undefined;
      } catch (error) {
        warn(`T3's projects can't be read for tidying (${error instanceof Error ? error.message : String(error)}); trying again at the next full read`, "tidy projects");
        return;
      }
      if (projectId === undefined) {
        warn(`T3 has no project at ${mainCheckout(root)}: the board doesn't tidy its threads`, `tidy project ${root}`);
        return;
      }
      projects.set(root, projectId);
    }
    last.set(root, { at: at.getTime(), states });
    const pms = new Set(good.board.programmes.flatMap((p) => (p.thread === null ? [] : [p.thread])));
    // A PR watch counts only while its PR's checks are pending; a merged or closed PR's watch is over, a PR the board didn't read counts.
    const prs = good.github.status.state === "ok" ? new Map([...good.github.prs.values(), ...(good.github.planning?.values() ?? [])].map((p) => [p.number, p.state === "open" && p.checks === "pending"] as const)) : undefined;
    const threads = new Map(rows.flatMap((r) => (str(r["threadId"]) === null ? [] : [[str(r["threadId"]) as string, r] as const])));
    const { steps, seen } = tidyPlan(rows, { repos: reposOf(root), braids, records: loadReviews(root), pms, projectId, work: { threads, ...(prs === undefined ? {} : { prs }) } });
    const before = readTidy(root);
    const memory = pruned(before, seen, at);
    const count = { settle: 0, snooze: 0 };
    for (const step of notDone(steps, memory)) {
      try {
        await client.callTool("t3_thread_organize", { threadId: step.thread, action: step.action });
      } catch (error) {
        const why = error instanceof McpError || error instanceof Error ? error.message : String(error);
        warn(`T3 refused to ${step.action} a thread of braid ${step.braid} (${why}); trying again at the next full read`, `tidy ${step.action}`);
        continue;
      }
      memory[step.thread] = { action: step.action, state: step.state, at: at.toISOString() };
      count[step.action]++;
    }
    if (JSON.stringify(memory) !== JSON.stringify(before)) {
      try {
        writeTidy(root, { ...memory, ...archivesOf(readTidy(root)) });
      } catch (error) {
        warn(`the tidy memory (.braid/t3-tidy.json) can't be written (${error instanceof Error ? error.message : String(error)})`, "tidy memory");
      }
    }
    if (count.settle + count.snooze > 0) {
      log(`${basename(mainCheckout(root))}: tidied: settled ${count.settle}, snoozed ${count.snooze}`);
    }
    if (!archiving.has(root)) {
      archiving.add(root);
      const work = archive(root, projectId, at, warn)
        .catch((error: unknown) => warn(`archiving the subagents of deleted threads failed (${error instanceof Error ? error.message : String(error)})`, "tidy archive"))
        .finally(() => archiving.delete(root));
      opts.background?.(work.then(() => {}));
    }
  };
}
