// What the plans of braid's projects say, for the trace's programme ties (0201/A): per project, by its repository's name (what
// `threads.project` holds), the programme of each braid, the PM threads and the slugs of its `pm/*` branches. A branch that hasn't
// moved isn't read again: its digest is kept in the database's `meta`, so an unmoved project costs one `git` process.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { catBatchSyncChecked, gitSync } from "../braids/gitio.js";
import { parsePlan, planPath, type Plan } from "../braids/plan.js";
import { gitDirsByFiles } from "../braids/repo.js";
import { loadReviews } from "../braids/reviews.js";
import { sprinterBraids, tieSprinters, type PlanSource } from "../braids/sprinters.js";
import { findRoot } from "../braids/store.js";
import { titleRepoName } from "../braids/title.js";
import { normPath } from "../braids/worktrees.js";
import { braidHome } from "../notify/config.js";
import { readProjects } from "../projects/list.js";
import { stable } from "../usage/t3db.js";
import { hashOf, projectId } from "./collect.js";

/** Each `pm/*` plan's slug, Git ref and commit (a local branch wins over its remote); null when Git can't say. */
export function planRefs(root: string): { slug: string; ref: string; sha: string }[] | null {
  const refs = gitSync(root, ["for-each-ref", "--format=%(objectname) %(refname:short)", "refs/heads/pm/", "refs/remotes/origin/pm/"]);
  if (refs.status !== 0) {
    return null;
  }
  const out = new Map<string, { slug: string; ref: string; sha: string }>();
  for (const line of refs.stdout.split("\n")) {
    const m = /^(\S+) ((?:origin\/)?pm\/(.+))$/.exec(line.trim());
    if (m !== null && !out.has(m[3] as string)) {
      out.set(m[3] as string, { slug: m[3] as string, ref: m[2] as string, sha: m[1] as string });
    }
  }
  return [...out.values()];
}

/** The programme of each braid: a plan's rows first, then the braids of a running plan's sprinters (0134). The first plan to name a braid wins. */
export function braidsOf(plans: readonly PlanSource[], root: string): Map<string, string> {
  const map = new Map<string, string>();
  const tied = tieSprinters(plans, loadReviews(root));
  const add = (braid: string | null, slug: string): void => {
    if (braid !== null && !map.has(braid)) {
      map.set(braid, slug);
    }
  };
  for (const p of tied) {
    p.plan?.rows.forEach((row) => add(row.braid, p.slug));
  }
  for (const p of tied) {
    sprinterBraids(p).forEach((braid) => add(braid, p.slug));
  }
  return map;
}

/** Raised when a digest reads a plan differently, so the kept ones are read again. */
const DIGEST_VERSION = 1;

