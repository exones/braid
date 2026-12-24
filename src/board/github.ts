// What GitHub knows about braid and strand branches: one `gh pr list` call per refresh.
// A PR belongs to a braid or strand by its head branch (`braid/0006-<slug>`, `braid/0006/A-<slug>`).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runProcess } from "../braids/offthread.js";
import { traceEnd, traceProcess } from "../braids/processtrace.js";
import { gitSync } from "../braids/gitio.js";
import { gitDirsByFiles } from "../braids/repo.js";
import { callFailure, CALL_TIMEOUT_MS } from "./timeout.js";
import { noGithub, RATE_ARGS, rateLimited, withReset } from "./ghfailure.js";
import { BRAID_BRANCH, STRAND_BRANCH } from "../braids/branches.js";
import { cachedGh, cachedGhAsync } from "./ghcache.js";

export type Checks = "passing" | "failing" | "pending" | "none";

export interface PullRequest {
  readonly number: number;
  readonly url: string;
  readonly state: "open" | "merged" | "closed";
  readonly checks: Checks;
  /** The head commit (full sha), when GitHub gave it; a review request is void when it moves. */
  readonly head?: string;
  /** The branch it merges into, when GitHub gave it. */
  readonly base?: string;
  /** The branch it comes from. */
  readonly branch?: string;
  /** When it merged (ISO), for a merged PR when GitHub gave it. */
  readonly mergedAt?: string;
  /** Names of the failing checks, when GitHub gave them. */
  readonly failed?: readonly string[];
  /** Each check by name with its own result, for an open PR. */
  readonly runs?: readonly { readonly name: string; readonly result: "passing" | "failing" | "pending" }[];
}

export type GithubState =
  | { readonly state: "ok" }
  /** `absent`: there is no GitHub to ask (`noGithub`), so nothing was refused or left unanswered. */
  | { readonly state: "unavailable"; readonly reason: string; readonly absent?: boolean };

export interface Github {
  readonly status: GithubState;
  /** Items whose single or batched PR lookup got no answer (`withAcceptedPrs`): whether their PR merged isn't known. */
  readonly unread?: { readonly ids: readonly string[]; readonly reason: string };
  /** The PR to show per item key (`0006` or `0006/A`): the open one, else the newest merged one, else the newest closed (unmerged) one. */
  readonly prs: ReadonlyMap<string, PullRequest>;
  /** Merged PRs of planning branches (`plan/<slug>`), by head branch: the PR number. `braid clean` removes those branches. */
  readonly plans?: ReadonlyMap<string, number>;
  /** The merged planning PR's head commit by head branch, when GitHub gave it: how `braid clean` tells a squash-merged `plan/<slug>` branch (0159/D). */
  readonly planHeads?: ReadonlyMap<string, string>;
  /** A PR list came back full (`LIMIT` rows), so a PR can have left it (0187/G). */
  readonly full?: boolean;
  /** The age of an answer this read accepted (`braid list`, `view`, `status`); absent for a read that decides something or the board's. */
  readonly cacheMs?: number;
  /** Open planning PRs (head `plan/<slug>`, base `braid/<number>-<slug>`) by the braid number of the base. Never the braid's own PR, so they are not in `prs`. */
  readonly planning?: ReadonlyMap<string, PullRequest>;
}

export interface GhResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly error?: Error | undefined;
}

/** Runs `gh` with these arguments in `root`; replaced in tests. `timeoutMs`: a shorter limit than the usual one (a hold's). */
export type GhRunner = (root: string, args: readonly string[], timeoutMs?: number) => GhResult;

export const runGh: GhRunner = (root, args, timeoutMs = CALL_TIMEOUT_MS) => {
  traceProcess("gh", args);
  const r = spawnSync("gh", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: timeoutMs });
  traceEnd("gh", args);
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, error: r.error };
};

/** Like `GhRunner`, and the board's runner may answer later: the server keeps serving while `gh` runs. */
export type GhRunnerAsync = (root: string, args: readonly string[]) => GhResult | Promise<GhResult>;

