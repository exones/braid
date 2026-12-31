// `braid doctor [--json] [--clean] [--all]`: whether this computer and this repository are ready for braid (0100/D, src/braids/setup.ts),
// then (0088/H, roadmap P18) what braid has left on this machine and whether the disk can take more.
// Read-only: it installs, changes and removes nothing, and names the command that would. Per project: the folders the last whole-project `braid clean --yes` kept
// (`.braid/leftovers.json`; with `--clean`, a dry run of it made now), with why, item and size; the free space of each drive holding the main
// checkout or a worktree folder, with a warning below the threshold (BRAID.md `disk-low:`, else the larger of 10 GB and 5 %); the size of the
// project's `~/.braid/artifacts/<repo>` with its largest items, of all of `~/.braid/artifacts`, and of `~/.braid/nuget` (shown, never pruned).
// Sizes come from the cache in `~/.braid/sizes.json`, the stalest measured within a budget.
import { basename, dirname } from "node:path";
import { sweepOff } from "../board/sweep.js";
import { partialText, storageAsks, storageOf, humanBytes, type Storage } from "../braids/artifacts.js";
import { isLow, limitOf, lowDiskLine, readDrives, readThreshold, statfsReader, type DriveRead, type FreeReader } from "../braids/disk.js";
import { FormatError } from "../braids/frontmatter.js";
import { gitSync } from "../braids/gitio.js";
import { readLeftovers, type CleanReport, type Leftover } from "../braids/leftover-record.js";
import { machineChecks, projectChecks, type SetupCheck, type SetupDeps } from "../braids/setup.js";
import { damagedRecord, PRUNED_KEEP_DAYS, readPruned, type Pruned } from "../braids/pruned-record.js";
import { GitError } from "../braids/numbers.js";
import { mainCheckoutOf, repoNameOf } from "../braids/repo.js";
import { measure } from "../braids/sizes.js";
import { LockError } from "../braids/state.js";
import { agentsDir } from "../braids/worktree-folders.js";
import { braidHome } from "../notify/config.js";
import { readProjects, samePath } from "../projects/list.js";
import { mainBranch } from "./start.js";
import { UsageError } from "./usage-error.js";

/** How long doctor may spend starting size walks; the rest show as not measured yet. */
export const DOCTOR_SIZE_BUDGET_MS = 30_000;

/** How many deleted artifact entries the text shows; `--json` has them all. */
const PRUNED_SHOWN = 5;

export interface DoctorDeps {
  readonly home?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly free?: FreeReader;
  readonly now?: () => Date;
  /** The dry run `--clean` makes; `braid clean`'s own unless given (tests). */
  readonly clean?: (root: string, home: string) => Promise<CleanReport | null>;
  readonly progress?: (line: string) => void;
  /** The setup checks to run first; none when absent. */
  readonly setup?: SetupDeps;
  /** Told 1 when something braid needs is missing. */
  readonly exit?: (code: number) => void;
}

interface DriveOut {
  readonly name: string;
  readonly free?: number;
  readonly size?: number;
  readonly limit?: number;
  readonly low?: boolean;
  readonly failed?: string;
}

interface ProjectOut {
  readonly name: string;
  readonly root: string;
  readonly setup?: readonly SetupCheck[];
  /** Where the leftovers come from: the record of the last `--yes` run, a dry run made now, or none. */
  readonly source: "record" | "dry run" | null;
  /** `--clean` asked for a dry run and `braid clean` refused or failed (a warning says why): the leftovers are the record's, or unknown. */
  readonly dryRunFailed: boolean;
  readonly at: string | null;
  readonly leftovers: readonly Leftover[];
  readonly total: { readonly bytes: number; readonly unmeasured: number };
  /** The folders clean kept because their work goes on: not leftovers, shown as one count for the disk. */
  readonly inUse: { readonly count: number; readonly bytes: number; readonly unmeasured: number };
  readonly drives: readonly DriveOut[];
  readonly storage: Storage;
  /** What the artifact prune deleted in the last 30 days, newest first. */
  readonly pruned: readonly Pruned[];
  /** Why the board's hourly clean doesn't run here (BRAID.md `clean-sweep:`, or a BRAID.md that is missing or broken); null when it does. */
  readonly sweepOff: string | null;
  readonly warnings: readonly string[];
}

