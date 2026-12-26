// `braid stats --metric <name>|--metrics` (0132/E): runs the metrics of src/trace/metric-list.ts on the read-only trace
// database, prints them as tables or `--json`. The item facts (tier, PR and merge times) are read from the briefs and the
// sources of `braid times`; when they can't be read, the metrics that need them say why.
import type { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { runGh, type GhRunner } from "../board/github.js";
import { loadLifecycle } from "../braids/lifecycle.js";
import { loadRecord } from "../braids/requests.js";
import { findRoot, loadBraids } from "../braids/store.js";
import { titleRepoName } from "../braids/title.js";
import { braidHome } from "../notify/config.js";
import { readProjects } from "../projects/list.js";
import { projectRoots, readProjectPlans } from "../trace/plans.js";
import { METRICS, METRIC_NAMES } from "../trace/metric-list.js";
import type { Cell, Col, ItemFact, Metric } from "../trace/metrics.js";
import { threadLabels, type By, type Query } from "../trace/stats.js";
import { UsageError } from "./usage-error.js";
import { k, table } from "./stats-format.js";
import { itemTimes, PR_LIMIT, readPrs, span } from "./times.js";

export interface MetricDeps {
  /** The item facts, or null with the reason; read from the checkout and GitHub when not given. */
  readonly items?: { readonly facts: readonly ItemFact[]; readonly notes?: readonly string[] } | { readonly unavailable: string };
  /** braid's home, whose project list says which projects are read. */
  readonly home?: string;
  readonly gh?: GhRunner;
  readonly cwd?: string;
}

export type LoadedItems = { facts: ItemFact[]; notes: string[] } | { unavailable: string };

const firstLine = (error: unknown): string => (error instanceof Error ? (error.message.split(/\r?\n/)[0] ?? "") : String(error));

/**
 * The facts of one checkout's items: every strand (and story without strands) that has a launch or a PR. A strand whose brief this
 * checkout doesn't have (its braid isn't merged, or the checkout is behind) counts too, without a tier: what merged doesn't depend on
 * how old the checkout is.
 */
function factsOf(root: string, project: string, programmes: ReadonlyMap<string, string>, gh: GhRunner): { facts: ItemFact[]; cut: boolean } {
  const tiers = new Map<string, string | null>();
  const wanted = new Set<string>();
  for (const b of loadBraids(root)) {
    const tierOf = (labels: readonly string[]): string | null => labels.find((l) => l.startsWith("tier:"))?.slice(5) ?? null;
    if (b.strands.length === 0) {
      tiers.set(b.number, tierOf(b.brief.labels));
      wanted.add(b.number);
    }
    for (const s of b.strands) {
      tiers.set(`${b.number}/${s.letter}`, tierOf(s.brief.labels));
      wanted.add(`${b.number}/${s.letter}`);
    }
  }
  const prs = readPrs(gh, root);
  const times = itemTimes(loadLifecycle(root), loadRecord(root).requests, prs.prs);
  const facts = times
    .filter((t) => wanted.has(t.id) || t.id.includes("/"))
    .map((t) => ({ id: t.id, project, programme: programmes.get(t.id.slice(0, 4)) ?? null, tier: tiers.get(t.id) ?? null, launched: t.launched, prOpened: t.pr?.createdAt ?? null, merged: t.pr?.mergedAt ?? null }));
  return { facts, cut: prs.cut };
}

/**
 * The item facts of every project in braid's list, and of the checkout `cwd` is in when it isn't listed, one after another. A project that
 * can't be read, and a list of pull requests cut at its limit, are named in `notes`; the others still count. Null with the reason
 * (`unavailable`) when none can be read.
 */
export function loadItemFacts(cwd: string, gh: GhRunner = runGh, home: string | null = braidHome()): LoadedItems {
  const notes: string[] = [];
  let roots: { name: string; path: string }[];
  try {
    roots = projectRoots(cwd, home);
    const listed = home === null ? [] : readProjects(home);
    const here = findRoot(cwd);
    if (listed.length > 0 && existsSync(join(here, "braids")) && !listed.some((p) => titleRepoName(p.path) === titleRepoName(here))) {
      roots.push({ name: titleRepoName(here), path: here });
    }
  } catch (error) {
    notes.push(`braid's project list can't be read, so only this checkout is counted: ${firstLine(error)}`);
    roots = projectRoots(cwd, null);
  }
  const facts = new Map<string, ItemFact>();
  const failed: string[] = [];
  let read = 0;
  for (const { name, path } of roots) {
    try {
      if (!existsSync(path)) {
        throw new UsageError("its folder doesn't exist");
      }
      const root = findRoot(path);
      const project = titleRepoName(root);
      const plans = readProjectPlans([{ name, path: root }], null);
      if (plans.unread.length > 0) {
        notes.push(`no programmes for the strands of ${project}: its plans can't be read`);
      }
      const found = factsOf(root, project, plans.projects.get(project)?.braids ?? new Map(), gh);
      if (found.cut) {
        notes.push(`GitHub listed only ${PR_LIMIT} pull requests of ${project}: older ones may be missing`);
      }
      for (const f of found.facts) {
        const key = `${f.project} ${f.id}`;
        if (facts.get(key)?.merged == null) {
          facts.set(key, f);
        }
      }
      read += 1;
    } catch (error) {
      failed.push(firstLine(error));
      notes.push(`no strands from ${name}: ${firstLine(error)}`);
    }
  }
  if (read === 0) {
    return { unavailable: `no data: the item records (briefs, lifecycle, GitHub PRs) can't be read here: ${failed[0] ?? "no project"}` };
  }
  return { facts: [...facts.values()], notes };
}

export const cell = (c: Cell, col: Col): string => {
  if (c === null) {
    return "-";
  }
  if (typeof c === "string") {
    return c;
  }
  switch (col.kind) {
    case "usage":
      return k(c);
    case "share":
      return `${(c * 100).toFixed(1)}%`;
    case "pct":
      return `${c.toFixed(1)}%`;
    case "ratio":
      return `${c.toFixed(2)}x`;
    case "dur":
      return span("1970-01-01T00:00:00Z", new Date(c).toISOString());
    default:
      return String(Math.round(c * 100) / 100);
  }
};

export function renderMetric(m: Metric): string {
  const head = `${m.title}\n  (${m.how})`;
  const warnings = (m.warnings ?? []).map((w) => `\n  ${w}`).join("");
  if (m.note !== null) {
    return `${head}\n  no data: ${m.note.replace(/^no data: /, "")}${warnings}\n`;
  }
  const body = table(["", ...m.columns.map((c) => c.label)], m.rows.map((r) => [r.label ?? r.key, ...m.columns.map((c) => cell(r.values[c.id] ?? null, c))]));
  const notes = m.rows.filter((r) => r.note !== undefined).map((r) => `  ${r.label ?? r.key}: ${r.note}`);
  return `${head}\n${body}${notes.length > 0 ? `\n${notes.join("\n")}` : ""}${warnings}\n`;
}

export interface MetricRequest {
  readonly db: DatabaseSync;
  readonly q: Query;
  readonly by: By | null;
  readonly names: readonly string[] | "all";
  readonly now: Date;
}

/** Runs the named metrics (every one for "all"); an unknown name is a usage error naming the known ones. */
export function runMetrics(req: MetricRequest, deps: MetricDeps = {}): Metric[] {
  const chosen = req.names === "all" ? METRICS : req.names.map((n) => METRICS.find((m) => m.name === n) ?? (() => { throw new UsageError(`unknown metric: ${n}; the metrics are ${METRIC_NAMES.join(", ")}`); })());
  const needsItems = chosen.some((m) => m.name === "cost-per-strand" || m.name === "flow");
  const loaded = !needsItems ? { unavailable: "" } : (deps.items ?? loadItemFacts(deps.cwd ?? process.cwd(), deps.gh, deps.home ?? braidHome()));
  const ctx = { db: req.db, q: req.q, by: req.by, items: "facts" in loaded ? loaded.facts : null, itemsNote: "unavailable" in loaded ? loaded.unavailable : "", itemNotes: "facts" in loaded ? (loaded.notes ?? []) : [], now: req.now };
  const out = chosen.map((m) => m.run(ctx));
  if (req.by !== "thread") {
    return out;
  }
  // --by thread: a 64-hex launch id fills a terminal, so a row carries a short label (the thread's title with its id tail); `key` keeps the whole id.
  const titles = new Map((req.db.prepare("SELECT thread, title FROM threads").all() as unknown as { thread: string; title: string | null }[]).map((t) => [t.thread, t.title]));
  return out.map((m) => {
    const short = (r: (typeof m.rows)[number]): boolean => titles.has(r.key) || r.key.length > 24;
    const labels = threadLabels(m.rows.filter(short).map((r) => ({ id: r.key, title: titles.get(r.key) ?? null })));
    return { ...m, rows: m.rows.map((r) => (short(r) ? { ...r, label: labels.get(r.key) ?? r.key } : r)) };
  });
}
