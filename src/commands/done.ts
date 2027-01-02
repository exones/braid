// `braid accept <id> [--head <sha>] [--merge]`: the coordinator accepts an item at its reviewed head (decision D43).
// The acceptance is an `accepted` event on the record branch (src/braids/lifecycle.ts), and the merge a `done` event there
// (0174/A), so nothing is committed on a PR's branch and its head never moves (0075/B). A strand's braid log entry
// (`--log`) is still committed on the braid branch after its merge. Every refusal names the condition that failed,
// and nothing is written before all checks pass.
import { requireAnswered } from "../board/ghfailure.js";
import { finished } from "../braids/brief.js";
import { markNoChange } from "../trace/nochange.js";
import { gitSync } from "../braids/gitio.js";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkedFrom, evidenceFrom, isChecked, reportProblem } from "../braids/evidence.js";
import { availablePresets, DEFAULT_PRESET, judgedPreset, parsePreset, projectDefault, resolvePreset, type ResolvedPreset } from "../braids/autonomy.js";
import { effectiveAutonomy, effectiveText, parsePlan, planPath, programmeOf, type Plan } from "../braids/plan.js";
import { acceptedDoneChange, countedMerge, loadLifecycle, recordDone, recordEvent, type LifeEvent } from "../braids/lifecycle.js";
import { appendLog, now, threadShort } from "../braids/logs.js";
import { fetchBranch, writeBranch } from "../braids/gitbranch.js";
import { pausedOrHeld } from "../braids/holds.js";
import { checkPublicText } from "../braids/private-text.js";
import { readPlansSync } from "../board/plans.js";
import { awaited, awaitedOn, changed, closedFiles, closeRequest, handleOf, heldLine, loadRecord, owed, REASONS, REQUESTS, REQUESTS_BRANCH, type Ending, type Request } from "../braids/requests.js";
import { userSees } from "../board/pm.js";
import type { T3Thread } from "../board/t3.js";
import { assertReadable, fsTree, loadBraids, LOG_FILE } from "../braids/store.js";
import { explain, runGh, runGhAsync, runsOf, type GhResult, type GhRunner, type GhRunnerAsync } from "../board/github.js";
import { timedOut } from "../board/timeout.js";
import { UsageError } from "./usage-error.js";
import { ciAll, ciChecks, read, type Sources, type World } from "./coordinate.js";
import { parse, readText, str } from "./edit.js";
import { runMergeGate } from "./mergegate.js";
import { draftSkippers, skippedChecks } from "./pr-wait.js";
import { mainBranch, worktrees } from "./start.js";

const REMOTE = "origin";

export interface DoneOptions extends Sources {
  /** The merge gate's time limit in ms; replaced in tests. */
  readonly gateMs?: number;
  /** The wait between reads of an unknown mergeability, in ms; replaced in tests. */
  readonly sleep?: (ms: number) => Promise<void>;
  /** Says what a wait is for (the CLI writes it to stderr), so no stretch of it is silent: a line before each wait for GitHub's mergeability (0159/F). */
  readonly progress?: (line: string) => void;
  /** The clock `--programme` reads the programme's autonomy at; replaced in tests. */
  readonly now?: () => Date;
}

export interface PrView {
  readonly number: number;
  readonly url: string;
  readonly state: string;
  readonly baseRefName: string;
  readonly headRefName: string;
  readonly headRefOid: string;
  readonly mergeable: string;
  readonly statusCheckRollup?: Parameters<typeof runsOf>[0];
}

export function git(cwd: string, args: readonly string[]) {
  return gitSync(cwd, args);
}

export function must(cwd: string, args: readonly string[], what: string): string {
  const r = git(cwd, args);
  if (r.status !== 0) {
    throw new UsageError(`${what}: ${(r.stderr || r.stdout).trim()}`);
  }
  return r.stdout.trim();
}

/** Whether `gh` only reads with these arguments. Anything else, a merge or a comment, is not. */
const onlyReads = (args: readonly string[]): boolean =>
  (args[0] === "pr" && (args[1] === "view" || args[1] === "list" || args[1] === "checks")) ||
  (args[0] === "api" && args[1] === "graphql" && args.some((a) => a.startsWith("query=query"))) ||
  (args[0] === "api" && args.length === 2);

const again = (r: GhResult, args: readonly string[]): boolean => r.error !== undefined && timedOut(r.error) && onlyReads(args);

/** `run`, with a read that timed out tried once more (idea 2026-12-23-93kv). A write is never repeated. */
export const retryingReads = (run: GhRunner): GhRunner => (root, args) => {
  const r = run(root, args);
  return again(r, args) ? run(root, args) : r;
};

/**
 * `retryingReads` for the list read, which runs beside T3's and may ask both its lists at once: the list of all PRs is tried again only
 * if that of the open ones answered, so a GitHub that doesn't answer costs one call more than the lists in turn, not two (0097/P).
 */
const retryingReadsBeside = (run: GhRunnerAsync): GhRunnerAsync => {
  let open: Promise<GhResult> | undefined;
  return (root, args) => {
    const state = args[0] === "pr" && args[1] === "list" ? args[args.indexOf("--state") + 1] : undefined;
    const answer = (async () => {
      const r = await run(root, args);
      if (!again(r, args)) {
        return r;
      }
      const first = state === "all" ? await open : undefined;
      return first !== undefined && (first.error !== undefined || first.status !== 0) ? r : run(root, args);
    })();
    if (state === "open") {
      open = answer;
    }
    return answer;
  };
};

export function gh(run: GhRunner, root: string, args: readonly string[], what: string): string {
  const r = run(root, args);
  if (r.error !== undefined || r.status !== 0) {
    throw new UsageError(`${what}: ${explain(root, run, (r.stderr || r.error?.message || "gh failed").trim().split("\n")[0] ?? "")}`);
  }
  return r.stdout;
}

export function view(run: GhRunner, root: string, pr: number, repo: string | null = null): PrView {
  const out = gh(run, root, ["pr", "view", String(pr), ...(repo === null ? [] : ["--repo", repo]), "--json", "number,url,state,baseRefName,headRefName,headRefOid,mergeable,statusCheckRollup"], `can't read PR #${pr}`);
  try {
    return JSON.parse(out) as PrView;
  } catch {
    throw new UsageError(`can't read PR #${pr}: gh gave unreadable output`);
  }
}

/** Reads after the first, and the wait before each, while GitHub reports `mergeable: UNKNOWN` (it computes that lazily after a push): about 21 s in all. */
const MERGEABLE_READS = 7;
const MERGEABLE_WAIT_MS = 3000;

/** The PR as `view` reads it, read again a few times while GitHub hasn't worked out whether it is mergeable. */
export async function viewSettled(run: GhRunner, root: string, pr: number, sleep: (ms: number) => Promise<void> = (ms) => new Promise((done) => setTimeout(done, ms)), progress?: (line: string) => void): Promise<PrView> {
  let seen = view(run, root, pr);
  for (let i = 0; i < MERGEABLE_READS && seen.state === "OPEN" && seen.mergeable === "UNKNOWN"; i++) {
    // One line per wait (3 s each): GitHub computes mergeability lazily after a push and the wait can last about 21 s.
    progress?.(`waiting for GitHub to work out whether PR #${pr} is mergeable (read ${i + 2} of ${MERGEABLE_READS + 1})`);
    await sleep(MERGEABLE_WAIT_MS);
    seen = view(run, root, pr);
  }
  return seen;
}

