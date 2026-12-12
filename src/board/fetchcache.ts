// `braid requests` asks origin for its record branch (`ls-remote`, then `fetch`: two network round trips, measured 1.4 to 2.1 s
// together on this repository, 0152/J). A plain read may use an answer up to 30 s old, as it does for GitHub's (src/board/ghcache.ts):
// the time of the last good fetch of a branch is kept in `.braid/fetch-cache.json`, and `--fresh` fetches now. Everything that
// writes the record, or acts on what it says, still fetches.
import { commitByFiles } from "../braids/repo.js";
import { fetchBranch, REMOTE, type BranchSpec, type FetchResult } from "../braids/gitbranch.js";
import { cacheFileOf, isJson, loadEntries, KEEP_ENTRIES_MS, readCacheTime, storeEntries } from "./ghcache.js";

/** `fetchBranch` for a read: skipped when this branch was fetched (or found absent) less than `maxAgeMs` ago and its remote-tracking ref is still there. */
export function fetchBranchCached(root: string, b: BranchSpec, maxAgeMs: number): FetchResult {
  const file = cacheFileOf(root, "fetch-cache.json");
  if (file === null) {
    return fetchBranch(root, b);
  }
  const entries = loadEntries(file);
  const now = readCacheTime();
  const hit = entries[b.branch];
  if (hit !== undefined && maxAgeMs > 0 && now - hit.at >= 0 && now - hit.at < maxAgeMs && isJson(hit.stdout)) {
    const state = (JSON.parse(hit.stdout) as { state?: unknown }).state;
    // "present" needs the tracking ref the fetch made; anything else (a deleted ref, an unusual layout) fetches.
    if (state === "absent" || (state === "present" && commitByFiles(root, `refs/remotes/${REMOTE}/${b.branch}`) !== null)) {
      return { state };
    }
  }
  const r = fetchBranch(root, b);
  if (r.state !== "offline") {
    const kept: typeof entries = {};
    for (const [k, e] of Object.entries(entries)) {
      if (now - e.at < KEEP_ENTRIES_MS && now - e.at >= 0 && k !== b.branch) {
        kept[k] = e;
      }
    }
    kept[b.branch] = { at: now, stdout: JSON.stringify({ state: r.state }) };
    storeEntries(file, kept, false);
  }
  return r;
}
