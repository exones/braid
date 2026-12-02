// `braid pr wait <number> [--head <sha>] [--timeout <minutes>]`: blocks until every check on a PR's head has finished, so a
// coordinator, fix coordinator or worker waits for CI in one call instead of a sleep-and-poll loop in its turn (and a subagent,
// which has no `watch_pull_request`, can wait at all). It reads only, through `gh pr view <n> --json headRefOid,state,statusCheckRollup`
// every 15 s. The head is `--head` (a full or short sha) or, without it, the head at the first read; once the PR's head is
// another commit, the checks seen are not that head's, and the wait ends. When BRAID.md names `ci` checks, each must report (a
// missing one is "not started"); the others the PR reports are waited for too. The exit code is the answer:
// 0 every check finished and passed, 1 every check finished and one failed, 2 no answer (an error, a closed PR, or no check
// within 5 minutes), 3 still running when the time is up (call again), 4 the head moved (or isn't `--head`).
import { runGh, runsOf, type GhRunner } from "../board/github.js";
import { UsageError } from "./braids.js";
import { ciChecks } from "./coordinate.js";
import { parse, str } from "./edit.js";

const POLL_MS = 15_000;
/** How long a head may show no check at all before the wait gives up on it. */
const START_MS = 5 * 60_000;

export interface PrWaitOptions {
  readonly gh?: GhRunner;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
  /** The `ci` names of BRAID.md; read from `root` when not given. */
  readonly ci?: readonly string[];
}

export interface PrWaitResult {
  /** 0 green, 1 failed, 2 no answer, 3 still running at the limit, 4 the head moved. */
  readonly code: 0 | 1 | 2 | 3 | 4;
  readonly stdout: string;
}

const usage = "usage: braid pr wait <number> [--head <sha>] [--timeout <minutes>]  (a PR number; --head: the reviewed head, full or short; minutes may be a fraction, default 30)";

type Result = "passing" | "failing" | "pending" | "not started";

interface Read {
  readonly head: string;
  readonly state: string;
  readonly checks: readonly { readonly name: string; readonly result: Result }[];
}

/** One `gh pr view`; a string is why it can't be read. */
function readPr(run: GhRunner, root: string, pr: string, ci: readonly string[]): Read | string {
  const r = run(root, ["pr", "view", pr, "--json", "headRefOid,state,statusCheckRollup"]);
  if (r.error !== undefined || r.status !== 0) {
    return (r.stderr.trim().split(/\r?\n/)[0] ?? "") || r.error?.message || "gh failed";
  }
  try {
    const raw = JSON.parse(r.stdout) as { headRefOid?: string; state?: string; statusCheckRollup?: Parameters<typeof runsOf>[0] };
    // A re-run lists the name again: the newest entry (GitHub lists them oldest first) answers for it.
    const byName = new Map<string, Result>();
    for (const c of runsOf(raw.statusCheckRollup ?? [])) {
      byName.set(c.name, c.result);
    }
    const named = ci.map((name) => ({ name, result: byName.get(name) ?? ("not started" as const) }));
    const others = [...byName].filter(([name]) => !ci.includes(name)).map(([name, result]) => ({ name, result }));
    return { head: raw.headRefOid ?? "", state: (raw.state ?? "").toUpperCase(), checks: [...named, ...others] };
  } catch {
    return "gh gave unreadable output";
  }
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** One line per check, then the answer's line. */
const lines = (read: Read): string => read.checks.map((c) => `${c.name}: ${c.result}\n`).join("");

export async function prWaitCommand(root: string, args: readonly string[], opts: PrWaitOptions = {}): Promise<PrWaitResult> {
  const { positionals, values } = parse("braid pr wait", args, { head: { type: "string" }, timeout: { type: "string" } });
  const m = positionals.length === 1 ? /^#?(\d+)$/.exec(positionals[0] ?? "") : null;
  if (m === null) {
    throw new UsageError(usage);
  }
  const pr = m[1] ?? "";
  const wanted = str(values, "head")?.toLowerCase();
  if (wanted !== undefined && !/^[0-9a-f]{7,40}$/.test(wanted)) {
    throw new UsageError(`--head needs a commit sha (7 to 40 hex characters); got: ${wanted}`);
  }
  const rawTimeout = str(values, "timeout") ?? "30";
  const minutes = Number(rawTimeout);
  if (!/^\d+(\.\d+)?$/.test(rawTimeout) || !(minutes > 0)) {
    throw new UsageError(`--timeout needs a number of minutes above 0; got: ${rawTimeout}`);
  }
  const ci = opts.ci ?? ciChecks(root);
  const run = opts.gh ?? runGh;
  const sleep = opts.sleep ?? realSleep;
  const now = opts.now ?? Date.now;
  const start = now();
  const until = start + minutes * 60_000;
  let head = wanted;
  let unread: string | null = null;
  let last: Read | null = null;
  for (;;) {
    const read = readPr(run, root, pr, ci);
    if (typeof read === "string") {
      unread = read;
      // A first read that fails is an answer (no such PR, gh not signed in); a later one is waited through.
      if (last === null) {
        return { code: 2, stdout: `PR #${pr} can't be read: ${read}\n` };
      }
    } else {
      unread = null;
      last = read;
      head ??= read.head;
      const short = read.head.slice(0, 7);
      if (!read.head.startsWith(head)) {
        return { code: 4, stdout: `${lines(read)}head moved: PR #${pr} is at ${short}, not ${head.slice(0, 7)}; the checks above are the new head's\n` };
      }
      const of = (result: Result) => read.checks.filter((c) => c.result === result).map((c) => c.name);
      const open = [...of("pending"), ...of("not started")];
      if (read.checks.length > 0 && open.length === 0) {
        return of("failing").length > 0
          ? { code: 1, stdout: `${lines(read)}failed at ${short} on PR #${pr}: ${of("failing").join(", ")}\n` }
          : { code: 0, stdout: `${lines(read)}green at ${short} on PR #${pr}: ${read.checks.length} check${read.checks.length === 1 ? "" : "s"} passed\n` };
      }
      if (read.state === "CLOSED") {
        return { code: 2, stdout: `${lines(read)}PR #${pr} is closed without a merge; its checks at ${short} won't finish\n` };
      }
      if (read.checks.length === 0 && now() - start >= START_MS) {
        return { code: 2, stdout: `no check appeared on PR #${pr} at ${short} after ${Math.round((now() - start) / 60_000)} minutes\n` };
      }
    }
    if (now() >= until) {
      const state = last === null ? "" : lines(last);
      const why = unread !== null ? `; GitHub could not be read at the last poll (${unread})` : last !== null && last.checks.length === 0 ? "; no check yet" : "";
      return { code: 3, stdout: `${state}still running after ${minutes} minutes on PR #${pr}${head === undefined ? "" : ` at ${head.slice(0, 7)}`}${why}; call again\n` };
    }
    await sleep(Math.min(POLL_MS, Math.max(0, until - now())));
  }
}
