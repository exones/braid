// Folder sizes (0088/H): the walk is slow (on this machine 556 s for the 340,928 files of `~/.braid/artifacts`, cold), so sizes are kept in
// `~/.braid/sizes.json` and measured within a time budget per run, the stalest first. A walk already started finishes; the budget only decides
// whether the next one starts. An entry is measured again once it is older than the age its caller gives. Nothing here runs on the board's read.
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renameRetry } from "./state.js";
import { normPath } from "./worktrees.js";

/** One measured folder or file. */
export interface Sized {
  readonly bytes: number;
  /** When it was measured, ms since the epoch. */
  readonly at: number;
}

export const sizesFile = (home: string): string => join(home, "sizes.json");

/** Checkouts change as agents work: measured again after 6 hours. */
export const CHECKOUT_AGE_MS = 6 * 60 * 60_000;
/** Artifact and NuGet entries mostly grow and go: measured again after a day. */
export const STORE_AGE_MS = 24 * 60 * 60_000;

/** The bytes of the files under `path` (a file: its own size), links not followed; 0 when it can't be read. */
export function walkSize(path: string): number {
  let top;
  try {
    top = lstatSync(path);
  } catch {
    return 0;
  }
  if (!top.isDirectory()) {
    return top.isSymbolicLink() ? 0 : top.size;
  }
  let total = 0;
  const stack = [path];
  while (stack.length > 0) {
    const d = stack.pop() as string;
    let entries;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const p = join(d, e.name);
      if (e.isDirectory()) {
        stack.push(p);
      } else if (!e.isSymbolicLink()) {
        try {
          total += lstatSync(p).size;
        } catch {
          // gone meanwhile
        }
      }
    }
  }
  return total;
}

/** The cache, by normalised path; empty when the file is missing or can't be read. */
export function readSizes(home: string): Map<string, Sized> {
  try {
    const raw = JSON.parse(readFileSync(sizesFile(home), "utf8")) as { sizes?: Record<string, unknown> };
    const out = new Map<string, Sized>();
    for (const [k, v] of Object.entries(raw.sizes ?? {})) {
      const s = v as { bytes?: unknown; at?: unknown };
      if (typeof s.bytes === "number" && typeof s.at === "number") {
        out.set(k, { bytes: s.bytes, at: s.at });
      }
    }
    return out;
  } catch {
    return new Map();
  }
}

function writeSizes(home: string, sizes: ReadonlyMap<string, Sized>): void {
  mkdirSync(home, { recursive: true });
  const file = sizesFile(home);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify({ sizes: Object.fromEntries(sizes) })}\n`);
  renameRetry(tmp, file);
}

/** What to measure: a path and how old its size may be. */
export interface SizeAsk {
  readonly path: string;
  readonly maxAgeMs: number;
}

export interface MeasureOptions {
  /** `~/.braid`, where the cache is kept. */
  readonly home: string;
  /** No new walk starts once this much time has passed. */
  readonly budgetMs: number;
  readonly now?: () => number;
  /** The walk; `walkSize` unless given (tests). */
  readonly walk?: (path: string) => number;
}

/**
 * The sizes of `asks`, from the cache where fresh enough; the rest measured, the stalest (or never measured) first, until the budget is spent.
 * A path still not measured gets its older size, or none. Paths that are gone are dropped from the cache. The cache is written when anything changed.
 */
export function measure(asks: readonly SizeAsk[], opts: MeasureOptions): Map<string, Sized> {
  const now = opts.now ?? Date.now;
  const walk = opts.walk ?? walkSize;
  const cache = readSizes(opts.home);
  const start = now();
  const out = new Map<string, Sized>();
  let changed = false;
  const due: SizeAsk[] = [];
  for (const a of asks) {
    const k = normPath(a.path);
    const had = cache.get(k);
    if (!existsSync(a.path)) {
      if (had !== undefined) {
        cache.delete(k);
        changed = true;
      }
      continue;
    }
    if (had !== undefined && start - had.at <= a.maxAgeMs) {
      out.set(a.path, had);
    } else {
      due.push(a);
      if (had !== undefined) {
        out.set(a.path, had);
      }
    }
  }
  due.sort((a, b) => (cache.get(normPath(a.path))?.at ?? 0) - (cache.get(normPath(b.path))?.at ?? 0));
  for (const a of due) {
    if (now() - start >= opts.budgetMs) {
      break;
    }
    const s = { bytes: walk(a.path), at: now() };
    cache.set(normPath(a.path), s);
    out.set(a.path, s);
    changed = true;
  }
  if (changed) {
    try {
      writeSizes(opts.home, cache);
    } catch {
      // a cache that can't be written costs the next run a walk
    }
  }
  return out;
}

/** The sum of the sizes known of `paths` and how many have none yet. */
export function total(paths: readonly string[], sizes: ReadonlyMap<string, Sized>): { readonly bytes: number; readonly unmeasured: number } {
  let bytes = 0;
  let unmeasured = 0;
  for (const p of paths) {
    const s = sizes.get(p);
    if (s === undefined) {
      unmeasured += 1;
    } else {
      bytes += s.bytes;
    }
  }
  return { bytes, unmeasured };
}