/** Whether the brief has a box section at all: a brief without one is refused, not passed. */
export function hasBoxSection(brief: string): boolean {
  return /^##\s+(completion|acceptance|definition of done)\s*$/im.test(brief);
}

/** Unticked boxes under Completion (or the older Acceptance and Definition of done); a box naming CI is left out, since braid accept checks CI itself. */
export function openBoxes(brief: string): string[] {
  const open: string[] = [];
  let inside = false;
  for (const line of brief.split(/\r?\n/)) {
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading !== null) {
      inside = /^(completion|acceptance|definition of done)$/i.test(heading[1] ?? "");
      continue;
    }
    const box = /^\s*[-*]\s+\[ \]\s+(.*)$/.exec(line);
    if (inside && box !== null && !/\bCI\b/.test(box[1] ?? "")) {
      open.push((box[1] ?? "").trim());
    }
  }
  return open;
}

/** Where braid looks past a head without checks: the commits since the newest all-green one. */
export interface CheckHistory {
  readonly root: string;
  readonly run: GhRunner;
  /** Receives a line naming the green commit when a head passes on it. */
  readonly notes?: string[];
}

/** The `ci` checks of one commit as a rollup, or null when GitHub can't say. */
export function commitChecks(h: CheckHistory, sha: string): { name: string; status: string; conclusion: string; startedAt?: string; completedAt?: string }[] | null {
  const r = h.run(h.root, ["api", `repos/{owner}/{repo}/commits/${sha}/check-runs`]);
  if (r.error !== undefined || r.status !== 0) {
    return null;
  }
  try {
    const runs = (JSON.parse(r.stdout) as { check_runs?: { name: string; status?: string; conclusion?: string | null; started_at?: string | null; completed_at?: string | null }[] }).check_runs ?? [];
    // Newest run first, so a name's first entry is its newest run (a re-run replaces the older one).
    return runs
      .map((c) => ({ name: c.name, status: (c.status ?? "completed").toUpperCase(), conclusion: (c.conclusion ?? "").toUpperCase(), ...(c.started_at ? { startedAt: c.started_at } : {}), ...(c.completed_at ? { completedAt: c.completed_at } : {}) }))
      .sort((a, b) => Date.parse(b.startedAt ?? "") - Date.parse(a.startedAt ?? "") || 0);
  } catch {
    return null;
  }
}

export const LOOKBACK = 50;

/**
 * The one definition of "braids-only commits inherit green": the newest commit on the first-parent line of `ref`
 * whose diff against its first parent touches a file outside `braids/` and `epics/` (the CI commit), and the
 * braids-only commits above it, newest first. Null when there is none within the look-back. `braid accept` and
 * `braid wait` both use it; CI's fast path (.github/workflows/ci.yml) is its own copy for the runner.
 */
export function ciCommit(root: string, ref: string): { sha: string; skipped: string[] } | null {
  const list = git(root, ["rev-list", "--first-parent", `--max-count=${LOOKBACK}`, "--parents", ref]);
  if (list.status !== 0) {
    throw new UsageError(`can't read ${ref}: ${list.stderr.trim()}`);
  }
  const skipped: string[] = [];
  for (const line of list.stdout.split(/\r?\n/).filter((l) => l !== "")) {
    const [sha = "", parent] = line.split(" ");
    if (parent === undefined) {
      return { sha, skipped };
    }
    const files = git(root, ["diff", "--name-only", parent, sha]);
    if (files.status !== 0) {
      throw new UsageError(`can't read the changes of ${sha.slice(0, 7)}: ${files.stderr.trim()}`);
    }
    if (files.stdout.split(/\r?\n/).some((f) => f !== "" && !f.startsWith("braids/") && !f.startsWith("epics/"))) {
      return { sha, skipped };
    }
    skipped.push(sha);
  }
  return null;
}

/** The newest commit below the head, down to its CI commit (`ciCommit`), whose `ci` checks are all green; else null. */
function greenBelow(names: readonly string[], pr: PrView, h: CheckHistory, all: boolean): string | null {
  let found: { sha: string; skipped: string[] } | null;
  try {
    found = ciCommit(h.root, pr.headRefOid);
  } catch {
    return null;
  }
  if (found === null) {
    return null;
  }
  for (const sha of [...found.skipped.slice(1), ...(found.skipped.length > 0 ? [found.sha] : [])]) {
    const rollup = commitChecks(h, sha);
    const runs = runsOf(rollup ?? undefined);
    if (rollup !== null && (all ? runs.length > 0 && runs.every((r) => r.result === "passing") : names.every((n) => runs.find((r) => r.name === n)?.result === "passing"))) {
      return sha;
    }
  }
  return null;
}

/** A refusal's text for `checksProblem`'s why: `ci: all` or `[]` with nothing reported also says how to name the checks, in case the PR gets no CI at all (`braid accept`, `braid handover`). */
export function checksRefusal(why: string): string {
  return /^ci: all, but no check is reported/.test(why) ? `${why} (ci: [] reads as all); if this PR gets no CI, name the checks to wait for in BRAID.md (ci: checks: [<names>])` : why;
}

/** Why the `ci` checks of BRAID.md aren't green on this PR's head, or null; `pending` tells waiting from failing. With `history`, a head with missing or pending checks that only adds `braids/` changes on top of a green commit passes, and a line naming that commit goes to `history.notes`. */
export function checksProblem(names: readonly string[], pr: PrView, history?: CheckHistory, all = false): { why: string; pending: boolean } | null {
  const runs = runsOf(pr.statusCheckRollup);
  if (all || names.length === 0) {
    const bad = runs.filter((r) => r.result !== "passing");
    // `ci: all` needs at least one reported check; one that hasn't appeared yet is pending, as a pending run is.
    const problem = all && runs.length === 0
      ? { why: `ci: all, but no check is reported on ${pr.headRefOid.slice(0, 7)}`, pending: true }
      : bad.length === 0 ? null : { why: `checks not green: ${bad.map((r) => `${r.name} ${r.result}`).join(", ")}`, pending: bad.every((r) => r.result === "pending") };
    if (all && problem?.pending === true && history !== undefined) {
      const green = greenBelow(names, pr, history, true);
      if (green !== null) {
        history.notes?.push(`checks skipped on ${pr.headRefOid.slice(0, 7)}: only braids/ changed since ${green.slice(0, 7)}, which is green`);
        return null;
      }
    }
    return problem;
  }
  const bad = names.map((n) => ({ name: n, result: runs.find((r) => r.name === n)?.result ?? "pending" })).filter((r) => r.result !== "passing");
  if (bad.length === 0) {
    return null;
  }
  const problem = { why: `ci checks not green on ${pr.headRefOid.slice(0, 7)}: ${bad.map((r) => `${r.name} ${r.result}`).join(", ")}`, pending: bad.every((r) => r.result === "pending") };
  if (history !== undefined && problem.pending) {
    const green = greenBelow(names, pr, history, false);
    if (green !== null) {
      history.notes?.push(`checks skipped on ${pr.headRefOid.slice(0, 7)}: only braids/ changed since ${green.slice(0, 7)}, which is green`);
      return null;
    }
  }
  return problem;
}

interface Target {
  readonly id: string;
  readonly key: string;
  readonly letter: string | null;
  /** Folder of the item, relative to the root. */
  readonly folder: string;
  /** The braid branch (`braid/<number>-<slug>`). */
  readonly braidBranch: string;
}

