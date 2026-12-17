// A PR named on the command line: a bare number (the current repository's) or a PR URL (any repository, used as given).
// An item's PR can live in a second repository (a data repository), where a bare number would find an unrelated PR of the
// same number here (leftover 2026-12-14-4tc2); so a bare number is checked against the item's branch, and the URL form is the way out.
import { read, type Sources } from "./coordinate.js";
import { normaliseId, UsageError } from "./usage-error.js";
import { target } from "./start.js";

export interface PrRef {
  readonly number: number;
  /** `<owner>/<repo>` from a URL; null for a bare number (the current repository). */
  readonly repo: string | null;
}

/** `7`, `#7` or `https://github.com/<owner>/<repo>/pull/7`; null for anything else. */
export function parsePrRef(raw: string): PrRef | null {
  const t = raw.trim();
  const bare = /^#?(\d+)$/.exec(t);
  const url = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d+)(?:[/?#].*)?$/.exec(t);
  const number = Number(bare?.[1] ?? url?.[2]);
  return !(number > 0) ? null : { number, repo: url?.[1] ?? null };
}

/** The `<owner>/<repo>` of a PR URL, or null. */
export function repoOfPrUrl(url: string): string | null {
  return /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/\d+/.exec(url)?.[1] ?? null;
}

/** The `gh` arguments that name the repository of a URL ref; none for a bare number. */
export const repoArgs = (ref: PrRef): string[] => (ref.repo === null ? [] : ["--repo", ref.repo]);

/** The branch of an item's PR: a strand's or a lone story's own branch, or a braid with strands' braid branch. */
export async function itemBranch(root: string, rawId: string, command: string, src?: Sources): Promise<string> {
  const id = normaliseId(rawId);
  const [number = "", letter = null] = id.split("/");
  const w = await read(root, number, command, { ...(src ?? {}), noDoneDates: true });
  return letter === null ? `braid/${number}-${/^braids\/\d{4}-(.+)$/.exec(w.braid.folder)?.[1] ?? ""}` : target(w, letter).branch;
}

/** For a bare number: the refusal when the PR's head is not the item's branch; null when it is (or the ref is a URL). */
export function wrongItem(ref: PrRef, pr: { readonly number: number; readonly url: string; readonly headRefName: string }, id: string, branch: string): string | null {
  if (ref.repo !== null || pr.headRefName === branch) {
    return null;
  }
  return `PR #${pr.number} in ${repoOfPrUrl(pr.url) ?? "this repository"} is not ${id}'s (head ${pr.headRefName}); pass the PR's URL`;
}

export function requireItemPr(ref: PrRef, pr: { readonly number: number; readonly url: string; readonly headRefName: string }, id: string, branch: string): void {
  const why = wrongItem(ref, pr, id, branch);
  if (why !== null) {
    throw new UsageError(`${why}; nothing was changed`);
  }
}
