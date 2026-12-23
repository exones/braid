// The PR of an accepted item that has left the 500 newest PRs `gh pr list` returns (0167). `braid accept` writes the PR's link into the
// `accepted` event's `review`; for an item whose PR the list lacks, that one PR is read with `gh pr view`. A merged one is kept
// (a merge is final) in memory and, in a read-only run, in `.braid/accepted-prs.json`, so each is read once. A failed read changes nothing
// and is tried again at the next refresh. An item is merged only from GitHub's answer for that PR, never from the event alone.
import { doneOn, lastMove, type Lifecycle } from "../braids/lifecycle.js";
import { KeptMap } from "../braids/kept.js";
import { keyOfBranch, type GhResult, type GhRunner, type GhRunnerAsync, type Github, type PullRequest } from "./github.js";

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
const kept = new Map<string, KeptMap<PullRequest>>();
const keptFor = (root: string): KeptMap<PullRequest> => {
  let k = kept.get(root);
  if (k === undefined) {
    k = new KeptMap<PullRequest>({ file: "accepted-prs.json", key: /^\d+$/, store: (v) => v, load: (s) => (isPr(s) ? s : undefined), entries: 2000, bytes: 1_000_000 });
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
 * A list that isn't full holds every PR, so nothing is asked (0187/G). A miss isn't asked again for `RETRY_MS`. A read
 * command (`gh.cacheMs` set) also keeps the answers in `.braid/head-lookups.json` for the next one, and asks again under
 * `--fresh`; a command that decides something never reads that file.
 */
const RETRY_MS = 10 * 60_000;
interface Looked {
  readonly at: number;
  readonly pr: PullRequest | null;
}
const isLooked = (v: unknown): v is Looked => typeof v === "object" && v !== null && typeof (v as Looked).at === "number" && ((v as Looked).pr === null || isPr((v as Looked).pr));
const lookups = new Map<string, KeptMap<Looked>>();
const lookupsFor = (root: string): KeptMap<Looked> => {
  let k = lookups.get(root);
  if (k === undefined) {
    k = new KeptMap<Looked>({ file: "head-lookups.json", key: /^\S+ \S+$/, store: (v) => v, load: (s) => (isLooked(s) ? s : undefined), entries: 2000, bytes: 1_000_000 });
    lookups.set(root, k);
  }
  return k;
};
const rememberLookup = (root: string, key: string, branch: string, pr: PullRequest | null): void => lookupsFor(root).set(`${key} ${branch}`, { at: Date.now(), pr });

function startedBranches(root: string, gh: Github, life: ReadonlyMap<string, Lifecycle>, now: number, hits: Map<string, PullRequest>): Map<string, string> {
  const out = new Map<string, string>();
  if (gh.status.state !== "ok" || gh.full !== true) {
    return out;
  }
  const kept = lookupsFor(root);
  if (gh.cacheMs !== undefined) {
    kept.attach(root);
  }
  for (const [id, l] of life) {
    const last = lastMove(l);
    if (last?.kind === "started" && last.branch !== "" && !doneOn(l) && acceptedPrNumber(l) === null && !gh.prs.has(id)) {
      const seen = kept.get(`${id} ${last.branch}`);
      if (seen?.pr != null) {
        hits.set(id, seen.pr);
      } else if (seen === undefined || gh.cacheMs === 0 || now - seen.at >= RETRY_MS || now < seen.at) {
        out.set(id, last.branch);
      }
    }
  }
  return out;
}

const listArgs = (branch: string): string[] => ["pr", "list", "--head", branch, "--state", "merged", "--limit", "5", "--json", FIELDS];

/** The newest merged PR of the item from `gh pr list --head`'s answer, as `mergedOf` reads one. */
function newestMerged(key: string, r: GhResult): PullRequest | null | undefined {
  if (r.error !== undefined || r.status !== 0) {
    return undefined;
  }
  try {
    const list = JSON.parse(r.stdout) as { number: number }[];
    const found = list
      .map((raw) => mergedOf(key, { ...r, stdout: JSON.stringify({ state: "MERGED", ...raw }) }))
      .filter((p): p is PullRequest => p !== null)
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

const viewArgs = (n: number): string[] => ["pr", "view", String(n), "--json", FIELDS];

function joined(gh: Github, found: ReadonlyMap<string, PullRequest>): Github {
  return found.size === 0 ? gh : { ...gh, prs: new Map([...gh.prs, ...found]) };
}

/** `gh` with the accepted items' PRs outside its list added (merged ones only). */
export function withAcceptedPrs(root: string, gh: Github, life: ReadonlyMap<string, Lifecycle>, run: GhRunner): Github {
  const todo = missing(gh, life);
  const cache = todo.size === 0 ? null : keptFor(root);
  const found = new Map<string, PullRequest>();
  for (const [key, n] of todo) {
    const hit = cache?.get(String(n));
    const pr = hit !== undefined && keyOfBranch(hit.branch ?? "") === key ? hit : mergedOf(key, run(root, viewArgs(n)));
    if (pr !== null) {
      cache?.set(String(n), pr);
      found.set(key, pr);
    }
  }
  for (const [key, branch] of startedBranches(root, gh, life, Date.now(), found)) {
    const pr = newestMerged(key, run(root, listArgs(branch)));
    if (pr !== undefined) {
      rememberLookup(root, key, branch, pr);
    }
    if (pr !== undefined && pr !== null) {
      found.set(key, pr);
    }
  }
  return joined(gh, found);
}

/** `withAcceptedPrs` for the board, with `gh` run without blocking the process. */
export async function withAcceptedPrsAsync(root: string, gh: Github, life: ReadonlyMap<string, Lifecycle>, run: GhRunnerAsync): Promise<Github> {
  const todo = missing(gh, life);
  const cache = todo.size === 0 ? null : keptFor(root);
  const entries = await Promise.all(
    [...todo].map(async ([key, n]) => {
      const hit = cache?.get(String(n));
      const pr = hit !== undefined && keyOfBranch(hit.branch ?? "") === key ? hit : mergedOf(key, await run(root, viewArgs(n)));
      if (pr !== null) {
        cache?.set(String(n), pr);
      }
      return [key, pr] as const;
    }),
  );
  const found = new Map(entries.filter((e): e is readonly [string, PullRequest] => e[1] !== null));
  const looked = await Promise.all(
    [...startedBranches(root, gh, life, Date.now(), found)].map(async ([key, branch]) => {
      const pr = newestMerged(key, await run(root, listArgs(branch)));
      if (pr !== undefined) {
        rememberLookup(root, key, branch, pr);
      }
      return [key, pr] as const;
    }),
  );
  for (const [key, pr] of looked) {
    if (pr !== undefined && pr !== null) {
      found.set(key, pr);
    }
  }
  return joined(gh, found);
}

/** Forgets what was kept in this process, for tests. */
export function resetAcceptedPrs(): void {
  kept.clear();
  lookups.clear();
}
