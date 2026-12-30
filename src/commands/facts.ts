// `braid facts <pr>` and `braid recap <id>`: the coordinator's diff facts and a draft recap, from the PR and the item's files at its head.
// They read and print only: the coordinator still judges each fact against the stop cases.
import { keyOfBranch, readGithub, runGh, runsOf, type GhRunner } from "../board/github.js";
import { openCounts, SWEEP_DUE } from "../inbox/branch.js";
import { decidedEntries } from "../braids/decided.js";
import { catBatchSync } from "../braids/gitio.js";
import { answeredRows, loadRecord, type Request } from "../braids/requests.js";
import { LOG_FILE } from "../braids/store.js";
import { normaliseId, UsageError } from "./usage-error.js";
import { ciAll, ciChecks } from "./coordinate.js";
import { checksProblem, git, must, view, type PrView } from "./done.js";
import { readMergeGate } from "./mergegate.js";
import { mainBranch } from "./start.js";
import { braidIdHint, itemBranch, ownRepo, parsePrRef, requireItemPr } from "./pr-ref.js";

const REMOTE = "origin";
const FACTS_USAGE = "usage: braid facts <pr number or PR URL> [--item <id>]  (--item: a bare number must be that item's PR, else refused)";

const DEPENDENCY = ["*package.json", "*package-lock.json", "*npm-shrinkwrap.json", "*pnpm-lock.yaml", "*yarn.lock", "*bun.lock*", "*requirements*.txt", "*pyproject.toml", "*poetry.lock", "*uv.lock", "*Pipfile*", "*go.mod", "*go.sum", "*Cargo.toml", "*Cargo.lock", "*Gemfile*", "*composer.json", "*composer.lock", "*.csproj", "*packages.lock.json", "*Directory.Packages.props", "*pom.xml", "*build.gradle*"];
const PROCESS = [".github/workflows", "BRAID.md", "AGENTS.md", "CLAUDE.md", ".agents/skills", "autonomy"];
const IS_TEST = /(^|\/)(tests?|__tests__)\/|\.(test|spec)\.[a-z]+$|\.Tests\.ps1$|_test\.go$|(^|\/)test_[^/]*\.py$/i;
const SKIP = String.raw`\.(skip|only)\(|\b[xf]it\(|@pytest\.mark\.skip|@Disabled|@Ignore|t\.Skip\(|-Skip\b`;

export interface Fact {
  readonly key: string;
  readonly text: string;
}

const lines = (s: string): string[] => s.split(/\r?\n/).filter((l) => l !== "");

/** The number of lines on the brief's "Expected size:" line (the upper bound of `N to M` or `N-M`), or null when no number comes directly before "lines". */
export function expectedSize(brief: string): number | null {
  const line = /^Expected size:(.*)$/m.exec(brief)?.[1] ?? "";
  const found = /(\d+(?:,\d{3})*)\s*lines?\b/i.exec(line)?.[1];
  return found === undefined ? null : Number(found.replaceAll(",", ""));
}

/** The stop-case facts of `<base>...<head>`; empty when the diff shows none. */
export function diffFacts(root: string, base: string, head: string, size: number | null): Fact[] {
  const range = `${base}...${head}`;
  const facts: Fact[] = [];
  const add = (key: string, what: string, files: readonly string[]) => {
    if (files.length > 0) {
      facts.push({ key, text: `${what}: ${files.join(", ")}` });
    }
  };
  const paths = (list: readonly string[]) => lines(must(root, ["diff", "--name-only", range, "--", ...list], "git diff failed"));
  add("dependency", "manifest or lockfile changed", paths(DEPENDENCY));
  add("process", "workflow, BRAID.md, AGENTS.md, CLAUDE.md, skill or autonomy preset changed", paths(PROCESS));
  const deleted = lines(must(root, ["diff", "--name-only", "--diff-filter=D", range], "git diff failed"));
  add("process", "deleted test", deleted.filter((f) => IS_TEST.test(f)));
  add("process", "skip or only marker added or removed", lines(must(root, ["diff", "--name-only", `-G${SKIP}`, range], "git diff failed")));
  // braids/** (the item's brief, report and logs) is not the change: it is left out of the size, as PR-size tools leave out generated files.
  const stat = must(root, ["diff", "--numstat", range, "--", ".", ":(exclude)braids"], "git diff failed");
  const changed = lines(stat).reduce((n, l) => n + l.split("\t").slice(0, 2).reduce((a, x) => a + (Number(x) || 0), 0), 0);
  if (size !== null && changed > 2 * size) {
    facts.push({ key: "quality or scope", text: `${changed} lines changed, over twice the brief's expected size of ${size}` });
  }
  return facts;
}