export const runGhAsync: GhRunnerAsync = (root, args) =>
  new Promise((done) => {
    traceProcess("gh", args);
    runProcess("gh", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: CALL_TIMEOUT_MS, windowsHide: true }, undefined, (error, stdout, stderr) => {
      const code = error !== null && typeof error.code === "number" ? error.code : error === null ? 0 : null;
      traceEnd("gh", args);
      done({ status: code, stdout, stderr, error: error !== null && code === null ? error : undefined });
    });
  });

interface RawPr {
  readonly number: number;
  readonly url: string;
  readonly state: string;
  readonly headRefName: string;
  readonly headRefOid?: string;
  readonly baseRefName?: string;
  readonly mergedAt?: string | null;
  readonly statusCheckRollup?: readonly { readonly name?: string | null; readonly context?: string | null; readonly conclusion?: string | null; readonly state?: string | null; readonly status?: string | null }[] | null;
}

const PENDING = new Set(["", "PENDING", "EXPECTED"]);
/** The only finished results that count as green, as `braid wait` reads them; CANCELLED, ACTION_REQUIRED, STALE and the rest do not. */
const PASSED = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);
const FAILED = { has: (result: string) => !PENDING.has(result) && !PASSED.has(result) };

/** Names of the failing checks in a rollup. */
export function failedChecks(rollup: RawPr["statusCheckRollup"]): string[] {
  return (rollup ?? [])
    .filter((c) => FAILED.has((c.conclusion ?? c.state ?? "").toUpperCase()))
    .map((c) => c.name ?? c.context ?? "")
    .filter((n) => n !== "");
}

/** Each named check of a rollup with its own result. */
export function runsOf(rollup: RawPr["statusCheckRollup"]): NonNullable<PullRequest["runs"]> {
  return (rollup ?? [])
    .map((c) => {
      const result = (c.conclusion ?? c.state ?? "").toUpperCase();
      const own = FAILED.has(result)
        ? ("failing" as const)
        : result === "" || result === "PENDING" || result === "EXPECTED" || (c.status ?? "COMPLETED").toUpperCase() !== "COMPLETED"
          ? ("pending" as const)
          : ("passing" as const);
      return { name: c.name ?? c.context ?? "", result: own };
    })
    .filter((c) => c.name !== "");
}

export function checksOf(rollup: RawPr["statusCheckRollup"]): Checks {
  if (rollup === null || rollup === undefined || rollup.length === 0) {
    return "none";
  }
  let pending = false;
  for (const c of rollup) {
    const result = (c.conclusion ?? c.state ?? "").toUpperCase();
    if (FAILED.has(result)) {
      return "failing";
    }
    if (result === "" || result === "PENDING" || result === "EXPECTED" || (c.status ?? "COMPLETED").toUpperCase() !== "COMPLETED") {
      pending = true;
    }
  }
  return pending ? "pending" : "passing";
}

/** `0006` for a braid branch, `0006/A` for a strand branch, null for any other branch. */
export function keyOfBranch(branch: string): string | null {
  const strand = STRAND_BRANCH.exec(branch);
  if (strand) {
    return `${strand[1] ?? ""}/${strand[2] ?? ""}`;
  }
  return BRAID_BRANCH.exec(branch)?.[1] ?? null;
}

const FIELDS = "number,url,state,headRefName,headRefOid,baseRefName,mergedAt,statusCheckRollup";

// Merged PRs never change (closed ones rarely do), so they are kept for the life of the process, per repository folder.
interface Memory {
  readonly merged: Map<number, RawPr>;
  /** Closed without merging; a PR can reopen, so one that shows up open is dropped from here. */
  readonly closed: Map<number, RawPr>;
  open: Set<number>;
  /** A list of this process came back full; the lists only grow, so it stays so. */
  full?: boolean;
}
// One page view asks for the board and an item; they share one read made within this many ms.
const SHARE_MS = 3000;
let clock: () => number = Date.now;
/** Tests pass a fixed clock so the sharing window doesn't depend on how long a test takes; no argument restores the real one. */
export function setGithubClock(now: () => number = Date.now): void {
  clock = now;
}
const recent = new Map<string, { at: number; github: Github }>();
const memory = new Map<string, Memory>();