const USAGE = "usage: braid doctor [--json] [--clean] [--all]  (read-only; --clean makes a dry run of braid clean first, which takes minutes; --all: every project in ~/.braid/projects.json)";

/** The projects to look at: the one holding `cwd`, or every listed one (`--all`, or outside any repository). */
function projectsOf(cwd: string, all: boolean, home: string): { name: string; root: string }[] {
  const main = mainCheckoutOf(cwd);
  let listed: { name: string; path: string }[] = [];
  try {
    listed = readProjects(home);
  } catch (error) {
    if (all || main === null) {
      throw new UsageError(error instanceof Error ? error.message : String(error));
    }
  }
  if (!all && main !== null) {
    return [{ name: listed.find((p) => samePath(p.path, main))?.name ?? basename(main), root: main }];
  }
  if (listed.length === 0) {
    throw new UsageError("not in a repository, and ~/.braid/projects.json lists no project (braid projects add)");
  }
  return listed.map((p) => ({ name: p.name, root: p.path }));
}

/** The folders holding this project's worktrees: the parent folder of each worktree git lists. */
function worktreeParents(root: string): string[] {
  const r = gitSync(root, ["worktree", "list", "--porcelain"]);
  if (r.status !== 0) {
    return [];
  }
  return [...r.stdout.matchAll(/^worktree (.+)$/gm)].map((m) => dirname((m[1] ?? "").trim())).filter((p) => p !== "");
}

const ago = (from: string, now: Date): string => {
  const min = Math.max(0, Math.round((now.getTime() - Date.parse(from)) / 60_000));
  return min < 60 ? `${min} minute${min === 1 ? "" : "s"} ago` : min < 48 * 60 ? `${Math.round(min / 60)} hours ago` : `${Math.round(min / 1440)} days ago`;
};

async function oneProject(p: { name: string; root: string }, clean: boolean, home: string, deps: DoctorDeps): Promise<ProjectOut> {
  let report: CleanReport | null = null;
  let source: ProjectOut["source"] = null;
  let failed: string | null = null;
  if (clean) {
    deps.progress?.(`${p.name}: running braid clean as a dry run (minutes)`);
    try {
      report = await (deps.clean ?? dryClean)(p.root, home);
    } catch (error) {
      // What `braid clean` refuses or fails with (GitHub didn't answer, a file it can't read) stays with this project; anything else goes on up.
      // A system call that failed (a BRAID.md that is a folder, or can't be opened) is such a failure too: it carries the call's name.
      const system = error instanceof Error && typeof (error as NodeJS.ErrnoException).syscall === "string";
      if (!(system || error instanceof UsageError || error instanceof GitError || error instanceof FormatError || error instanceof LockError)) {
        throw error;
      }
      failed = `${error instanceof FormatError ? `${error.file}: ` : ""}${error.message}`;
    }
    source = report === null ? null : "dry run";
  }
  if (report === null) {
    report = readLeftovers(p.root);
    source = report === null ? null : "record";
  }
  const repo = repoNameOf(p.root) ?? basename(p.root);
  const folders = report?.folders ?? [];
  deps.progress?.(`${p.name}: measuring sizes (cached in ~/.braid/sizes.json)`);
  const sizes = measure(storageAsks(home, repo, folders.filter((f) => f.bytes === undefined).map((f) => f.path)), { home, budgetMs: DOCTOR_SIZE_BUDGET_MS });
  const sized = folders.map((f) => {
    const s = f.bytes === undefined ? sizes.get(f.path) : undefined;
    return s === undefined ? f : { ...f, bytes: s.bytes };
  });
  const sum = (fs: readonly Leftover[]) => ({ bytes: fs.reduce((n, f) => n + (f.bytes ?? 0), 0), unmeasured: fs.filter((f) => f.bytes === undefined).length });
  const leftovers = sized.filter((f) => f.active !== true);
  const going = sized.filter((f) => f.active === true);
  const total = sum(leftovers);
  const inUse = { count: going.length, ...sum(going) };
  const { threshold, error } = readThreshold(p.root);
  const reads = await readDrives([p.root, agentsDir(p.root, deps.env ?? process.env, home), ...(report?.homes ?? []), ...worktreeParents(p.root)], deps.free ?? statfsReader);
  const warnings: string[] = error === undefined ? [] : [error];
  if (failed !== null) {
    warnings.push(`the dry run of braid clean failed: ${failed}`);
  }
  const damaged = damagedRecord(p.root);
  if (damaged !== null) {
    warnings.push(damaged);
  }
  const drives = reads.map((d: DriveRead): DriveOut => {
    if ("failed" in d) {
      warnings.push(`drive ${d.name} can't be read: ${d.failed}`);
      return { name: d.name, failed: d.failed };
    }
    const low = isLow(d, threshold);
    if (low) {
      warnings.push(lowDiskLine(d, threshold));
    }
    return { name: d.name, free: d.free, size: d.size, limit: limitOf(threshold, d.size), low };
  });
  // A BRAID.md that can't be opened must not end the run: the other projects still show (leftover f9vi).
  let off: string | null;
  try {
    off = await sweepOff(p.root, mainBranch(p.root));
  } catch (e) {
    off = `BRAID.md can't be read: ${e instanceof Error ? e.message : String(e)}`;
  }
  const setup = deps.setup === undefined ? undefined : await projectChecks(p.root, { home, ...deps.setup });
  return { name: p.name, root: p.root, ...(setup === undefined ? {} : { setup }), source, dryRunFailed: failed !== null, at: report?.at ?? null, leftovers, total, inUse, drives, storage: storageOf(home, repo, sizes), pruned: readPruned(p.root), sweepOff: off, warnings };
}

