// The board's view of the providers' usage limits (0064, docs/board.md "Provider limits"): per provider the reading of
// `braid limits` (src/braids/limits.ts, read from T3's caches), its chip state and the agents on it. Pure apart from `readLimitsView`,
// which reads BRAID.md and the cache files; the page uses the types. This view acts on nothing; the board pauses and resumes agents
// on these readings in src/board/steerer.ts.
import { join } from "node:path";
import { limitsHere } from "../braids/machine-limits.js";
import { DEFAULT_LIMITS, LimitsError, NOT_MEASURED, readLimits, readModelLines, readProvider, t3Home, type Limits, type ModelLine, type ProviderReading, type WindowReading } from "../braids/limits.js";
import { reasonOf, type Pause, type Replies } from "../braids/pauses.js";
import { isNear } from "./limits-view.js";
import type { T3 } from "./t3.js";
import type { ActingLine } from "./acting.js";
import type { PaceBoard } from "./pace-view.js";
import { paceBoard, paceHome } from "../pace/view.js";

/** ok: all above their thresholds; near: within `NEAR_POINTS` of one; over: at or below one; paused: a limit pause record names the provider; unknown: no usable reading; blind (0074/E): a provider in use whose reading has been unusable for over 30 minutes; unmeasured: T3 can't read this provider (cursor). */
export type ChipState = "ok" | "near" | "over" | "paused" | "unknown" | "blind" | "unmeasured";

/** An agent on a provider, as the limits panel lists it. */
export interface LimitAgent {
  /** The item (`0025/B`) or braid (`0025`) it works on. */
  readonly id: string;
  readonly role: "coordinator" | "worker" | "reviewer" | "researcher";
  /** `running` on it now, or `paused` by a pause record (the braid's agents stop with the record). */
  readonly state: "running" | "paused";
  /** The served project's name, set when several projects are combined; null for one. */
  readonly project: string | null;
}

export interface ProviderView {
  readonly instanceId: string;
  readonly state: ChipState;
  /** The `BRAID.md` models roles that use it (`coordinator`, `worker.story`); none for a provider only a running thread uses. */
  readonly roles: readonly string[];
  readonly models: readonly string[];
  /** Why the reading is unknown; null otherwise. */
  readonly reason: string | null;
  /** When T3 last checked this provider (ISO); null when never or unreadable. */
  readonly checkedAt: string | null;
  /** For `blind`: when the cache was last updated (ISO); null otherwise. */
  readonly blindSince: string | null;
  readonly windows: readonly WindowReading[];
  /** The session and weekly window the chip's meters show: the one of each kind with the least left. */
  readonly session: WindowReading | null;
  readonly weekly: WindowReading | null;
  /** While paused (or over): when the work resumes, as `braid limits` computes it; null otherwise. */
  readonly resumeAt: string | null;
  /** The window the pause waits for (`five_hour`): from the record that gives `resumeAt`, else from the reading; null when none. */
  readonly pauseWindow: string | null;
  readonly agents: readonly LimitAgent[];
  /** The latest board pause on this provider: its sends and replies (0074/C); null when none. */
  readonly replies: Replies | null;
}

export interface LimitsView {
  /** The thresholds in force (BRAID.md `limits`). */
  readonly limits: Limits;
  /** When this was read (ISO). */
  readonly readAt: string;
  readonly providers: readonly ProviderView[];
  /** Why BRAID.md's `models` or `limits` could not be read (the providers are then only those running threads use); null when it read. */
  readonly note: string | null;
  /** Which board acts for the repository and for each provider account (0074/B); absent when this board pauses nothing. */
  readonly acting?: readonly ActingLine[];
  /** The pace (0135): the speed, the forecast and the places per provider; the same numbers as `braid pace`. */
  readonly pace?: PaceBoard | null;
}

const emptiest = (windows: readonly WindowReading[], kind: WindowReading["kind"]): WindowReading | null =>
  windows.filter((w) => w.kind === kind).reduce<WindowReading | null>((a, w) => (a === null || w.leftPercent < a.leftPercent ? w : a), null);

/** The pause (record or paused view) that resumes first: its resume time and its window are shown together (leftover qap7). */
function earliest<T extends { readonly resumeAt: string | null }>(pauses: readonly T[]): T | null {
  const time = (p: T): number => (p.resumeAt === null ? Number.POSITIVE_INFINITY : Date.parse(p.resumeAt));
  return pauses.reduce<T | null>((a, p) => (a === null || time(p) < time(a) ? p : a), null);
}

