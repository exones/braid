import { openBoxes } from "../commands/done.js";
import { loadKnownBraids } from "./branches.js";
import { availablePresets, delegatedGuarded, parsePreset, projectDefault, projectPresetFiles, PRESET_NAME, type Preset } from "./autonomy.js";
import { SHIPPED_PRESETS } from "./presets.js";
import { finished, parseBrief, type Brief, type Status } from "./brief.js";
import { doneOn, lastMove, loadLifecycle, statusOf, type Lifecycle } from "./lifecycle.js";
import { REQUESTS_BRANCH } from "./requests.js";
import { checkedFrom, evidenceFrom, impactCheckedFrom, impactProblem, isChecked, isImpactChecked, missingProofs } from "./evidence.js";
import { FormatError } from "./frontmatter.js";
import { BRAID_FOLDER, fsTree, STRAND_FOLDER, type WorkingFiles } from "./store.js";

export interface CheckResult {
  /** One line per problem: `<file>: <message>`. */
  readonly errors: readonly string[];
  /** One line per warning: `<file>: <message>`. Warnings don't fail the check. */
  readonly warnings: readonly string[];
  readonly braids: number;
  readonly strands: number;
}

interface Checked {
  readonly name: string;
  readonly id: string;
  readonly status: Status;
  readonly related: readonly string[];
  readonly dependencies: readonly string[];
  readonly autonomy: string | null;
  /** Unticked boxes of a strand's or story's brief that has a report.md beside it. */
  readonly open: readonly string[];
}

/** Validates one brief; returns its file name, `related` ids, dependencies and preset, or null when it fails. From `proofsFrom` on, each Completion box needs its Proof: line, and a strand's or story's report (`reportChecked`, and no `kind:goal` label; not a goal's own) its ## Impact. */
function checkBrief(tree: WorkingFiles, dir: string, id: string, proofsFrom: string, errors: string[], reportChecked = true): Checked | null {
  const name = `${dir}/brief.md`;
  const text = tree.read(name);
  if (text === null) {
    errors.push(`${name}: file is missing`);
    return null;
  }
  if (isChecked(id, proofsFrom)) {
    errors.push(...missingProofs(text).map(({ line, box }) => `${name}: line ${line}: Completion box has no Proof: line on the next line (indent it two spaces: "  Proof: <how it is proved>"): "${box}" ${checkedFrom(proofsFrom)}`));
  }
  let brief: Brief | null = null;
  let broken: string | null = null;
  try {
    brief = parseBrief(text, name, id);
  } catch (error) {
    if (!(error instanceof FormatError)) {
      throw error;
    }
    broken = `${error.file}: ${error.message}`;
  }
  // A goal with no strand folder yet is still a goal: its own report isn't a strand's or story's.
  const report = reportChecked && !(brief?.labels.includes("kind:goal") ?? false) ? tree.read(`${dir}/report.md`) : null;
  const impact = report === null || !isImpactChecked(id, proofsFrom) ? null : impactProblem(report);
  if (impact !== null) {
    errors.push(`${dir}/report.md: ${impact} ${impactCheckedFrom(proofsFrom)}`);
  }
  if (brief === null) {
    errors.push(broken ?? `${name}: unreadable`);
    return null;
  }
  const open = report !== null && isChecked(id, proofsFrom) ? openBoxes(text) : [];
  return { name, id, status: brief.status, related: brief.related, dependencies: brief.dependencies, autonomy: brief.autonomy, open };
}

/**
 * A `related` or dependency id found in no source (working tree, braid and strand branches, `plan/` branches) is a
 * warning, not an error: the item it names may live on a branch this checkout hasn't fetched. A finished item's
 * dependencies are left alone: they hold nothing.
 */
function linkWarnings(root: string, all: readonly Checked[]): string[] {
  const local = new Set(all.map((c) => c.id));
  const links = all.flatMap((c) => [
    ...c.related.map((id) => ({ name: c.name, id, what: "related braid" })),
    ...(finished(c.status) ? [] : c.dependencies.filter((id) => !local.has(id)).map((id) => ({ name: c.name, id, what: "dependency" }))),
  ]);
  if (links.length === 0) {
    return [];
  }
  let known: Set<string>;
  try {
    known = new Set(loadKnownBraids(root).flatMap((b) => [b.number, ...b.strands.map((s) => s.brief.id)]));
  } catch (error) {
    // A malformed brief in the working tree is already an error of its own.
    if (error instanceof FormatError) {
      return [];
    }
    throw error;
  }
  return links
    .filter(({ id }) => !known.has(id))
    .map(({ name, id, what }) => `${name}: ${what} ${id} is not in the working tree or on any braid or plan/ branch here (fetch, or check the id)`);
}

