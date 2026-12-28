// What a failed `gh` call means. A command that decides from a PR refuses when GitHub didn't answer; only a project with no
// GitHub to ask (no `gh`, no login, no GitHub remote) goes on with what the record and the briefs say.
import type { GhResult, Github } from "./github.js";
import { UsageError } from "../commands/usage-error.js";

const NO_GITHUB = /no git remotes|known GitHub host|not a git repository|gh auth login|GH_TOKEN/i;

/** There is no GitHub here to ask. An HTTP status in the answer says GitHub was asked and refused (a rejected token, a 502). */
export function noGithub(r: GhResult): boolean {
  if (r.error !== undefined) {
    return (r.error as Error & { code?: unknown }).code === "ENOENT";
  }
  return r.status !== 0 && !/HTTP \d{3}/.test(r.stderr) && NO_GITHUB.test(r.stderr);
}

/** GitHub's refusal for its hourly or secondary limit, in `gh`'s words. */
export const rateLimited = (text: string): boolean => /API rate limit|rate limit (already )?exceeded|secondary rate limit/i.test(text);

/** Costs nothing against the limit. */
export const RATE_ARGS: readonly string[] = ["api", "rate_limit"];

/** `gh`'s words about a rate limit with when it resets, from the answer to `RATE_ARGS`. */
export function withReset(words: string, rate: GhResult): string {
  let used: { remaining?: number; reset?: number } | undefined;
  try {
    const all = (JSON.parse(rate.stdout) as { resources?: Record<string, { remaining?: number; reset?: number }> }).resources ?? {};
    used = [all["graphql"], all["core"]].find((r) => r?.remaining === 0);
  } catch {
    // `gh` couldn't answer this either: the message says where to look
  }
  const when = typeof used?.reset === "number" ? `it resets at ${new Date(used.reset * 1000).toISOString().slice(0, 16).replace("T", " ")}Z` : "gh api rate_limit says when it resets";
  return `GitHub's rate limit is used up, ${when}: ${words}`;
}

/** A deciding command's refusal because GitHub didn't answer. */
export class Unanswered extends UsageError {}

/**
 * Refuses when GitHub didn't answer for an item this command decides about: the whole read, or single lookups of it. "No
 * answer" is never read as "no PR" or as the stored status.
 */
export function requireAnswered(github: Github): void {
  if (github.status.state === "unavailable") {
    if (github.status.absent !== true) {
      throw new Unanswered(`GitHub could not be read (${github.status.reason}); nothing changed`);
    }
    return;
  }
  if (github.unread !== undefined) {
    const { ids, reason } = github.unread;
    throw new Unanswered(`GitHub could not be read for ${ids.slice(0, 5).join(", ")}${ids.length > 5 ? ` and ${ids.length - 5} more` : ""} (${reason}); nothing changed`);
  }
}