/** The chip state of a reading, given whether a limit pause record names the provider and whether the provider is in use (a role names it and a thread runs on it). */
export function stateOf(reading: ProviderReading, paused: boolean, inUse = false): ChipState {
  // A pause record decides first: after a pause T3 may not refresh the cache for a while, and the braid is paused all the same.
  if (paused) {
    return "paused";
  }
  if (reading.verdict === "unknown") {
    if (inUse && reading.blindSince !== null) {
      return "blind";
    }
    return reading.reason?.startsWith(NOT_MEASURED) === true ? "unmeasured" : "unknown";
  }
  if (reading.verdict === "pause") {
    return "over";
  }
  return reading.windows.some(isNear) ? "near" : "ok";
}

/** Every agent the T3 snapshot places on a provider, running; the item keys of workers and reviewers, the braid number of a coordinator. */
function runningOn(t3: T3): Map<string, LimitAgent[]> {
  const by = new Map<string, LimitAgent[]>();
  const add = (provider: string | null | undefined, agent: LimitAgent): void => {
    if (provider !== null && provider !== undefined) {
      by.set(provider, [...(by.get(provider) ?? []), agent]);
    }
  };
  for (const [number, c] of t3.coordinators ?? []) {
    add(c.provider, { id: number, role: "coordinator", state: "running", project: null });
  }
  for (const [key, threads] of t3.threads) {
    for (const t of threads) {
      add(t.provider, { id: key, role: t.role, state: "running", project: null });
    }
  }
  return by;
}

/** The pause sent last among these records; null when none has one. */
function latestReplies(records: readonly Pick<ProviderView, "replies">[] | readonly Pause[]): Replies | null {
  const all = (records as readonly { replies?: Replies | null }[]).flatMap((r) => (r.replies === undefined || r.replies === null ? [] : [r.replies]));
  return all.reduce<Replies | null>((a, s) => (a === null || s.sent > a.sent ? s : a), null);
}

/** The providers a running thread uses, in the order met. */
export function runningProviders(t3: T3): string[] {
  return [...runningOn(t3).keys()];
}

/**
 * The view from `readings` (one per provider), the T3 snapshot and the pause records. `paused` records of limits name a provider and
 * a braid: that provider reads `paused` and its paused braids are listed (their agents have stopped, so the running list doesn't repeat them).
 */
export function buildView(readings: readonly ProviderReading[], limits: Limits, t3: T3, pauses: ReadonlyMap<string, Pause>, now: Date, note: string | null = null): LimitsView {
  const running = runningOn(t3);
  const records = [...pauses.values()].filter((p) => reasonOf(p) === "limit" && p.provider !== null);
  const providers = readings.map((r): ProviderView => {
    const mine = records.filter((p) => p.provider === r.instanceId);
    const state = stateOf(r, mine.length > 0, r.roles.length > 0 && (running.get(r.instanceId)?.length ?? 0) > 0);
    const stopped: LimitAgent[] = mine.map((p) => ({ id: p.braid, role: "coordinator", state: "paused", project: null }));
    const first = state === "paused" ? earliest(mine) : null;
    return {
      instanceId: r.instanceId,
      state,
      roles: r.roles,
      models: r.models,
      reason: r.verdict === "unknown" ? r.reason : null,
      checkedAt: r.checkedAt,
      blindSince: state === "blind" ? r.blindSince : null,
      windows: r.windows,
      session: emptiest(r.windows, "session"),
      weekly: emptiest(r.windows, "weekly"),
      resumeAt: first?.resumeAt ?? r.resumeAt,
      pauseWindow: first === null ? r.pauseWindow : first.window,
      agents: [...stopped, ...(running.get(r.instanceId) ?? [])],
      replies: latestReplies(mine),
    };
  });
  return { limits, readAt: now.toISOString(), providers, note };
}

/** The pace failures already told: the board reads at every refresh, one warning each is enough. */
const toldPaceFailures = new Set<string>();

function warnNoPace(root: string, error: unknown): void {
  const why = error instanceof Error ? error.message : String(error);
  const key = `${root}\n${why}`;
  if (!toldPaceFailures.has(key)) {
    toldPaceFailures.add(key);
    process.stderr.write(`braid board: the pace is not shown for ${root}: ${why}\n`);
  }
}

/**
 * Reads the view of one project: the providers of BRAID.md `models`, then any provider a running thread uses, each from T3's cache
 * file (`caches`, `$T3CODE_HOME/caches` unless given), with the machine thresholds (`home`, `~/.braid` unless given). Nothing is called and nothing is written. An unreadable BRAID.md gives the
 * running providers only, with the reason in `note`. A pace that can't be computed is null with
 * one warning; the thresholds are then this project's own if the machine's seed can't be computed.
 */
