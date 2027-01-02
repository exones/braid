// `braid pr wait <number> [--head <sha>] [--timeout <minutes>]`: blocks until every check on one PR head has
// finished, for agents that can't watch a PR (sprinters, workers; decision D118). It reads only (`gh pr view`),
// never merges, re-runs or comments. A failed read of the PR is tried again at the next poll (decision D131).
// Exit codes follow `braid wait`: 0 all green, 1 a check failed (after every check finished), 2 no answer (closed or
// merged PR, a `gh` error that asking again can't cure, five failed reads in a row, a `ci` check that never reported
// within 5 minutes), 3 still running, or GitHub not read, at the timeout, 4 the PR's head moved away from the one
// waited on.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runGh, type GhResult, type GhRunner } from "../board/github.js";
import { noGithub, rateLimited } from "../board/ghfailure.js";
import { normaliseId, UsageError } from "./usage-error.js";
import { braidIdHint, itemBranch, itemPr, ownRepo, parsePrRef, repoArgs } from "./pr-ref.js";
import { ciChecks } from "./coordinate.js";
import { parse, str } from "./args.js";

const POLL_MS = 15_000;
/** How long a check named in `ci` may stay unreported before the wait gives up on it. */
const START_MS = 5 * 60_000;
/** With no `ci` names: how long after the first check started (or after a new one appeared) a finished set may still grow, as in `braid wait`. */
const GRACE_MS = 2 * 60_000;
const DEFAULT_MINUTES = 20;
/** Failed reads in a row that end the wait: a real outage is reported after a few minutes, not at the time limit. */
const MAX_FAILED = 5;
/** `gh`'s words for an error that stays: no such PR or repository, a sign-in or a permission that is missing. */
const STAYS = /Could not resolve to an? |no pull requests found|HTTP (401|403|404)|Bad credentials|Resource not accessible|SAML enforcement|missing required scopes/i;

export interface PrWaitOptions {
  readonly gh?: GhRunner;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
}

export interface PrWaitResult {
  /** 0 green, 1 failed, 2 no answer, 3 timeout, 4 head moved. */
  readonly code: 0 | 1 | 2 | 3 | 4;
  readonly stdout: string;
}

const usage = "usage: braid pr wait <number|PR url> [--item <id>] [--head <sha>] [--timeout <minutes>]  (minutes may be a fraction; default 20)";
const PASSED = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);

interface Rollup {
  readonly __typename?: string;
  readonly name?: string;
  readonly workflowName?: string;
  readonly context?: string;
  readonly status?: string;
  readonly conclusion?: string;
  readonly state?: string;
  readonly detailsUrl?: string;
  readonly targetUrl?: string;
  readonly startedAt?: string;
}
interface View {
  readonly state: string;
  readonly headRefOid: string;
  readonly statusCheckRollup: readonly Rollup[] | null;
  readonly url?: string;
  readonly headRefName?: string;
}
interface Check {
  readonly name: string;
  readonly result: "passing" | "failing" | "pending";
  /** The conclusion, or the status while it runs. */
  readonly shown: string;
  readonly url: string;
}

/**
 * When a run started. A queued or running re-run has none (or GitHub's zero date) and counts as the newest; a finished
 * run with none counts as the oldest, so it never outranks a newer run of the same check (0187/A, fzoz).
 */
function startedOf(r: Rollup): number {
  const t = Date.parse(r.startedAt ?? "");
  if (!Number.isNaN(t) && !/^0001-/.test(r.startedAt ?? "")) {
    return t;
  }
  return r.status !== undefined && r.status.toUpperCase() === "COMPLETED" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
}

/**
 * One entry per check (workflow and name for a check run, the context for a commit status), the newest run when
 * one repeats (a re-run replaces the older run, even while it is queued; on a tie the later entry). Both check runs and commit statuses.
 */
function checksOf(rollup: readonly Rollup[]): Check[] {
  const byKey = new Map<string, Rollup>();
  for (const r of rollup) {
    const name = r.name ?? r.context ?? "";
    const key = r.context !== undefined && r.name === undefined ? `status/${r.context}` : `${r.workflowName ?? ""}/${name}`;
    const old = byKey.get(key);
    if (name !== "" && (old === undefined || startedOf(r) >= startedOf(old))) {
      byKey.set(key, r);
    }
  }
  return [...byKey.values()].map((r) => {
    const name = r.name ?? r.context ?? "";
    const url = r.detailsUrl ?? r.targetUrl ?? "";
    if (r.status === undefined && r.conclusion === undefined) {
      // A commit status: its state is the answer.
      const s = (r.state ?? "PENDING").toUpperCase();
      return { name, url, shown: s.toLowerCase(), result: s === "PENDING" || s === "EXPECTED" ? "pending" : PASSED.has(s) ? "passing" : "failing" } as Check;
    }
    if ((r.status ?? "COMPLETED").toUpperCase() !== "COMPLETED") {
      return { name, url, shown: (r.status ?? "").toLowerCase(), result: "pending" } as Check;
    }
    const c = (r.conclusion ?? "").toUpperCase();
    return { name, url, shown: c.toLowerCase(), result: PASSED.has(c) ? "passing" : "failing" } as Check;
  });
}