interface Item {
  readonly id: string;
  readonly folder: string;
  readonly brief: string;
}

/** The item `id`, found by its id among the briefs under braids/ at `head`. */
function itemAt(root: string, head: string, id: string): Item | null {
  const files = lines(git(root, ["ls-tree", "-r", "--name-only", head, "--", "braids"]).stdout).filter((f) => f.endsWith("/brief.md"));
  const texts = catBatchSync(root, files.map((f) => `${head}:${f}`));
  for (const [i, f] of files.entries()) {
    const text = texts[i] ?? "";
    if (new RegExp(`^id:\\s*["']?${id}["']?\\s*$`, "m").test(text)) {
      return { id, folder: f.slice(0, -"/brief.md".length), brief: text };
    }
  }
  return null;
}

interface Gathered {
  readonly pr: PrView;
  readonly item: Item | null;
  readonly facts: Fact[];
  /** The line for a PR taken for the item by its URL alone, or null. */
  readonly note: string | null;
}

function gather(root: string, run: GhRunner, prNumber: number, repo: string | null = null, expect: { id: string; branch: string } | null = null): Gathered {
  const pr = view(run, root, prNumber, repo);
  if (repo !== null) {
    const own = ownRepo(root) ?? undefined;
    if (own === undefined || own.toLowerCase() !== repo.toLowerCase()) {
      throw new UsageError(`PR #${pr.number} is in ${repo}, not in this repository (${own ?? "no origin"}); facts reads the PR's branches here, so run it in ${repo}'s checkout`);
    }
  }
  const note = expect === null ? null : requireItemPr({ number: prNumber, repo }, pr, expect.id, expect.branch, root, false);
  const fetched = git(root, ["fetch", "-q", REMOTE, `+refs/heads/${pr.baseRefName}:refs/remotes/${REMOTE}/${pr.baseRefName}`, `+refs/heads/${pr.headRefName}:refs/remotes/${REMOTE}/${pr.headRefName}`]);
  if (fetched.status !== 0) {
    const gone = /couldn't find remote ref|no such ref|not found/i.test(fetched.stderr);
    throw new UsageError(gone ? `PR #${pr.number}'s head branch ${pr.headRefName} is gone from ${REMOTE} (deleted after the merge?); facts reads the PR's branches, so it can't read this PR` : `can't fetch the PR's branches: ${fetched.stderr.trim().split("\n")[0] ?? ""}`);
  }
  const id = keyOfBranch(pr.headRefName);
  const item = id === null ? null : itemAt(root, pr.headRefOid, id);
  return { pr, item, note, facts: diffFacts(root, `${REMOTE}/${pr.baseRefName}`, pr.headRefOid, item === null ? null : expectedSize(item.brief)) };
}

function factLines(facts: readonly Fact[]): string[] {
  return facts.length === 0 ? ["no stop-case facts: no dependency, process or size change"] : facts.map((f) => `${f.key}: ${f.text}`);
}

/** The line naming BRAID.md's merge gate and whether `braid accept --merge` runs it on this PR's merge; null without a gate. */
export function mergeGateLine(root: string, base: string): string | null {
  let gate;
  try {
    gate = readMergeGate(root);
  } catch (e) {
    return `merge gate: ${(e as Error).message}`;
  }
  if (gate === null) {
    return null;
  }
  const scope = base === mainBranch(root) ? "main" : "strand";
  return `merge gate: ${gate.command} (${gate.on.includes(scope) ? "runs on this merge" : `not on this merge: merge-gate-on is [${gate.on.join(", ")}]`})`;
}

