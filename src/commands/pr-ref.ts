// A PR named on the command line: a bare number (the current repository's) or a PR URL (any repository, used as given).
// An item's PR can live in a second repository (a data repository), where a bare number would find an unrelated PR of the
// same number here (leftover 2026-12-14-4tc2); so a bare number is checked against the item's branch, and the URL form is the way out.
// A URL of this repository also takes an item's extra PR (an early part, a follow-up) on a branch of its own (0214); another
// item's own branch is refused in both forms.
import { loadLiveBraids } from "../braids/branches.js";
import { assertReadable } from "../braids/store.js";
import { keyOfBranch } from "../board/github.js";
import { normaliseId, UsageError } from "./usage-error.js";
import { git } from "./done.js";

export interface PrRef {
  readonly number: number;
  /** `<owner>/<repo>` from a URL; null for a bare number (the current repository). */
  readonly repo: string | null;
}

/** `7`, `#7` or `https://github.com/<owner>/<repo>/pull/7`; null for anything else. */
export function parsePrRef(raw: string): PrRef | null {
  const t = raw.trim();
  const bare = /^#?([1-9]\d*)$/.exec(t);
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

/**
 * The branch of an item's PR: a strand's or a lone story's own branch, or a braid with strands' braid branch. Read from the
 * braid's files and branches alone, without GitHub or T3.
 */
export function itemBranch(root: string, rawId: string, command: string): string {
  const id = normaliseId(rawId);
  const [number = "", letter = null] = id.split("/");
  const braid = loadLiveBraids(root, number).find((b) => b.number === number);
  if (braid === undefined) {
    throw new UsageError(`no braid ${number} (braid ${command} takes a braid number)`);
  }
  assertReadable(braid);
  if (letter === null) {
    return `braid/${number}-${/^braids\/\d{4}-(.+)$/.exec(braid.folder)?.[1] ?? ""}`;
  }
  const strand = braid.strands.find((s) => s.letter === letter);
  if (strand === undefined) {
    throw new UsageError(`no strand ${id}`);
  }
  assertReadable(strand);
  return `braid/${number}/${letter}-${/\/[A-Z]{1,2}-(.+)$/.exec(strand.folder)?.[1] ?? ""}`;
}

/** The `<owner>/<repo>` of the `origin` remote of `root`, or null. */
export function ownRepo(root: string): string | null {
  return /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\s*$/.exec(git(root, ["remote", "get-url", "origin"]).stdout.trim())?.[1] ?? null;
}

/** The hint for a braid id typed where a PR number goes (`0108` is braid 108's number, not PR #108); null for anything else. */
export function braidIdHint(raw: string): string | null {
  return /^#?0\d+$/.test(raw.trim()) ? `"${raw.trim()}" looks like a braid id, not a PR number; pass the PR's number without a leading zero, or its URL, and name the item with --item ${raw.trim().replace(/^#/, "")}` : null;
}

interface Head {
  readonly number: number;
  readonly url: string;
  readonly headRefName: string;
}

/** What the item check says of a PR: `refusal` stops the command; `note` is the line for a PR taken by its URL alone. */
export interface ItemPr {
  readonly refusal: string | null;
  readonly note: string | null;
}

/**
 * Whether the PR is the item's. Its own branch is; another braid's or strand's own branch is not, in either form. On any other
 * branch a URL of this repository (`own`) is taken for the item and a bare number is refused. A URL of another repository (a data
 * repository) is used as given; `otherRepos` is false for a command that refuses such a URL (`facts`), so none is advised.
 */
export function itemPr(ref: PrRef, pr: Head, id: string, branch: string, own: string | null = null, otherRepos = true): ItemPr {
  const ok = { refusal: null, note: null };
  if (pr.headRefName === branch || (ref.repo !== null && (own === null || own.toLowerCase() !== ref.repo.toLowerCase()))) {
    return ok;
  }
  const not = `PR #${pr.number} in ${repoOfPrUrl(pr.url) ?? "this repository"} is not ${id}'s`;
  const key = keyOfBranch(pr.headRefName);
  if (key !== null && key !== id) {
    return { refusal: `${not} (head ${pr.headRefName} is ${key}'s own branch)`, note: null };
  }
  if (ref.repo === null) {
    return { refusal: `${not} (head ${pr.headRefName}); if this is the PR you mean, pass its full URL, ${pr.url}${otherRepos ? "; for a PR of another repository, pass that PR's URL" : ""}`, note: null };
  }
  return { refusal: null, note: `PR #${pr.number}'s head ${pr.headRefName} is not ${id}'s own branch (${branch}): taken for ${id} by its URL` };
}

/** `itemPr`, throwing its refusal; the note to print, or null. */
export function requireItemPr(ref: PrRef, pr: Head, id: string, branch: string, root: string | null = null, otherRepos = true): string | null {
  const { refusal, note } = itemPr(ref, pr, id, branch, ref.repo === null || root === null ? null : ownRepo(root), otherRepos);
  if (refusal !== null) {
    throw new UsageError(`${refusal}; nothing was changed`);
  }
  return note;
}