/**
 * The workflows that skip drafts. There a pull request is never a draft: nothing would be checked until it is marked ready, and a check that
 * was skipped looks like one that passed.
 */
export function draftSkippers(root: string): readonly string[] {
  const dir = join(root, ".github", "workflows");
  return existsSync(dir) ? readdirSync(dir).filter((f) => /\.ya?ml$/i.test(f) && /\bpull_request\.draft\b/.test(readFileSync(join(dir, f), "utf8"))) : [];
}

/**
 * The checks of a pull request that were skipped, by their newest runs, where a workflow skips drafts: marked ready by hand, it looks
 * checked and isn't. Nobody but the user merges it then. Elsewhere a skipped check is the project's own choice: null.
 */
export function skippedChecks(root: string, rollup: readonly object[]): string | null {
  const names = draftSkippers(root).length === 0 ? [] : checksOf(rollup).filter((c) => c.shown === "skipped").map((c) => c.name);
  return names.length === 0 ? null : `${names.slice(0, 10).join(", ")}${names.length > 10 ? ` and ${names.length - 10} more` : ""}`;
}

/** The view `gh` gave, or null when it isn't the shape the wait reads. */
function viewOf(text: string): View | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  const o = v as Partial<View> | null;
  if (typeof o !== "object" || o === null || typeof o.state !== "string" || typeof o.headRefOid !== "string" || o.headRefOid === "") {
    return null;
  }
  const roll = o.statusCheckRollup;
  if (roll !== null && roll !== undefined && !Array.isArray(roll)) {
    return null;
  }
  return { state: o.state, headRefOid: o.headRefOid, ...(typeof o.url === "string" ? { url: o.url } : {}), ...(typeof o.headRefName === "string" ? { headRefName: o.headRefName } : {}), statusCheckRollup: (roll ?? []).filter((r) => typeof r === "object" && r !== null) };
}

/** Whether a failed `gh pr view` would fail the same way again. Anything not recognised may pass, and so may a rate limit (HTTP 403). */
function cantPass(r: GhResult): boolean {
  return noGithub(r) || (r.error === undefined && r.status !== 0 && !rateLimited(r.stderr) && STAYS.test(r.stderr));
}

const line = (c: Check) => `${c.name}: ${c.shown}${c.url === "" ? "" : ` ${c.url}`}`;
const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function prWaitCommand(root: string, args: readonly string[], opts: PrWaitOptions = {}): Promise<PrWaitResult> {
  // The line for a PR taken for `--item` by its URL alone follows the verdict.
  const notes = new Set<string>();
  const result = await waitForChecks(root, args, opts, notes);
  return { ...result, stdout: `${result.stdout}${[...notes].map((n) => `${n}\n`).join("")}` };
}