export async function factsCommand(root: string, args: readonly string[], opts: { gh?: GhRunner } = {}): Promise<string> {
  const flagAt = args.indexOf("--item");
  const itemId = flagAt < 0 ? undefined : args[flagAt + 1];
  const rest = flagAt < 0 ? args : args.filter((_, i) => i !== flagAt && i !== flagAt + 1);
  const ref = rest.length === 1 && (flagAt < 0 || itemId !== undefined) ? parsePrRef(rest[0] ?? "") : null;
  if (ref === null) {
    throw new UsageError(braidIdHint(rest[0] ?? "") ?? FACTS_USAGE);
  }
  const branch = itemId === undefined ? null : { id: normaliseId(itemId), branch: itemBranch(root, itemId, "facts") };
  const { pr, item, note, facts } = gather(root, opts.gh ?? runGh, ref.number, ref.repo, branch);
  const head = `PR #${pr.number}: ${pr.baseRefName} <- ${pr.headRefName} at ${pr.headRefOid}${item !== null ? "" : note === null ? " (no braid item found for this branch: no size check)" : " (no size check: an extra PR)"}`;
  const gate = mergeGateLine(root, pr.baseRefName);
  return `${[head, ...(note === null ? [] : [note]), ...factLines(facts), ...(gate === null ? [] : [gate])].join("\n")}\n`;
}