function target(w: World, letter: string | null): Target {
  const slug = /^braids\/\d{4}-(.+)$/.exec(w.braid.folder)?.[1] ?? "";
  const braidBranch = `braid/${w.braid.number}-${slug}`;
  if (letter === null) {
    return { id: w.braid.number, key: w.braid.number, letter, folder: w.braid.folder, braidBranch };
  }
  const strand = w.braid.strands.find((s) => s.letter === letter);
  if (strand === undefined) {
    throw new UsageError(`no strand ${w.braid.number}/${letter}`);
  }
  assertReadable(strand);
  const id = `${w.braid.number}/${letter}`;
  return { id, key: id, letter, folder: strand.folder, braidBranch };
}

/** The checks every open PR must pass before braid accept merges it or stamps it. */
function ready(root: string, run: GhRunner, w: World, t: Target, pr: PrView, head: string): string {
  const base = t.letter === null ? mainBranch(root) : t.braidBranch;
  const fail = (why: string) => {
    throw new UsageError(`${t.id} not accepted: ${why}; nothing changed`);
  };
  if (pr.baseRefName !== base) {
    fail(`PR #${pr.number} goes into ${pr.baseRefName}, not ${base}`);
  }
  if (!pr.headRefOid.startsWith(head.toLowerCase())) {
    fail(`PR #${pr.number}'s head is ${pr.headRefOid.slice(0, 7)}, not the reviewed ${head} (show the user what changed)`);
  }
  // The head's commits are needed below (the braids-only walk, the brief and report at the head).
  must(root, ["fetch", "-q", REMOTE, `+refs/heads/${pr.headRefName}:refs/remotes/${REMOTE}/${pr.headRefName}`], `can't fetch ${pr.headRefName}`);
  const notes: string[] = [];
  const checks = checksProblem(ciChecks(root), pr, { root, run, notes }, ciAll(root));
  if (checks !== null) {
    fail(checksRefusal(checks.why));
  }
  if (pr.mergeable !== "MERGEABLE") {
    fail(pr.mergeable === "CONFLICTING" ? `PR #${pr.number} has conflicts` : pr.mergeable === "UNKNOWN" ? "GitHub hasn't computed mergeability yet; try again in a minute" : `GitHub has not worked out whether PR #${pr.number} is mergeable (${pr.mergeable}); retry shortly`);
  }
  // Only agents braid started count; the coordinator's own thread is no agent of any item. Without T3's thread list, a recorded one that T3 says runs
  // is named too (0097/K).
  const running: Pick<T3Thread, "id" | "role" | "title"> | undefined = (w.t3.threads.get(t.key) ?? [])[0] ?? w.t3.byId?.get(t.key)?.find((x) => x.status === "running");
  if (running !== undefined) {
    fail(`a ${{ worker: "worker", reviewer: "review", researcher: "research" }[running.role]} thread for ${t.key} is still running (${running.id}${running.title === undefined ? "" : `, "${running.title}"`})`);
  }
  if (w.t3.status.state !== "ok") {
    fail(`T3 could not be read (${w.t3.status.reason}), so a running worker can't be ruled out`);
  }
  const at = (path: string) => git(root, ["show", `${pr.headRefOid}:${path}`]);
  const brief = at(`${t.folder}/brief.md`);
  if (brief.status !== 0) {
    fail(`${t.folder}/brief.md is missing at ${pr.headRefOid.slice(0, 7)}`);
  }
  if (!hasBoxSection(brief.stdout)) {
    fail(`${t.folder}/brief.md has no Completion section (nor Acceptance or Definition of done) at ${pr.headRefOid.slice(0, 7)}`);
  }
  const open = openBoxes(brief.stdout);
  if (open.length > 0) {
    fail(`unticked boxes at ${pr.headRefOid.slice(0, 7)}: ${open.join("; ")}`);
  }
  const report = at(`${t.folder}/report.md`);
  if (report.status !== 0) {
    fail(`no report.md at ${pr.headRefOid.slice(0, 7)}`);
  }
  const evidence = evidenceFrom(fsTree(root));
  if (evidence.error !== null) {
    fail(evidence.error);
  }
  const problem = isChecked(t.id, evidence.from) ? reportProblem(report.stdout) : null;
  if (problem !== null) {
    fail(`report.md at ${pr.headRefOid.slice(0, 7)} ${problem} ${checkedFrom(evidence.from)}`);
  }
  if (t.letter === null) {
    // A strand is Done once its PR merged (or by an older stored Done), as every reader sees it; a dropped one is finished with too.
    const notDone = w.card.strands.filter((s) => !finished(s.status)).map((s) => s.id);
    if (notDone.length > 0) {
      fail(`strands not Done: ${notDone.join(", ")}`);
    }
  }
  return notes.map((n) => `${n}
`).join("");
}


/** What an acceptance records: the reviewed head, the review comment's link, the coordinator's thread. */
interface Acceptance {
  readonly id: string;
  readonly head: string;
  readonly review: string;
  readonly thread: string;
  /** A `--programme` merge: the programme, its preset and its until-time at the merge. */
  readonly programme?: ProgrammeMerge;
}

/** The acceptance line, with the programme as the record holds it (`pm/demo on free`). */
function acceptedLineOf(a: { id: string; head: string; review: string; thread: string; programme?: string | undefined }): string {
  return `Accepted: ${a.id} at ${a.head.slice(0, 7)}; review: ${a.review}; coordinator thread ${a.thread}${a.programme === undefined ? "" : `; merged under programme ${a.programme}`}.`;
}

function acceptedLine(a: Acceptance): string {
  return acceptedLineOf({ ...a, programme: a.programme === undefined ? undefined : programmeText(a.programme) });
}

/** Posts the acceptance on the PR; a failure is a warning line, since the acceptance is already recorded. */
function comment(run: GhRunner, root: string, pr: number, a: Acceptance): string {
  const r = run(root, ["pr", "comment", String(pr), "--body", acceptedLine(a)]);
  return r.error !== undefined || r.status !== 0 ? `warning: the PR comment was not posted (${(r.stderr || r.error?.message || "gh failed").trim().split("\n")[0] ?? ""})\n` : "";
}

const acceptedEvent = (a: Acceptance): LifeEvent => ({ kind: "accepted", at: new Date().toISOString(), head: a.head, review: a.review, thread: a.thread, ...(a.programme === undefined ? {} : { programme: programmeText(a.programme) }) });

/** How an accept ends a request of the item that the user never saw: a review is met, anything else withdrawn. */
const acceptedEnding = (r: Request): Ending => (r.kind === "review" ? { state: "met", who: "coordinator", text: "accepted" } : { state: "withdrawn", who: "coordinator", text: "the item is accepted" });

/** Records the `accepted` event on the record branch; a push that failed is a warning line (the next write pushes it). */
function recordAccepted(root: string, t: Target, a: Acceptance): string {
  const r = recordEvent(root, t.id, acceptedEvent(a));
  return r.warning === null ? "" : `warning: ${r.warning}\n`;
}

/**
 * The merge commit and time of a merged PR, as GitHub gives them; null each when it can't be read (the `done` event keeps
 * the PR number; an unknown time doesn't lift a Done item moved back, `doneBlocked`).
 */
function mergeOf(run: GhRunner, root: string, pr: number): { merge: string | null; mergedAt: string | null } {
  const none = { merge: null, mergedAt: null };
  const r = run(root, ["pr", "view", String(pr), "--json", "mergeCommit,mergedAt"]);
  if (r.error !== undefined || r.status !== 0) {
    return none;
  }
  try {
    const v = JSON.parse(r.stdout) as { mergeCommit?: { oid?: unknown } | null; mergedAt?: unknown };
    const oid = v.mergeCommit?.oid;
    return { merge: typeof oid === "string" && /^[0-9a-f]{40}$/.test(oid) ? oid : null, mergedAt: typeof v.mergedAt === "string" ? v.mergedAt : null };
  } catch {
    return none;
  }
}

