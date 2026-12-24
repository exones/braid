// How braid merges into a base branch (0193/B): what the repository allows, narrowed by the branch's rules, so a repository
// that allows only squash or rebase merges is merged its way. No option and no setting: a merge commit where allowed, else
// squash, else rebase.
import type { GhRunner } from "../board/github.js";

export type MergeMethod = "merge" | "squash" | "rebase";

const ORDER: readonly MergeMethod[] = ["merge", "squash", "rebase"];
const SETTINGS: Readonly<Record<MergeMethod, string>> = { merge: "mergeCommitAllowed", squash: "squashMergeAllowed", rebase: "rebaseMergeAllowed" };

/** The parsed answer of a `gh` call, or undefined when it failed or gave no JSON. */
function answer(run: GhRunner, root: string, args: readonly string[]): unknown {
  const r = run(root, args);
  if (r.error !== undefined || r.status !== 0) {
    return undefined;
  }
  try {
    return JSON.parse(r.stdout) as unknown;
  } catch {
    return undefined;
  }
}

/** The repository's allowed methods, or null when its settings can't be read. */
function allowedBySettings(run: GhRunner, root: string): MergeMethod[] | null {
  const v = answer(run, root, ["repo", "view", "--json", ORDER.map((m) => SETTINGS[m]).join(",")]) as Record<string, unknown> | null | undefined;
  if (v === null || v === undefined || ORDER.some((m) => typeof v[SETTINGS[m]] !== "boolean")) {
    return null;
  }
  return ORDER.filter((m) => v[SETTINGS[m]] === true);
}

/** `allowed` narrowed by the rules that apply to `base` (rulesets); unchanged when they can't be read. */
function narrowedByRules(run: GhRunner, root: string, base: string, allowed: MergeMethod[]): MergeMethod[] {
  const rules = answer(run, root, ["api", `repos/{owner}/{repo}/rules/branches/${base.split("/").map(encodeURIComponent).join("/")}?per_page=100`]);
  if (!Array.isArray(rules)) {
    return allowed;
  }
  let left = allowed;
  for (const rule of rules as ({ type?: unknown; parameters?: { allowed_merge_methods?: unknown } | null } | null)[]) {
    if (rule?.type === "required_linear_history") {
      left = left.filter((m) => m !== "merge");
    }
    const methods = rule?.parameters?.allowed_merge_methods;
    if (rule?.type === "pull_request" && Array.isArray(methods)) {
      const named = methods.map((m) => String(m).toLowerCase());
      left = left.filter((m) => named.includes(m));
    }
  }
  return left;
}

/**
 * The method to merge a PR into `base` with, or null when the repository and the branch's rules allow none. With settings
 * that can't be read it is a merge commit, as braid always merged, and GitHub's own refusal is what the caller shows.
 */
export function mergeMethod(run: GhRunner, root: string, base: string): MergeMethod | null {
  const settings = allowedBySettings(run, root);
  if (settings === null) {
    return "merge";
  }
  return narrowedByRules(run, root, base, settings)[0] ?? null;
}

/** Why nothing was merged when `mergeMethod` gave null. */
export const noMethod = (base: string): string => `no merge method is allowed into ${base} (the repository's settings and the branch's rules allow neither a merge commit, squash nor rebase)`;