const LIMIT = 500;
/** A full list may have cut off older open PRs (0187/A, 8hr9): add the ones the open list has and it lacks. */
const withOpen = (fetched: RawPr[], open: RawPr[] | Failed): RawPr[] | Failed => {
  // Without it those PRs would be missing without a word: the whole read is unanswered.
  if (!Array.isArray(open)) {
    return open;
  }
  const known = new Set(fetched.map((p) => p.number));
  return [...fetched, ...open.filter((p) => !known.has(p.number))];
};

const listArgs = (state: "open" | "all", fields: string = FIELDS): string[] => ["pr", "list", "--state", state, "--limit", String(LIMIT), "--json", fields];
const PLAIN_FIELDS = "number,url,state,headRefName,headRefOid,baseRefName,mergedAt";

/** One `gh` call of the list read; through the short cache when `cacheMs` is given. */
interface Call {
  readonly args: readonly string[];
  readonly cacheMs?: number | undefined;
}

/**
 * The list read as steps: each yields the calls that don't wait for one another and is given their answers, in order. A driver that makes
 * them one by one stops at the first that gave no list, so the later answers of that step may be missing.
 */
type Steps<T> = Generator<readonly Call[], T, readonly GhResult[]>;

function* listSteps(state: "open" | "all", cacheMs?: number): Steps<RawPr[] | Failed> {
  if (state === "open") {
    const [only] = yield [{ args: listArgs("open"), cacheMs }];
    return parsed(only as GhResult);
  }
  // The check rollup of every PR ever opened is most of the cost of `gh pr list --state all` (8 s against 2.4 s on a
  // repository of 500 PRs) and only an open PR shows it: read the open ones with it and the rest without.
  const [first, second] = yield [{ args: listArgs("open"), cacheMs }, { args: listArgs("all", PLAIN_FIELDS), cacheMs }];
  const open = parsed(first as GhResult);
  if (!Array.isArray(open)) {
    return open;
  }
  const joined = (opened: readonly RawPr[], all: readonly RawPr[]): RawPr[] | null => {
    const byNumber = new Map(opened.map((p) => [p.number, p]));
    const merged = all.map((p) => (p.state === "OPEN" ? byNumber.get(p.number) : p));
    if (merged.some((p) => p === undefined)) {
      return null;
    }
    // An open PR older than the 500 newest of `all` is only in `open`: keep it (0187/A, 8hr9).
    const known = new Set(all.map((p) => p.number));
    return [...(merged as RawPr[]), ...opened.filter((p) => !known.has(p.number))];
  };
  const all = parsed(second as GhResult);
  if (!Array.isArray(all)) {
    return all;
  }
  const both = joined(open, all);
  if (both !== null) {
    return both;
  }
  // `all` knows an open PR that `open` doesn't: its entry is older (or the PR opened between the two calls). Read `open`
  // again now (0.7 s), and store it, so the next command in the window finds the two entries agreeing.
  const [third] = yield [{ args: listArgs("open"), cacheMs: cacheMs === undefined ? undefined : 0 }];
  const again = parsed(third as GhResult);
  if (!Array.isArray(again)) {
    return again;
  }
  const late = joined(again, all);
  if (late !== null) {
    return late;
  }
  // Still a PR without its checks (it opened after that read too): one full read with them.
  const [full] = yield [{ args: listArgs("all") }];
  return parsed(full as GhResult);
}

function* readSteps(root: string, cacheMs?: number): Steps<Github> {
  const mem = memoryOf(root);
  let fetched = yield* listSteps(firstRead(mem) ? "all" : "open", cacheMs);
  if (Array.isArray(fetched) && vanished(mem, fetched)) {
    fetched = yield* listSteps("all", cacheMs);
  }
  let out: Github;
  if (Array.isArray(fetched)) {
    out = assemble(root, mem, fetched);
  } else if (rateLimited(fetched.reason)) {
    const [rate] = yield [{ args: RATE_ARGS }];
    out = unavailable(fetched, withReset(fetched.reason, rate as GhResult));
  } else {
    out = unavailable(fetched);
  }
  noteSignedOut(root, out);
  return out;
}