/** Records Done on the record after the item's PR merged (0174/A): `wrote` false when the record carried it already. */
function recordMerged(run: GhRunner, root: string, t: Target, pr: number, thread: string): { line: string; wrote: boolean } {
  const r = recordDone(root, t.id, pr, { ...mergeOf(run, root, pr), thread });
  return { line: r.warning === null ? "" : `warning: ${r.warning}\n`, wrote: r.commit !== null };
}

/**
 * A merged strand's record in one write (0097/N): `accepted` (unless `a` is null: recorded already), `done`, and the requests the accept
 * closes. A write that throws after the merge says so; running accept again records what is missing.
 */
function recordStrand(run: GhRunner, root: string, t: Target, pr: number, thread: string, a: Acceptance | null, holds: (r: Request) => boolean, again: string): { line: string; wrote: boolean } {
  const accepted = a === null ? null : acceptedEvent(a);
  let done = false;
  try {
    const merged = { ...mergeOf(run, root, pr), thread };
    const r = writeBranch(root, REQUESTS, (view) => {
      const life = acceptedDoneChange(view, t.id, accepted, pr, merged);
      done = life.done;
      const closed = closedFiles(view, (x) => x.id === t.id && !holds(x), acceptedEnding);
      return { files: new Map([...life.files, ...closed]), message: `docs(record): ${t.id} ${[...(accepted === null ? [] : ["accepted"]), ...(done ? ["done"] : [])].join(", ") || "requests closed"}` };
    });
    return { line: r.warning === null ? "" : `warning: ${r.warning}\n`, wrote: done && r.commit !== null };
  } catch (error) {
    // The writer's own "Nothing was changed." would read as if the merge hadn't happened.
    const reason = (error instanceof Error ? error.message : String(error)).replace(/\s*Nothing was changed\.$/, "");
    // With the acceptance recorded already (a rerun), only Done is missing (0190/E names the step).
    const failed = a === null ? `recording Done on ${REQUESTS_BRANCH} failed` : `the record wasn't changed: ${t.id}'s acceptance couldn't be recorded`;
    throw new UsageError(`PR #${pr} is merged, but ${failed}. ${reason} Run this again to record it (without --head and --merge): ${again}`);
  }
}

/** The newest acceptance of the item at this head on the record. */
function acceptedRecord(root: string, t: Target, head: string) {
  return (loadLifecycle(root).get(t.id)?.events ?? []).flatMap((e) => (e.kind === "accepted" && e.head === head ? [e] : [])).at(-1);
}

/** Whether the item was accepted at this head already (a resumed run). */
function acceptedAt(root: string, t: Target, head: string): boolean {
  return acceptedRecord(root, t, head) !== undefined;
}

/** The braid log entry is committed in this checkout: it must be on the braid branch with no tracked changes. Checked before any merge. */
function onBraidBranch(root: string, t: Target, refused = `${t.id} not accepted`): void {
  const branch = git(root, ["symbolic-ref", "--quiet", "--short", "HEAD"]).stdout.trim();
  if (branch !== t.braidBranch) {
    throw new UsageError(`${refused}: this checkout is on ${branch === "" ? "a detached HEAD" : branch}, not the braid branch ${t.braidBranch}; run braid accept in your worktree on it`);
  }
  if (must(root, ["status", "--porcelain", "--untracked-files=no"], "can't read the working tree") !== "") {
    throw new UsageError(`${refused}: this checkout has uncommitted changes; commit or set them aside first`);
  }
}

/** Whether `ref` has a braid log entry carrying this acceptance: a rerun after a failed step writes a missing entry once and never a second one. */
function logged(root: string, ref: string, folder: string, id: string, head: string): boolean {
  return git(root, ["grep", "-q", "-F", "-e", `Accepted: ${id} at ${head.slice(0, 7)};`, ref, "--", `${folder}/log-*.md`]).status === 0;
}

/** `logged` as origin's braid branch has it, fetched now. */
function loggedOnOrigin(root: string, t: Target, folder: string, head: string): boolean {
  must(root, ["fetch", "-q", REMOTE, `+refs/heads/${t.braidBranch}:refs/remotes/${REMOTE}/${t.braidBranch}`], `can't fetch ${t.braidBranch}`);
  return logged(root, `${REMOTE}/${t.braidBranch}`, folder, t.id, head);
}

/**
 * Fast-forwards the braid branch checked out here. A pull that can't move the branch (a ref lock) has already written the new
 * files into the index and the checkout; they are taken back, so the rerun finds it clean.
 */
function pullBraidBranch(root: string, t: Target): void {
  const r = git(root, ["pull", "-q", "--ff-only", REMOTE, t.braidBranch]);
  if (r.status !== 0) {
    const tip = `${REMOTE}/${t.braidBranch}`;
    // Only when the index is exactly the pulled commit; a two-way read-tree never overwrites other changes.
    if (git(root, ["diff", "--cached", "--quiet", tip]).status === 0 && git(root, ["diff", "--cached", "--quiet", "HEAD"]).status !== 0) {
      git(root, ["read-tree", "-m", "-u", tip, "HEAD"]);
    }
    const names = (args: string[]) => git(root, ["diff", "--name-only", ...args]).stdout.split("\n").filter((n) => n !== "");
    const pulled = new Set(names(["HEAD", tip]));
    const left = names(["--cached", "HEAD"]).some((n) => pulled.has(n));
    throw new UsageError(`can't pull ${t.braidBranch}: ${(r.stderr || r.stdout).trim()}${left ? "\nthe files it pulled are still in the index (other changes are staged there, so they were not taken back)" : ""}`);
  }
}

/**
 * Before the push of a log entry left unpushed: refuses when other commits would go out with it, and brings origin's tip in
 * with an ordinary merge (never a rebase or a forced push). A merge that fails is aborted and leaves the checkout as before.
 */
function mergeOrigin(root: string, t: Target, head: string, folder: string): void {
  const tip = `${REMOTE}/${t.braidBranch}`;
  const unpushed = must(root, ["log", "--format=%H%x09%P%x09%s", `${tip}..HEAD`], "can't list the unpushed commits").split("\n").filter((l) => l !== "");
  const others = unpushed.map((l) => l.split("\t")).filter(([sha = "", parents = "", subject = ""]) => {
    const [first = "", second] = parents.split(" ");
    // An earlier rerun's merge of origin, or this acceptance's entry.
    return !(second !== undefined && git(root, ["merge-base", "--is-ancestor", second, tip]).status === 0)
      && !(subject === `docs(braids): ${t.id} accepted` && logged(root, sha, folder, t.id, head) && !logged(root, first, folder, t.id, head));
  });
  if (others.length > 0) {
    throw new UsageError(`the log entry is committed here but not pushed, since other commits here aren't on origin either: ${others.map(([sha = "", , subject = ""]) => `${sha.slice(0, 7)} ${subject}`).join(", ")}; push or move them yourself, then run the command again`);
  }
  if (git(root, ["merge-base", "--is-ancestor", tip, "HEAD"]).status === 0) {
    return;
  }
  const r = git(root, ["merge", "-q", "--no-edit", "--ff", tip]);
  if (r.status !== 0) {
    git(root, ["merge", "--abort"]);
    throw new UsageError(`the log entry is committed here but not pushed: can't merge ${tip} (${(r.stderr || r.stdout).trim()}); run git merge ${tip} in this checkout, resolve and commit it, git push ${REMOTE} HEAD:${t.braidBranch}, then run the command again`);
  }
}