/** Dependencies that go round in a circle, one warning per circle found: none of its items can ever start. A Done item releases its dependants, so it breaks one; a circle of finished items holds nothing. */
function circleWarnings(all: readonly Checked[]): string[] {
  const open = new Map(all.filter((c) => c.status !== "Done").map((c) => [c.id, c]));
  const seen = new Set<string>();
  const path: string[] = [];
  const warnings: string[] = [];
  const walk = (id: string) => {
    const item = open.get(id);
    const at = path.indexOf(id);
    if (at >= 0) {
      if (path.slice(at).every((member) => finished(open.get(member)?.status ?? "Done"))) {
        return;
      }
      warnings.push(`${item?.name}: dependencies go in a circle: ${[...path.slice(at), id].join(" -> ")} (none of them can start: change a dependency)`);
      return;
    }
    if (item === undefined || seen.has(id)) {
      return;
    }
    path.push(id);
    item.dependencies.forEach(walk);
    path.pop();
    seen.add(id);
  };
  open.forEach((_, id) => walk(id));
  return warnings;
}

/**
 * Unticked boxes beside a finished report (`braid accept` refuses them later, with the same `openBoxes`): a warning while
 * the item isn't finished, by its stored status, and with `record` by what the record on braid-records says.
 */
function boxWarnings(root: string, all: readonly Checked[], record: boolean): string[] {
  const open = all.filter((c) => c.open.length > 0);
  const life = record && open.length > 0 ? loadLifecycle(root) : null;
  return open
    .filter((c) => !finished(life === null ? c.status : statusOf(c.status, life.get(c.id), null).status))
    .map((c) => `${c.name}: report.md is written but the brief has unticked boxes (tick each one proved; braid accept refuses them): ${c.open.join("; ")}`);
}

/**
 * Validates every brief under `<root>/braids`, like `loadBraids` but without stopping
 * at the first problem. A missing `braids/` folder is a clean result. `tree` is where the
 * files are read from; `related: false` leaves out the `related` and unknown-dependency warnings, which read every branch; `record: true` adds
 * the briefs behind their record (`behindRecord`), which reads `braid-records` (`braid check` does; the board reads the record itself),
 * and a stored Done of a started item the record has no Done for (`doneNotCarried`). Offline: no GitHub.
 */
export function checkBraids(
  root: string,
  { tree = fsTree(root), related = true, record = false }: { readonly tree?: WorkingFiles; readonly related?: boolean; readonly record?: boolean } = {},
): CheckResult {
  const errors: string[] = [];
  const links: Checked[] = [];
  let braids = 0;
  let strands = 0;
  const evidence = evidenceFrom(tree);
  const evidenceProblems = evidence.error === null ? [] : [evidence.error];
  if (!tree.exists("braids")) {
    const presets = presetProblems(root, tree, links);
    return { errors: [...presets.errors, ...evidenceProblems], warnings: [...presets.warnings, ...ciWarnings(tree)], braids, strands };
  }
  const numbers = new Map<string, string>();
  const statuses: Checked[] = [];
  const folders: string[] = [];
  for (const { name: entry, isDir } of tree.list("braids")) {
    const dir = `braids/${entry}`;
    if (!isDir) {
      continue;
    }
    const match = BRAID_FOLDER.exec(entry);
    if (!match) {
      errors.push(`${dir}: folder name must be <4 digits>-<slug>, like 0002-braids-folder`);
      continue;
    }
    const number = match[1] ?? "";
    folders.push(entry);
    const other = numbers.get(number);
    if (other !== undefined) {
      errors.push(`${dir}: braid number ${number} is also used by ${other}`);
      continue;
    }
    numbers.set(number, entry);
    braids += 1;
    const isGoal = tree.list(dir).some((sub) => sub.isDir && STRAND_FOLDER.test(sub.name));
    const link = checkBrief(tree, dir, number, evidence.from, errors, !isGoal);
    if (link !== null) {
      links.push(link);
      statuses.push(link);
    }
    const letters = new Map<string, string>();
    for (const sub of tree.list(dir)) {
      const strandDir = `${dir}/${sub.name}`;
      const found = STRAND_FOLDER.exec(sub.name);
      if (!found || !sub.isDir) {
        continue;
      }
      const letter = found[1] ?? "";
      const used = letters.get(letter);
      if (used !== undefined) {
        errors.push(`${strandDir}: strand letter ${letter} is also used by ${used}`);
        continue;
      }
      letters.set(letter, sub.name);
      strands += 1;
      const checked = checkBrief(tree, strandDir, `${number}/${letter}`, evidence.from, errors);
      if (checked !== null) {
        statuses.push(checked);
      }
    }
  }
  const presets = presetProblems(root, tree, links);
  const warnings = [...(related ? linkWarnings(root, statuses) : []), ...circleWarnings(statuses), ...boxWarnings(root, statuses, record)];
  return { errors: [...errors, ...presets.errors, ...docsProblems(tree), ...evidenceProblems], warnings: [...warnings, ...(record ? behindRecord(root, statuses) : []), ...(record ? doneNotCarried(root, statuses) : []), ...(record ? reservedElsewhere(loadLifecycle(root), folders) : []), ...presets.warnings, ...ciWarnings(tree)], braids, strands };
}

