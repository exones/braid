// Run artifacts and NuGet caches (0088/H). Agents keep screenshots, logs and scratch under `~/.braid/artifacts/<repo>/<braid number>…`, and .NET
// gates keep package caches under `~/.braid/nuget`; nothing removed them (46 GB and 7.5 GB on 2026-12-22). Their sizes are read here for
// `braid doctor` and the board, and the whole-project `braid clean` prunes a finished braid's artifacts: an entry whose name starts with the
// number of a braid that reads Done or Dropped and has been finished for `ARTIFACT_KEEP_DAYS` (`finishedSince`), keeping every file a text file
// under `braids/` cites and every entry that holds a git worktree. NuGet caches are only measured. Keep over remove, as everywhere in clean.
import { existsSync, lstatSync, readdirSync, readFileSync, rmSync, statSync, type Dirent } from "node:fs";
import { join, relative, sep } from "node:path";
import { finished } from "./brief.js";
import { gitSync } from "./gitio.js";
import { loadLifecycle } from "./lifecycle.js";
import { CHECKOUT_AGE_MS, STORE_AGE_MS, total, walkSize, type SizeAsk, type Sized } from "./sizes.js";
import type { Braid } from "./store.js";

/** A finished braid's artifacts stay this many days after it finished, unless BRAID.md `artifacts-keep:` says otherwise. */
export const ARTIFACT_KEEP_DAYS = 14;

