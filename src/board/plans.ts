// The programmes of a project: each `pm/<slug>` branch's plan file, read the way the braid branches are (one
// `git for-each-ref`, then one `git cat-file --batch`). A local branch wins over `origin/pm/<slug>`: the PM works in
// a worktree of this repository, so the local ref is the newest. Nothing here fails the board: a plan that can't be
// read or parsed comes back with its reason, and a project with no Git gives no programmes.
import { catBatch, catBatchSync, gitAsync, gitSync } from "../braids/gitio.js";
import { FormatError } from "../braids/frontmatter.js";
import { parsePlan, planPath, type Plan } from "../braids/plan.js";
import { loadReviews } from "../braids/reviews.js";
import { storedDone, tieSprinters, type SprinterLink } from "../braids/sprinters.js";

export interface PlanRead {
  readonly slug: string;
  /** The ref it was read from: `pm/<slug>` or `origin/pm/<slug>`. */
  readonly branch: string;
  readonly plan: Plan | null;
  /** Why the plan can't be shown: `line 4: state is …`; null when it parsed. */
  readonly error: string | null;
  /** The braids a sprinter of this plan's PM works on with no row in any plan (0134, `tieSprinters`); absent: none. */
  readonly sprinters?: readonly SprinterLink[];
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The last plans read per root, with the refs and their commits they were read at. */
const last = new Map<string, { readonly key: string; readonly plans: readonly PlanRead[] }>();

/**
 * The newest plans of every `pm/*` branch of the repository at `root`, slug order, with the sprinter braids of each running plan's
 * PM tied on from the launch records (0134); the plan files are read again only when a tip moved, the records every time.
 */
export async function readPlans(root: string): Promise<PlanRead[]> {
  return tieSprinters(await readPlanFiles(root), loadReviews(root), storedDone(root));
}

async function readPlanFiles(root: string): Promise<PlanRead[]> {
  const refs = await gitAsync(root, REFS);
  if (refs.status !== 0) {
    return [];
  }
  const had = last.get(root);
  if (had?.key === refs.stdout) {
    return [...had.plans];
  }
  const chosen = chooseRefs(refs.stdout);
  const slugs = [...chosen.keys()].sort();
  if (slugs.length === 0) {
    return [];
  }
  let texts: (string | null)[];
  try {
    texts = await catBatch(root, slugs.map((s) => `${chosen.get(s) ?? ""}:${planPath(s)}`));
  } catch {
    texts = slugs.map(() => null);
  }
  const plans = slugs.map((slug, i) => planOf(slug, chosen.get(slug) ?? `pm/${slug}`, texts[i] ?? null));
  if (texts.every((t) => t !== null)) {
    last.set(root, { key: refs.stdout, plans });
  }
  return [...plans];
}

const REFS = ["for-each-ref", "--format=%(refname) %(objectname)", "refs/heads/pm/", "refs/remotes/origin/pm/"];

/** Per slug the ref to read: the local `pm/<slug>` over `origin/pm/<slug>`. */
function chooseRefs(stdout: string): Map<string, string> {
  const chosen = new Map<string, string>();
  for (const ref of stdout.split("\n").map((l) => l.split(" ")[0] ?? "").filter((l) => l !== "")) {
    const local = /^refs\/heads\/pm\/(.+)$/.exec(ref)?.[1];
    const remote = /^refs\/remotes\/origin\/pm\/(.+)$/.exec(ref)?.[1];
    const slug = local ?? remote;
    if (slug === undefined || !SLUG.test(slug) || (remote !== undefined && chosen.has(slug))) {
      continue;
    }
    chosen.set(slug, local !== undefined ? `pm/${slug}` : `origin/pm/${slug}`);
  }
  return chosen;
}

/** `readPlans` for the CLI (`braid pause --programme`, `braid start`): the same plans with their sprinters, read synchronously and not cached. */
export function readPlansSync(root: string): PlanRead[] {
  return tieSprinters(readPlanFilesSync(root), loadReviews(root), storedDone(root));
}

function readPlanFilesSync(root: string): PlanRead[] {
  const refs = gitSync(root, REFS);
  if (refs.status !== 0) {
    return [];
  }
  const chosen = chooseRefs(refs.stdout);
  const slugs = [...chosen.keys()].sort();
  if (slugs.length === 0) {
    return [];
  }
  let texts: (string | null)[];
  try {
    texts = catBatchSync(root, slugs.map((s) => `${chosen.get(s) ?? ""}:${planPath(s)}`));
  } catch {
    texts = slugs.map(() => null);
  }
  return slugs.map((slug, i) => planOf(slug, chosen.get(slug) ?? `pm/${slug}`, texts[i] ?? null));
}

/** One plan as the board shows it. */
export function planOf(slug: string, branch: string, text: string | null): PlanRead {
  if (text === null) {
    return { slug, branch, plan: null, error: `no ${planPath(slug)} on ${branch}` };
  }
  try {
    const plan = parsePlan(text, planPath(slug));
    if (plan.programme !== slug) {
      return { slug, branch, plan: null, error: `programme is ${plan.programme}, but the branch is pm/${slug}` };
    }
    return { slug, branch, plan, error: null };
  } catch (error) {
    if (error instanceof FormatError) {
      return { slug, branch, plan: null, error: error.message };
    }
    throw error;
  }
}
