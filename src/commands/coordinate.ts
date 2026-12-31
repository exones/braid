// `braid status <number>` and `braid next <number>`: what a coordinator needs to run a braid,
// read from the same sources as the board (branch copies, GitHub, T3). They change nothing.
import { dependencyBlock, type Status } from "../braids/brief.js";
import { gitSync } from "../braids/gitio.js";
import { gitDirsByFiles } from "../braids/repo.js";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, isAbsolute } from "node:path";
import { braidAt, braidBranches, loadLiveBraids, type BranchRef } from "../braids/branches.js";
import { assertReadable, type Braid } from "../braids/store.js";
import { childRole, loadReviews } from "../braids/reviews.js";
import { readCacheMs } from "../board/ghcache.js";
import { lifeOf, withAcceptedPrs } from "../board/accepted-prs.js";
import { requireAnswered } from "../board/ghfailure.js";
import { readGithubBeside, readPrStates, runGh, runGhAsync, type GhRunner, type GhRunnerAsync, type Github } from "../board/github.js";
import { LANE_LABEL, needLine } from "../board/marks.js";
import { prChecksOf, readInputs, readStartContext } from "../board/inputs.js";
import { readPlans } from "../board/plans.js";
import { kindWord } from "../board/question-list.js";
import { age, askerOf, handleOf, isQueued, isTimedWait, isWait, loadRequests, type Request } from "../braids/requests.js";
import { askWords, progressOf, toCard, withUnblocks, type Alarm, type BraidCard, type Lane, type StrandCard } from "../board/model.js";
import { problemLine, readiness } from "../braids/readiness.js";
import { readSignals } from "../board/signals.js";
import { clock, laneNote, statusLine } from "../board/pause.js";
import { cachedT3 } from "../board/t3cache.js";
import { budgetedT3, CANCELLED, inScope, notAskedWords, pool, readT3, runT3, runT3Slow, showThread, t3For, t3Note, unfinished, type Scope, type T3, type T3AskedById, type T3Budget, type T3Runner, type T3Tally } from "../board/t3.js";
import { SLOW_CALL_TIMEOUT_MS } from "../board/timeout.js";
import type { SignIn, storedSignIn } from "../t3/live.js";
import { defaultSignIn, readSnapshot } from "../t3/read.js";
import { FormatError } from "../braids/frontmatter.js";
import { mainBranch } from "./start.js";
import { UsageError } from "./usage-error.js";

export interface Sources {
  readonly gh?: GhRunner;
  /** The `gh` the list read runs beside T3's (0097/P); absent: `gh`, else the real one without blocking the process. */
  readonly ghAsync?: GhRunnerAsync;
  readonly t3?: T3Runner;
  /** `braid clean` (0097/G): a signed-in read that runs out of its budget gives what was answered. */
  readonly t3Partial?: boolean;
  /** That read's budget, shortened by a test. */
  readonly signedBudgetMs?: number;
  /** How long the T3 read may take before the command goes on without it; `T3_LIMIT_MS` when absent. */
  readonly t3Limit?: number;
  /** A test's stand-in for the slow runner and its limit (`accept`, `next`, `start`, `launch`, `drop`), so the choice between the two is seen end to end. */
  readonly slowT3?: { readonly run: T3Runner; readonly limit: number };
  /** The age of a GitHub answer this read may use (the short cache); absent: GitHub is read now. Only `braid status` sets it. */
  readonly githubCacheMs?: number;
  /** The age of a T3 answer (`thread list`, `thread show`) this read may use (0152/J); absent: T3 is asked now. Only `braid status` sets it, and only with the real T3 runner. */
  readonly t3CacheMs?: number;
  /** The read leaves out when each Done item was done (a history walk): `braid clean` never shows it (0152/F). */
  readonly noDoneDates?: boolean;
  /**
   * `braid accept`: T3 is read only for whether an agent of this item (`0006`, `0006/A`) runs, and once more when that read didn't finish.
   * The rest of the world's T3 is partial, so no alarms are committed from it.
   */
  readonly agentsOf?: string;
  /**
   * `braid next`, `start`, `launch` and `drop`: T3 is read only for the agents of this braid and its strands (0097/A). Like `agentsOf` the
   * world's T3 is partial, so no alarms are committed from it.
   */
  readonly braidOf?: string;
  /** The sign-in the T3 read tries first (0097/A); absent: the stored one, unless a test's own `t3` runner is given; null: none (the `t3` command line only). */
  readonly signIn?: SignIn | null;
  /** The stored sign-in's secret store and settings, for a test of the default (no `signIn`, no `t3` runner). */
  readonly signInStore?: Parameters<typeof storedSignIn>[0];
  /** The command's limit on `t3` processes (0097/P), when its `t3` runner already counts against it (`braid clean`); absent: the read makes one. */
  readonly t3Budget?: T3Budget;
}

/** Each T3 call is bounded (30 s), but a read makes several; the command waits for them no longer than this, then reads T3 as unavailable. */
export const T3_LIMIT_MS = 60_000;

/** The same for the commands that decide on a running agent (`accept`, `next`, `start`, `launch`): their calls may take 120 s (`SLOW_CALL_TIMEOUT_MS`), a project with many threads lists slowly. */
export const T3_SLOW_LIMIT_MS = 130_000;