/** What a BRAID.md's `artifacts-keep:` says: its days, `Infinity` for `never`, the default when absent, or the text that can't be read. */
export function keepOf(braidMd: string): number | { readonly unreadable: string } {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(braidMd)?.[1] ?? braidMd;
  const raw = /^[ \t]*artifacts-keep[ \t]*:(.*)$/m.exec(front)?.[1]?.trim();
  if (raw === undefined) {
    return ARTIFACT_KEEP_DAYS;
  }
  const value = raw.replace(/^(["'])(.*)\1$/, "$2");
  const days = /^([1-9]\d*) days?$/.exec(value)?.[1];
  return value === "never" ? Infinity : days === undefined ? { unreadable: raw } : Number(days);
}

/**
 * How long this project keeps artifacts: the longer of BRAID.md here and on `origin/<main>`, so an off switch merged there holds in a checkout that is
 * behind, and one set here holds before it is merged. Unreadable in either: `why`, and nothing may be pruned.
 */
export function artifactsKeep(root: string, main: string): number | { readonly why: string } {
  const texts: string[] = [];
  const file = join(root, "BRAID.md");
  try {
    texts.push(existsSync(file) ? readFileSync(file, "utf8") : "");
  } catch {
    return { why: "BRAID.md can't be read, so nothing is pruned" };
  }
  const there = gitSync(root, ["show", `refs/remotes/origin/${main}:BRAID.md`]);
  texts.push(there.status === 0 ? there.stdout : "");
  let days = 0;
  for (const keep of texts.map(keepOf)) {
    if (typeof keep !== "number") {
      return { why: `BRAID.md artifacts-keep: "${keep.unreadable}" is not a number of days (30 days) or never, so nothing is pruned` };
    }
    days = Math.max(days, keep);
  }
  return days;
}

export const artifactsDir = (home: string): string => join(home, "artifacts");
export const nugetDir = (home: string): string => join(home, "nuget");

const list = (dir: string): Dirent[] => {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
};

/** The entries of `~/.braid/artifacts/<repo>/`: an item's folder, or a file. */
export const projectUnits = (home: string, repo: string): string[] => list(join(artifactsDir(home), repo)).map((e) => join(e.parentPath, e.name));

/** Every entry measured for the machine's total: the children of each top-level folder, and each top-level file. */
export function machineUnits(home: string): string[] {
  const out: string[] = [];
  for (const e of list(artifactsDir(home))) {
    const p = join(e.parentPath, e.name);
    if (e.isDirectory()) {
      out.push(...list(p).map((c) => join(c.parentPath, c.name)));
    } else {
      out.push(p);
    }
  }
  return out;
}

export const nugetUnits = (home: string): string[] => list(nugetDir(home)).map((e) => join(e.parentPath, e.name));

/** What to measure for a project's storage lines, most wanted first: its leftover folders, its artifacts, the NuGet caches, the other artifacts. */
export function storageAsks(home: string, repo: string, leftovers: readonly string[]): SizeAsk[] {
  const own = projectUnits(home, repo);
  const mine = new Set(own);
  return [
    ...leftovers.map((path) => ({ path, maxAgeMs: CHECKOUT_AGE_MS })),
    ...own.map((path) => ({ path, maxAgeMs: STORE_AGE_MS })),
    ...nugetUnits(home).map((path) => ({ path, maxAgeMs: STORE_AGE_MS })),
    ...machineUnits(home).filter((p) => !mine.has(p)).map((path) => ({ path, maxAgeMs: STORE_AGE_MS })),
  ];
}

/** A size known in part: the bytes measured, and how many entries are not measured yet. */
export interface Measured {
  readonly bytes: number;
  readonly unmeasured: number;
}

export interface Storage {
  /** `~/.braid/artifacts/<repo>`. */
  readonly project: Measured;
  /** Its largest entries, biggest first (at most 3). */
  readonly largest: readonly { readonly name: string; readonly bytes: number }[];
  /** All of `~/.braid/artifacts`. */
  readonly machine: Measured;
  /** `~/.braid/nuget`. */
  readonly nuget: Measured;
}

export function storageOf(home: string, repo: string, sizes: ReadonlyMap<string, Sized>): Storage {
  const own = projectUnits(home, repo);
  const largest = own
    .flatMap((p) => {
      const s = sizes.get(p);
      return s === undefined ? [] : [{ name: p.split(/[\\/]/).at(-1) ?? p, bytes: s.bytes }];
    })
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 3);
  return { project: total(own, sizes), largest, machine: total(machineUnits(home), sizes), nuget: total(nugetUnits(home), sizes) };
}

/** A file under `braids/` larger than this is no text that cites. */
const TEXT_MAX = 4 * 1024 * 1024;

/** The braid number an entry's name starts with (`0083`, `0083-notes.txt`, `0010-A`); null for any other name. */
export const numberOf = (name: string): string | null => /^(\d{4})(?!\d)/.exec(name)?.[1] ?? null;

/** The paths under `artifacts/<repo>/` that text files under `braids/` name, with forward slashes; a cited folder keeps all it holds. */
export function citedPaths(root: string, repo: string): string[] {
  const esc = repo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`artifacts/${esc}/([^\\s)\\]\`'"<>*|{$]+)`, process.platform === "win32" ? "gi" : "g");
  const out = new Set<string>();
  const stack = [join(root, "braids")];
  while (stack.length > 0) {
    for (const e of list(stack.pop() as string)) {
      const p = join(e.parentPath, e.name);
      if (e.isDirectory()) {
        if (e.name !== "temp" && e.name !== "node_modules") {
          stack.push(p);
        }
        continue;
      }
      let text: string;
      try {
        if (statSync(p).size > TEXT_MAX) {
          continue;
        }
        text = readFileSync(p, "utf8").replace(/\\/g, "/");
      } catch {
        continue;
      }
      for (const m of text.matchAll(pattern)) {
        const cited = (m[1] ?? "").replace(/[.,;:!?]+$/, "").replace(/\/+$/, "");
        if (cited !== "") {
          out.add(process.platform === "win32" ? cited.toLowerCase() : cited);
        }
      }
    }
  }
  return [...out];
}

/**
 * Whether `rel` (a path under `artifacts/<repo>/`, forward slashes) is cited: it starts with a cited path. So a cited folder keeps all it holds,
 * and a citation cut short, at a space (`0005/my shot.png`) or a wildcard (`0005/run-*.log`), keeps every file it may mean.
 */
export function isCited(rel: string, cited: readonly string[]): boolean {
  const r = process.platform === "win32" ? rel.toLowerCase() : rel;
  return cited.some((c) => r.startsWith(c));
}

/** The files under `path` (itself, for a file), with forward-slash paths relative to `base`. */
function filesUnder(base: string, path: string): string[] {
  const rel = (p: string) => relative(base, p).split(sep).join("/");
  let st;
  try {
    // A link counts as one file: what it points at is not this entry's.
    st = lstatSync(path);
  } catch {
    return [];
  }
  if (!st.isDirectory()) {
    return [rel(path)];
  }
  const out: string[] = [];
  const stack = [path];
  while (stack.length > 0) {
    for (const e of list(stack.pop() as string)) {
      const p = join(e.parentPath, e.name);
      if (e.isDirectory()) {
        stack.push(p);
      } else {
        out.push(rel(p));
      }
    }
  }
  return out;
}

/** When the braid finished at the latest (ms); null when that can't be told (then its artifacts stay). */
export type FinishedSince = (root: string, braid: Braid) => number | null;

/**
 * The newest of: the last change of the braid's folder on `origin/<main>`, a merge counting as its own date, and the last event of the braid or a
 * strand on the record (a Drop or an acceptance commits nothing to the folder). Null when the folder here differs from `origin/<main>`: a checkout
 * that is behind may lack the report that cites the files.
 */
export const finishedSince = (main: string): FinishedSince => (root, braid) => {
  const ref = `refs/remotes/origin/${main}`;
  if (gitSync(root, ["diff", "--quiet", ref, "--", braid.folder]).status !== 0) {
    return null;
  }
  const r = gitSync(root, ["log", "-1", "--first-parent", "--format=%ct", ref, "--", braid.folder]);
  const changed = r.status === 0 && r.stdout.trim() !== "" ? Number(r.stdout.trim()) * 1000 : Number.NaN;
  const events = [...loadLifecycle(root)].filter(([id]) => id.slice(0, 4) === braid.number).flatMap(([, l]) => l.events.map((e) => Date.parse(e.at)));
  const newest = Math.max(changed, ...events);
  return Number.isNaN(newest) ? null : newest;
};

/** Whether `text` names the file `name` as a whole word: `run.log`, not the end of `gate-run.log`. */
function named(text: string, name: string): boolean {
  for (let i = text.indexOf(name); i !== -1; i = text.indexOf(name, i + 1)) {
    if (!/[\w.-]/.test(text[i - 1] ?? " ") && !/^(?:[\w-]|\.\w)/.test(text.slice(i + name.length, i + name.length + 2))) {
      return true;
    }
  }
  return false;
}

/** The texts of the braid's own folder, as one: a file they name without its path is cited too (`see gate-3.log`). */
function ownTexts(root: string, folder: string): string {
  return filesUnder(root, join(root, ...folder.split("/"))).map((f) => {
    try {
      return statSync(join(root, f)).size > TEXT_MAX ? "" : readFileSync(join(root, f), "utf8");
    } catch {
      return "";
    }
  }).join("\n");
}

export interface PruneResult {
  readonly lines: string[];
  readonly removed: number;
  readonly kept: number;
  /** The bytes freed (or that would be): the files that go, measured one by one. */
  readonly bytes: number;
}

export interface PruneOptions {
  readonly home: string;
  readonly repo: string;
  readonly braids: readonly Braid[];
  readonly yes: boolean;
  readonly now: number;
  /** `artifactsKeep`, asked only when the project has artifacts. */
  readonly keep: () => number | { readonly why: string };
  readonly since: FinishedSince;
}

/**
 * Prunes `~/.braid/artifacts/<repo>/`: each entry of a finished braid past its days goes, but for the files a text under `braids/` cites, which
 * stay with their folders. An entry of a braid this project doesn't have, of a braid still going, of one finished lately, or whose age git can't
 * tell, stays without a line. A dry run unless `yes`.
 */
export function pruneArtifacts(root: string, o: PruneOptions): PruneResult {
  const base = join(artifactsDir(o.home), o.repo);
  const lines: string[] = [];
  let removed = 0;
  let kept = 0;
  let bytes = 0;
  if (!existsSync(base)) {
    return { lines, removed, kept, bytes };
  }
  const days = o.keep();
  if (typeof days !== "number") {
    return { lines: [`keep artifacts ${base}: ${days.why}`], removed, kept, bytes };
  }
  if (days === Infinity) {
    return { lines, removed, kept, bytes };
  }
  const byNumber = new Map(o.braids.map((b) => [b.number, b]));
  let cited: string[] | undefined;
  const ages = new Map<string, number | null>();
  const texts = new Map<string, string>();
  for (const unit of projectUnits(o.home, o.repo)) {
    const name = unit.split(/[\\/]/).at(-1) ?? unit;
    const n = numberOf(name);
    const braid = n === null ? undefined : byNumber.get(n);
    if (braid === undefined || !finished(braid.brief.status)) {
      continue;
    }
    if (!ages.has(braid.number)) {
      ages.set(braid.number, o.since(root, braid));
    }
    const last = ages.get(braid.number) ?? null;
    if (last === null || o.now - last < days * 86_400_000) {
      continue;
    }
    cited ??= citedPaths(root, o.repo);
    const files = filesUnder(base, unit);
    if (files.some((f) => f.endsWith("/.git") && lstatSync(join(base, f)).isFile())) {
      lines.push(`keep artifacts ${unit} (${braid.number} ${braid.brief.status}): it holds a git worktree or submodule`);
      kept += 1;
      continue;
    }
    if (!texts.has(braid.number)) {
      texts.set(braid.number, ownTexts(root, braid.folder));
    }
    const own = texts.get(braid.number) ?? "";
    const keep = files.filter((f) => isCited(f, cited as string[]) || named(own, f.slice(f.lastIndexOf("/") + 1)));
    const dropped = new Set(keep);
    const size = files.reduce((n, f) => n + (dropped.has(f) ? 0 : walkSize(join(base, f))), 0);
    const what = `artifacts ${unit} (${braid.number} ${braid.brief.status}, finished ${Math.floor((o.now - last) / 86_400_000)} days ago, ${humanBytes(size)} to free)`;
    if (keep.length === files.length && files.length > 0) {
      lines.push(`keep ${what}: every file in it is cited under braids/`);
      kept += 1;
      continue;
    }
    if (!o.yes) {
      lines.push(`would remove ${what}${keep.length === 0 ? "" : `; keeps ${keep.length} cited file${keep.length === 1 ? "" : "s"}`}`);
      removed += 1;
      bytes += size;
      continue;
    }
    const why = keep.length === 0 ? removeAll(unit) : removeExcept(base, unit, files, keep);
    if (why === null) {
      lines.push(`removed ${what}${keep.length === 0 ? "" : `; kept ${keep.length} cited file${keep.length === 1 ? "" : "s"}`}`);
      removed += 1;
      bytes += size;
    } else {
      lines.push(`keep ${what}: ${why}`);
      kept += 1;
    }
  }
  return { lines, removed, kept, bytes };
}

function removeAll(path: string): string | null {
  try {
    rmSync(path, { recursive: true, force: true, maxRetries: 2, retryDelay: 500 });
  } catch (error) {
    return `can't remove it (${error instanceof Error ? error.message.split(/\r?\n/)[0] : String(error)})`;
  }
  return existsSync(path) ? "can't remove it (still there)" : null;
}

/** Removes the files of `unit` that aren't kept, then its folders left empty; null when that went, else why not. */
function removeExcept(base: string, unit: string, files: readonly string[], keep: readonly string[]): string | null {
  const kept = new Set(keep);
  let failed = 0;
  for (const f of files) {
    if (kept.has(f)) {
      continue;
    }
    try {
      rmSync(join(base, ...f.split("/")), { force: true, maxRetries: 2, retryDelay: 500 });
    } catch {
      failed += 1;
    }
  }
  pruneEmpty(unit);
  return failed === 0 ? null : `${failed} file${failed === 1 ? "" : "s"} couldn't be removed`;
}

/** Removes the empty folders under `dir`, deepest first (`dir` itself stays: it holds the kept files). */
function pruneEmpty(dir: string): boolean {
  let empty = true;
  for (const e of list(dir)) {
    const p = join(e.parentPath, e.name);
    if (e.isDirectory() && pruneEmpty(p)) {
      try {
        rmSync(p, { recursive: true });
      } catch {
        empty = false;
      }
    } else {
      empty = false;
    }
  }
  return empty;
}

/** As `human` in cleanup-request, kept here so this module needs no record code. */
export function humanBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${i === 0 || v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

/** `12 GB`, or `at least 12 GB (3 not measured yet)`. */
export const partialText = (p: Measured): string => (p.unmeasured === 0 ? humanBytes(p.bytes) : `at least ${humanBytes(p.bytes)} (${p.unmeasured} not measured yet)`);