/** A dry run of the whole-project `braid clean`: what it would keep. Throws what `braid clean` refuses or fails with. */
async function dryClean(root: string, home: string): Promise<CleanReport | null> {
  const { cleanCommand } = await import("./clean.js");
  let got: CleanReport | null = null;
  await cleanCommand(root, [], { home, report: (r) => (got = r) });
  return got;
}

const STATE_WORDS = { fine: "fine", missing: "missing", unknown: "can't tell" } as const;

const setupText = (checks: readonly SetupCheck[]): string[] => checks.map((c) => `  ${STATE_WORDS[c.state].padEnd(10)}  ${c.name}${c.needed ? "" : " (advice)"}: ${c.note}`);

function text(machine: readonly SetupCheck[] | undefined, projects: readonly ProjectOut[], now: Date): string {
  const out: string[] = machine === undefined ? [] : ["this computer", ...setupText(machine)];
  for (const p of projects) {
    out.push(`${p.name} (${p.root})`);
    out.push(...setupText(p.setup ?? []));
    const stale = p.dryRunFailed ? "; the dry run just now failed, see the warning" : "";
    const from = p.source === "record" ? `as braid clean --yes left them ${ago(p.at ?? "", now)}${stale}` : p.source === "dry run" ? "from a dry run of braid clean just now" : "";
    if (p.source === null && p.dryRunFailed) {
      out.push("  leftovers: unknown: the dry run of braid clean failed, see the warning");
    } else if (p.source === null) {
      out.push(`  leftovers: no braid clean --yes recorded yet: braid doctor --clean makes a dry run now (minutes)${p.sweepOff === null ? ", or the board's hourly sweep records one" : ""}`);
    } else if (p.leftovers.length === 0) {
      out.push(`  leftovers: none${p.dryRunFailed ? " recorded" : ""} (${from})`);
    } else {
      out.push(`  leftovers: ${p.leftovers.length} folder${p.leftovers.length === 1 ? "" : "s"} kept, ${partialText(p.total)} (${from})`);
      for (const f of [...p.leftovers].sort((a, b) => (b.bytes ?? -1) - (a.bytes ?? -1))) {
        out.push(`    ${f.path}  ${f.item ?? (f.orphan ? "orphan" : "-")}  ${f.bytes === undefined ? "size not measured yet" : humanBytes(f.bytes)}  ${f.why}`);
      }
    }
    if (p.sweepOff !== null) {
      out.push(`  board's hourly clean sweep: off (${p.sweepOff})`);
    }
    if (p.inUse.count > 0) {
      out.push(`  in use: ${p.inUse.count} checkout${p.inUse.count === 1 ? "" : "s"} of work still going on, ${partialText(p.inUse)} (not leftovers; they go once their work is merged)`);
    }
    for (const d of p.drives) {
      out.push(d.failed !== undefined ? `  disk ${d.name}: can't be read (${d.failed})` : `  disk ${d.name}: ${humanBytes(d.free ?? 0)} free of ${humanBytes(d.size ?? 0)}${d.low === true ? `, LOW (below ${humanBytes(d.limit ?? 0)})` : ""}`);
    }
    const s = p.storage;
    const largest = s.largest.length === 0 ? "" : ` (largest: ${s.largest.map((l) => `${l.name} ${humanBytes(l.bytes)}`).join(", ")})`;
    out.push(`  artifacts: this project ${partialText(s.project)}${largest}; all of ~/.braid/artifacts ${partialText(s.machine)}`);
    out.push(`  NuGet caches (~/.braid/nuget): ${partialText(s.nuget)}, shown only, never pruned`);
    if (p.pruned.length > 0) {
      out.push(`  pruned artifacts${p.pruned.some((q) => q.name.startsWith("scratchpad ")) ? " and scratchpads" : ""}: ${p.pruned.length} deleted in the last ${PRUNED_KEEP_DAYS} days, ${humanBytes(p.pruned.reduce((n, q) => n + q.bytes, 0))}${p.pruned.length > PRUNED_SHOWN ? `; the last ${PRUNED_SHOWN}` : ""}`);
      for (const q of p.pruned.slice(0, PRUNED_SHOWN)) {
        out.push(`    ${q.name}  ${q.item}  ${humanBytes(q.bytes)}  ${q.at.slice(0, 10)}${q.kept === 0 ? "" : `  kept ${q.kept} cited file${q.kept === 1 ? "" : "s"}`}${q.failed !== undefined ? `  not all of it: ${q.failed}` : q.going === true ? "  maybe not all of it: the run didn't end" : ""}`);
      }
    }
    for (const w of p.warnings) {
      out.push(`  warning: ${w}`);
    }
  }
  out.push("Nothing was removed: braid clean shows what would go (a dry run), braid clean --yes removes it.");
  return `${out.join("\n")}\n`;
}

