// The PR of an accepted item that has left the 500 newest PRs `gh pr list` returns (0167). `braid accept` writes the PR's link into the
// `accepted` event's `review`; for an item whose PR the list lacks, that one PR is read with `gh pr view`. A merged one is kept
// (a merge is final) in memory and, in a read-only run, in `.braid/accepted-prs.json`, so each is read once. A failed read changes nothing
// and is tried again at the next refresh. An item is merged only from GitHub's answer for that PR, never from the event alone.
import type { Lifecycle } from "../braids/lifecycle.js";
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
  return joined(gh, new Map(entries.filter((e): e is readonly [string, PullRequest] => e[1] !== null)));
}

/** Forgets what was kept in this process, for tests. */
export function resetAcceptedPrs(): void {
  kept.clear();
}
