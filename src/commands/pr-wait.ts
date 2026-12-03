// `braid pr wait <number> [--head <sha>] [--timeout <minutes>]`: blocks until every check on one PR head has
// finished, for agents that can't watch a PR (fix coordinators, workers; decision D118). It reads only (`gh pr view`),
// never merges, re-runs or comments. Exit codes follow `braid wait`: 0 all green, 1 a check failed (after every
// check finished), 2 no answer (closed or merged PR, `gh` error, a `ci` check that never reported within 5
// minutes), 3 still running at the timeout, 4 the PR's head moved away from the one waited on.
import { runGh, type GhRunner } from "../board/github.js";
import { UsageError } from "./braids.js";
import { ciChecks } from "./coordinate.js";
import { parse, str } from "./edit.js";

const POLL_MS = 15_000;
/** How long a check named in `ci` may stay unreported before the wait gives up on it. */
const START_MS = 5 * 60_000;
const DEFAULT_MINUTES = 20;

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

const usage = "usage: braid pr wait <number> [--head <sha>] [--timeout <minutes>]  (minutes may be a fraction; default 20)";
const PASSED = new Set(["SUCCESS", "NEUTRAL", "SKIPPED"]);

interface Rollup {
  readonly __typename?: string;
  readonly name?: string;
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
}
interface Check {
  readonly name: string;
  readonly result: "passing" | "failing" | "pending";
  /** The conclusion, or the status while it runs. */
  readonly shown: string;
  readonly url: string;
}

/** One entry per check name (the newest run when a name repeats), both check runs and commit statuses. */
function checksOf(rollup: readonly Rollup[]): Check[] {
  const byName = new Map<string, Rollup>();
  for (const r of rollup) {
    const name = r.name ?? r.context ?? "";
    const old = byName.get(name);
    if (name !== "" && (old === undefined || Date.parse(r.startedAt ?? "") >= Date.parse(old.startedAt ?? ""))) {
      byName.set(name, r);
    }
  }
  return [...byName].map(([name, r]) => {
    const url = r.detailsUrl ?? r.targetUrl ?? "";
    if (r.status === undefined && r.conclusion === undefined) {
      // A commit status: its state is the answer.
      const s = (r.state ?? "PENDING").toUpperCase();
      return { name, url, shown: s, result: s === "PENDING" || s === "EXPECTED" ? "pending" : PASSED.has(s) ? "passing" : "failing" } as Check;
    }
    if ((r.status ?? "COMPLETED").toUpperCase() !== "COMPLETED") {
      return { name, url, shown: (r.status ?? "").toLowerCase(), result: "pending" } as Check;
    }
    const c = (r.conclusion ?? "").toUpperCase();
    return { name, url, shown: c.toLowerCase(), result: PASSED.has(c) ? "passing" : "failing" } as Check;
  });
}

const line = (c: Check) => `${c.name}: ${c.shown}${c.url === "" ? "" : ` ${c.url}`}`;
const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function prWaitCommand(root: string, args: readonly string[], opts: PrWaitOptions = {}): Promise<PrWaitResult> {
  const { positionals, values } = parse("braid pr wait", args, { head: { type: "string" }, timeout: { type: "string" } });
  const m = positionals.length === 1 ? /^#?(\d+)$/.exec(positionals[0] ?? "") : null;
  if (m === null) {
    throw new UsageError(usage);
  }
  const number = m[1] ?? "";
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
  for (;;) {
    const r = run(root, ["pr", "view", number, "--json", "state,headRefOid,statusCheckRollup"]);
    if (r.error !== undefined || r.status !== 0) {
      const why = (r.error?.message ?? r.stderr).trim().split("\n")[0] ?? "";
      return { code: 2, stdout: `no answer: gh could not read PR #${number}: ${why}\n` };
    }
    let view: View;
    try {
      view = JSON.parse(r.stdout) as View;
    } catch {
      return { code: 2, stdout: `no answer: gh gave no JSON for PR #${number}\n` };
    }
    if (view.state !== "OPEN") {
      return { code: 2, stdout: `no answer: PR #${number} is ${view.state.toLowerCase()}\n` };
    }
    const head = view.headRefOid.toLowerCase();
    pinned ??= head;
    if (!same(head, pinned)) {
      return { code: 4, stdout: `head moved: waited on ${pinned}, PR #${number} is now at ${head}\n` };
    }
    const checks = checksOf(view.statusCheckRollup ?? []);
    const notReported = names.filter((n) => !checks.some((c) => c.name === n));
    const pending = checks.filter((c) => c.result === "pending");
    const t = now();
    if (t >= start + START_MS && (notReported.length > 0 || checks.length === 0)) {
      const what = notReported.length > 0 ? notReported.join(", ") : "any check";
      return { code: 2, stdout: `no answer: ${what} never reported on ${head.slice(0, 7)} within 5 minutes\n` };
    }
    if (pending.length === 0 && notReported.length === 0 && checks.length > 0) {
      const failed = checks.some((c) => c.result === "failing");
      return { code: failed ? 1 : 0, stdout: `${checks.map(line).join("\n")}\n${failed ? "failed" : "green"} at ${head.slice(0, 7)} on PR #${number}\n` };
    }
    if (t >= until) {
      const parts = [
        pending.length > 0 ? `still running: ${pending.map((c) => c.name).join(", ")}` : "",
        notReported.length > 0 ? `not started: ${notReported.join(", ")}` : "",
        checks.length === 0 && notReported.length === 0 ? "no check yet" : "",
      ].filter((p) => p !== "");
      return { code: 3, stdout: `timeout after ${minutes} minutes at ${head.slice(0, 7)} on PR #${number}; ${parts.join("; ")}\n` };
    }
    await sleep(POLL_MS);
  }
}