/** What the T3 read of `command` uses: the board's and the other commands' limits, or the longer ones of the commands that rule out a running agent. A test's runner and limit win. */
export function t3Reach(command: string, src: Sources): { readonly run: T3Runner; readonly limit: number; readonly callMs?: number } {
  const slow = command === "accept" || command === "next" || command === "start" || command === "launch" || command === "drop";
  if (slow && src.slowT3 !== undefined) {
    return src.slowT3;
  }
  return { run: src.t3 ?? (slow ? runT3Slow : runT3), limit: src.t3Limit ?? (slow ? T3_SLOW_LIMIT_MS : T3_LIMIT_MS), ...(slow && src.t3 === undefined ? { callMs: SLOW_CALL_TIMEOUT_MS } : {}) };
}

const partialOf = (src: Sources): { partial?: true; signedBudgetMs?: number } => (src.t3Partial === true ? { partial: true, ...(src.signedBudgetMs === undefined ? {} : { signedBudgetMs: src.signedBudgetMs }) } : {});

/** `read`, or T3 as unavailable when it doesn't finish in `ms`; at the limit the read's signal aborts, so nothing it would start afterwards starts. */
function withinLimit(read: (signal: AbortSignal) => Promise<T3>, ms: number): Promise<T3> {
  let timer: NodeJS.Timeout | undefined;
  const stop = new AbortController();
  const late = new Promise<T3>((resolve) => {
    timer = setTimeout(() => {
      stop.abort();
      resolve({ status: { state: "unavailable", reason: `T3 didn't answer within ${ms / 1000} s` }, threads: new Map() });
    }, ms);
    timer.unref();
  });
  const started = read(stop.signal);
  started.catch(() => {});
  return Promise.race([started, late]).finally(() => clearTimeout(timer));
}

/** A command line's thread list still pending after this long, or a tenth of the read's limit, has the command's own recorded threads asked by id beside it. */
const LIST_GRACE_MS = 5000;

/**
 * The recorded threads of `scope` as T3 answers for each by id, for a thread list the command line may never finish (0097/K). `listing` is told when the
 * list is about to be asked, `ended` how the read came out; `run` asks about a thread once, so the read takes the answers asked here. `running` settles
 * once one of them runs.
 */
function askById(root: string, scope: Scope, inner: T3Runner, limit: number) {
  const shows = new Map<string, ReturnType<T3Runner>>();
  const run: T3Runner = (r, args, input, options) => {
    if (args[1] !== "show") {
      return inner(r, args, input, options);
    }
    const id = args[2] ?? "";
    const known = shows.get(id) ?? inner(r, args, input, options);
    shows.set(id, known);
    return known;
  };
  const found = new Map<string, T3AskedById[]>();
  let timer: NodeJS.Timeout | undefined;
  let asks: Promise<unknown> = Promise.resolve();
  let ran: () => void = () => undefined;
  const running = new Promise<void>((done) => (ran = done));
  const ask = (signal: AbortSignal): Promise<unknown> => {
    // A sprinter is its item's coordinator, no agent of it.
    const records = loadReviews(root).filter((r) => inScope(scope, r.id) && childRole(r) !== "sprinter");
    return pool([...new Map(records.map((r) => [r.thread, r])).values()], async (r) => {
      const where = await showThread((at, args) => (signal.aborted ? Promise.resolve(CANCELLED) : run(at, args, undefined, { signal })), root, r.thread);
      const status = where?.status?.toLowerCase() ?? null;
      const role = ({ worker: "worker", review: "reviewer", research: "researcher" } as const)[childRole(r) as "worker" | "review" | "research"];
      found.set(r.id, [...(found.get(r.id) ?? []), { id: r.thread, role, status }]);
      if (status === "running") {
        ran();
      }
    });
  };
  return {
    run,
    found,
    running,
    listing: (signal: AbortSignal): void => {
      timer = setTimeout(() => (asks = ask(signal)), Math.min(LIST_GRACE_MS, limit / 10));
      timer.unref();
    },
    /** A read with its list needs no more answers; one without waits for those under way. */
    ended: async (ok: boolean): Promise<void> => {
      clearTimeout(timer);
      if (!ok) {
        await asks;
      }
    },
  };
}

/**
 * The read for one item's running agents (`Sources.agentsOf`), tried twice, each try within the limit. A `thread show` that didn't answer leaves
 * the question open, so it counts as unread too; the reason names the time both tries took and the part the last one didn't finish.
 * While the command line's list doesn't finish, the item's recorded threads are asked by id, and one that runs ends the read at once (0097/K).
 */