/** The `Decided:` entries of the logs at `head` and the requests the user or the PM answered (from the record): the item's own, and for a braid's final PR (`whole`) those of its strands too, oldest first. */
function decidedAt(root: string, head: string, item: Item, whole: boolean, requests?: readonly Request[]): string[] {
  const names = lines(git(root, ["ls-tree", "-r", "--name-only", head, "--", item.folder]).stdout);
  const ids = new Map<string, string>([[item.folder, item.id]]);
  const dirOf = (path: string): string => path.slice(0, path.lastIndexOf("/"));
  const logs = names.filter((path) => LOG_FILE.test(path.slice(dirOf(path).length + 1)) && (whole || dirOf(path) === item.folder));
  // Every log, and the brief of each other folder they sit in (its id), come in one `git cat-file --batch`.
  const briefDirs = [...new Set(logs.map(dirOf))].filter((dir) => !ids.has(dir));
  const texts = catBatchSync(root, [...logs.map((path) => `${head}:${path}`), ...briefDirs.map((dir) => `${head}:${dir}/brief.md`)]);
  briefDirs.forEach((dir, i) => ids.set(dir, /^id:\s*["']?([^"'\s]+)/m.exec(texts[logs.length + i] ?? "")?.[1] ?? dir));
  const rows: { at: string; id: string; text: string }[] = [];
  for (const [i, path] of logs.entries()) {
    const dir = dirOf(path);
    for (const d of decidedEntries(texts[i] ?? "")) {
      rows.push({ at: d.at, id: ids.get(dir) ?? dir, text: d.text });
    }
  }
  // The answers the user or the PM gave, from the request record; a braid's final PR takes its strands' too.
  rows.push(...answeredRows(requests ?? loadRecord(root).requests, (id) => id === item.id || (whole && id.startsWith(`${item.id}/`))));
  rows.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  return rows.map((r) => `- ${r.at.slice(0, 10)} ${r.id}: ${r.text}`);
}

/** The text under the first `## ` heading of a report whose title matches, or null. */
function section(report: string, name: RegExp): string | null {
  const found = report.split(/^## +/m).slice(1).find((p) => name.test(p.split(/\r?\n/, 1)[0] ?? ""));
  return found === undefined ? null : found.split(/\r?\n/).slice(1).join("\n").trim();
}

/**
 * The report's opening text, for a report with no "What changed" or "Done" section: what follows its title line, up to the first heading
 * or `Label:` line, or null when nothing does.
 */
function opening(report: string): string | null {
  const lines = report.split(/\r?\n/);
  const first = lines.findIndex((l) => l.trim() !== "");
  const from = first >= 0 && /^# /.test(lines[first] ?? "") ? first + 1 : first;
  if (from < 0) {
    return null;
  }
  const taken: string[] = [];
  for (const l of lines.slice(from)) {
    if (/^#{1,6} /.test(l) || /^\**[A-Z][A-Za-z' ]{0,30}:\**(\s|$)/.test(l)) {
      break;
    }
    taken.push(l);
  }
  const text = taken.join("\n").trim();
  return text === "" ? null : text;
}

/** The text after `Label:` on a report line (bold or plain), or null. */
function field(report: string, label: string): string | null {
  return new RegExp(`^\\**${label}:\\**\\s*(.+)$`, "mi").exec(report)?.[1]?.trim() ?? null;
}

/** `requests`: the whole record, when the caller has just read it (`braid handover`, 0097/H). */
export async function recapCommand(root: string, args: readonly string[], opts: { gh?: GhRunner; requests?: readonly Request[] | undefined } = {}): Promise<string> {
  const m = args.length === 1 ? /^(\d{1,4})(?:\/([A-Z]{1,2}))?$/.exec(args[0] ?? "") : null;
  if (m === null) {
    throw new UsageError("usage: braid recap <id>  (a braid or strand id like 0014 or 0014/D)");
  }
  const key = `${(m[1] ?? "").padStart(4, "0")}${m[2] === undefined ? "" : `/${m[2]}`}`;
  const run = opts.gh ?? runGh;
  const github = readGithub(root, run, 0);
  if (github.status.state !== "ok") {
    throw new UsageError(`braid recap: GitHub could not be read (${github.status.reason})`);
  }
  const found = github.prs.get(key);
  if (found === undefined) {
    throw new UsageError(`braid recap: ${key} has no PR`);
  }
  const { pr, item, facts } = gather(root, run, found.number);
  const title = /^title:\s*["']?(.*?)["']?\s*$/m.exec(item?.brief ?? "")?.[1] ?? key;
  const report = item === null ? "" : git(root, ["show", `${pr.headRefOid}:${item.folder}/report.md`]).stdout;
  const names = ciChecks(root);
  const runs = runsOf(pr.statusCheckRollup);
  const checks = (names.length === 0 ? runs.map((r) => r.name) : names).map((n) => `${n} ${runs.find((r) => r.name === n)?.result ?? "pending"}`).join(", ");
  const problem = checksProblem(names, pr, { root, run }, ciAll(root));
  const worker = field(report, "Needs the user");
  const quiet = worker === null || /^`?none`?\.?$/i.test(worker);
  const needs = facts.map((f) => `${f.key} (facts): ${f.text}`);
  const needsLine = [quiet ? null : `worker: ${worker}`, ...needs].filter((x) => x !== null).join("; ");
  const ui = /^labels:.*\bui\b/m.test(item?.brief ?? "");
  // The recorded decisions first; the report's own line follows them, and its placeholder shows only with neither.
  const decided = item === null ? [] : decidedAt(root, pr.headRefOid, item, m[2] === undefined, opts.requests);
  const choices = field(report, "Decisions");
  const decisions =
    decided.length === 0
      ? [`**Decisions:** ${choices ?? "<edit: choices the brief didn't settle, or None>"}`]
      : ["**Decisions:**", ...decided, ...(choices === null || /^`?none`?\.?$/i.test(choices) ? [] : [`- ${choices.replace(/^[-*]\s+/, "")}`])];
  const out = [
    `**${key}: ${title}** — ${pr.state === "MERGED" ? "merged" : "ready for your merge"}. PR: ${pr.url} at ${pr.headRefOid}`,
    "",
    `**Done:** ${section(report, /what changed|done/i) ?? opening(report) ?? "<edit: 1-5 bullets from report.md>"}`,
    ...decisions,
    "**Deviations:** <edit: only if the work departed from the brief>",
    `**Needs the user:** ${needsLine === "" ? "none" : needsLine}${report === "" ? " (no report.md at the head)" : ""}`,
    `**Screenshots:** ${ui ? "<edit: the final screens, embedded from the artifacts folder>" : "none"}`,
    `**You:** <edit: only if the user must act, e.g. merge PR ${pr.url}>`,
    "**Next:** <edit>",
    "",
    `checks: ${checks}${problem === null ? " (green on this head)" : ` (${problem.why})`}`,
    `For later items (report.md): ${field(report, "For later items") ?? "none"}`,
    "facts:",
    ...factLines(facts).map((l) => `- ${l}`),
    "",
    `braid log line: ${key} merged: PR #${pr.number}, ${pr.headRefOid.slice(0, 7)}. Done: <edit: short report>. For later items: ${field(report, "For later items") ?? "<edit: or none>"}. Plan changes: <edit: or none>. User decided: <edit: or none>. (${title}; checks ${problem === null ? "green" : "not green"}; needs the user: ${needsLine === "" ? "none" : "see recap"})`,
  ];
  const due = openCounts(root).leftovers;
  if (due >= SWEEP_DUE) {
    out.push(`Sweep due: ${due} open leftovers`);
  }
  return `${out.join("\n")}\n`;
}