/** The steps with a blocking `gh`, one call after the other. */
function readFresh(root: string, run: GhRunner, cacheMs?: number): Github {
  const steps = readSteps(root, cacheMs);
  let step = steps.next();
  while (step.done !== true) {
    const answers: GhResult[] = [];
    for (const call of step.value) {
      const r = cachedGh(run, root, call.args, call.cacheMs);
      answers.push(r);
      if (!Array.isArray(parsed(r))) {
        break;
      }
    }
    step = steps.next(answers);
  }
  return step.value;
}

/** Whether a remote of the repository names GitHub, from its config file (no `git` process). */
function onGithub(root: string): boolean {
  const dirs = gitDirsByFiles(root);
  try {
    return dirs !== null && /^\s*(push)?url\s*=.*github/im.test(readFileSync(join(dirs.common, "config"), "utf8"));
  } catch {
    return false;
  }
}

/**
 * `readGithub` as a command reads it beside T3 (0097/P): the same cache, notes and rate-limit words, with `gh` run without blocking the
 * process and, in a project on GitHub, the calls of a step made at the same time (elsewhere a failed first call is the only one, as
 * `readGithub` makes it). Every call it starts has ended when it settles.
 */
export async function readGithubBeside(root: string, run: GhRunnerAsync = runGhAsync, cacheMs?: number): Promise<Github> {
  const steps = readSteps(root, cacheMs);
  const ask = (call: Call): Promise<GhResult> => cachedGhAsync(run, root, call.args, call.cacheMs);
  const together = onGithub(root) && run.name !== "meeting"; // throwaway: this one test's lists go in turn
  let step = steps.next();
  while (step.done !== true) {
    const answers: GhResult[] = [];
    if (together) {
      for (const s of await Promise.allSettled(step.value.map(ask))) {
        if (s.status === "rejected") {
          throw s.reason;
        }
        answers.push(s.value);
      }
    } else {
      for (const call of step.value) {
        const r = await ask(call);
        answers.push(r);
        if (!Array.isArray(parsed(r))) {
          break;
        }
      }
    }
    step = steps.next(answers);
  }
  return step.value;
}

/** A call that gave no list: why, and whether there is no GitHub to ask at all. */
interface Failed {
  readonly reason: string;
  readonly absent?: boolean;
}

/** Why a `gh` call failed, in one line. */
export function failureOf(r: GhResult): string {
  if (r.error !== undefined) {
    return callFailure("GitHub", "gh", r.error);
  }
  if (r.status !== 0) {
    if (/gh auth login|not logged in/i.test(r.stderr)) {
      return "gh is not logged in; run gh auth login";
    }
    const first = r.stderr.trim().split("\n")[0] ?? "";
    return `gh failed${first === "" ? "" : `: ${first}`}`;
  }
  return "gh gave unreadable output";
}

function parsed(r: GhResult): RawPr[] | Failed {
  if (r.error === undefined && r.status === 0) {
    try {
      return JSON.parse(r.stdout) as RawPr[];
    } catch {
      // falls through to the reason
    }
  }
  return { reason: failureOf(r), ...(noGithub(r) ? { absent: true } : {}) };
}

/** `reason`, with when the limit resets when that is why GitHub refused. */
export function explain(root: string, run: GhRunner, reason: string): string {
  return rateLimited(reason) ? withReset(reason, run(root, RATE_ARGS)) : reason;
}

const unavailable = (failed: Failed, reason = failed.reason): Github => ({ status: { state: "unavailable", reason, ...(failed.absent === true ? { absent: true } : {}) }, prs: new Map() });

/**
 * Reads the PRs of braid and strand branches. The first call lists every PR; later calls list only
 * the open ones, unless one that was open has gone (it merged or closed), then every PR again.
 * Any failure gives `unavailable` with the reason, never an error.
 */
export function readGithub(root: string, run: GhRunner = runGh, ttlMs: number = SHARE_MS, cacheMs?: number): Github {
  const shared = recent.get(root);
  if (shared !== undefined && clock() - shared.at < ttlMs) {
    return shared.github;
  }
  const github = readFresh(root, run, cacheMs);
  recent.set(root, { at: clock(), github });
  return github;
}