export function readLimitsView(root: string, t3: T3, pauses: ReadonlyMap<string, Pause>, now: Date = new Date(), caches: string = join(t3Home(), "caches"), home?: string, shared?: Map<string, PaceBoard>, merged?: ReadonlyMap<string, ReadonlyMap<string, number>>): LimitsView {
  let limits: Limits | null = null;
  let lines: ModelLine[] = [];
  let note: string | null = null;
  let failed: { error: unknown } | null = null;
  try {
    try {
      limits = limitsHere(root, home);
    } catch (error) {
      if (error instanceof LimitsError) {
        throw error;
      }
      // With no limits.json the seed reads every listed project's BRAID.md; an unreadable one of this project still throws here.
      failed = { error };
      limits = readLimits(root);
    }
    lines = readModelLines(root);
  } catch (error) {
    if (!(error instanceof LimitsError)) {
      throw error;
    }
    note = error.message;
  }
  const effective = limits ?? DEFAULT_LIMITS;
  const named = [...new Set(lines.map((l) => l.instanceId))];
  const extra = runningProviders(t3).filter((id) => !named.includes(id));
  const readings = [...named, ...extra].map((id) => readProvider(caches, id, lines.filter((l) => l.instanceId === id), effective, now));
  const view = buildView(readings, effective, t3, pauses, now, note);
  // The pace is the machine's: the projects of one board's refresh share one computation.
  const key = `${paceHome(home)}\n${caches}`;
  let pace: PaceBoard | null = null;
  if (failed === null) {
    try {
      pace = shared?.get(key) ?? paceBoard(root, { home: paceHome(home), now, caches, ...(merged === undefined ? {} : { merged }) });
      shared?.set(key, pace);
    } catch (error) {
      failed = { error };
    }
  }
  if (failed !== null) {
    warnNoPace(root, failed.error);
  }
  return { ...view, pace };
}

/**
 * The providers of several projects as one list (the combined board): by instance, the latest reading wins, the roles and
 * models join, the agents of each project are tagged with its name. Null with no project read.
 */
export function mergeLimits(views: readonly { readonly project: string; readonly view: LimitsView | null }[]): LimitsView | null {
  const present = views.flatMap((v) => (v.view === null ? [] : [{ project: v.project, view: v.view }]));
  if (present.length === 0) {
    return null;
  }
  const order: string[] = [];
  const byId = new Map<string, ProviderView[]>();
  for (const { project, view } of present) {
    for (const p of view.providers) {
      if (!byId.has(p.instanceId)) {
        order.push(p.instanceId);
      }
      byId.set(p.instanceId, [...(byId.get(p.instanceId) ?? []), { ...p, agents: p.agents.map((a) => ({ ...a, project })) }]);
    }
  }
  const rank: Record<ChipState, number> = { unmeasured: 0, unknown: 1, ok: 2, near: 3, blind: 4, over: 5, paused: 6 };
  const providers = order.map((id): ProviderView => {
    const all = byId.get(id) ?? [];
    // The reading read last wins; the state shown is the most pressing one any project saw.
    const latest = all.reduce((a, b) => (Date.parse(b.checkedAt ?? "") > Date.parse(a.checkedAt ?? "") || a.checkedAt === null ? b : a));
    const state = all.reduce<ChipState>((s, p) => (rank[p.state] > rank[s] ? p.state : s), latest.state);
    // A project's pause record wins over another project's unknown or unmeasured reading; the resume time and window are those of the pause that resumes first.
    const paused = all.filter((p) => p.state === "paused");
    const first = earliest(paused);
    return {
      ...latest,
      // A pause record wins; then blind (0074/E): one project runs a thread on the provider and its reading is blind, whichever project read last.
      state: latest.state === "unknown" || latest.state === "unmeasured" || latest.state === "blind" ? (paused.length > 0 ? "paused" : state === "blind" ? "blind" : latest.state) : state,
      blindSince: all.find((p) => p.state === "blind")?.blindSince ?? latest.blindSince,
      ...(first === null ? {} : { resumeAt: first.resumeAt, pauseWindow: first.pauseWindow }),
      roles: [...new Set(all.flatMap((p) => p.roles))],
      models: [...new Set(all.flatMap((p) => p.models))],
      agents: all.flatMap((p) => p.agents),
      replies: latestReplies(all),
    };
  });
  const first = present[0];
  const acting = [...new Map(present.flatMap((p) => p.view.acting ?? []).map((a) => [a.key, a])).values()];
  // The pace is the machine's: one per machine, so the projects' providers join by name.
  const paces = present.flatMap((p) => (p.view.pace === undefined || p.view.pace === null ? [] : [p.view.pace]));
  const pace = paces[0] === undefined ? null : { ...paces[0], providers: [...new Map(paces.flatMap((p) => p.providers).map((v) => [v.instanceId, v])).values()] };
  return {
    limits: first?.view.limits ?? DEFAULT_LIMITS,
    readAt: present.map((p) => p.view.readAt).sort().at(-1) ?? "",
    providers,
    note: present.flatMap((p) => (p.view.note === null ? [] : [p.view.note]))[0] ?? null,
    ...(present.some((p) => p.view.acting !== undefined) ? { acting } : {}),
    ...(pace === null ? {} : { pace }),
  };
}