export async function doctorCommand(cwd: string, args: readonly string[], deps: DoctorDeps = {}): Promise<string> {
  const unknown = args.filter((a) => a !== "--json" && a !== "--clean" && a !== "--all");
  if (unknown.length > 0) {
    throw new UsageError(USAGE);
  }
  const home = deps.home ?? braidHome();
  const now = (deps.now ?? (() => new Date()))();
  let found: { name: string; root: string }[];
  try {
    found = projectsOf(cwd, args.includes("--all"), home);
  } catch (error) {
    // Outside a repository there is still the computer to check.
    if (deps.setup === undefined || args.includes("--all") || mainCheckoutOf(cwd) !== null) {
      throw error;
    }
    found = [];
  }
  const machine = deps.setup === undefined ? undefined : await machineChecks({ home, ...deps.setup, signInByProject: found.length > 0 });
  const projects: ProjectOut[] = [];
  for (const p of found) {
    projects.push(await oneProject(p, args.includes("--clean"), home, deps));
  }
  const all = [...(machine ?? []), ...projects.flatMap((p) => p.setup ?? [])];
  if (all.some((c) => c.needed && c.state === "missing")) {
    deps.exit?.(1);
  }
  return args.includes("--json") ? `${JSON.stringify({ at: now.toISOString(), ...(machine === undefined ? {} : { setup: machine }), projects }, null, 2)}\n` : text(machine, projects, now);
}