/** A strand merged: its braid log entry, with the "Accepted" line, committed and pushed on the braid branch checked out here. */
function strandLog(root: string, t: Target, number: string, log: { text: string; thread: string }, head: string, line: string): string {
  const local = () => {
    const found = loadBraids(root).find((b) => b.number === number);
    if (found === undefined) {
      throw new UsageError(`no braid ${number} on ${t.braidBranch}`);
    }
    assertReadable(found);
    return found;
  };
  const push = (what: string) => must(root, ["push", "-q", REMOTE, `HEAD:refs/heads/${t.braidBranch}`], `${what} but the push to ${t.braidBranch} failed`);
  // Committed by an earlier run whose push failed: a fast-forward pull can't bring in what landed on origin since.
  if (git(root, ["symbolic-ref", "--quiet", "--short", "HEAD"]).stdout.trim() === t.braidBranch) {
    const folder = local().folder;
    if (logged(root, "HEAD", folder, t.id, head) && !loggedOnOrigin(root, t, folder, head)) {
      mergeOrigin(root, t, head, folder);
      push("the log entry is committed here");
      return `log entry for ${t.id} was committed here already; pushed to ${t.braidBranch}\n`;
    }
  }
  pullBraidBranch(root, t);
  const braid = local();
  if (logged(root, "HEAD", braid.folder, t.id, head)) {
    return `log entry for ${t.id} is on ${t.braidBranch} already\n`;
  }
  const folder = join(root, braid.folder);
  const before = new Map(readdirSync(folder).filter((n) => LOG_FILE.test(n)).map((n) => [n, readFileSync(join(folder, n), "utf8")]));
  const name = appendLog(folder, log.thread, `${log.text}\n\n${line}`, false, now());
  const file = `${braid.folder}/${name}`;
  try {
    must(root, ["add", "--", file], "git add failed");
    must(root, ["commit", "-q", "-m", `docs(braids): ${t.id} accepted`], "git commit failed");
  } catch (error) {
    // Taken back, so the rerun finds a clean checkout and writes the entry then.
    git(root, ["reset", "-q", "--", file]);
    const old = before.get(name);
    if (old !== undefined) {
      writeFileSync(join(folder, name), old);
    } else if (existsSync(join(folder, name))) {
      rmSync(join(folder, name));
    }
    throw error;
  }
  const commit = must(root, ["rev-parse", "HEAD"], "can't read the new commit");
  push(`committed ${commit.slice(0, 7)}`);
  return `log entry on ${t.braidBranch} in ${commit}\n`;
}

/** Runs one step that follows a merge: a failure says the PR is merged, which step failed and the command that finishes the rest. */
function afterMerge<T>(pr: number, step: string, finish: string, run: () => T): T {
  try {
    return run();
  } catch (error) {
    const why = (error instanceof Error ? error.message : String(error)) || "no reason given";
    throw new UsageError(`PR #${pr} is merged, but ${step} failed: ${why}\nnot merged again by a rerun; finish with: ${finish}`);
  }
}

/** A word of a printed command, quoted when a shell would split or change it. */
const word = (value: string): string => (/^[\w.,:\/\\%=+@-]+$/.test(value) ? value : `"${value.replace(/(["$`])/g, "\\$1")}"`);

/** `gh pr merge` at the reviewed head. A PR in a GitHub stack is refused in braid's words, with the way out (8r3c). */
function mergePr(run: GhRunner, root: string, pr: PrView, what: string): void {
  const r = run(root, ["pr", "merge", String(pr.number), "--merge", "--match-head-commit", pr.headRefOid]);
  if ((r.error !== undefined || r.status !== 0) && /part of a stack/i.test(r.stderr)) {
    const below = prsBelow(run, root, pr.baseRefName);
    const number = stackNumber(run, root, pr.number);
    throw new UsageError(`${what}: it is part of a GitHub stack, which gh pr merge can't merge; nothing was merged. ${below.length === 0 ? "No open PR below it was found" : `Open PRs below it: ${below.map((b) => `#${b.number} into ${b.baseRefName}`).join(", ")}`}. Don't use GitHub's asynchronous merge API: it also merges every open PR below in the stack. Take the stack apart with gh api -X POST repos/{owner}/{repo}/stacks/${number ?? `<number>`}/unstack${number === null ? ` (the number is stack.number of gh api repos/{owner}/{repo}/pulls/${pr.number})` : ""}, check the PRs are still open and unchanged, then run this braid accept again`);
  }
  // The merge's own answer; a failure's words still ask `run` when a rate limit resets (`explain`).
  gh((at, args) => (args.length === 0 ? r : run(at, args)), root, [], what);
}

/** The open PRs under a stacked PR, nearest first: each one's head is the base of the one above. Empty when GitHub can't say. */
function prsBelow(run: GhRunner, root: string, base: string): { number: number; baseRefName: string }[] {
  const found: { number: number; baseRefName: string }[] = [];
  const seen = new Set<string>();
  for (let head = base; !seen.has(head) && head !== mainBranch(root); ) {
    seen.add(head);
    const r = run(root, ["pr", "list", "--head", head, "--state", "open", "--json", "number,baseRefName"]);
    let pr: { number?: number; baseRefName?: string } | undefined;
    try {
      pr = r.error === undefined && r.status === 0 ? (JSON.parse(r.stdout) as (typeof pr)[])[0] : undefined;
    } catch {
      pr = undefined;
    }
    if (pr?.number === undefined || pr.baseRefName === undefined) {
      break;
    }
    found.push({ number: pr.number, baseRefName: pr.baseRefName });
    head = pr.baseRefName;
  }
  return found;
}

/** The number of the GitHub stack the PR is in, or null when GitHub doesn't say. */
function stackNumber(run: GhRunner, root: string, pr: number): number | null {
  const r = run(root, ["api", `repos/{owner}/{repo}/pulls/${pr}`]);
  try {
    const n = r.error === undefined && r.status === 0 ? (JSON.parse(r.stdout) as { stack?: { number?: unknown } | null }).stack?.number : undefined;
    return typeof n === "number" ? n : null;
  } catch {
    return null;
  }
}

