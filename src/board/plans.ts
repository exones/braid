// The programmes of a project: each `pm/<slug>` branch's plan file, read the way the braid branches are (one
// `git for-each-ref`, then one `git cat-file --batch`). A local branch wins over `origin/pm/<slug>`: the PM works in
// a worktree of this repository, so the local ref is the newest; unless the remote is ahead of it, as after a queue change (0162/B). Nothing here fails the board: a plan that can't be
// read or parsed comes back with its reason, and a project with no Git gives no programmes.
import { catBatchChecked, catBatchSyncChecked, gitAsync, gitSync } from "../braids/gitio.js";
import { createHash } from "node:crypto";
import { FormatError } from "../braids/frontmatter.js";
import { braidsNamed, parsePlan, planPath, type Plan } from "../braids/plan.js";
import type { AutonomyContext } from "./autonomy.js";
import { loadReviews } from "../braids/reviews.js";
import { tieSprinters, type SprinterLink } from "../braids/sprinters.js";

export interface PlanRead {
  readonly slug: string;
  /** The ref it was read from: `pm/<slug>` or `origin/pm/<slug>`. */
  readonly branch: string;
  readonly plan: Plan | null;
  /** Why the plan can't be shown: `line 4: state is …`; null when it parsed. */
  readonly error: string | null;
  /** Why what it says of a hold isn't known, so its braids read held (0180); absent: known. */
  readonly unknown?: string;
  /** With `unknown`: the braids its text names; null when not even those are known. */
  readonly named?: readonly string[] | null;
  /** The other copy, where the local and the remote copies diverged (0180), read for its hold only (`PlanSource.beside`). */
  readonly beside?: Plan;
  readonly key?: string;
  readonly besideKey?: string;
  /** The commit of `branch` the refs named when this was read (the board's read only): what the branch got after it is news. */
  readonly tip?: string;
  /** The braids `braid unqueue` took out of the line with no go since (the board's read only). */
  readonly unqueued?: readonly string[];
  /** The braids a sprinter of this plan's PM works on with no row in any plan (0134, `tieSprinters`); absent: none. */
  readonly sprinters?: readonly SprinterLink[];
  /** The plan's `## Change log` autonomy lines, oldest first, without the leading `- ` (0173/B). */
  readonly autonomyLog?: readonly string[];
  /** The project's default and presets, added by the board (`withAutonomy`); absent: no autonomy chip. */
  readonly context?: AutonomyContext;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The last plans read per root, with the refs and their commits they were read at. */
const last = new Map<string, { readonly key: string; readonly plans: readonly PlanRead[] }>();

/**
 * The newest plans of every `pm/*` branch of the repository at `root`, slug order, with the sprinter braids of each running plan's
 * PM tied on from the launch records (0134); the plan files are read again only when a tip moved, the records every time.
 */
export async function readPlans(root: string, strict = false): Promise<PlanRead[]> {
  return tieSprinters(await readPlanFiles(root, strict), loadReviews(root));
}

/** `strict`: a failed read of the refs rejects instead of reading as no programme. */
async function readPlanFiles(root: string, strict: boolean): Promise<PlanRead[]> {
  const refs = await gitAsync(root, REFS);
  if (refs.status !== 0) {
    if (strict) {
      throw new Error("Git can't list the pm/* branches");
    }
    return [];
  }
  const had = last.get(root);
  if (had?.key === refs.stdout) {
    return [...had.plans];
  }
  const found = tipsOf(refs.stdout);
  const apart = await apartAsync(root, found);
  const chosen = chooseRefs(found, apart.ahead);
  const slugs = [...chosen.keys()].sort();
  if (slugs.length === 0) {
    return [];
  }
  const refOf = (slug: string): string => chosen.get(slug) ?? `pm/${slug}`;
  const read = async (refsToRead: readonly string[]): Promise<(string | null)[] | null> => {
    try {
      return await catBatchChecked(root, refsToRead);
    } catch {
      return null;
    }
  };
  const first = await read(slugs.map((s) => `${refOf(s)}:${planPath(s)}`));
  if (first === null) {
    return slugs.map((slug) => planOf(slug, refOf(slug), null));
  }
  const other = otherRefs(slugs, chosen, found);
  const second = other.length === 0 ? [] : await read(other.map(([s, ref]) => `${ref}:${planPath(s)}`));
  const plans = withPlans(slugs, refOf, first, other, second, apart.diverged).map((p) => {
    const t = found.get(p.slug);
    const tip = p.branch === `pm/${p.slug}` ? t?.local : t?.remote;
    return tip === undefined ? p : { ...p, tip };
  });
  for (const [i, p] of plans.entries()) {
    const unqueued = await unqueuedOf(root, p.branch, p.slug);
    if (unqueued.length > 0) {
      plans[i] = { ...p, unqueued };
    }
  }
  // A failed fallback read isn't cached: the slugs it couldn't settle show their reason and are read again next time.
  if (second !== null) {
    last.set(root, { key: refs.stdout, plans });
  }
  return [...plans];
}

/** How far back the line's history is read for a braid taken out of it. */
const LINE_HISTORY = 200;

/**
 * The braids whose newest change of the line was `braid unqueue` (the queue's commit subjects, src/braids/planqueue.ts): a take, a
 * start or a new place since is the PM's go. A Git failure names none.
 */
async function unqueuedOf(root: string, ref: string, slug: string): Promise<string[]> {
  const log = await gitAsync(root, ["log", `-${LINE_HISTORY}`, "--format=%s", ref, "--", planPath(slug)]);
  if (log.status !== 0) {
    return [];
  }
  const newest = new Map<string, string>();
  for (const [, verb = "", braid = ""] of log.stdout.matchAll(/^docs\(pm\): \S+ (unqueue|queue take|queue|start) (\d{4})\b/gm)) {
    if (!newest.has(braid)) {
      newest.set(braid, verb);
    }
  }
  return [...newest].flatMap(([braid, verb]) => (verb === "unqueue" ? [braid] : []));
}

const REFS = ["for-each-ref", "--format=%(refname) %(objectname)", "refs/heads/pm/", "refs/remotes/origin/pm/"];

type Tips = { local?: string; remote?: string };

/** Per slug the commits of `pm/<slug>` and `origin/pm/<slug>`. */
function tipsOf(stdout: string): Map<string, Tips> {
  const found = new Map<string, Tips>();
  for (const [ref = "", sha = ""] of stdout.split("\n").map((l) => l.trim().split(" ")).filter((l) => (l[0] ?? "") !== "")) {
    const local = /^refs\/heads\/pm\/(.+)$/.exec(ref)?.[1];
    const remote = /^refs\/remotes\/origin\/pm\/(.+)$/.exec(ref)?.[1];
    const slug = local ?? remote;
    if (slug !== undefined && SLUG.test(slug)) {
      found.set(slug, { ...found.get(slug), [local !== undefined ? "local" : "remote"]: sha });
    }
  }
  return found;
}

/**
 * Per slug the ref to read: the local `pm/<slug>` (the PM's worktree holds it, so it is usually the newest), unless `origin/pm/<slug>`
 * is ahead of it: a queue change (0162/B) is written on the remote only while the PM's worktree has the branch checked out. `ahead`
 * says whether the remote commit contains the local one; it is asked only when the two differ.
 */
function chooseRefs(found: ReadonlyMap<string, Tips>, ahead: ReadonlySet<string>): Map<string, string> {
  const chosen = new Map<string, string>();
  for (const [slug, t] of found) {
    chosen.set(slug, t.local !== undefined && !ahead.has(slug) ? `pm/${slug}` : `origin/pm/${slug}`);
  }
  return chosen;
}

/** The slugs whose local and remote tips differ, as `[slug, local, remote]`. */
const differing = (found: ReadonlyMap<string, Tips>): [string, string, string][] =>
  [...found].flatMap(([slug, t]) => (t.local !== undefined && t.remote !== undefined && t.local !== t.remote ? [[slug, t.local, t.remote] as [string, string, string]] : []));

/** How the local and remote tips that differ stand: the remote ahead, or neither containing the other (diverged, 0180). A Git failure reads as diverged. */
interface Apart {
  readonly ahead: ReadonlySet<string>;
  readonly diverged: ReadonlySet<string>;
}

async function apartAsync(root: string, found: ReadonlyMap<string, Tips>): Promise<Apart> {
  const ahead = new Set<string>();
  const diverged = new Set<string>();
  for (const [slug, l, r] of differing(found)) {
    if ((await gitAsync(root, ["merge-base", "--is-ancestor", l, r])).status === 0) {
      ahead.add(slug);
    } else if ((await gitAsync(root, ["merge-base", "--is-ancestor", r, l])).status !== 0) {
      diverged.add(slug);
    }
  }
  return { ahead, diverged };
}

function apartSync(root: string, found: ReadonlyMap<string, Tips>): Apart {
  const within = (a: string, b: string): boolean => gitSync(root, ["merge-base", "--is-ancestor", a, b]).status === 0;
  const ahead = new Set<string>();
  const diverged = new Set<string>();
  for (const [slug, l, r] of differing(found)) {
    if (within(l, r)) {
      ahead.add(slug);
    } else if (!within(r, l)) {
      diverged.add(slug);
    }
  }
  return { ahead, diverged };
}

/** `readPlans` for the CLI (`braid pause --programme`, `braid start`): the same plans with their sprinters, read synchronously and not cached. */
export function readPlansSync(root: string): PlanRead[] {
  return tieSprinters(readPlanFilesSync(root), loadReviews(root));
}

function readPlanFilesSync(root: string): PlanRead[] {
  const refs = gitSync(root, REFS);
  if (refs.status !== 0) {
    return [];
  }
  const found = tipsOf(refs.stdout);
  const apart = apartSync(root, found);
  const chosen = chooseRefs(found, apart.ahead);
  const slugs = [...chosen.keys()].sort();
  if (slugs.length === 0) {
    return [];
  }
  const refOf = (slug: string): string => chosen.get(slug) ?? `pm/${slug}`;
  const read = (refsToRead: readonly string[]): (string | null)[] | null => {
    try {
      return catBatchSyncChecked(root, refsToRead);
    } catch {
      return null;
    }
  };
  const first = read(slugs.map((s) => `${refOf(s)}:${planPath(s)}`));
  if (first === null) {
    return slugs.map((slug) => planOf(slug, refOf(slug), null));
  }
  const other = otherRefs(slugs, chosen, found);
  const second = other.length === 0 ? [] : read(other.map(([s, ref]) => `${ref}:${planPath(s)}`));
  return withPlans(slugs, refOf, first, other, second, apart.diverged);
}

/** Per slug the ref that was not chosen, when the branch exists there too: a plan missing on the chosen ref may be on this one. */
function otherRefs(slugs: readonly string[], chosen: ReadonlyMap<string, string>, found: ReadonlyMap<string, Tips>): [string, string][] {
  return slugs.flatMap((slug): [string, string][] => {
    const t = found.get(slug);
    const ref = chosen.get(slug) === `pm/${slug}` ? (t?.remote !== undefined ? `origin/pm/${slug}` : null) : (t?.local !== undefined ? `pm/${slug}` : null);
    return ref === null ? [] : [[slug, ref]];
  });
}

/**
 * The plans of a batch read that worked (`second` null: the fallback read failed): a slug whose plan file is on neither ref is no programme (a short PR branch named
 * `pm/<x>`, or a stale remote-tracking ref) and is left out; a file that exists but doesn't parse keeps its error.
 */
function withPlans(slugs: readonly string[], refOf: (slug: string) => string, first: readonly (string | null)[], other: readonly [string, string][], second: readonly (string | null)[] | null, diverged: ReadonlySet<string>): PlanRead[] {
  return slugs.flatMap((slug, i): PlanRead[] => {
    const j = other.findIndex(([s]) => s === slug);
    if (first[i] !== null && first[i] !== undefined) {
      const one = planOf(slug, refOf(slug), first[i] ?? null);
      if (!diverged.has(slug) || j < 0) {
        return [one];
      }
      const text = second?.[j] ?? null;
      return [second !== null && text === null ? one : heldByEither(one, planOf(slug, other[j]?.[1] ?? refOf(slug), text))];
    }
    if (j >= 0 && second === null) {
      return [planOf(slug, refOf(slug), null)]; // the fallback read failed: not known to have no plan
    }
    const text = j < 0 ? null : second?.[j] ?? null;
    return text === null ? [] : [planOf(slug, other[j]?.[1] ?? refOf(slug), text)];
  });
}

/**
 * A plan whose local and remote copies diverged (0180): the chosen one, with the other beside it, as a hold made on the board is on the
 * remote only until the PM pulls; the holds reader asks each copy (`planHoldReads`). Where the other copy can't be read, whether it is
 * held isn't known: held.
 */
export function heldByEither(one: PlanRead, other: PlanRead): PlanRead {
  if (one.plan === null) {
    return one;
  }
  if (other.plan === null) {
    return { ...one, unknown: `${one.branch} and ${other.branch} have diverged, and ${other.error ?? "one can't be read"}`, named: other.named ?? null };
  }
  return { ...one, beside: other.plan, ...(other.key === undefined ? {} : { besideKey: other.key }) };
}

const saysHeld = (p: Plan): boolean => p.hold !== null || p.state === "held";

/** One plan as the board shows it. One that can't be read or parsed holds the braids it names (0180, unknown is held). */
/** One plan as the board shows it, with the hash of its text (`key`). */
export function planOf(slug: string, branch: string, text: string | null): PlanRead {
  const read = parsedOf(slug, branch, text);
  return text === null ? read : { ...read, key: createHash("sha1").update(text).digest("hex") };
}

function parsedOf(slug: string, branch: string, text: string | null): PlanRead {
  if (text === null) {
    const error = `no ${planPath(slug)} on ${branch}`;
    return { slug, branch, plan: null, error, unknown: error, named: null };
  }
  try {
    const plan = parsePlan(text, planPath(slug));
    if (plan.programme !== slug) {
      const error = `programme is ${plan.programme}, but the branch is pm/${slug}`;
      return { slug, branch, plan: null, error, ...(saysHeld(plan) ? { unknown: error, named: braidsNamed(text) } : {}) };
    }
    const autonomyLog = [...text.matchAll(/^- (\d{4}-\d\d-\d\d: autonomy: .*?)\r?$/gm)].map((m) => m[1] ?? "");
    return { slug, branch, plan, error: null, ...(autonomyLog.length === 0 ? {} : { autonomyLog }) };
  } catch (error) {
    if (error instanceof FormatError) {
      return { slug, branch, plan: null, error: error.message, unknown: error.message, named: braidsNamed(text) };
    }
    throw error;
  }
}