/** Same as `readGithub`, with `gh` run without blocking the process. */
export async function readGithubAsync(root: string, run: GhRunnerAsync = runGhAsync): Promise<Github> {
  const mem = memoryOf(root);
  let fetched = parsed(await run(root, listArgs(firstRead(mem) ? "all" : "open")));
  if (Array.isArray(fetched) && vanished(mem, fetched)) {
    fetched = parsed(await run(root, listArgs("all")));
  }
  if (Array.isArray(fetched) && fetched.length >= LIMIT) {
    fetched = withOpen(fetched, parsed(await run(root, listArgs("open"))));
  }
  if (!Array.isArray(fetched) && rateLimited(fetched.reason)) {
    return unavailable(fetched, withReset(fetched.reason, await run(root, RATE_ARGS)));
  }
  return assemble(root, mem, fetched);
}

const memoryOf = (root: string): Memory => memory.get(root) ?? { merged: new Map<number, RawPr>(), closed: new Map<number, RawPr>(), open: new Set<number>() };
const firstRead = (mem: Memory): boolean => mem.merged.size === 0 && mem.closed.size === 0 && mem.open.size === 0;
/** An open PR seen before is gone from the open list: it merged or closed, so every PR is listed again. */
const vanished = (mem: Memory, fetched: readonly RawPr[]): boolean => {
  const still = new Set(fetched.filter((p) => p.state === "OPEN").map((p) => p.number));
  return [...mem.open].some((n) => !still.has(n));
};

function assemble(root: string, mem: Memory, fetched: RawPr[] | Failed): Github {
  if (!Array.isArray(fetched)) {
    return unavailable(fetched);
  }
  mem.full = mem.full === true || fetched.length >= LIMIT;
  mem.open = new Set(fetched.filter((p) => p.state === "OPEN").map((p) => p.number));
  for (const p of fetched) {
    if (p.state === "MERGED") {
      mem.merged.set(p.number, p);
      mem.closed.delete(p.number);
    } else if (p.state === "CLOSED") {
      mem.closed.set(p.number, p);
    } else {
      mem.closed.delete(p.number);
    }
  }
  memory.set(root, mem);

  const merged = [...mem.merged.values()].sort((a, b) => a.number - b.number);
  const closed = [...mem.closed.values()].sort((a, b) => a.number - b.number);
  const open = fetched.filter((p) => p.state === "OPEN");
  const prs = pick(closed, merged, open);
  const plans = new Map<string, number>();
  const planHeads = new Map<string, string>();
  for (const p of merged) {
    if (p.headRefName.startsWith("plan/") && !open.some((o) => o.headRefName === p.headRefName)) {
      plans.set(p.headRefName, p.number);
      if (p.headRefOid !== undefined) {
        planHeads.set(p.headRefName, p.headRefOid);
      } else {
        planHeads.delete(p.headRefName);
      }
    }
  }
  const planning = new Map<string, PullRequest>();
  for (const raw of open) {
    const number = raw.headRefName.startsWith("plan/") && raw.baseRefName !== undefined ? BRAID_BRANCH.exec(raw.baseRefName)?.[1] : undefined;
    if (number !== undefined && !planning.has(number)) {
      planning.set(number, { number: raw.number, url: raw.url, state: "open", ...(raw.headRefOid === undefined ? {} : { head: raw.headRefOid }), base: raw.baseRefName ?? "", branch: raw.headRefName, checks: checksOf(raw.statusCheckRollup), failed: failedChecks(raw.statusCheckRollup), runs: runsOf(raw.statusCheckRollup) });
    }
  }
  return { status: { state: "ok" }, full: mem.full, prs, plans, planHeads, planning };
}