/** The preset's name, or a refusal unless it lets the coordinator merge this PR; `where` names where it was read, for the message. */
function mergeAllowed(w: World, t: Target, resolved: ResolvedPreset, where: string): string {
  if (resolved.source === null) {
    throw new UsageError(`${t.id} not merged: autonomy preset ${resolved.name} does not exist${where}; nothing changed`);
  }
  const preset = parsePreset(resolved.source.text, resolved.source.from === "shipped" ? `shipped preset ${resolved.source.name}` : resolved.source.from, resolved.source.name);
  const kind = t.letter !== null ? "strand" : w.braid.strands.length > 0 ? "final" : "story";
  const allowed = preset.merge === "all" || (preset.merge === "strands" && kind === "strand");
  if (!allowed) {
    throw new UsageError(`${t.id} not merged: preset ${preset.name}${where} has merge: ${preset.merge}, which does not let the coordinator merge ${kind === "final" ? "a braid's final PR" : `a ${kind}'s PR`}; the user merges it (or run without --preset on their word); nothing changed`);
  }
  return preset.name;
}

/**
 * `--merge --preset`: a merge the coordinator makes under the braid's preset. Both the checkout's preset and the
 * one on the PR's base must allow it: the base's so the PR can't loosen the preset it is judged by, the
 * checkout's so a stricter preset set there holds at once.
 */
function presetAllows(root: string, w: World, t: Target): void {
  const name = mergeAllowed(w, t, resolvePreset(root, w.braid.brief.autonomy), "");
  const base = t.letter === null ? mainBranch(root) : t.braidBranch;
  // Under a PM (0173/C) a merge into main is the programme's, never the braid's own preset's: only --programme checks the user's request.
  if (base === mainBranch(root)) {
    // Every programme that isn't stopped or done counts: a plan with the older `state: held` is still the PM's.
    const { running, idle } = programmesHolding(root, t, w.braid.number);
    const live = [...running, ...(idle !== null && idle.plan.state !== "stopped" && idle.plan.state !== "done" ? [idle] : [])];
    if (live.length > 0) {
      throw new UsageError(`${t.id} not merged: ${w.braid.number} is a row of the running programme ${live.map((p) => `pm/${p.slug}`).join(", ")}, so its merge into ${base} is the PM's under the programme's autonomy: braid accept ${t.id} --head <sha> --review <link> --merge --programme, on the PM's go, or the user's merge; nothing changed`);
    }
  }
  must(root, ["fetch", "-q", REMOTE, `+refs/heads/${base}:refs/remotes/${REMOTE}/${base}`], `${t.id} not merged: can't fetch ${base} to read its preset`);
  mergeAllowed(w, t, judgedPreset(root, base, w.braid.number, w.braid.brief).resolved, ` on ${REMOTE}/${base}`);
  needsCi(root, t, `preset ${name}`);
}

/** A merge nobody asked the user about needs checks that ran: where a workflow skips drafts, a skipped one looks passed. */
function checksRan(run: GhRunner, root: string, t: Target, pr: { readonly number: number; readonly state: string; readonly branch?: string } | undefined): void {
  if (pr?.state !== "open") {
    return;
  }
  const at = worktrees(root).find((x) => pr.branch !== undefined && x.branch === pr.branch)?.path ?? root;
  const skipped = draftSkippers(at).length === 0 ? null : skippedChecks(at, view(run, root, pr.number).statusCheckRollup ?? []);
  if (skipped !== null) {
    throw new UsageError(`${t.id} not merged: these checks were skipped: ${skipped}, so the user merges it (a PM brings it to them: braid forward ${t.id} --note "<your_remark_in_one_line>"); nothing changed`);
  }
}

/** The refusal of a merge under a preset when BRAID.md names no CI to wait for; it names the fix. */
function needsCi(root: string, t: Target, what: string): void {
  if (ciChecks(root).length === 0 && !ciAll(root)) {
    throw new UsageError(`${t.id} not merged: ${what} allows this merge only with CI to wait for, and ci in BRAID.md is none; name the checks in BRAID.md (ci: checks: [<names>]), or ci: all for every check the PR reports; nothing changed`);
  }
}

/** The programme a `--programme` merge was made under: what the acceptance records. */
export interface ProgrammeMerge {
  readonly slug: string;
  readonly preset: string;
  readonly until: string | null;
}

/** `pm/demo on free until 2026-12-19T18:00:00+01:00`. */
const programmeText = (p: ProgrammeMerge): string => `pm/${p.slug} on ${p.preset}${p.until === null ? "" : ` until ${p.until}`}`;

/**
 * The programmes on `origin/pm/*` (fetched with --prune: a pm/ branch deleted on origin is gone here too) that hold the braid as a row
 * not dropped: the running ones, and else the idle one that names it. A plan that doesn't parse ties no braid to it.
 */
function programmesHolding(root: string, t: Target, number: string): { readonly running: readonly { slug: string; plan: Plan }[]; readonly idle: { slug: string; plan: Plan } | null } {
  must(root, ["fetch", "-q", "--prune", REMOTE, "+refs/heads/pm/*:refs/remotes/origin/pm/*"], `${t.id} not merged: can't fetch the programmes' pm/ branches`);
  const refs = must(root, ["for-each-ref", "--format=%(refname:strip=4)", "refs/remotes/origin/pm/"], "can't list the pm/ branches");
  const found: { slug: string; plan: Plan }[] = [];
  for (const slug of refs.split(/\r?\n/).filter((s) => s !== "")) {
    const text = git(root, ["show", `origin/pm/${slug}:${planPath(slug)}`]);
    if (text.status !== 0) {
      continue;
    }
    try {
      const plan = parsePlan(text.stdout, planPath(slug));
      found.push({ slug, plan });
    } catch {
      // A plan that doesn't parse ties no braid to it: its programme can't be the one that allows this merge.
    }
  }
  // The running programme that holds the braid, not the first plan that names it: a finished programme may still list it.
  return programmeOf(found, number);
}

/**
 * `--merge --programme` (0173/A): a merge into `main` the PM makes on the user's recorded, time-bound request. The braid must be a row
 * of a running programme whose effective preset at this moment, read from `origin/pm/<slug>` after a fetch, has `merge: all`; the
 * project default and the preset files are read as `origin/main` has them, as `--preset` reads them, so a PR can't loosen them.
 */
function programmeAllows(root: string, w: World, t: Target, at: Date): ProgrammeMerge {
  if (t.letter !== null) {
    throw new UsageError(`${t.id} not merged: --programme is for a story's or a braid's final PR into ${mainBranch(root)}; a strand merges under the braid's own preset (--preset); nothing changed`);
  }
  const refused = (why: string) => new UsageError(`${t.id} not merged: ${why}; the user merges it (or run without --programme on their word); nothing changed`);
  const { running, idle } = programmesHolding(root, t, w.braid.number);
  const p = running[0];
  if (p === undefined) {
    throw refused(idle === null ? `${w.braid.number} is a row of no programme on ${REMOTE}/pm/*, so no programme's autonomy covers it` : `programme pm/${idle.slug} is ${idle.plan.state}, not running, and no running programme holds ${w.braid.number}`);
  }
  if (running.length > 1) {
    throw refused(`${w.braid.number} is a row of ${running.length} running programmes (${running.map((f) => `pm/${f.slug}`).join(", ")}), so which autonomy applies is unclear`);
  }
  const base = mainBranch(root);
  must(root, ["fetch", "-q", REMOTE, `+refs/heads/${base}:refs/remotes/${REMOTE}/${base}`], `${t.id} not merged: can't fetch ${base} to read the presets`);
  const judged = judgedPreset(root, base, w.braid.number, w.braid.brief);
  const fallback = projectDefault(root, judged.tree) ?? DEFAULT_PRESET;
  const e = effectiveAutonomy(p.plan.autonomy, at, fallback);
  const source = availablePresets(root, judged.tree).get(e.name);
  const where = judged.ref === null ? "" : ` on ${judged.ref}`;
  if (source === undefined) {
    throw refused(`programme pm/${p.slug} runs on ${effectiveText(e)}, and preset ${e.name} does not exist${where}`);
  }
  const preset = parsePreset(source.text, source.from === "shipped" ? `shipped preset ${source.name}` : source.from, source.name);
  if (preset.merge !== "all") {
    throw refused(`programme pm/${p.slug} runs on ${effectiveText(e)}, and ${preset.name}${where} has merge: ${preset.merge}; only merge: all lets the PM merge into ${base}`);
  }
  needsCi(root, t, `programme pm/${p.slug}'s preset ${preset.name}`);
  return { slug: p.slug, preset: preset.name, until: e.changesAt };
}


/** Accepts an item, closing what the user never saw (`userSees` says which); a request the user can see refuses the accept, but for an FYI, which stays open. */
export async function acceptCommand(root: string, args: readonly string[], opts: DoneOptions = {}): Promise<string> {
  const seen: Seen = { holds: awaited };
  const out = await acceptItem(root, args, opts, seen);
  const id = /^(\d{1,4})(?:\/([A-Z]{1,2}))?$/;
  const m = id.exec(args.find((a) => id.test(a)) ?? "");
  if (m !== null) {
    // A review request is met by the accept; anything else still open is withdrawn.
    const closed = closeRequest(root, `${(m[1] ?? "").padStart(4, "0")}${m[2] === undefined ? "" : `/${m[2]}`}`, undefined, acceptedEnding, seen.holds);
    if (closed.warning !== null) {
      return `${out}warning: ${closed.warning}\n`;
    }
  }
  return out;
}

/**
 * Refuses a merge while a changed or late answer on the item (for a braid's final PR: on its strands too) is still owed to its asking
 * thread (0194/B): the agent may be merging what the old answer allowed. An answer whose request names no thread holds up nothing.
 * A record that can't be fetched could hide a change made on another machine: refused too.
 */
function answersHeard(root: string, t: Target, fetched = fetchBranch(root, REQUESTS)): void {
  if (fetched.state === "offline") {
    throw new UsageError(`${t.id} not merged: the requests record can't be fetched (${fetched.why}), so an answer changed elsewhere can't be ruled out; run this again; nothing changed`);
  }
  const late = loadRecord(root).requests.flatMap((r) => {
    const due = (r.id === t.id || (t.letter === null && r.id.startsWith(`${t.id}/`))) && changed(r) ? owed(r, "asker") : null;
    return due === null || due.failed?.reason === REASONS.noThread ? [] : [`${handleOf(r)} (${r.id}${due.failed === null ? "" : `, not delivered: ${due.failed.reason}`})`];
  });
  if (late.length > 0) {
    throw new UsageError(`${t.id} not merged: a changed or late answer hasn't reached the thread that asked: ${late.join(", ")}. The running board sends it (Retry on the board sends it again); read it, then run this again. If that thread is gone for good, the user merges; nothing changed`);
  }
}

/** Which requests the user sees, as `acceptItem` read it; asked again when the rest are closed, after a merge that may take minutes. */
interface Seen {
  holds: (r: Request) => boolean;
}

async function acceptItem(root: string, args: readonly string[], opts: DoneOptions, seen: Seen): Promise<string> {
  const { positionals, values } = parse("braid accept", args, { head: { type: "string" }, review: { type: "string" }, merge: { type: "boolean" }, preset: { type: "boolean" }, programme: { type: "boolean" }, log: { type: "string" }, thread: { type: "string" } });
  const m = positionals.length === 1 ? /^(\d{1,4})(?:\/([A-Z]{1,2}))?$/.exec(positionals[0] ?? "") : null;
  if (m === null) {
    throw new UsageError("usage: braid accept <id> [--head <sha>] [--merge [--preset|--programme]] [--review <url>] [--log <file>|-] [--thread <id>]");
  }
  const number = (m[1] ?? "").padStart(4, "0");
  const head = str(values, "head");
  if (head !== undefined && !/^[0-9a-fA-F]{7,40}$/.test(head)) {
    throw new UsageError(`--head needs a commit sha (7 to 40 hex digits); got: ${head}`);
  }
  const merge = values["merge"] === true;
  if (values["preset"] === true && !merge) {
    throw new UsageError("--preset goes with --merge: braid accept <id> --head <sha> --merge --preset");
  }
  if (values["programme"] === true && !merge) {
    throw new UsageError("--programme goes with --merge: braid accept <id> --head <sha> --review <link> --merge --programme");
  }
  if (values["programme"] === true && values["preset"] === true) {
    throw new UsageError("--preset and --programme don't combine: --preset is the braid's own preset (its coordinator's merges), --programme the programme's (the PM's merges into main)");
  }
  const logFile = str(values, "log");
  const thread = threadShort(str(values, "thread"));
  if (thread === null) {
    throw new UsageError(`--thread needs an id with at least 8 letters or digits; got: ${str(values, "thread") ?? ""}`);
  }
  if (logFile !== undefined && m[2] === undefined) {
    // Nothing is committed on a story's or final PR's branch: its log entry goes into the PR before the review.
    throw new UsageError(`braid accept --log is for a strand (its entry goes on the braid branch after the merge); for ${number}, write the entry with braid log in the PR before the review; nothing changed`);
  }
  // The link goes on the item's record: it is text of the caller's, whatever it holds.
  checkPublicText(root, REQUESTS_BRANCH, [["--review", str(values, "review")]], "nothing changed");
  const log = logFile === undefined ? null : { text: readText({ file: logFile }), thread };
  const who = str(values, "thread") ?? thread;
  let programme: ProgrammeMerge | undefined;
  if (log !== null && log.text === "") {
    throw new UsageError("braid accept --log: the log text must not be empty");
  }

  const run = retryingReads(opts.gh ?? runGh);
  const w = await read(root, number, "accept", { ...opts, gh: run, ghAsync: retryingReadsBeside(opts.gh ?? runGhAsync), noDoneDates: true, agentsOf: m[2] === undefined ? number : `${number}/${m[2]}` });
  const t = target(w, m[2] ?? null);
  // Before anything is decided from a PR: no answer is never "no PR".
  if (w.github.status.state !== "ok") {
    throw new UsageError(`${t.id} not accepted: GitHub could not be read (${w.github.status.reason}); nothing changed`);
  }
  requireAnswered(w.github);
  // Before anything is changed: a request the user can see is never closed by an accept.
  const paused = pausedOrHeld(root, number, readPlansSync(root));
  seen.holds = (r) => userSees(r, new Date(), w.t3, paused);
  const fetched = fetchBranch(root, REQUESTS);
  // An FYI blocks nothing: it stays open for the user, past the merge too.
  const held = awaitedOn(root, t.id, seen.holds).filter((r) => r.kind !== "look");
  if (held.length > 0) {
    throw new UsageError(`${t.id} not accepted: ${held.length === 1 ? "a request is" : `${held.length} requests are`} still open for the user: ${held.map(heldLine).join(", ")}. Wait for the answer (record a clear reply with braid answer). A stale one is withdrawn with a reason, braid withdraw <name> --why <reason> (the PM's is the PM's to withdraw), so the user sees why; the user's Dismiss closes it too; nothing changed`);
  }
  if (merge) {
    // The same fetch: nothing happens between the two checks.
    answersHeard(root, t, fetched);
  }
  if (values["preset"] === true || values["programme"] === true) {
    checksRan(run, root, t, w.github.prs.get(t.key));
  }
  if (values["preset"] === true) {
    presetAllows(root, w, t);
  }
  if (values["programme"] === true) {
    programme = programmeAllows(root, w, t, (opts.now ?? (() => new Date()))());
  }
  const found = w.github.prs.get(t.key);
  if (found === undefined) {
    throw new UsageError(`${t.id} not accepted: it has no PR; nothing changed`);
  }
  if (found.state === "closed") {
    throw new UsageError(`${t.id} not accepted: PR #${found.number} was closed without merging; nothing changed`);
  }
  // The default names the PR, so the board can read it by number from the event's link once it left the listed window (0167).
  const review = str(values, "review") ?? `reviewed by the coordinator on ${found.url}`;
  const accepted = (head: string): Acceptance => ({ id: t.id, head, review, thread: who, ...(programme === undefined ? {} : { programme }) });

  /** The open PR's head for a refusal that asks for --head (rkem), or "" when GitHub can't say. */
  const openHead = (): string => {
    try {
      return (found.head ?? view(run, root, found.number).headRefOid).slice(0, 7);
    } catch {
      return "";
    }
  };
  /** The command that finishes what follows the merge; --head and --merge are left out, since the PR is merged then. */
  const finish = ["braid accept", t.id, ...(["review", "log", "thread"] as const).flatMap((flag) => {
    const value = str(values, flag);
    return value === undefined ? [] : [`--${flag}`, word(value)];
  })].join(" ") + (logFile === "-" ? " (with the same log text on standard input)" : "");
  /** Everything after a strand's merge, each step named when it fails (lkh2). */
  const merged = (pr: number, a: Acceptance): { warn: string; entry: string } => {
    // One write (0097/N); its failure says the PR is merged and how to finish, so it isn't wrapped again.
    const warn = recordStrand(run, root, t, pr, who, a, seen.holds, finish).line;
    const entry = log === null ? "" : afterMerge(pr, `writing the braid log entry on ${t.braidBranch}`, finish, () => strandLog(root, t, number, log, a.head, acceptedLine(a)));
    return { warn, entry };
  };

  if (t.letter !== null) {
    if (found.state === "open") {
      if (!merge || head === undefined) {
        const at = openHead();
        throw new UsageError(`${t.id} not accepted: PR #${found.number} is open, and a strand is accepted with its merge; run braid accept ${t.id} --head <reviewed sha> --merge, or merge it first${at === "" ? "" : `; its head is ${at}: check that it is the reviewed one`}; nothing changed`);
      }
      const pr = await viewSettled(run, root, found.number, opts.sleep, opts.progress);
      if (pr.state !== "OPEN") {
        throw new UsageError(`${t.id} not accepted: PR #${found.number} is ${pr.state.toLowerCase()} now; run braid accept again; nothing changed`);
      }
      if (log !== null) {
        onBraidBranch(root, t);
      }
      const skipped = ready(root, run, w, t, pr, head);
      await runMergeGate(root, "strand", pr.number, pr.headRefOid, opts.gateMs);
      // The gate can take minutes: an answer may have changed under it.
      answersHeard(root, t);
      mergePr(run, root, pr, `PR #${pr.number} not merged`);
      const a = accepted(pr.headRefOid);
      const { warn, entry } = merged(pr.number, a);
      return `${skipped}merged PR #${pr.number} at ${pr.headRefOid}\n${t.id} accepted at ${pr.headRefOid}; Done from the merge\n${warn}${entry}${comment(run, root, pr.number, a)}`;
    }
    if (merge || head !== undefined) {
      throw new UsageError(`${t.id} not accepted: PR #${found.number} is already merged; run braid accept ${t.id} without --head and --merge; nothing changed`);
    }
    // Merged already (on GitHub, or by a run that stopped after the merge): it is Done; record the acceptance and the log entry.
    const at = view(run, root, found.number).headRefOid;
    const recorded = acceptedRecord(root, t, at);
    if (recorded !== undefined) {
      // The acceptance as recorded, so an entry written by this rerun says what the first run would have.
      const line = acceptedLineOf({ id: t.id, head: at, review: recorded.review, thread: recorded.thread ?? "user", programme: recorded.programme });
      // Done first: a missing braid branch or a dirty checkout never leaves it unrecorded.
      const done = recordStrand(run, root, t, found.number, who, null, seen.holds, finish);
      const missing = log !== null && !afterMerge(found.number, `reading ${t.braidBranch} for the log entry`, finish, () => loggedOnOrigin(root, t, w.braid.folder, at));
      const entry = !missing ? "" : afterMerge(found.number, `writing the braid log entry on ${t.braidBranch}`, finish, () => {
        onBraidBranch(root, t, `${t.id}'s log entry was not written`);
        return strandLog(root, t, number, log, at, line);
      });
      if (!done.wrote && !missing) {
        markNoChange();
        return `${t.id} is already accepted at ${at}; nothing changed${log === null ? "" : " (its log entry is on the braid branch)"}\n${done.line}`;
      }
      return `${t.id} is already accepted at ${at}${done.wrote ? `; Done recorded on ${REQUESTS_BRANCH}` : ""}\n${done.line}${entry}`;
    }
    if (log !== null) {
      onBraidBranch(root, t);
    }
    const a = accepted(at);
    const { warn, entry } = merged(found.number, a);
    return `${t.id} accepted at ${at}; Done from the merge of PR #${found.number}\n${warn}${entry}${comment(run, root, found.number, a)}`;
  }

  // A story or a braid's final PR into main: nothing is committed on its branch, so the reviewed head is the one merged.
  if (found.state === "merged") {
    if (w.card.status === "Done") {
      // A merge that counts (not an early PR of a braid stored Done) gives the record its Done if it lacks it.
      const done = countedMerge(w.braid, t.id, loadLifecycle(root), w.github.prs) === null ? { line: "", wrote: false } : recordMerged(run, root, t, found.number, who);
      if (!done.wrote) {
        markNoChange();
        return `${t.id} is Done: PR #${found.number} is merged; nothing changed\n${done.line}`;
      }
      return `${t.id} is Done: PR #${found.number} is merged; Done recorded on ${REQUESTS_BRANCH}\n${done.line}`;
    }
    const open = w.card.strands.filter((s) => !finished(s.status)).map((s) => s.id).join(", ");
    // None open: a strand's PR merged after this one.
    throw new UsageError(`${t.id} not accepted: PR #${found.number} merged into ${mainBranch(root)} ${open === "" ? "before its strands were all merged" : `while strands were open (${open})`}, so it doesn't make ${t.id} Done; its final PR does; nothing changed`);
  }
  if (head === undefined) {
    const at = openHead();
    throw new UsageError(`${t.id} not accepted: PR #${found.number} is open${at === "" ? "" : ` at ${at}`}; ${at === "" ? "" : "check that this is the reviewed head, then "}give the reviewed head with --head <sha>; nothing changed`);
  }
  const pr = await viewSettled(run, root, found.number, opts.sleep, opts.progress);
  if (pr.state !== "OPEN") {
    throw new UsageError(`${t.id} not accepted: PR #${found.number} is ${pr.state.toLowerCase()} now; run braid accept again; nothing changed`);
  }
  const skipped = ready(root, run, w, t, pr, head);
  // Before the record: a refused gate changes nothing.
  if (merge) {
    await runMergeGate(root, "main", pr.number, pr.headRefOid, opts.gateMs);
    answersHeard(root, t);
  }
  const a = accepted(pr.headRefOid);
  let out = skipped;
  // A --programme merge of an item accepted at this head before is recorded again, with its programme, so the merge's grounds are on record.
  if (acceptedAt(root, t, pr.headRefOid) && a.programme === undefined) {
    if (!merge) {
      markNoChange();
    }
    out += `${t.id} is already accepted at ${pr.headRefOid}\n`;
  } else {
    out += `${t.id} accepted at ${pr.headRefOid}; the head is unchanged\n${recordAccepted(root, t, a)}${comment(run, root, pr.number, a)}`;
  }
  if (merge) {
    mergePr(run, root, pr, `${t.id} is accepted at ${pr.headRefOid.slice(0, 7)}, but PR #${pr.number} not merged`);
    out += `merged PR #${pr.number} at ${pr.headRefOid}\n${afterMerge(pr.number, `recording Done on ${REQUESTS_BRANCH}`, finish, () => recordMerged(run, root, t, pr.number, who)).line}`;
  }
  return out;
}