/** One plan branch at one commit, reduced to ids: what is kept between collects. */
interface Digest {
  readonly sha: string;
  /** `none`: the branch holds no plan file; `bad`: the plan can't be parsed. */
  readonly plan: "ok" | "none" | "bad";
  readonly thread: string | null;
  readonly state: string | null;
  readonly braids: readonly string[];
  readonly pms: readonly string[];
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** The PM thread ids of a plan (0132/J): its `thread:`, the ids on a change-log line about a PM thread, and each hand-off's `- Thread:`. */
function digest(slug: string, sha: string, text: string | null, handoffs: readonly (string | null)[]): Digest {
  if (text === null) {
    return { sha, plan: "none", thread: null, state: null, braids: [], pms: [] };
  }
  let plan: Plan | null = null;
  try {
    plan = parsePlan(text, planPath(slug));
  } catch {
    // an unreadable plan names no braid; its change log may still name its PM threads
  }
  const log = (text.split(/^## Change log\s*$/m)[1] ?? "").split("\n").filter((l) => /\bPM\b.*\bthread\b|\bthread\b.*\bPM\b/i.test(l));
  const pms = [plan?.thread ?? null, ...log.flatMap((l) => l.match(UUID) ?? []), ...handoffs.map((h) => /^- Thread:\s*(\S+)/im.exec(h ?? "")?.[1] ?? null)];
  return {
    sha,
    plan: plan === null ? "bad" : "ok",
    thread: plan?.thread ?? null,
    state: plan?.state ?? null,
    braids: [...new Set((plan?.rows ?? []).flatMap((r) => (r.braid === null ? [] : [r.braid])))],
    pms: [...new Set(pms.flatMap((id) => (id === null || id === "" ? [] : [stable(id).toLowerCase()])))],
  };
}

/** The digests of a project's plan branches, reading only those not in `kept` at their commit; null when Git can't be read. */
function digests(root: string, kept: Readonly<Record<string, Digest>>): Record<string, Digest> | null {
  const refs = planRefs(root);
  if (refs === null) {
    return null;
  }
  const moved = refs.filter((r) => kept[r.slug]?.sha !== r.sha);
  const specs: string[] = [];
  const parts = moved.map((r) => {
    const ls = gitSync(root, ["ls-tree", "-z", "--name-only", r.sha, `${planPath(r.slug).replace(/\.md$/, "")}/handoffs/`]);
    const files = ls.status === 0 ? ls.stdout.split("\0").filter((f) => f !== "") : null;
    const from = specs.length;
    specs.push(`${r.sha}:${planPath(r.slug)}`, ...(files ?? []).map((f) => `${r.sha}:${f}`));
    return { ...r, from, to: specs.length, read: files !== null };
  });
  const texts = catBatchSyncChecked(root, specs);
  if (texts === null || parts.some((p) => !p.read)) {
    return null;
  }
  const fresh = new Map(parts.map((p) => [p.slug, digest(p.slug, p.sha, texts[p.from] ?? null, texts.slice(p.from + 1, p.to))]));
  return Object.fromEntries(refs.map((r) => [r.slug, fresh.get(r.slug) ?? (kept[r.slug] as Digest)]));
}

/** A project as the ties see it. */
export interface ProjectPlans {
  /** The repository's name, as thread titles and `threads.project` have it. */
  readonly project: string;
  readonly braids: ReadonlyMap<string, string>;
  /** PM thread ids (lower case) with their programme. */
  readonly pms: ReadonlyMap<string, string>;
  readonly slugs: ReadonlySet<string>;
  /** False when a plan of it couldn't be read: what it doesn't name is then unknown, not absent. */
  readonly whole: boolean;
  /** Its checkouts, main and worktrees: only compared, never stored. */
  readonly folders: readonly string[];
}

export interface Plans {
  readonly projects: ReadonlyMap<string, ProjectPlans>;
  /** The names of listed projects whose folder or plans can't be read. */
  readonly unread: readonly string[];
  /** What to keep in `meta` for the next read: a key and its JSON per project that moved. */
  readonly keep: readonly (readonly [string, string])[];
}

/** A checkout's folder and those of its worktrees, from the files Git keeps (no `git` process). */
function foldersOf(root: string): string[] {
  const dirs = gitDirsByFiles(root);
  const out = [root];
  try {
    const at = join(dirs?.common ?? join(root, ".git"), "worktrees");
    for (const name of readdirSync(at)) {
      try {
        out.push(dirname(readFileSync(join(at, name, "gitdir"), "utf8").trim()));
      } catch {
        // a worktree half made or half removed
      }
    }
  } catch {
    // no worktrees
  }
  return out;
}

/** The value two projects of one name agree on: a key they give different programmes is left out. */
function merged(a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): Map<string, string> {
  return new Map([...a, ...b].filter(([k, v]) => (a.get(k) ?? v) === (b.get(k) ?? v)));
}

/** The checkouts to read: every project of braid's list; without a list (`home` null: whatever the list says), the one `cwd` is in. A list that can't be read throws. */
export function projectRoots(cwd: string, home: string | null = braidHome()): { name: string; path: string }[] {
  const listed = home === null ? [] : readProjects(home);
  if (listed.length > 0) {
    return listed.map((p) => ({ name: p.name, path: p.path }));
  }
  try {
    const root = findRoot(cwd);
    return [{ name: titleRepoName(root), path: root }];
  } catch {
    return [];
  }
}

/** Reads the plans of these checkouts; `db` gives the digests kept by the last collect (none: everything is read). */
export function readProjectPlans(roots: readonly { readonly name: string; readonly path: string }[], db: DatabaseSync | null): Plans {
  const projects = new Map<string, ProjectPlans>();
  const unread: string[] = [];
  const keep: [string, string][] = [];
  for (const { name, path } of roots) {
    const key = `plans-${DIGEST_VERSION}:${name}:${hashOf(path)}`;
    const had = (db?.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined)?.value;
    const kept = parsed(had);
    const config = configOf(path);
    let found: Record<string, Digest> | null = null;
    try {
      found = digests(path, kept.plans);
    } catch {
      // unread, below
    }
    if (found === null) {
      unread.push(name);
      continue;
    }
    // The name comes from `origin`'s URL, which can cost a `git` process of its own: asked again only when Git's config file changed.
    const project = config !== null && kept.config === config && kept.name !== undefined ? kept.name : titleRepoName(path);
    const text = JSON.stringify({ name: project, config, plans: found } satisfies Kept);
    if (text !== had) {
      keep.push([key, text]);
    }
    const plans = Object.entries(found).filter(([, d]) => d.plan !== "none");
    const pms = new Map<string, string>();
    for (const [slug, d] of plans) {
      d.pms.filter((id) => !pms.has(id)).forEach((id) => pms.set(id, slug));
    }
    // `tieSprinters` reads a plan's thread, state and rows only.
    const sources = plans.map(([slug, d]): PlanSource => ({ slug, plan: d.plan === "bad" ? null : ({ thread: d.thread, state: d.state, rows: d.braids.map((braid) => ({ braid })) } as unknown as Plan) }));
    const mine: ProjectPlans = { project, braids: braidsOf(sources, path), pms, slugs: new Set(plans.map(([slug]) => slug)), whole: plans.every(([, d]) => d.plan === "ok"), folders: foldersOf(path) };
    const twin = projects.get(project);
    projects.set(project, twin === undefined ? mine : { project, braids: merged(twin.braids, mine.braids), pms: merged(twin.pms, mine.pms), slugs: new Set([...twin.slugs, ...mine.slugs]), whole: twin.whole && mine.whole, folders: [...twin.folders, ...mine.folders] });
  }
  return { projects, unread, keep };
}

/** What `meta` keeps of a project: its name, a hash of Git's config file it was read from, and its plans' digests. */
interface Kept {
  readonly name?: string;
  readonly config?: string | null;
  readonly plans: Readonly<Record<string, Digest>>;
}

function parsed(text: string | undefined): Kept {
  try {
    return text === undefined ? { plans: {} } : (JSON.parse(text) as Kept);
  } catch {
    return { plans: {} };
  }
}

/** A hash of the repository's config file; null when it can't be read. */
function configOf(root: string): string | null {
  try {
    return hashOf(readFileSync(join(gitDirsByFiles(root)?.common ?? "", "config"), "utf8"));
  } catch {
    return null;
  }
}

/** Which listed project a folder is a checkout of. */
export function projectOfFolder(plans: Plans): (folder: string) => string | null {
  const known = new Map([...plans.projects.values()].flatMap((p) => p.folders.map((f) => [normPath(f), p.project] as const)));
  return (folder) => known.get(normPath(folder)) ?? null;
}

/** The project of each Claude Code transcript folder (`claude-<hash>`) that is a listed project's checkout: Claude names the folder after the path, every other character than a letter or digit a hyphen. */
export function projectOfHash(plans: Plans, configDir: string): Map<string, string> {
  const same = (s: string): string => (process.platform === "win32" ? s.toLowerCase() : s);
  const names = new Map<string, string | null>();
  for (const p of plans.projects.values()) {
    for (const f of p.folders.flatMap((x) => [x, normPath(x)])) {
      const name = same(f.replace(/[^A-Za-z0-9]/g, "-"));
      names.set(name, (names.get(name) ?? p.project) === p.project ? p.project : null);
    }
  }
  const out = new Map<string, string>();
  let folders: string[] = [];
  try {
    folders = readdirSync(join(configDir, "projects"));
  } catch {
    // no transcripts here
  }
  for (const folder of folders) {
    const project = names.get(same(folder));
    if (project !== undefined && project !== null) {
      out.set(projectId(folder), project);
    }
  }
  return out;
}