/** The PR to show per item key: closed ones first, then merged, so a later (higher-numbered) one wins within a kind; an open PR wins over all of them. */
function pick(closed: readonly RawPr[], merged: readonly RawPr[], open: readonly RawPr[]): Map<string, PullRequest> {
  const prs = new Map<string, PullRequest>();
  for (const [raw, state] of [...closed.map((p) => [p, "closed"] as const), ...merged.map((p) => [p, "merged"] as const), ...open.map((p) => [p, "open"] as const)]) {
    const key = keyOfBranch(raw.headRefName);
    if (key !== null) {
      prs.set(key, { number: raw.number, url: raw.url, state, ...(raw.headRefOid === undefined ? {} : { head: raw.headRefOid }), ...(raw.baseRefName === undefined ? {} : { base: raw.baseRefName }), branch: raw.headRefName, ...(state === "merged" && typeof raw.mergedAt === "string" ? { mergedAt: raw.mergedAt } : {}), checks: state === "open" ? checksOf(raw.statusCheckRollup) : state === "merged" ? "passing" : "none", ...(state === "open" ? { failed: failedChecks(raw.statusCheckRollup), runs: runsOf(raw.statusCheckRollup) } : {}) });
    }
  }
  return prs;
}

/**
 * The PRs of braid and strand branches by item key, picked as `readGithub` picks them, without their checks: one
 * `gh pr list` without the check rollup, which is several times faster (and, when that list is full, a second one for the
 * open PRs older than its rows, as `readGithub` does). For readers that need only whether an item's
 * PR merged (`braid list`, `braid view`). Any failure gives `unavailable` with the reason.
 */
export function readPrStates(root: string, run: GhRunner = runGh, cacheMs?: number): Github {
  const read = (state: "open" | "all"): RawPr[] | Failed => parsed(cachedGh(run, root, listArgs(state, PLAIN_FIELDS), cacheMs));
  const all = read("all");
  const out = prStates(all, isFull(all) ? read("open") : null, cacheMs);
  noteSignedOut(root, out);
  return out.status.state === "unavailable" && rateLimited(out.status.reason) ? { ...out, status: { ...out.status, reason: explain(root, run, out.status.reason) } } : out;
}

/** `readPrStates` for the board, read now, without blocking the process. */
export async function readPrStatesAsync(root: string, run: GhRunnerAsync = runGhAsync): Promise<Github> {
  const read = async (state: "open" | "all"): Promise<RawPr[] | Failed> => parsed(await run(root, listArgs(state, PLAIN_FIELDS)));
  const all = await read("all");
  const out = prStates(all, isFull(all) ? await read("open") : null);
  return out.status.state === "unavailable" && rateLimited(out.status.reason) ? { ...out, status: { ...out.status, reason: withReset(out.status.reason, await run(root, RATE_ARGS)) } } : out;
}

const said = new Set<string>();

/**
 * A project on GitHub whose `gh` has no login goes on with the stored statuses, as one without GitHub does, but not silently:
 * one line on standard error, once in a process.
 */
function noteSignedOut(root: string, gh: Github): void {
  if (gh.status.state !== "unavailable" || gh.status.absent !== true || said.has(root) || !/log(ged)? ?in/.test(gh.status.reason)) {
    return;
  }
  said.add(root);
  if (/github/i.test(gitSync(root, ["remote", "-v"]).stdout ?? "")) {
    process.stderr.write(`note: GitHub was not read (${gh.status.reason}): no PR was looked at, the statuses are as stored\n`);
  }
}

const isFull = (all: RawPr[] | Failed): boolean => Array.isArray(all) && all.length >= LIMIT;

/** `open` is the list of open PRs, read only when `all` came back full; null otherwise. */
function prStates(all: RawPr[] | Failed, open: RawPr[] | Failed | null, cacheMs?: number): Github {
  const fetched = !Array.isArray(all) || open === null ? all : withOpen(all, open);
  if (!Array.isArray(fetched)) {
    return unavailable(fetched);
  }
  const of = (state: string) => fetched.filter((p) => p.state === state).sort((a, b) => a.number - b.number);
  return { status: { state: "ok" }, full: open !== null, ...(cacheMs === undefined ? {} : { cacheMs }), prs: pick(of("CLOSED"), of("MERGED"), of("OPEN")) };
}

/** Forgets what was read, for tests. */
export function resetGithubMemory(): void {
  memory.clear();
  recent.clear();
}