async function waitForChecks(root: string, args: readonly string[], opts: PrWaitOptions, notes: Set<string>): Promise<PrWaitResult> {
  const { positionals, values } = parse("braid pr wait", args, { head: { type: "string" }, timeout: { type: "string" }, item: { type: "string" } });
  const ref = positionals.length === 1 ? parsePrRef(positionals[0] ?? "") : null;
  if (ref === null) {
    throw new UsageError(braidIdHint(positionals[0] ?? "") ?? usage);
  }
  const number = String(ref.number);
  const itemId = str(values, "item");
  const expect = itemId === undefined ? null : { id: normaliseId(itemId), branch: itemBranch(root, itemId, "pr wait") };
  const rawTimeout = str(values, "timeout") ?? String(DEFAULT_MINUTES);
  const minutes = Number(rawTimeout);
  if (!/^\d+(\.\d+)?$/.test(rawTimeout) || !(minutes > 0)) {
    throw new UsageError(`--timeout needs a number of minutes above 0; got: ${rawTimeout}`);
  }
  let pinned = str(values, "head")?.toLowerCase();
  if (pinned !== undefined && !/^[0-9a-f]{7,40}$/.test(pinned)) {
    throw new UsageError(`--head needs a commit sha; got: ${pinned}`);
  }
  const names = ciChecks(root);
  const run = opts.gh ?? runGh;
  const sleep = opts.sleep ?? realSleep;
  const now = opts.now ?? Date.now;
  const start = now();
  const until = start + minutes * 60_000;
  const same = (a: string, b: string) => a.startsWith(b) || b.startsWith(a);
  const known = new Set<string>();
  let grewAt = 0;
  let failed = 0;
  for (;;) {
    const r = run(root, ["pr", "view", number, ...repoArgs(ref), "--json", "state,headRefOid,statusCheckRollup" + (expect === null ? "" : ",number,url,headRefName")]);
    const refused = r.error !== undefined || r.status !== 0;
    const view = refused ? null : viewOf(r.stdout);
    if (view !== null && expect !== null) {
      const { refusal, note } = itemPr(ref, { number: ref.number, url: view.url ?? "", headRefName: view.headRefName ?? "" }, expect.id, expect.branch, ref.repo === null ? null : ownRepo(root));
      if (refusal !== null) {
        return { code: 2, stdout: `no answer: ${refusal}\n` };
      }
      if (note !== null) {
        notes.add(note);
      }
    }
    if (view === null) {
      const why = refused ? ((r.error?.message ?? r.stderr).trim().split("\n")[0] ?? "") : "gh gave no usable answer";
      if (cantPass(r)) {
        return { code: 2, stdout: `no answer: gh could not read PR #${number}: ${why}\n` };
      }
      failed++;
      if (failed >= MAX_FAILED) {
        return { code: 2, stdout: `no answer: gh could not read PR #${number} ${failed} times in a row; last error: ${why}\n` };
      }
      if (now() >= until) {
        const at = pinned === undefined ? "" : ` at ${pinned.slice(0, 7)}`;
        return { code: 3, stdout: `timeout after ${minutes} minutes${at} on PR #${number}; GitHub could not be read at the last poll: ${why}\n` };
      }
      await sleep(POLL_MS);
      continue;
    }
    failed = 0;
    if (view.state !== "OPEN") {
      return { code: 2, stdout: `no answer: PR #${number} is ${view.state.toLowerCase()}\n` };
    }
    const head = view.headRefOid.toLowerCase();
    pinned ??= head;
    if (!same(head, pinned)) {
      return { code: 4, stdout: `head moved: waited on ${pinned}, PR #${number} is now at ${head}\n` };
    }
    // With `ci` names only those checks count (as in `braid wait` and `accept`); an unrelated bot status doesn't.
    const checks = checksOf(view.statusCheckRollup ?? []).filter((c) => names.length === 0 || names.includes(c.name));
    // Without names every reported check counts, so a green set stays open to a late check for the start grace.
    const fresh = checks.map((c) => c.name).filter((n) => !known.has(n));
    if (fresh.length > 0) {
      const starts = (view.statusCheckRollup ?? []).map(startedOf).filter(Number.isFinite);
      const first = starts.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...starts);
      grewAt = known.size === 0 && first <= now() ? first : now();
      fresh.forEach((n) => known.add(n));
    }
    const notReported = names.filter((n) => !checks.some((c) => c.name === n));
    const pending = checks.filter((c) => c.result === "pending");
    const t = now();
    if (t >= start + START_MS && (notReported.length > 0 || checks.length === 0)) {
      const what = notReported.length > 0 ? notReported.join(", ") : "any check";
      return { code: 2, stdout: `no answer: ${what} never reported on ${head.slice(0, 7)} within 5 minutes\n` };
    }
    const settled = names.length > 0 || t >= grewAt + GRACE_MS;
    if (pending.length === 0 && notReported.length === 0 && checks.length > 0 && (settled || checks.some((c) => c.result === "failing"))) {
      const failed = checks.some((c) => c.result === "failing");
      return { code: failed ? 1 : 0, stdout: `${checks.map(line).join("\n")}\n${failed ? "failed" : "green"} at ${head.slice(0, 7)} on PR #${number}\n` };
    }
    if (t >= until) {
      const parts = [
        pending.length > 0 ? `still running: ${pending.map((c) => c.name).join(", ")}` : "",
        notReported.length > 0 ? `not started: ${notReported.join(", ")}` : "",
        pending.length === 0 && notReported.length === 0 && checks.length > 0 ? "waiting for more checks to appear (start grace)" : "",
        checks.length === 0 && notReported.length === 0 ? "no check yet" : "",
      ].filter((p) => p !== "");
      return { code: 3, stdout: `timeout after ${minutes} minutes at ${head.slice(0, 7)} on PR #${number}; ${parts.join("; ")}\n` };
    }
    await sleep(POLL_MS);
  }
}
