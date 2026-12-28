// A short-lived cache of `gh pr list` answers in `.braid/github-cache.json` (0152/E), for the read commands only.
// A reader opts in with a maximum age; a command that decides anything (accept, merges, launch, clean, answering a
// wait) never passes one, so it always reads GitHub. Losing or corrupting the file only costs one fresh read.
import { tmpOf } from "../braids/tmp.js";
import { renameRetry } from "../braids/state.js";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { mainCheckoutOf } from "../braids/repo.js";
import type { GhResult, GhRunner, GhRunnerAsync } from "./github.js";

/** How old an answer a read command may use, unless `--fresh`. */
export const GH_CACHE_MS = 30_000;
const KEEP_MS = 10 * 60_000;

let fresh = false;
/** `--fresh` on a read command: read GitHub now (and store the answer). */
export function setFresh(value = true): void {
  fresh = value;
}
/** The maximum age a read command passes to the readers: 0 under `--fresh`, else 30 s. */
export function readCacheMs(): number {
  return fresh ? 0 : GH_CACHE_MS;
}

let clock: () => number = Date.now;
/** Tests pass a fixed clock; no argument restores the real one. */
export function setCacheClock(now: () => number = Date.now): void {
  clock = now;
}

interface Entry {
  readonly at: number;
  readonly stdout: string;
}
type Store = Record<string, Entry>;

/** The main checkout from the files Git keeps, with no `git` process: a worktree's `.git` file names its git dir, whose `commondir` names the shared one. */
function mainByFiles(root: string): string | null {
  try {
    const dot = join(root, ".git");
    if (statSync(dot).isDirectory()) {
      return root;
    }
    const gitdir = /^gitdir:\s*(.+)$/m.exec(readFileSync(dot, "utf8"))?.[1]?.trim();
    if (gitdir === undefined) {
      return null;
    }
    const dir = resolve(root, gitdir);
    const common = resolve(dir, readFileSync(join(dir, "commondir"), "utf8").trim());
    return basename(common) === ".git" ? dirname(common) : null;
  } catch {
    return null;
  }
}

/** A cache file of the read commands in the main checkout's `.braid`, or null outside a repository. */
export const cacheFileOf = (root: string, name = "github-cache.json"): string | null => {
  const main = mainByFiles(root) ?? mainCheckoutOf(root);
  return main === null ? null : join(main, ".braid", name);
};
const fileOf = (root: string): string | null => cacheFileOf(root);

export type CacheEntries = Store;
export const KEEP_ENTRIES_MS = KEEP_MS;
export const readCacheTime = (): number => clock();
export { load as loadEntries, store as storeEntries, isJson };

function load(file: string): Store {
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      return {};
    }
    const out: Store = {};
    for (const [k, v] of Object.entries(raw)) {
      const e = v as Partial<Entry> | null;
      if (e !== null && typeof e === "object" && typeof e.at === "number" && typeof e.stdout === "string") {
        out[k] = { at: e.at, stdout: e.stdout };
      }
    }
    return out;
  } catch {
    return {};
  }
}

/** A stored answer that isn't JSON (a damaged entry in a valid file) is read again, not served. */
function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function store(file: string, entries: Store, create = true): void {
  try {
    const dir = join(file, "..");
    if (!existsSync(dir)) {
      if (!create) {
        return; // T3's and the fetch's caches make no `.braid` of their own
      }
      mkdirSync(dir, { recursive: true });
    }
    // As `ensureStateDir` does: the folder never shows as untracked, whether or not the project ignores it.
    const ignore = join(dir, ".gitignore");
    if (!existsSync(ignore)) {
      writeFileSync(ignore, "*\n");
    }
    const tmp = tmpOf(file);
    writeFileSync(tmp, JSON.stringify(entries), "utf8");
    try {
      renameRetry(tmp, file);
    } catch (error) {
      rmSync(tmp, { force: true });
      throw error;
    }
  } catch {
    // a cache that can't be written is only a missed speed-up
  }
}

/** What the cache says of one call: the answer to serve, or how to keep the one `gh` gives. */
function lookUp(root: string, args: readonly string[], maxAgeMs: number | undefined): { readonly hit: GhResult } | { readonly keep: (r: GhResult) => void } {
  const file = maxAgeMs === undefined ? null : fileOf(root);
  if (file === null) {
    return { keep: () => {} };
  }
  const key = JSON.stringify(args);
  const now = clock();
  const hit = load(file)[key];
  const limit = maxAgeMs ?? 0;
  if (hit !== undefined && limit > 0 && now - hit.at >= 0 && now - hit.at < limit && isJson(hit.stdout)) {
    return { hit: { status: 0, stdout: hit.stdout, stderr: "" } };
  }
  return {
    keep: (r) => {
      if (r.error !== undefined || r.status !== 0) {
        return;
      }
      // Read again: a call made beside this one may have stored its answer meanwhile.
      const kept: Store = {};
      for (const [k, e] of Object.entries(load(file))) {
        if (now - e.at < KEEP_MS) {
          kept[k] = e;
        }
      }
      kept[key] = { at: now, stdout: r.stdout };
      store(file, kept, false);
    },
  };
}

/**
 * `run(root, args)` for a read: an answer younger than `maxAgeMs` is served from the cache (never when 0); a fresh
 * successful answer is stored. Without `maxAgeMs` the cache is neither read nor written. Failures are never stored.
 */
export function cachedGh(run: GhRunner, root: string, args: readonly string[], maxAgeMs: number | undefined): GhResult {
  const cache = lookUp(root, args, maxAgeMs);
  if ("hit" in cache) {
    return cache.hit;
  }
  const r = run(root, args);
  cache.keep(r);
  return r;
}

/** `cachedGh` for a runner that may answer later. */
export async function cachedGhAsync(run: GhRunnerAsync, root: string, args: readonly string[], maxAgeMs: number | undefined): Promise<GhResult> {
  const cache = lookUp(root, args, maxAgeMs);
  if ("hit" in cache) {
    return cache.hit;
  }
  const r = await run(root, args);
  cache.keep(r);
  return r;
}
