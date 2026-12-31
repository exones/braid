// Run artifacts and NuGet caches (0088/H). Agents keep screenshots, logs and scratch under `~/.braid/artifacts/<repo>/<braid number>…`, and .NET
// gates keep package caches under `~/.braid/nuget`; nothing removed them (46 GB and 7.5 GB on 2026-12-22). Their sizes are read here for
// `braid doctor` and the board, and the whole-project `braid clean` prunes the entries of braids finished for `ARTIFACT_KEEP_DAYS`
// (`pruneArtifacts`), but for cited files (`citations.ts`), and only in a folder that is this project's alone (`artifact-owner.ts`). NuGet caches
// are only measured. Keep over remove, as everywhere in clean.
import { existsSync, lstatSync, readdirSync, readFileSync, rmdirSync, rmSync, type Dirent, type Stats } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { OWNER_FILE, type Owner } from "./artifact-owner.js";
import { finished } from "./brief.js";
import { isCited, type Citations } from "./citations.js";
import { reasonLine, REMOTE } from "./gitbranch.js";
import { gitSync, withGitLimit } from "./gitio.js";
import { loadLifecycleWhole } from "./lifecycle.js";
import { DamagedRecord, type Pruned } from "./pruned-record.js";
import { REQUESTS_BRANCH } from "./requests.js";
import { CHECKOUT_AGE_MS, STORE_AGE_MS, total, type SizeAsk, type Sized } from "./sizes.js";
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
    return { why: "BRAID.md can't be read" };
  }
  const there = gitSync(root, ["show", `refs/remotes/origin/${main}:BRAID.md`], { env: { LC_ALL: "C" } });
  if (there.status !== 0 && !/does not exist in|exists on disk, but not in/.test(there.stderr)) {
    return { why: `BRAID.md on origin/${main} can't be read` };
  }
  texts.push(there.status === 0 ? there.stdout : "");
  let days = 0;
  for (const keep of texts.map(keepOf)) {
    if (typeof keep !== "number") {
      return { why: `BRAID.md artifacts-keep: "${keep.unreadable}" is not a number of days (30 days) or never` };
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

const entries = (dir: string): string[] => list(dir).filter((e) => e.name !== OWNER_FILE).map((e) => join(e.parentPath, e.name));

/** The entries of `~/.braid/artifacts/<repo>/`: an item's folder, or a file; not braid's own owner record. */
export const projectUnits = (home: string, repo: string): string[] => entries(join(artifactsDir(home), repo));

/** Every entry measured for the machine's total: the children of each top-level folder, and each top-level file. */
export function machineUnits(home: string): string[] {
  const out: string[] = [];
  for (const e of list(artifactsDir(home))) {
    const p = join(e.parentPath, e.name);
    if (e.isDirectory()) {
      out.push(...entries(p));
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

/** The braid number an entry's name starts with (`0083`, `0083-notes.txt`, `0010-A`); null for any other name. */
export const numberOf = (name: string): string | null => /^(\d{4})(?!\d)/.exec(name)?.[1] ?? null;

export interface Found {
  /** Relative to the project's artifacts folder, forward slashes. */
  readonly rel: string;
  readonly bytes: number;
  /** When it was last written or created, whichever is later (a copy may keep an old modified time). */
  readonly at: number;
}

const stamp = (st: Stats): number => Math.max(st.mtimeMs, st.birthtimeMs);

/**
 * The files under `path` (itself, for a file; a link counts as one, what it points at is not this entry's). Throws when one can't be read. `stop`, asked
 * of each file and of each folder (whose time is null), ends the walk when it says so: the list is then cut short.
 */
export function filesUnder(base: string, path: string, stop: (rel: string, at: number | null) => boolean = () => false): Found[] {
  const out: Found[] = [];
  const relOf = (p: string): string => relative(base, p).split(sep).join("/");
  const add = (p: string): Found => {
    const st = lstatSync(p);
    const f = { rel: relOf(p), bytes: st.isSymbolicLink() ? 0 : st.size, at: stamp(st) };
    out.push(f);
    return f;
  };
  if (!lstatSync(path).isDirectory()) {
    add(path);
    return out;
  }
  const stack = [path];
  while (stack.length > 0) {
    for (const e of readdirSync(stack.pop() as string, { withFileTypes: true })) {
      const p = join(e.parentPath, e.name);
      let ends: boolean;
      if (e.isDirectory()) {
        stack.push(p);
        ends = stop(relOf(p), null);
      } else {
        const f = add(p);
        ends = stop(f.rel, f.at);
      }
      if (ends) {
        return out;
      }
    }
  }
  return out;
}

/** Whether the files hold a Git repository: a `.git` file (a worktree, a submodule) or folder (a clone), or a bare one. */
export function holdsGit(files: readonly Found[]): boolean {
  const heads = files.flatMap((f) => (/(^|\/)HEAD$/.test(f.rel) ? [f.rel.slice(0, -4)] : []));
  return files.some((f) => /(^|\/)\.git(\/|$)/.test(f.rel) || heads.some((h) => f.rel.startsWith(`${h}objects/`)));
}

/** When the braid finished at the latest (ms), or why that can't be told (then its artifacts stay). */
export type FinishedSince = (root: string, braid: Braid) => number | { readonly why: string };

/**
 * The newest of: the last change of the braid's folder on `origin/<main>`, a merge counting as its own date, and the last event of the braid or a
 * strand on the record (a Drop or an acceptance commits nothing to the folder). Not told when the folder here differs from `origin/<main>` (this
 * checkout may be behind) or the record can't be read whole (its missing event may be the newest).
 */
export const finishedSince = (main: string): FinishedSince => {
  // Read once, at the first question (after the run's fetch).
  let life: ReturnType<typeof loadLifecycleWhole> | undefined;
  return (root, braid) => finishedAt(root, main, braid, (life === undefined ? (life = loadLifecycleWhole(root)) : life));
};

function finishedAt(root: string, main: string, braid: Braid, life: ReturnType<typeof loadLifecycleWhole>): ReturnType<FinishedSince> {
  const ref = `refs/remotes/origin/${main}`;
  if (life === null) {
    return { why: `${REQUESTS_BRANCH} can't be read, so when it finished isn't known` };
  }
  if (gitSync(root, ["diff", "--quiet", ref, "--", braid.folder]).status !== 0) {
    return { why: `its folder here differs from origin/${main}` };
  }
  const r = gitSync(root, ["log", "-1", "--first-parent", "--format=%ct", ref, "--", braid.folder]);
  const changed = r.status === 0 && r.stdout.trim() !== "" ? Number(r.stdout.trim()) * 1000 : Number.NaN;
  const events = [...life].filter(([id]) => id.slice(0, 4) === braid.number).flatMap(([, l]) => l.events.map((e) => Date.parse(e.at)));
  const newest = Math.max(changed, ...events);
  return Number.isNaN(newest) ? { why: "when it finished isn't known" } : newest;
}

/** Brings every branch of origin up to date, so a citation pushed from another machine counts; null when that went, else why not. */
export function fetchBranches(root: string): string | null {
  const r = gitSync(root, ["fetch", "--quiet", "--no-tags", REMOTE, `+refs/heads/*:refs/remotes/${REMOTE}/*`], { env: { LC_ALL: "C" }, timeout: 120_000 });
  return r.status === 0 ? null : reasonLine(r.stderr || String(r.error ?? "") || r.stdout);
}

export interface PruneResult {
  readonly lines: string[];
  readonly removed: number;
  readonly kept: number;
  /** The bytes freed (or that would be): the files that go, measured one by one. */
  readonly bytes: number;
  /** A dry run whose list only shows what would go if this didn't hold it back (`artifacts-keep: never`, no owner record). */
  readonly held?: string;
}

/** How long one git call of the prune may take (`fetchBranches` has its own limit). */
export const PRUNE_GIT_MS = 60_000;

export interface PruneOptions {
  readonly home: string;
  readonly repo: string;
  readonly braids: readonly Braid[];
  readonly yes: boolean;
  readonly now: number;
  /** `artifactOwner`, asked when the project's artifacts folder exists; the rest only when an entry of a finished braid is in it. */
  readonly owner: (folder: string) => Owner;
  /** `artifactsKeep`. */
  readonly keep: () => number | { readonly why: string };
  /** `fetchBranches`, only with `yes`: a dry run judges by the branches as last fetched. */
  readonly fetch: () => string | null;
  readonly since: FinishedSince;
  /** `citations` for these braids, asked only when an entry is past its days. */
  readonly cited: (numbers: ReadonlySet<string>) => Citations | { readonly why: string };
  /** `recordPruned`; when it throws, the prune stops. */
  readonly record: (p: Pruned) => void;
  /** The time limit of each git call; `PRUNE_GIT_MS` unless given (tests). */
  readonly gitMs?: number;
}

/** One entry that goes: what the line says of it, its files, and the cited ones that stay. */
interface Going {
  readonly path: string;
  readonly name: string;
  readonly item: string;
  readonly what: string;
  readonly files: readonly Found[];
  readonly keep: ReadonlySet<string>;
  readonly bytes: number;
}

/**
 * Prunes `~/.braid/artifacts/<repo>/`: each entry of a braid finished, with all its strands, for longer than the days, and whose own files are all
 * older than that, goes, but for the cited files, which stay with their folders. These files can't be got back and the board's sweep runs this
 * unattended, so whatever can't be read or isn't certain stays, with one line that says why; and everything is read before anything is deleted, so a
 * git call that runs out of time prunes nothing. A dry run unless `yes`.
 */
export const pruneArtifacts = (root: string, o: PruneOptions): PruneResult => withGitLimit(o.gitMs ?? PRUNE_GIT_MS, (late) => prune(root, o, late));

function prune(root: string, o: PruneOptions, late: () => string | null): PruneResult {
  const base = join(artifactsDir(o.home), o.repo);
  const lines: string[] = [];
  let kept = 0;
  const nothing = (): PruneResult => ({ lines, removed: 0, kept, bytes: 0 });
  const keepAll = (why: string): PruneResult => {
    const slow = late();
    return { lines: [...lines, `keep artifacts ${base}: ${slow === null ? why : `${slow} ran out of time`}, so nothing is pruned`], removed: 0, kept, bytes: 0 };
  };
  if (!existsSync(base)) {
    return nothing();
  }
  const owner = o.owner(base);
  const byNumber = new Map(o.braids.map((b) => [b.number, b]));
  const units = projectUnits(o.home, o.repo).flatMap((path) => {
    const name = basename(path);
    const braid = byNumber.get(numberOf(name) ?? "");
    return braid === undefined || !finished(braid.brief.status) ? [] : [{ path, name, braid }];
  });
  if (units.length === 0) {
    return nothing();
  }
  if (owner.state === "shared") {
    return keepAll(owner.why);
  }
  let days = o.keep();
  if (typeof days !== "number") {
    return keepAll(days.why);
  }
  const held = days === Infinity ? "BRAID.md artifacts-keep: never" : owner.state === "unclaimed" ? owner.why : undefined;
  if (held !== undefined && o.yes) {
    return days === Infinity ? nothing() : keepAll(held);
  }
  if (o.yes) {
    const offline = o.fetch();
    if (offline !== null) {
      return keepAll(`origin's branches can't be fetched (${offline}), and one may cite the files`);
    }
    // A `never` merged a moment ago holds too.
    days = o.keep();
    if (typeof days !== "number") {
      return keepAll(days.why);
    }
    if (days === Infinity) {
      return nothing();
    }
  }
  // By braid: when it finished, or null when its entries stay (said once).
  const ages = new Map<string, number | null>();
  const ageOf = (b: Braid): number | null => {
    let age = ages.get(b.number);
    if (age === undefined) {
      const strand = b.strands.find((s) => !finished(s.brief.status));
      const since = strand === undefined ? o.since(root, b) : { why: `its strand ${b.number}/${strand.letter} is ${strand.brief.status}` };
      age = typeof since === "number" ? since : null;
      ages.set(b.number, age);
      if (typeof since !== "number") {
        lines.push(`keep artifacts of ${b.number} (${b.brief.status}): ${since.why}`);
        kept += units.filter((u) => u.braid === b).length;
      }
    }
    return age;
  };
  const old = o.now - (days === Infinity ? ARTIFACT_KEEP_DAYS : days) * 86_400_000;
  let cited: Citations | undefined;
  const going: Going[] = [];
  for (const { path, name, braid } of units) {
    const last = ageOf(braid);
    if (last === null || last > old) {
      continue;
    }
    const entry = `artifacts ${path} (${braid.number} ${braid.brief.status}`;
    let files: Found[];
    try {
      files = filesUnder(base, path);
    } catch (error) {
      lines.push(`keep ${entry}): it can't be read whole (${message(error)})`);
      kept += 1;
      continue;
    }
    if (files.some((f) => f.at > old)) {
      continue;
    }
    if (holdsGit(files)) {
      lines.push(`keep ${entry}): it holds a git repository or worktree`);
      kept += 1;
      continue;
    }
    if (cited === undefined) {
      const c = o.cited(new Set(units.map((u) => u.braid.number)));
      if ("why" in c) {
        return keepAll(`the texts that may cite the files can't all be read: ${c.why}`);
      }
      cited = c;
    }
    const known = cited;
    const keep = new Set(files.filter((f) => isCited(f.rel, braid.number, known)).map((f) => f.rel));
    const bytes = files.reduce((n, f) => n + (keep.has(f.rel) ? 0 : f.bytes), 0);
    const what = `${entry}, finished ${Math.floor((o.now - last) / 86_400_000)} days ago, ${humanBytes(bytes)} to free)`;
    if (keep.size === files.length && files.length > 0) {
      lines.push(`keep ${what}: every file in it is cited`);
      kept += 1;
      continue;
    }
    going.push({ path, name, item: braid.number, what, files, keep, bytes });
  }
  if (late() !== null) {
    return keepAll("");
  }
  const some = (g: Going, word: string): string => (g.keep.size === 0 ? "" : `; ${word} ${g.keep.size} cited file${g.keep.size === 1 ? "" : "s"}`);
  if (!o.yes) {
    lines.push(...going.map((g) => (held === undefined ? `would remove ${g.what}${some(g, "keeps")}` : `not removed, but would be: ${g.what}${some(g, "keeps")}`)));
    return { lines, removed: going.length, kept, bytes: going.reduce((n, g) => n + g.bytes, 0), ...(held === undefined ? {} : { held }) };
  }
  let removed = 0;
  let bytes = 0;
  for (const g of going) {
    const gone: Pruned = { name: g.name, item: g.item, bytes: g.bytes, at: new Date(o.now).toISOString(), kept: g.keep.size };
    try {
      // First, so a run that is stopped halfway leaves no deletion without a record.
      o.record({ ...gone, going: true });
    } catch (error) {
      const why = error instanceof DamagedRecord ? error.message : `what is deleted can't be recorded (${message(error)}), so nothing more is pruned`;
      lines.push(`keep ${g.what}: ${why}`);
      kept += going.length - going.indexOf(g);
      break;
    }
    const { why, left } = removeListed(base, g.path, g.files, g.keep);
    if (why === null) {
      lines.push(`removed ${g.what}${some(g, "kept")}`);
      removed += 1;
      bytes += g.bytes;
      try {
        o.record(gone);
      } catch {
        // The entry recorded above stands, as of a run that was stopped.
      }
      continue;
    }
    lines.push(`keep ${g.what}: ${why}`);
    kept += 1;
    try {
      o.record({ ...gone, bytes: g.bytes - left, failed: why });
    } catch {
      // The entry recorded above stands; the line says what happened.
    }
  }
  return { lines, removed, kept, bytes };
}

export const message = (error: unknown): string => (error instanceof Error ? (error.message.split(/\r?\n/)[0] ?? "") : String(error));

/**
 * Removes the listed files of `unit` that aren't kept, then its folders left empty; `why` is null when that went, else why not, and `left` the bytes
 * of the listed files still there. Only what was listed and judged: a file written or changed since the listing (the texts take a while to read)
 * stays. One already gone (another run, or by hand) counts as removed.
 */
export function removeListed(base: string, unit: string, files: readonly Found[], keep: ReadonlySet<string>): { readonly why: string | null; readonly left: number } {
  let failed = 0;
  let changed = 0;
  let left = 0;
  for (const f of files.filter((f) => !keep.has(f.rel))) {
    const path = join(base, ...f.rel.split("/"));
    try {
      if (stamp(lstatSync(path)) !== f.at) {
        changed += 1;
        left += f.bytes;
        continue;
      }
      rmSync(path, { force: true, maxRetries: 2, retryDelay: 500 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        failed += 1;
        left += f.bytes;
      }
    }
  }
  try {
    if (lstatSync(unit).isDirectory() && pruneEmpty(unit)) {
      rmdirSync(unit);
    }
  } catch {
    // Already gone (a file), or not empty after all: looked at below.
  }
  if (failed > 0) {
    return { why: `${failed} file${failed === 1 ? "" : "s"} couldn't be removed`, left };
  }
  return { why: changed > 0 || (keep.size === 0 && existsSync(unit)) ? "a file was written in it meanwhile and stays" : null, left };
}

/** Removes the empty folders under `dir`, deepest first; whether `dir` itself is empty then. */
function pruneEmpty(dir: string): boolean {
  let empty = true;
  for (const e of list(dir)) {
    const p = join(e.parentPath, e.name);
    if (e.isDirectory() && pruneEmpty(p)) {
      try {
        // Only an empty folder goes: one that couldn't be read looks empty here.
        rmdirSync(p);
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