/**
 * A brief whose stored status is behind its record (0162/A): its last move on `braid-records` (`braid backlog`,
 * `braid drop` and its undo, `braid edit --status`) reads another status. A warning: the record wins wherever the item
 * is read, and the brief catches up at the next commit on its branch. A `started` event isn't such a move.
 */
function behindRecord(root: string, briefs: readonly Checked[]): string[] {
  const life = loadLifecycle(root);
  return briefs.flatMap(({ name, id, status }) => {
    const l = life.get(id);
    const move = lastMove(l);
    if (move === undefined || move.kind === "started") {
      return [];
    }
    const reads = statusOf(status, l, null).status;
    return reads === status ? [] : [`${name}: status ${status} is behind the record on ${REQUESTS_BRANCH}, where ${id} reads ${reads} (braid edit ${id} --status ${reads})`];
  });
}

/**
 * A brief stored Done that the record doesn't carry (0174/A, 1gdq): the record saw the item start (`started`) but holds no
 * `done`. Since 0075 a brief isn't stamped Done at the merge, so such a word is a hand edit or an older `braid edit --status
 * Done`. `braid check` reads no GitHub (CI runs it on every braids-only PR), so it can't tell whether the PR merged: the
 * warning names both ways out. An item from before the record (no `started`) isn't judged.
 */
function doneNotCarried(root: string, briefs: readonly Checked[]): string[] {
  const life = loadLifecycle(root);
  return briefs.flatMap(({ name, id, status }) => {
    const l = life.get(id);
    if (status !== "Done" || doneOn(l) || !(l?.events.some((e) => e.kind === "started") ?? false)) {
      return [];
    }
    return [`${name}: status Done, but the record on ${REQUESTS_BRANCH} has no Done for ${id}: if its PR merged, braid edit ${id} --status Done records it; a finished item without a merge is dropped (braid drop ${id} --why "<reason>")`];
  });
}

/**
 * A braid folder whose number `braid new` reserved for another folder (0191/A): it was taken without a reservation (offline, `--no-fetch`),
 * and someone else got the same number. `braid check` and the next `braid new` say so. A number with no reservation, as all from before 0191, isn't judged.
 */
export function reservedElsewhere(life: ReadonlyMap<string, Lifecycle>, folders: readonly string[]): string[] {
  return folders.flatMap((folder) => {
    const number = folder.slice(0, 4);
    const holders = (life.get(number)?.events ?? []).flatMap((e) => (e.kind === "reserved" ? [e.folder] : []));
    return holders.length === 0 || holders.includes(folder) ? [] : [`braids/${folder}: braid number ${number} is reserved on ${REQUESTS_BRANCH} for ${holders.join(", ")}: one of the two needs another number before both merge`];
  });
}

/**
 * The preset rules: each project file under autonomy/ parses; BRAID.md and every brief name a
 * preset that exists. A preset that lets the agents decide security, data or outward is a warning:
 * every project file, and a shipped preset only when something here names it.
 */