async function readAgents(root: string, key: string, reach: ReturnType<typeof t3Reach>, prs: Parameters<typeof readT3>[1], src: Sources): Promise<T3> {
  const since = Date.now();
  // Both tries count against one limit.
  const budget = src.t3Budget ?? { left: null };
  const run = src.t3Budget === undefined ? budgetedT3(reach.run, budget) : reach.run;
  for (let attempt = 1; ; attempt += 1) {
    const tally: T3Tally = { listed: false, shows: null, answered: 0 };
    const asked = askById(root, key, run, reach.limit);
    let ran = false;
    const t3 = await withinLimit((signal) => {
      // One recorded thread that runs settles the question: the read stops.
      const enough = new AbortController();
      const read = readSnapshot(root, { ...prs, run: asked.run, budget, only: key, tally, signal: AbortSignal.any([signal, enough.signal]), listing: () => asked.listing(signal), signIn: defaultSignIn(src.signIn, src.t3, src.signInStore), ...(reach.callMs === undefined ? {} : { callMs: reach.callMs }) });
      const one = asked.running.then((): T3 => {
        ran = true;
        enough.abort();
        return { status: { state: "unavailable", reason: "T3's thread list didn't finish" }, threads: new Map() };
      });
      return Promise.race([read, one]);
    }, reach.limit);
    // Not waited for: the limit has ended what was still being asked.
    void asked.ended(true);
    const byId = asked.found.size === 0 ? {} : { byId: asked.found };
    if (ran) {
      return { ...t3, ...byId };
    }
    const part = unfinished(tally);
    // An agent already found settles the question, whatever else didn't answer.
    if (t3.status.state === "ok" && (part === null || (t3.threads.get(key) ?? []).length > 0)) {
      return t3;
    }
    // Another try has nothing more to ask with.
    if (t3.notAsked !== undefined) {
      return { status: { state: "unavailable", reason: notAskedWords(t3.notAsked.length) }, threads: new Map(), ...byId };
    }
    if (attempt === 2) {
      const why = t3.status.state === "ok" ? "T3 didn't answer a thread show" : t3.status.reason.replace(/; retrying$/, "");
      return { status: { state: "unavailable", reason: `${why}; 2 tries took ${Math.round((Date.now() - since) / 1000)} s, ${part ?? "a thread show"} didn't finish` }, threads: new Map(), ...byId };
    }
  }
}

/**
 * The value of BRAID.md's `ci`: the inline form (`ci: [..]`, `ci: all`, `ci: none`) or, in the section form
 * (`ci:` with indented keys), the value of its `checks:` key. Null when `ci` or `checks` is absent. A trailing ` # comment` is dropped.
 */
export function ciValue(front: string): string | null {
  const lines = front.split(/\r?\n/);
  const at = lines.findIndex((l) => /^ci:/.test(l));
  if (at < 0) {
    return null;
  }
  // A list keeps everything up to its closing `]` outside quotes (a check name may hold ` #`); only what follows may be a comment.
  const clean = (v: string): string => {
    const value = v.trim();
    if (value.startsWith("[")) {
      let quote = "";
      for (let i = 1; i < value.length; i += 1) {
        const c = value[i] ?? "";
        if (quote !== "") {
          quote = c === quote ? "" : quote;
        } else if (c === "\"" || c === "'") {
          quote = c;
        } else if (c === "]") {
          return value.slice(0, i + 1);
        }
      }
    }
    return value.replace(/\s+#.*$/, "").trim();
  };
  const inline = clean((lines[at] ?? "").slice(3));
  if (inline !== "") {
    return inline;
  }
  for (const line of lines.slice(at + 1)) {
    if (/^\S/.test(line)) {
      break;
    }
    const checks = /^\s+checks:(.*)$/.exec(line);
    if (checks !== null) {
      return clean(checks[1] ?? "");
    }
  }
  return null;
}

function braidMdFront(root: string): string {
  const file = join(root, "BRAID.md");
  return existsSync(file) ? (/^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, "utf8"))?.[1] ?? "") : "";
}

/** The `ci` check names of BRAID.md, in the inline or the section form (`ci:` → `checks:`); empty when it names none. */
export function ciChecks(root: string): string[] {
  const list = /^\[(.*)\]$/.exec(ciValue(braidMdFront(root)) ?? "")?.[1];
  return list === undefined ? [] : list.split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter((s) => s !== "");
}

/**
 * Whether `ci: all` (or `checks: all` in the section form) is set in BRAID.md: every check reported on the commit must finish green (`ciChecks` is empty then).
 * `ci: []` means the same (0173/A, the user's decision): the PR's reported checks, as `braid pr wait` reads a BRAID.md that names none.
 */
