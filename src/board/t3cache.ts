// A short-lived cache of what `t3 thread list` and `t3 thread show` say, in `.braid/t3-cache.json` (0152/J), for the read
// commands only (`braid status`). It is the same idea as the GitHub cache (src/board/ghcache.ts): a reader opts in with a
// maximum age, `--fresh` reads T3 now and stores the answer, and a command that acts on a thread (launch, clean, notify,
// answering) or the board never wraps its runner, so it always asks T3. Losing the file only costs one read of T3.
import { cacheFileOf, isJson, loadEntries, KEEP_ENTRIES_MS, readCacheTime, storeEntries, type CacheEntries } from "./ghcache.js";
import type { T3Runner } from "./t3.js";
import type { Live } from "../t3/live.js";

/**
 * `live` (T3's live thread list, `braid clean`'s dry run) with an answer younger than `maxAgeMs` served from the cache; a list is stored, a "why" (T3 could not
 * be read) never is. 0 reads T3 now.
 */
export function cachedLive(root: string, live: () => Promise<Live>, maxAgeMs: number): () => Promise<Live> {
  return async () => {
    const file = cacheFileOf(root, "t3-cache.json");
    if (file === null) {
      return live();
    }
    const entries = loadEntries(file);
    const now = readCacheTime();
    const hit = entries[LIVE_KEY];
    if (hit !== undefined && maxAgeMs > 0 && now - hit.at >= 0 && now - hit.at < maxAgeMs && isJson(hit.stdout)) {
      return JSON.parse(hit.stdout) as Live;
    }
    const r = await live();
    if ("threads" in r) {
      const kept: CacheEntries = {};
      for (const [k, e] of Object.entries(entries)) {
        if (now - e.at < KEEP_ENTRIES_MS && now - e.at >= 0 && k !== LIVE_KEY) {
          kept[k] = e;
        }
      }
      kept[LIVE_KEY] = { at: now, stdout: JSON.stringify(r) };
      storeEntries(file, kept, false);
    }
    return r;
  };
}

const LIVE_KEY = "live-checkouts";

/** Whether this call only reads a thread or the thread list (the only calls the cache keeps). */
const reads = (args: readonly string[]): boolean => args[0] === "thread" && (args[1] === "list" || args[1] === "show");

/**
 * `run` for a read: a `thread list` or `thread show` answer younger than `maxAgeMs` is served from the cache (never when
 * 0); a successful answer is stored. Every other call, and a failed one, goes to T3 as it is and is never stored.
 */
export function cachedT3(run: T3Runner, maxAgeMs: number): T3Runner {
  let entries: CacheEntries | null = null;
  return async (root, args, input, options) => {
    const file = input === undefined && reads(args) ? cacheFileOf(root, "t3-cache.json") : null;
    if (file === null) {
      return run(root, args, input, options);
    }
    entries ??= loadEntries(file);
    const key = JSON.stringify(args);
    const now = readCacheTime();
    const hit = entries[key];
    if (hit !== undefined && maxAgeMs > 0 && now - hit.at >= 0 && now - hit.at < maxAgeMs && isJson(hit.stdout)) {
      return { status: 0, stdout: hit.stdout, stderr: "" };
    }
    const r = await run(root, args, input, options);
    if (r.error === undefined && r.status === 0) {
      const kept: CacheEntries = {};
      for (const [k, e] of Object.entries(entries)) {
        if (now - e.at < KEEP_ENTRIES_MS && now - e.at >= 0) {
          kept[k] = e;
        }
      }
      kept[key] = { at: now, stdout: r.stdout };
      entries = kept;
      storeEntries(file, kept, false);
    }
    return r;
  };
}