function presetProblems(root: string, tree: WorkingFiles, briefs: readonly Checked[]): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const warn = (where: string, preset: Preset) => {
    const cases = delegatedGuarded(preset);
    if (cases.length > 0) {
      warnings.push(`${where}: preset ${preset.name} lets the agents decide ${cases.join(", ")} (allowed; make sure it is meant)`);
    }
  };
  for (const [name, source] of projectPresetFiles(root, tree)) {
    if (!PRESET_NAME.test(name)) {
      errors.push(`${source.from}: a preset file name must be lowercase letters and digits joined by single hyphens, like steady.md`);
      continue;
    }
    try {
      warn(source.from, parsePreset(source.text, source.from, name));
    } catch (error) {
      if (error instanceof FormatError) {
        errors.push(`${error.file}: ${error.message}`);
        continue;
      }
      throw error;
    }
  }
  const available = availablePresets(root, tree);
  const named = new Set<string>();
  const known = (where: string, name: string) => {
    if (available.has(name)) {
      named.add(name);
    } else {
      errors.push(`${where}: autonomy preset ${name} does not exist (no autonomy/${name}.md and no shipped preset ${name}; shipped: ${[...SHIPPED_PRESETS.keys()].join(", ")})`);
    }
  };
  const fallback = projectDefault(root, tree);
  if (fallback !== null) {
    if (PRESET_NAME.test(fallback)) {
      known("BRAID.md", fallback);
    } else {
      errors.push(`BRAID.md: autonomy must be a preset name like steady; got: ${fallback}`);
    }
  }
  for (const brief of briefs) {
    if (brief.autonomy !== null) {
      known(brief.name, brief.autonomy);
    }
  }
  for (const name of named) {
    const source = available.get(name);
    if (source?.from === "shipped") {
      warn(`shipped preset ${name}`, parsePreset(source.text, `shipped preset ${name}`, name));
    }
  }
  return { errors, warnings };
}

/**
 * `ci: []` (or `checks: []` under `ci:`) in BRAID.md (0173/A): it reads as every check the PR reports, as `ci: all` does, and names no
 * check; a warning says so and names the fix, since an empty list reads like "no CI".
 */
function ciWarnings(tree: WorkingFiles): string[] {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(tree.read("BRAID.md") ?? "")?.[1] ?? "";
  const inline = /^ci:[ \t]*\[[ \t]*\][ \t]*(?:#.*)?$/m.test(front);
  const section = /^ci:[ \t]*(?:#.*)?\r?\n(?:[ \t]+\S.*\r?\n)*?[ \t]+checks:[ \t]*\[[ \t]*\][ \t]*(?:#.*)?$/m.test(front);
  return inline || section
    ? ["BRAID.md: ci: [] names no check, so the PR's reported checks count, as with ci: all (braid accept, braid ci, braid pr wait); name them (ci: checks: [<names>]) or write ci: all to say so"]
    : [];
}

const DOCS_UPDATE = ["strand", "braid", "both", "on-demand"];

/** The `docs` key of BRAID.md's front matter: `update` must be one of DOCS_UPDATE, `public` and `internal` lists. A BRAID.md without `docs` is valid. */
function docsProblems(tree: WorkingFiles): string[] {
  const text = tree.read("BRAID.md");
  if (text === null) {
    return [];
  }
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
  const lines = front.split(/\r?\n/);
  const start = lines.findIndex((l) => /^docs:/.test(l));
  if (start === -1) {
    return [];
  }
  const inline = /^docs:[ \t]*(.*?)[ \t]*$/.exec(lines[start] ?? "")?.[1] ?? "";
  if (inline !== "") {
    return [`BRAID.md: docs must be a nested key with update, public and internal; got: ${inline}`];
  }
  const block: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) {
      break;
    }
    block.push(line);
  }
  const problems: string[] = [];
  const unquote = (v: string) => v.replace(/^(["'])(.*)\1$/, "$2");
  const update = /^[ \t]+update:[ \t]*(.*?)[ \t]*$/m.exec(block.join("\n"))?.[1];
  if (update !== undefined && !DOCS_UPDATE.includes(unquote(update))) {
    problems.push(`BRAID.md: docs.update must be one of ${DOCS_UPDATE.join(", ")}; got: ${unquote(update)}`);
  }
  for (const key of ["public", "internal"]) {
    const at = block.findIndex((l) => new RegExp(`^[ \t]+${key}:`).test(l));
    if (at === -1) {
      continue;
    }
    const rest = /:[ \t]*(.*?)[ \t]*$/.exec(block[at] ?? "")?.[1] ?? "";
    const next = block.slice(at + 1).find((l) => l.trim() !== "");
    const isList = rest !== "" ? /^\[.*\]$/.test(rest) : next !== undefined && /^[ \t]+-/.test(next);
    if (!isList) {
      problems.push(`BRAID.md: docs.${key} must be a list of files or folders${rest === "" ? "" : `; got: ${rest}`}`);
    }
  }
  return problems;
}
