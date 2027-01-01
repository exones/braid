// The PR of an accepted item that has left the 500 newest PRs `gh pr list` returns (0167). `braid accept` writes the PR's link into the
// `accepted` event's `review`; for an item whose PR the list lacks, that one PR is read with `gh pr view`. A merged one is kept
// (a merge is final) in memory and in `.braid/accepted-prs.json`, by every command, so each is read once. A failed read changes nothing
// and is tried again at the next refresh. An item is merged only from GitHub's answer for that PR, never from the event alone.
import { Worker } from "node:worker_threads";
import { countedMerge, doneOn, lastMove, type Lifecycle } from "../braids/lifecycle.js";
import { KeptMap } from "../braids/kept.js";
import type { Braid } from "../braids/store.js";
import { RATE_ARGS, rateLimited, withReset } from "./ghfailure.js";
import { explain, failureOf, keyOfBranch, type GhResult, type GhRunner, type GhRunnerAsync, type Github, type PullRequest } from "./github.js";

const FIELDS = "number,url,state,headRefName,headRefOid,baseRefName,mergedAt";

/** The PR number in the review link of the item's newest `accepted` event (`…/pull/<n>`); null when it has none. */
export function acceptedPrNumber(life: Lifecycle | undefined): number | null {
  for (const e of [...(life?.events ?? [])].reverse()) {
    if (e.kind === "accepted") {
      const n = /\/pull\/(\d+)(?:[/?#]|$)/.exec(e.review)?.[1];
      if (n !== undefined) {
        return Number(n);
      }
    }
  }
  return null;
}

const isPr = (v: unknown): v is PullRequest => typeof v === "object" && v !== null && typeof (v as PullRequest).number === "number" && typeof (v as PullRequest).url === "string" && (v as PullRequest).state === "merged" && typeof (v as PullRequest).branch === "string";
/** The `<owner>/<repo>` of a PR's URL, lower-cased; null for another form. */
const repoOf = (url: string): string | null => /^https?:\/\/[^/]+\/([^/]+\/[^/]+)\/pull\/\d+/.exec(url)?.[1]?.toLowerCase() ?? null;

/** Whether a kept PR may be one of this repository: not when its URL and those of the list name different ones (a copied `.braid`). */
function ofThisRepo(gh: Github, pr: PullRequest): boolean {
  const own = [...gh.prs.values()].map((p) => repoOf(p.url)).find((r) => r !== null);
  const its = repoOf(pr.url);
  return own === undefined || its === null || its === own;
}

const kept = new Map<string, KeptMap<PullRequest>>();
const keptFor = (root: string): KeptMap<PullRequest> => {
  let k = kept.get(root);
  if (k === undefined) {
    k = new KeptMap<PullRequest>({ file: "accepted-prs.json", key: /^\d+$/, store: (v) => v, load: (s) => (isPr(s) ? s : undefined), entries: 20_000, bytes: 8_000_000, everyRun: true });
    k.attach(root);
    kept.set(root, k);
  }
  return k;
};

/** What to read: item key to PR number, for the accepted items the list doesn't hold and the cache doesn't know. */
function missing(gh: Github, life: ReadonlyMap<string, Lifecycle>): Map<string, number> {
  const out = new Map<string, number>();
  if (gh.status.state !== "ok") {
    return out;
  }
  for (const [id, l] of life) {
    const n = acceptedPrNumber(l);
    if (n !== null && !gh.prs.has(id)) {
      out.set(id, n);
    }
  }
  return out;
}

/**
 * What to look up by head branch (0187/A, y0sm): an item whose last move is `started` on a branch, with no `done`, no
 * accepted PR number and no PR in the list, when that list came back full: its merged PR may have left the 500 newest.
 * A list that isn't full holds every PR, so nothing is asked (0187/G).
 *
 * A found merged PR is kept in `.braid/head-lookups.json` and used by every command: a merge is final. A branch can carry
 * a new PR after its merged one, so a kept PR is used only while nothing says otherwise: any PR of the item in the list
 * (every open one, and the newest) comes first, and one merged before the item was last started is asked again, as a miss is.
 * So is one that doesn't make a braid with strands Done (`countedMerge`: an early PR, merged before its strands were), or
 * whose strands' PRs are still to be read: the final PR may have left the list since. The newest merged PR then counts.
 * A miss isn't asked again for `RETRY_MS` in one process (the board). A read command (`gh.cacheMs` set) also keeps its
 * misses in the file for the next one, and asks again under `--fresh`; a command that decides something asks again.
 */
const RETRY_MS = 10 * 60_000;
interface Looked {
  readonly at: number;
  readonly pr: PullRequest | null;
}
const isLooked = (v: unknown): v is Looked => typeof v === "object" && v !== null && typeof (v as Looked).at === "number" && ((v as Looked).pr === null || isPr((v as Looked).pr));
const lookups = new Map<string, KeptMap<Looked>>();
/** The file's found PR stays against a miss, and against an older PR of the same item and repository another process found. */
const newerFound = (inFile: Looked, saved: Looked): boolean =>
  isLooked(inFile) && inFile.pr !== null && (saved.pr === null || (saved.pr.number < inFile.pr.number && keyOfBranch(saved.pr.branch ?? "") === keyOfBranch(inFile.pr.branch ?? "") && repoOf(saved.pr.url) === repoOf(inFile.pr.url)));
const lookupsFor = (root: string): KeptMap<Looked> => {
  let k = lookups.get(root);
  if (k === undefined) {
    k = new KeptMap<Looked>({ file: "head-lookups.json", key: /^\S+ \S+$/, store: (v) => v, load: (s) => (isLooked(s) ? s : undefined), entries: 2000, bytes: 1_000_000, everyRun: true, keeps: newerFound });
    lookups.set(root, k);
  }
  return k;
};
/** Keeps an answer until the next `flushKept`; a deciding command's miss stays in this process. */
function rememberLookup(root: string, gh: Github, key: string, branch: string, pr: PullRequest | null): void {
  lookupsFor(root).set(`${key} ${branch}`, { at: Date.now(), pr }, pr !== null || gh.cacheMs !== undefined);
}

/** Writes what the lookups of this process added, both files in one go each. */
function flushKept(root: string, waitMs?: number): void {
  kept.get(root)?.flush(waitMs);
  lookups.get(root)?.flush(waitMs);
}

function startedBranches(root: string, gh: Github, life: ReadonlyMap<string, Lifecycle>, now: number, hits: Map<string, PullRequest>, braids: readonly Braid[], unread: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  if (gh.status.state !== "ok" || gh.full !== true) {
    return out;
  }
  const kept = lookupsFor(root);
  kept.attach(root);
  // Kept PRs of braids with strands: judged once every strand's kept PR is in `hits`.
  const judged: [Braid, string][] = [];
  for (const [id, l] of life) {
    const last = lastMove(l);
    if (last?.kind === "started" && last.branch !== "" && !doneOn(l) && acceptedPrNumber(l) === null && !gh.prs.has(id)) {
      const name = `${id} ${last.branch}`;
      const stored = kept.get(name);
      // A kept PR of another item or repository (a damaged or copied file) is no answer; another branch of the item is (0228).
      const seen = stored?.pr != null && (keyOfBranch(stored.pr.branch ?? "") !== id || !ofThisRepo(gh, stored.pr)) ? undefined : stored;
      const sinceStart = seen?.pr != null && Date.parse(seen.pr.mergedAt ?? "") >= Date.parse(last.at);
      // An answer of this process (or, for a read command, of the file) that is young enough to stand.
      const recent = seen !== undefined && gh.cacheMs !== 0 && !(gh.cacheMs === undefined && kept.fromDisk(name)) && now >= seen.at && now - seen.at < RETRY_MS;
      if (!sinceStart && !recent) {
        out.set(id, last.branch);
      } else if (seen?.pr != null) {
        hits.set(id, seen.pr);
        const braid = recent ? undefined : braids.find((b) => b.number === id && b.strands.length > 0);
        if (braid !== undefined) {
          judged.push([braid, last.branch]);
        }
      }
    }
  }
  for (const [braid, branch] of judged) {
    const pending = braid.strands.some((s) => out.has(`${braid.number}/${s.letter}`) || unread.includes(`${braid.number}/${s.letter}`));
    // The kept PR stays in `hits` for an ask that isn't answered; an answer replaces it.
    if (pending || countedMerge(braid, braid.number, life, new Map([...gh.prs, ...hits])) === null) {
      out.set(braid.number, branch);
    }
  }
  return out;
}

const listArgs = (branch: string): string[] => ["pr", "list", "--head", branch, "--state", "merged", "--limit", "5", "--json", FIELDS];

// The item's PR may come from its id with another slug (0228): a second question by the start of the branch name, asked only
// when the recorded branch's answer is "no merged PR". `keyOfBranch` still decides which of the answers are the item's.
const headSearch = (key: string): string => `head:braid/${key}- sort:created-desc`;
const SEARCHED = 20;
const searchArgs = (key: string): string[] => ["pr", "list", "--state", "merged", "--search", headSearch(key), "--limit", String(SEARCHED), "--json", FIELDS];

/** The newest merged PR of the item from `gh pr list`'s answer, as `mergedOf` reads one; with `since`, one merged before it is none. */
function newestMerged(key: string, r: GhResult, since?: string): PullRequest | null | undefined {
  if (r.error !== undefined || r.status !== 0) {
    return undefined;
  }
  try {
    const list = JSON.parse(r.stdout) as { number: number }[];
    const found = list
      .map((raw) => mergedOf(key, { ...r, stdout: JSON.stringify({ state: "MERGED", ...raw }) }))
      .filter((p): p is PullRequest => p !== null && (since === undefined || Date.parse(p.mergedAt ?? "") >= Date.parse(since)))
      .sort((a, b) => b.number - a.number)[0];
    return found ?? null;
  } catch {
    return undefined;
  }
}

/** A merged PR of this item from `gh pr view`'s answer; null for any other answer (failed, unreadable, open, closed, another item's branch). */
function mergedOf(key: string, r: GhResult): PullRequest | null {
  if (r.error !== undefined || r.status !== 0) {
    return null;
  }
  try {
    const raw = JSON.parse(r.stdout) as { number: number; url: string; state: string; headRefName: string; headRefOid?: string; baseRefName?: string; mergedAt?: string | null };
    if (raw.state !== "MERGED" || keyOfBranch(raw.headRefName) !== key) {
      return null;
    }
    return { number: raw.number, url: raw.url, state: "merged", checks: "passing", branch: raw.headRefName, ...(raw.headRefOid === undefined ? {} : { head: raw.headRefOid }), ...(raw.baseRefName === undefined ? {} : { base: raw.baseRefName }), ...(typeof raw.mergedAt === "string" ? { mergedAt: raw.mergedAt } : {}) };
  } catch {
    return null;
  }
}

/** `gh`'s words for a PR number the repository doesn't have: an answer, not a failed read. */
const NO_SUCH_PR = /Could not resolve to a PullRequest/i;

/** What `gh pr view` says: a merged PR of the item, null for an answer without one, undefined for no answer. */
function viewed(key: string, r: GhResult): PullRequest | null | undefined {
  if (r.error !== undefined || r.status !== 0) {
    return r.error === undefined && NO_SUCH_PR.test(r.stderr) ? null : undefined;
  }
  try {
    JSON.parse(r.stdout);
  } catch {
    return undefined;
  }
  return mergedOf(key, r);
}

const viewArgs = (n: number): string[] => ["pr", "view", String(n), "--json", FIELDS];

/**
 * The merged PRs GitHub already confirmed for these items, from `.braid/accepted-prs.json` and `.braid/head-lookups.json`:
 * what still counts as done when GitHub gives no answer.
 */
export function keptMerges(root: string, life: ReadonlyMap<string, Lifecycle>): Map<string, PullRequest> {
  const out = new Map<string, PullRequest>();
  const byNumber = keptFor(root);
  const byBranch = lookupsFor(root);
  byNumber.attach(root);
  byBranch.attach(root);
  for (const [id, l] of life) {
    const n = acceptedPrNumber(l);
    const last = lastMove(l);
    const pr = n !== null ? byNumber.get(String(n)) : last?.kind === "started" && last.branch !== "" ? byBranch.get(`${id} ${last.branch}`)?.pr : undefined;
    if (pr !== undefined && pr !== null && keyOfBranch(pr.branch ?? "") === id && (n !== null || (last?.kind === "started" && Date.parse(pr.mergedAt ?? "") >= Date.parse(last.at)))) {
      out.set(id, pr);
    }
  }
  return out;
}

function joined(gh: Github, found: ReadonlyMap<string, PullRequest>): Github {
  return found.size === 0 ? gh : { ...gh, prs: new Map([...gh.prs, ...found]) };
}

/**
 * The record's entries a command decides from: the items of these braids and of the braids they depend on. A command that
 * decides about some braids passes these to `withAcceptedPrs`, so its lookups don't grow with the project's record.
 */
export function lifeOf(life: ReadonlyMap<string, Lifecycle>, braids: readonly Braid[]): ReadonlyMap<string, Lifecycle> {
  const numbers = new Set(braids.flatMap((b) => [b, ...b.strands].flatMap((i) => [i.brief.id, ...i.brief.dependencies].map((id) => id.slice(0, 4)))));
  return new Map([...life].filter(([id]) => numbers.has(id.slice(0, 4))));
}

// Up to `SINGLE` lookups are one `gh` call each, more go into queries of `BATCH`. A read that only prints the whole
// project stops after `BATCHES` queries; a read a command decides from looks up all of its items. What is left out,
// or what GitHub doesn't answer, stays unknown and is named.
const SINGLE = 8;
const BATCH = 50;
const BATCHES = 4;
const PROGRESS_AFTER_MS = 2000;

/** One PR to look up: an accepted item's by its number, a started item's by its head branch (`search`: the second question, for a PR merged at or after `since`). */
type Ask = { readonly key: string; readonly n: number } | { readonly key: string; readonly branch: string; readonly search?: boolean; readonly since?: string | undefined };

const NODE = `{${FIELDS.split(",").join(" ")}}`;
const aliasOf = (ask: Ask, i: number): string =>
  "n" in ask
    ? `a${i}:pullRequest(number:${ask.n})${NODE}`
    : `a${i}:pullRequests(headRefName:${JSON.stringify(ask.branch)},states:MERGED,first:5,orderBy:{field:CREATED_AT,direction:DESC}){nodes${NODE}}`;

/** `gh` fills `{owner}` and `{repo}` from the project's repository. */
const batchArgs = (asks: readonly Ask[]): string[] => ["api", "graphql", "-F", "owner={owner}", "-F", "name={repo}", "-f", `query=query($owner:String!,$name:String!){repository(owner:$owner,name:$name){${asks.map(aliasOf).join(" ")}}}`];

/** A batch of second questions; GraphQL's `search` takes its whole query as a value, in which `gh` fills the repository. */
const searchBatchArgs = (asks: readonly Ask[]): string[] => [
  "api",
  "graphql",
  ...asks.flatMap((a, i) => ["-F", `q${i}=repo:{owner}/{repo} is:pr is:merged ${headSearch(a.key)}`]),
  "-f",
  `query=query(${asks.map((_, i) => `$q${i}:String!`).join(",")}){${asks.map((_, i) => `a${i}:search(query:$q${i},type:ISSUE,first:${SEARCHED}){nodes{... on PullRequest${NODE}}}`).join(" ")}}`,
];

/** The `data` of a search batch; no answer for any alias when `gh` failed. */
function searchesOf(r: GhResult): Record<string, unknown> {
  if (r.error !== undefined) {
    return {};
  }
  try {
    return (JSON.parse(r.stdout) as { data?: Record<string, unknown> | null }).data ?? {};
  } catch {
    return {};
  }
}

/** What a single call or a batch's alias says: a merged PR, null for an answer without one, undefined for no answer. */
function answerOf(ask: Ask, raw: unknown): PullRequest | null | undefined {
  if (typeof raw !== "object" || raw === null) {
    return undefined;
  }
  if ("n" in ask) {
    return mergedOf(ask.key, { status: 0, stdout: JSON.stringify(raw), stderr: "" });
  }
  const nodes = (raw as { nodes?: unknown }).nodes;
  // A `null` among them is a PR GitHub didn't give (an error stands beside it): no answer.
  return Array.isArray(nodes) && !nodes.includes(null) ? newestMerged(ask.key, { status: 0, stdout: JSON.stringify(nodes), stderr: "" }, ask.since) : undefined;
}

/** The batch's repository object; `gh` exits non-zero when one alias errors (a PR number that isn't there), with the rest in its output. */
function repositoryOf(r: GhResult): Record<string, unknown> {
  if (r.error !== undefined) {
    return {};
  }
  try {
    const out = JSON.parse(r.stdout) as { data?: { repository?: Record<string, unknown> | null }; errors?: readonly { type?: string; path?: readonly unknown[] }[] };
    const repository = { ...out.data?.repository };
    // A number the repository doesn't have is answered: an empty object, which reads as no merged PR.
    for (const e of out.errors ?? []) {
      const alias = e.type === "NOT_FOUND" ? e.path?.[1] : undefined;
      if (typeof alias === "string") {
        repository[alias] ??= {};
      }
    }
    return repository;
  } catch {
    return {};
  }
}

// A `gh` call blocks this thread, so a timer in a thread of its own writes the line while the call runs.
const LATE = `const { parentPort, workerData } = require("node:worker_threads");
let line = "";
parentPort.on("message", (l) => (line = l));
setTimeout(() => require("node:fs").writeSync(2, line), workerData);`;

/**
 * A line on standard error once the lookups have taken a few seconds, also while one call runs: what is read and how
 * many are left. `say` comes before each call; `done` ends the timer.
 */
function progress(since: number): { say(left: number, of: number): void; done(): void } {
  let late: Worker | undefined;
  return {
    say(left, of) {
      const line = `reading merged PRs from GitHub: ${left} of ${of} left\n`;
      const wait = since + PROGRESS_AFTER_MS - Date.now();
      if (wait <= 0) {
        process.stderr.write(line);
        return;
      }
      if (late === undefined) {
        late = new Worker(LATE, { eval: true, workerData: wait });
        late.unref();
      }
      late.postMessage(line);
    },
    done() {
      void late?.terminate();
    },
  };
}

/**
 * `gh` with the accepted items' PRs outside its list added (merged ones only). `bounded` is for a read that only prints
 * the whole project: a command that decides something leaves no item out. `braids` are those the command reads: a braid
 * with strands among them has its kept PR judged against its strands.
 */
export function withAcceptedPrs(root: string, gh: Github, life: ReadonlyMap<string, Lifecycle>, run: GhRunner, o: { readonly bounded?: boolean; readonly braids?: readonly Braid[] } = {}): Github {
  const since = Date.now();
  const todo = missing(gh, life);
  const cache = todo.size === 0 ? null : keptFor(root);
  const found = new Map<string, PullRequest>();
  const asks: Ask[] = [];
  for (const [key, n] of todo) {
    const hit = cache?.get(String(n));
    if (hit !== undefined && keyOfBranch(hit.branch ?? "") === key && ofThisRepo(gh, hit)) {
      found.set(key, hit);
    } else {
      asks.push({ key, n });
    }
  }
  for (const [key, branch] of startedBranches(root, gh, life, Date.now(), found, o.braids ?? [], asks.map((a) => a.key))) {
    asks.push({ key, branch });
  }
  // The second questions of the started items whose recorded branch has no merged PR; such a miss is kept only once answered.
  const again: Ask[] = [];
  const take = (ask: Ask, pr: PullRequest | null | undefined): void => {
    if (pr === null && !("n" in ask) && ask.search !== true) {
      again.push({ ...ask, search: true, since: lastMove(life.get(ask.key))?.at });
      return;
    }
    if (!("n" in ask) && pr !== undefined) {
      rememberLookup(root, gh, ask.key, ask.branch, pr);
    }
    if (pr !== undefined && pr !== null) {
      found.set(ask.key, pr);
      if ("n" in ask) {
        cache?.set(String(ask.n), pr);
      }
    }
  };
  const unknown: string[] = [];
  // Those GitHub didn't answer for (not those a bounded read leaves out), and why the first of them.
  const unread: string[] = [];
  let failed: GhResult | undefined;
  const limited = (): boolean => failed !== undefined && rateLimited(failed.stderr);
  const noAnswer = (ask: Ask, r: GhResult | undefined): void => {
    failed ??= r;
    unknown.push(ask.key);
    unread.push(ask.key);
  };
  const note = progress(since);
  try {
    if (asks.length <= SINGLE) {
      let left = asks.length;
      const ask1 = (ask: Ask): void => {
        // Every further call would be refused too.
        if (limited()) {
          noAnswer(ask, undefined);
          return;
        }
        note.say(left, asks.length);
        const r = run(root, "n" in ask ? viewArgs(ask.n) : ask.search === true ? searchArgs(ask.key) : listArgs(ask.branch));
        const pr = "n" in ask ? viewed(ask.key, r) : newestMerged(ask.key, r, ask.since);
        take(ask, pr);
        if (pr === undefined) {
          noAnswer(ask, r);
        }
      };
      for (const ask of asks) {
        ask1(ask);
        left--;
      }
      left = again.length;
      for (const ask of again) {
        ask1(ask);
        left--;
      }
    } else {
      // The newest items first: what a bounded read leaves out is the oldest.
      const newest = [...asks].sort((a, b) => b.key.localeCompare(a.key));
      const end = o.bounded === true ? Math.min(newest.length, BATCH * BATCHES) : newest.length;
      // Then the second questions, of those the first round reached: at most as many queries again.
      const rounds = (list: readonly Ask[], args: (part: readonly Ask[]) => string[], answersOf: (r: GhResult) => Record<string, unknown>): void => {
        for (let at = 0; at < list.length; at += BATCH) {
          const part = list.slice(at, at + BATCH);
          if (limited()) {
            part.forEach((ask) => noAnswer(ask, undefined));
            continue;
          }
          note.say(list.length - at, list.length);
          const r = run(root, args(part));
          const answers = answersOf(r);
          part.forEach((ask, i) => {
            const pr = answerOf(ask, answers[`a${i}`]);
            take(ask, pr);
            if (pr === undefined) {
              noAnswer(ask, r);
            }
          });
          flushKept(root);
        }
      };
      rounds(newest.slice(0, end), batchArgs, repositoryOf);
      rounds(again, searchBatchArgs, searchesOf);
      unknown.push(...newest.slice(end).map((a) => a.key));
    }
  } finally {
    note.done();
  }
  flushKept(root);
  if (unknown.length > 0) {
    process.stderr.write(`note: the PRs of ${unknown.length} item${unknown.length === 1 ? "" : "s"} could not be looked up (${unknown.slice(0, 5).join(", ")}${unknown.length > 5 ? ", …" : ""}); they read as stored\n`);
  }
  const out = joined(gh, found);
  return unread.length === 0 || failed === undefined ? out : { ...out, unread: { ids: unread, reason: explain(root, run, failureOf(failed)) } };
}

/** `withAcceptedPrs` for the board, with `gh` run without blocking the process. */
export async function withAcceptedPrsAsync(root: string, gh: Github, life: ReadonlyMap<string, Lifecycle>, run: GhRunnerAsync, braids: readonly Braid[] = []): Promise<Github> {
  const todo = missing(gh, life);
  const cache = todo.size === 0 ? null : keptFor(root);
  const unread: string[] = [];
  let failed: GhResult | undefined;
  const noAnswer = (key: string, r: GhResult): void => {
    failed ??= r;
    unread.push(key);
  };
  const entries = await Promise.all(
    [...todo].map(async ([key, n]) => {
      const hit = cache?.get(String(n));
      const known = hit !== undefined && keyOfBranch(hit.branch ?? "") === key && ofThisRepo(gh, hit);
      let pr: PullRequest | null | undefined = hit;
      if (!known) {
        const r = await run(root, viewArgs(n));
        pr = viewed(key, r);
        if (pr === undefined) {
          noAnswer(key, r);
        } else if (pr !== null) {
          cache?.set(String(n), pr);
        }
      }
      return [key, pr ?? null] as const;
    }),
  );
  const found = new Map(entries.filter((e): e is readonly [string, PullRequest] => e[1] !== null));
  const looked = await Promise.all(
    [...startedBranches(root, gh, life, Date.now(), found, braids, [...todo.keys()].filter((k) => !found.has(k)))].map(async ([key, branch]) => {
      let r = await run(root, listArgs(branch));
      let pr = newestMerged(key, r);
      if (pr === null) {
        r = await run(root, searchArgs(key));
        pr = newestMerged(key, r, lastMove(life.get(key))?.at);
      }
      if (pr !== undefined) {
        rememberLookup(root, gh, key, branch, pr);
      } else {
        noAnswer(key, r);
      }
      return [key, pr] as const;
    }),
  );
  for (const [key, pr] of looked) {
    if (pr !== undefined && pr !== null) {
      found.set(key, pr);
    }
  }
  // One write, and no wait for a lock another process holds: the board's event loop is not held up; the next refresh tries again.
  flushKept(root, 0);
  const out = joined(gh, found);
  if (failed === undefined) {
    return out;
  }
  // `explain`, without blocking: a rate limit is said with when it resets.
  const reason = failureOf(failed);
  return { ...out, unread: { ids: unread, reason: rateLimited(reason) ? withReset(reason, await run(root, RATE_ARGS)) : reason } };
}

/** Forgets what was kept in this process, for tests. */
export function resetAcceptedPrs(): void {
  kept.clear();
  lookups.clear();
}