export function ciAll(root: string): boolean {
  return /^(?:["']?all["']?|\[\s*\])$/.test(ciValue(braidMdFront(root)) ?? "");
}

function braidNumber(args: readonly string[], command: string): string {
  const [raw, ...extra] = args;
  const match = raw === undefined ? null : /^(\d{1,4})$/.exec(raw);
  if (match === null || extra.length > 0) {
    throw new UsageError(`usage: braid ${command} <number>  (a braid number like 0008, not a strand)`);
  }
  return (match[1] ?? "").padStart(4, "0");
}

export interface World {
  readonly braid: Braid;
  readonly card: BraidCard;
  /** Every braid's card by its number, from the same read (`braid clean` goes over all of them with one read). */
  readonly cardsByNumber: ReadonlyMap<string, BraidCard>;
  readonly cards: ReadonlyMap<string, { readonly lane: Lane; readonly status: Status; readonly strand: StrandCard | null }>;
  readonly refs: readonly BranchRef[];
  readonly github: Github;
  readonly t3: T3;
  /** Every open request on the record that the board doesn't read as closed (`braid status` lists them). */
  readonly requests: readonly Request[];
  /** Why `.braid/pauses.json` was read as no pauses; null when it read cleanly or is missing. */
  readonly pausesNote: string | null;
  readonly now: Date;
}

/**
 * `braids` with braid `number` as origin's main has it when no other source does: a merged story whose branch is gone,
 * before this checkout pulls it (j456). Main is fetched only then; a fetch that fails leaves what was fetched before.
 * `added` is told when main's copy was used: `mergedOnly` then decides whether it may serve.
 */
function withMerged(root: string, number: string, braids: Braid[], added: () => void): Braid[] {
  if (braids.some((b) => b.number === number)) {
    return braids;
  }
  const main = mainBranch(root);
  gitSync(root, ["fetch", "-q", "origin", `+refs/heads/${main}:refs/remotes/origin/${main}`]);
  const merged = braidAt(root, `origin/${main}`, number);
  if (merged === null) {
    return braids;
  }
  added();
  return [...braids, merged];
}

/**
 * Main's copy serves only a merged braid: its own PR merged, none of its PRs open and no braid branch left on origin.
 * Otherwise it may be an older planning copy that doesn't list the strands of a braid branch never fetched here.
 */
function mergedOnly(root: string, number: string, command: string, github: Github): void {
  // No answer about its PR is said as that, not as a PR that isn't merged (0097/M).
  requireAnswered(github);
  const open = [...github.prs].some(([key, pr]) => (key === number || key.startsWith(`${number}/`)) && pr.state === "open");
  const branch = gitSync(root, ["ls-remote", "--heads", "origin", `refs/heads/braid/${number}-*`]);
  if (github.status.state !== "ok" || github.prs.get(number)?.state !== "merged" || open || branch.status !== 0 || branch.stdout.trim() !== "") {
    throw new UsageError(`no braid ${number} (braid ${command} takes a braid number); origin's main has a copy, used only once the braid's PR is merged and its braid branch is gone from origin: fetch the braid branch (git fetch origin)`);
  }
}

export async function read(root: string, number: string, command: string, src: Sources, reuse?: World, skipped?: FormatError[]): Promise<World> {
  const reach = t3Reach(command, src);
  // A read for one braid looks up PRs only for it and what it depends on.
  const only = (src.braidOf ?? src.agentsOf)?.slice(0, 4);
  let loaded: readonly Braid[] = [];
  let fromMain = false;
  const budget = src.t3Budget ?? { left: null };
  const run = src.t3Budget === undefined ? budgetedT3(reach.run, budget) : reach.run;
  const listed = src.t3CacheMs === undefined ? run : cachedT3(run, src.t3CacheMs);
  // `status` shows what T3 says of the braid's recorded threads when its list doesn't finish (0097/K).
  const asked = command === "status" ? askById(root, { braid: number }, listed, reach.limit) : undefined;
  const readProject = async (prs: Parameters<typeof readT3>[1]): Promise<T3> => {
    const out = await withinLimit(async (signal) => {
      const t3 = await readSnapshot(root, { run: asked?.run ?? listed, budget, signal, signIn: defaultSignIn(src.signIn, src.t3, src.signInStore), ...partialOf(src), ...(src.braidOf === undefined ? {} : { only: { braid: src.braidOf } }), ...(asked === undefined ? {} : { own: { braid: number }, listing: () => asked.listing(signal) }), ...(reach.callMs === undefined ? {} : { callMs: reach.callMs }), ...prs });
      await asked?.ended(t3.status.state === "ok");
      return t3;
    }, reach.limit);
    return out.status.state === "ok" || asked === undefined || asked.found.size === 0 ? out : { ...out, byId: asked.found };
  };
  // The same inputs as the board reads (src/board/inputs.ts). A command over several braids (`braid clean`) reads GitHub and T3 once and passes that read on.
  const { braids, github, t3, sig, start } = await readInputs(
    {
      braids: () => (loaded = withMerged(root, number, loadLiveBraids(root, undefined, undefined, skipped), () => (fromMain = true))),
      github: () => reuse?.github ?? readGithubBeside(root, src.ghAsync ?? src.gh ?? runGhAsync, src.githubCacheMs),
      t3: (prs) =>
        src.agentsOf !== undefined && reuse === undefined
          ? readAgents(root, src.agentsOf, reach, prs === undefined ? {} : { prs }, src)
          : (reuse === undefined ? readProject(prs === undefined ? {} : { prs }) : Promise.resolve(reuse.t3)),
      signals: async (g) => {
        const sig = await readSignals(root, g);
        if (src.noDoneDates !== true) {
          return sig;
        }
        const { doneAt: _doneAt, prepare: _prepare, ...without } = sig;
        return without;
      },
      // `status` only reads, so like `list` and `view` it may keep a missed head-branch lookup (0187/G). The commands that
      // act share this read, some with a cache age of their own, and never do.
      accepted: (g, life = new Map()) => withAcceptedPrs(root, command === "status" && src.githubCacheMs !== undefined ? { ...g, cacheMs: src.githubCacheMs } : g, only === undefined ? life : lifeOf(life, loaded.filter((b) => b.number === only)), src.gh ?? runGh, { braids: loaded }),
      plans: () => readPlans(root),
      start: () => readStartContext(root),
    },
  );
  const braid = braids.find((b) => b.number === number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number} (braid ${command} takes a braid number)`);
  }
  if (fromMain) {
    mergedOnly(root, number, command, github);
  }
  assertReadable(braid);
  const cards = new Map<string, { lane: Lane; status: Status; strand: StrandCard | null }>();
  const cardsByNumber = new Map<string, BraidCard>();
  let card: BraidCard | undefined;
  const alarms: Alarm[] = [];
  const full = withUnblocks(braids, github, sig);
  for (const b of braids) {
    const c = toCard(b, github, t3, full, start);
    alarms.push(...c.alarms);
    cards.set(c.id, { lane: c.lane, status: c.status, strand: null });
    cardsByNumber.set(b.number, c);
    for (const s of c.strands) {
      cards.set(s.id, { lane: s.lane, status: s.status, strand: s });
    }
    if (b === braid) {
      card = c;
    }
  }
  // A narrowed read looked up one braid's PRs only: another braid's merged item may read as not merged, so it commits no alarms.
  if (only === undefined && github.unread === undefined && t3.notAsked === undefined) {
    sig.commit(alarms);
  }
  return { braid, card: card as BraidCard, cardsByNumber, cards, refs: braidBranches(root), github, t3, requests: openRequests(root, sig.closed ?? []), pausesNote: sig.pausesNote ?? null, now: sig.now };
}

/**
 * The read of one braid for `braid clean <number>` (0159/F): its own card from its own braid files, its own branches, GitHub's PR states (one list
 * without the check rollup, which clean never looks at), and T3's thread list with a `thread show` for the running threads and the braid's own recorded
 * threads only (`read` asks for every item's: 79 calls of 1 s in a big project, so a slow T3 timed out). No other braid's record is read by T3 (0097/K):
 * whether another thread has a folder comes from T3's database (`heldByThread`, src/commands/clean.ts). It starts no pause or plan reads and writes nothing
 * (no alarms are committed). The world has one card; `read` stays the read of every other command: project-wide, or limited to one item (`agentsOf`) or one braid (`braidOf`).
 */
export async function readItem(root: string, number: string, command: string, src: Sources, skipped?: FormatError[], progress: (line: string) => void = () => undefined): Promise<World> {
  const mine = loadReviews(root).filter((r) => r.id === number || r.id.startsWith(`${number}/`));
  // T3 is asked first and answers in its own processes while this one reads the braid's files and GitHub's list (both block it for a second or more).
  progress(`reading T3's threads (the list, the running ones and ${mine.length} recorded for braid ${number})`);
  const budget = src.t3Budget ?? { left: null };
  const counted = src.t3Budget === undefined ? budgetedT3(src.t3 ?? runT3, budget) : (src.t3 ?? runT3);
  const run = src.t3CacheMs === undefined ? counted : cachedT3(counted, src.t3CacheMs);
  const signIn = defaultSignIn(src.signIn, src.t3, src.signInStore);
  const t3Read = withinLimit(
    (signal) => readSnapshot(root, { run, reviews: mine, own: { braid: number }, signal, signIn, budget, ...partialOf(src) }),
    src.t3Limit ?? T3_LIMIT_MS,
  );
  let answered = false;
  t3Read.then(() => (answered = true)).catch(() => {});
  progress(`reading braid ${number}`);
  const own1 = loadLiveBraids(root, number, undefined, skipped).filter((b) => b.number === number);
  // The line is repeated while a step runs, so it names both: T3's read goes on beside this one, which blocks (0097/G).
  progress("reading GitHub's pull requests and T3's threads");
  const gh1 = readPrStates(root, src.gh ?? runGh, src.githubCacheMs);
  if (!answered) {
    progress("reading T3's threads (waiting for its answer)");
  }
  const { braids, github, t3, sig, start } = await readInputs({
    braids: () => own1,
    github: () => gh1,
    t3: () => t3Read,
    signals: async (g) => {
      progress("reading requests and lifecycle");
      const sig = await readSignals(root, g);
      const { doneAt: _doneAt, prepare: _prepare, ...without } = sig;
      return src.noDoneDates === true ? without : sig;
    },
    accepted: (g, life = new Map()) => withAcceptedPrs(root, g, lifeOf(life, own1), src.gh ?? runGh, { braids: own1 }),
    start: () => readStartContext(root),
  });
  const braid = braids.find((b) => b.number === number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number} (braid ${command} takes a braid number)`);
  }
  assertReadable(braid);
  const card = toCard(braid, github, t3, sig, start);
  const cards = new Map<string, { lane: Lane; status: Status; strand: StrandCard | null }>([[card.id, { lane: card.lane, status: card.status, strand: null }], ...card.strands.map((s) => [s.id, { lane: s.lane, status: s.status, strand: s }] as const)]);
  return { braid, card, cardsByNumber: new Map([[number, card]]), cards, refs: braidBranches(root, number), github, t3, requests: [], pausesNote: sig.pausesNote ?? null, now: sig.now };
}

export function branchState(refs: readonly BranchRef[], number: string, letter: string | null): { local: boolean; pushed: boolean } {
  const own = refs.filter((r) => r.number === number && r.letter === letter);
  return { local: own.some((r) => r.local), pushed: own.some((r) => !r.local) };
}

/** When the remote-tracking branches were last updated by a fetch, as Git recorded it. */
export function freshness(root: string): string {
  const dirs = gitDirsByFiles(root);
  const r = dirs === null ? gitSync(root, ["rev-parse", "--git-path", "FETCH_HEAD"]) : { status: 0, stdout: join(dirs.gitDir, "FETCH_HEAD") };
  const raw = r.status === 0 ? r.stdout.trim() : "";
  const path = raw === "" ? "" : isAbsolute(raw) ? raw : join(root, raw);
  if (path === "" || !existsSync(path)) {
    return "remote branches: as of this clone's last fetch (it never fetched; braid does not fetch)";
  }
  return `remote branches: as of the last git fetch, ${statSync(path).mtime.toISOString().slice(0, 16).replace("T", " ")} UTC (braid does not fetch)`;
}

function checksText(names: readonly string[], card: StrandCard | BraidCard): string {
  const pr = card.pr;
  if (pr === null || pr.state !== "open") {
    return pr?.state === "merged" ? "merged" : "-";
  }
  if (names.length === 0) {
    return `checks ${pr.checks}`;
  }
  const runs = pr.runs ?? [];
  return names.map((n) => `${n}: ${runs.find((r) => r.name === n)?.result ?? "pending"}`).join(", ");
}

/**
 * A card's lane in words, with what the lane alone doesn't say: the line it is in, where a hold gives it back, its section, that it was
 * dropped; and after it what the card needs, `waits for you: …` or `broke: …` (0205/D). An FYI asks nothing.
 */
export function laneWords(card: StrandCard | BraidCard): string {
  const label = LANE_LABEL[card.lane];
  const need = card.need === null || card.need.kind === "look" ? null : `${card.need.verb === "asked" ? "waits for you" : "broke"}: ${kindWord(card.need.kind)}`;
  const note =
    card.pause !== null && laneNote(card.pause) !== "held"
          ? laneNote(card.pause)
          : "queue" in card && card.lane === "Queued" && card.queue !== null
            ? `${card.queue.outside === true ? "not in the line" : `#${card.queue.place} of ${card.queue.of}`}${progressOf(card) === null ? "" : ` · ${progressOf(card) ?? ""}`}`
            : "heldFrom" in card && card.lane === "Held" && card.heldFrom !== null
              ? `from ${LANE_LABEL[card.heldFrom]}`
              : card.lane === "Done" && card.dropped !== null
                ? "dropped"
                : null;
  return `${note === null ? label : `${label} (${note})`}${need === null ? "" : ` · ${need}`}`;
}

function line(names: readonly string[], w: World, card: StrandCard | BraidCard, letter: string | null): string[] {
  const b = branchState(w.refs, w.braid.number, letter);
  const key = letter === null ? w.braid.number : `${w.braid.number}/${letter}`;
  const byId = w.t3.byId?.get(key) ?? [];
  // Without the list only what T3 answered by id is known to run.
  const threads = w.t3.status.state === "ok" ? (w.t3.threads.get(key) ?? []) : byId.filter((t) => t.status === "running");
  // A braid with a thread T3 wasn't asked about shows no "-" for "nothing runs" (0097/P).
  const unknown = w.t3.status.state !== "ok" || t3For(w.t3, w.braid.number).status.state !== "ok";
  const thread = threads.some((t) => t.role === "worker") ? "running" : threads.some((t) => t.role === "reviewer") ? "review running" : threads.length > 0 ? "research running" : unknown ? "?" : "-";
  const where = b.local ? (b.pushed ? "local+pushed" : "local") : b.pushed ? "+pushed" : "-";
  const pr = card.pr === null ? "-" : `#${card.pr.number} ${card.pr.state}`;
  const lane = `${laneWords(card)}${"stale" in card && card.stale === true ? "  stale" : ""}`;
  const ask = card.ask === null ? "" : `  ask:${card.ask}`;
  const head = `${card.id}  ${card.status}  ${lane}${ask}  branch ${where}  PR ${pr}  ci ${checksText(names, card)}  thread ${thread}  ${card.title}`;
  const pause = letter === null && card.pause !== null && card.reason !== "stalled" ? [`    ${statusLine(card.pause, w.now)}`] : [];
  // A Working braid that waits on purpose (0145, the waits badge of 0162/D): what it waits for, since and until, in one line under the braid.
  const q = letter === null && "waitsOn" in card ? card.waitsOn : null;
  const queue = q === null ? [] : q.reason === "hold" ? [`    ⏹ ${q.words ?? ""}`] : q.reason === "line" ? [`    ↩ ${q.words ?? ""}${"queue" in card && card.queue !== null ? ` (place ${card.queue.place} of ${card.queue.of} in pm/${card.queue.programme})` : ""}`] : [`    ⏳ waits on ${q.label} · since ${q.age}${q.until === null || q.reason !== "pm-go" ? "" : ` · until ${clock(q.until, w.now)}${q.passed ? " · passed" : ""}`}${q.words === null ? "" : ` · “${q.words}”`}`];
  // The switch over it (0180): its programme's hold, or Hold all; or that it runs while that stays on.
  const h = letter === null && "heldWith" in card ? card.heldWith : undefined;
  const free = letter === null && "despite" in card ? card.despite : undefined;
  const by = (slug: string | null): string => (slug === null ? "Hold all" : `pm/${slug}`);
  const over = h !== undefined ? [`    ⏸ held with ${by(h.programme)} since ${h.since === null ? "not recorded" : clock(h.since, w.now)}${h.words === null ? "" : ` · “${h.words}”`}`] : free !== undefined ? [`    ▶ running despite the hold of ${by(free.programme)}`] : [];
  const answered = byId.map((t) => `    ${t.id}  ${t.role} thread, asked by id: ${t.status ?? "no answer"}`);
  return [head, ...answered, ...pause, ...over, ...queue, ...requestLines(w, card)];
}

/**
 * The lines under an item: the card's (the request the PM handles, the need, the PM's own request), each with its request's
 * name, then one line for every other open request of the item. The card's own lines name only some of them; the record may hold more.
 */
function requestLines(w: World, card: StrandCard | BraidCard): string[] {
  const own = w.requests.filter((r) => r.id === card.id);
  const shown = new Set<string>();
  const named = (handle: string | undefined): string => {
    if (handle === undefined) {
      return "";
    }
    shown.add(handle);
    return `${handle}  `;
  };
  // The card's quiet PM line names the request it is about: the one sent (or forwarded) at its time.
  const line = card.pm;
  const handled = line === null ? undefined : own.findLast((r) => askerOf(r) === "coordinator" && !isWait(r) && (line.forwarded === true ? (r.forwarded ?? r.at) : r.at) === line.since);
  const pm = card.pm === null ? [] : card.pm.fyi === true ? [`    👁 ${named(handled === undefined ? undefined : handleOf(handled))}${card.pm.text} (${card.pm.age} ago)`] : [`    🧭 ${named(handled === undefined ? undefined : handleOf(handled))}${card.pm.text} (to the PM ${card.pm.age} ago)`];
  const need = card.need === null ? [] : [`    ${named(card.need.handle)}${needLine(card.need)}`];
  // The PM's own request, when the need line is another one (the coordinator's).
  const pmAsk = card.pmAsk === null || card.need === card.pmAsk || card.need?.by === "pm" ? [] : [`    🧭 ${named(card.pmAsk.handle)}${needLine(card.pmAsk)}`];
  const rest = own.filter((r) => !shown.has(handleOf(r))).map((r) => `    ${handleOf(r)}  ${openLine(r, w.now)}`);
  return [...pm, ...need, ...pmAsk, ...rest];
}

/** An open request the card doesn't show, in words: whom or what it waits for, its text and age. */
function openLine(r: Request, now: Date): string {
  const whom = askerOf(r) === "pm" ? `${askWords(r.kind)} ` : r.forwarded !== undefined ? "forwarded by the PM: " : r.to === "pm" ? "to the PM: " : r.kind === "action" ? "The coordinator asks you to: " : "";
  const wait = isQueued(r) ? `queued for the PM's go${r.queue.until === null ? "" : ` until ${clock(r.queue.until, now)}`}: ` : isTimedWait(r) ? `waiting until ${clock(r.doneWhen.slice(5), now)}: ` : isWait(r) ? `waiting on braid ${r.to ?? ""}: ` : "";
  const text = r.kind === "review" && r.pr !== undefined ? `Merge PR #${r.pr}` : r.text;
  return needLine({ kind: "question", text: `${whom}${wait}${text}`, verb: "asked", age: age(r.at, now), since: r.at, key: null, pr: null, who: null, more: 0 });
}

/** The notes for a source that couldn't be read; `next` also says what that hides. */
export function unreadable(w: World, next: boolean): string {
  let out = "";
  if (w.github.status.state !== "ok") {
    out += `note: GitHub could not be read (${w.github.status.reason}); ${next ? "an open PR would not show" : "PRs and checks are missing and lanes come from stored statuses"}
`;
  }
  if (w.github.unread !== undefined) {
    out += `note: GitHub could not be read for ${w.github.unread.ids.join(", ")} (${w.github.unread.reason}); whether their PR merged isn't known\n`;
  }
  if (next) {
    out += t3Note(w.t3);
  } else if (w.t3.status.state !== "ok") {
    out += `note: T3 could not be read (${w.t3.status.reason}); threads show as ?\n`;
  }
  return out;
}

/**
 * The world of `braid status`, or, when it can't be read (no braid, briefs the loader refuses) in a project with problems, the problem lines
 * and why the status can't be shown, so a folder that isn't a braid project still hears what to do.
 */
async function readOrProblems(root: string, number: string, src: Sources): Promise<World | string> {
  try {
    return await read(root, number, "status", src);
  } catch (error) {
    const problems = readiness(root, null);
    if (problems.length === 0 || !(error instanceof UsageError || error instanceof FormatError)) {
      throw error;
    }
    return [...problems.map(problemLine), `braid status: ${error.message}`].map((l) => `${l}\n`).join("");
  }
}

/** The open requests, without those the board already reads as closed; none outside a repository, as the board reads it. */
function openRequests(root: string, closed: readonly Request[]): Request[] {
  const done = new Set(closed.map((r) => r.code));
  try {
    return loadRequests(root).filter((r) => !done.has(r.code));
  } catch {
    return [];
  }
}

export async function statusCommand(root: string, args: readonly string[], src: Sources = {}): Promise<string> {
  const number = braidNumber(args, "status");
  const w = await readOrProblems(root, number, { ...src, ...(src.gh === undefined && src.githubCacheMs === undefined ? { githubCacheMs: readCacheMs() } : {}), ...(src.t3 === undefined && src.t3CacheMs === undefined ? { t3CacheMs: readCacheMs() } : {}) });
  if (typeof w === "string") {
    return w;
  }
  const names = ciChecks(root);
  const pauses = w.pausesNote === null ? [] : [`note: ${w.pausesNote}; who is held is unknown until it is repaired`];
  const out = [...readiness(root, w.github).filter((p) => p.key !== "check").map(problemLine), ...pauses, ...line(names, w, w.card, null), ...w.card.strands.flatMap((s) => line(names, w, s, s.id.slice(5)).map((l) => `  ${l}`))];
  // Unreadable GitHub is already the `not ready:` line above (readiness), so no second note.
  if (w.t3.status.state !== "ok") {
    out.push(`note: T3 could not be read (${w.t3.status.reason}); ${w.t3.byId === undefined ? "threads show as ?" : "its thread list is unread: recorded threads are as T3 answered by id, and no other thread is known"}`);
  }
  if (w.t3.notAsked !== undefined) {
    out.push(`note: ${notAskedWords(w.t3.notAsked.length)}; an item whose threads weren't all asked about shows as ?`);
  }
  out.push(freshness(root));
  return `${out.join("\n")}\n`;
}

/**
 * T3's threads for `braid list --open`'s stale mark (0174/B): over the sign-in first, the `t3` command line as fallback, both
 * within one limit; `prs` as the board's read gives them.
 */
export function readThreads(root: string, github: Github, t3?: T3Runner, signIn?: SignIn | null): Promise<T3> {
  const budget: T3Budget = { left: null };
  const run = t3 === undefined ? cachedT3(budgetedT3(runT3, budget), readCacheMs()) : budgetedT3(t3, budget);
  return withinLimit((signal) => readSnapshot(root, { run, budget, signal, signIn: defaultSignIn(signIn, t3), prs: () => Promise.resolve(prChecksOf(github)) }), T3_LIMIT_MS);
}

/** Why a strand can't be started now, or null when it is ready (what `braid next` and `braid start` share). */
export function notReady(w: World, s: StrandCard): string | null {
  const letter = s.id.slice(5);
  const strand = w.braid.strands.find((x) => x.letter === letter);
  const deps = strand?.brief.dependencies ?? [];
  const blocked = dependencyBlock(deps, (d) => w.cards.get(d)?.status);
  const b = branchState(w.refs, w.braid.number, letter);
  if (strand?.unreadable !== undefined) {
    return `its brief can't be read (${strand.unreadable.reason}); run braid check`;
  } else if (s.status === "Dropped") {
    return "dropped";
  } else if (s.lane === "Done") {
    return "done";
  } else if (s.status === "Backlog") {
    return "Backlog, not ready to run";
  } else if (s.running) {
    return "running";
  } else if (s.pr?.state === "open") {
    return `PR #${s.pr.number} is open (${LANE_LABEL[s.lane]})`;
  } else if (s.status !== "Planned") {
    return `status ${s.status}, no running agent or PR`;
  } else if (blocked !== null) {
    return blocked;
  } else if (b.pushed) {
    return "branch already pushed";
  }
  return null;
}

export async function nextCommand(root: string, args: readonly string[], src: Sources = {}): Promise<string> {
  const number = braidNumber(args, "next");
  const w = await read(root, number, "next", { ...src, braidOf: number });
  if (w.card.strands.length === 0) {
    // A story has no strands to start; it is the item itself, so say where it stands instead of "all strands done".
    const pr = w.card.pr === null ? "no PR" : `PR #${w.card.pr.number} ${w.card.pr.state}`;
    return `none: ${number} is a story (no strands); status ${w.card.status}, ${pr}
${unreadable(w, true)}${freshness(root)}
`;
  }
  const notes: string[] = [];
  for (const s of w.card.strands) {
    if (s.lane === "Done") {
      continue;
    }
    const why = notReady(w, s);
    if (why === null) {
      return `${s.id}  ${s.title}\n${unreadable(w, true)}${freshness(root)}\n`;
    }
    notes.push(`${s.id}: ${why}`);
  }
  const head = notes.length === 0 ? `none: all strands of ${number} are done` : `none ready in ${number}:\n${notes.map((n) => `  ${n}`).join("\n")}`;
  return `${head}\n${unreadable(w, true)}${freshness(root)}\n`;
}
