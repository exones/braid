// The board's step after a read that records Done (0174/A): a story's, strand's or braid's final PR the read saw merged,
// whose merge counts (`countedMerge`) and whose record on braid-records lacks Done, gets its `done` event. The derivation
// stays pure (D106): like the broke clock and the wakes, the write is a step after it, never part of reading the lanes.
// Only merges of the last `DONE_RECENT_MS`, and a few per refresh: an older merged item reads Done from its PR as before.
import { countedMerge, doneBlocked, doneOn, mergedRecently, recordDoneAsync } from "../braids/lifecycle.js";
import { REQUESTS_BRANCH } from "../braids/requests.js";
import type { Waker } from "./wake.js";

/** The most `done` writes one refresh makes; the rest wait for the next refresh. */
export const DONE_WRITES_PER_REFRESH = 5;

/** The step: one write per item that needs it, under the record's lock; a failed write is warned once and tried at the next read. */
export function doneRecorder(): Waker {
  /** Items written by this board whose next read may still show the record without it: `<root> <id>`. */
  const written = new Set<string>();
  return async ({ root, good }, at, warn) => {
    if (good.github.status.state !== "ok") {
      return;
    }
    let left = DONE_WRITES_PER_REFRESH;
    const life = good.sig.lifecycle ?? new Map();
    for (const braid of good.braids) {
      if (braid.unreadable !== undefined) {
        continue;
      }
      for (const id of [braid.number, ...braid.strands.filter((s) => s.unreadable === undefined).map((s) => `${braid.number}/${s.letter}`)]) {
        const key = `${root} ${id}`;
        if (doneOn(life.get(id))) {
          written.delete(key);
          continue;
        }
        const pr = countedMerge(braid, id, life, good.github.prs);
        // A drop or a backlog that is still the last move stands: the board never undoes the user's move (D0162.1).
        if (pr === null || doneBlocked(life.get(id), pr.mergedAt) || written.has(key) || !mergedRecently(pr, at) || left <= 0) {
          continue;
        }
        left -= 1;
        try {
          const r = await recordDoneAsync(root, id, pr.number, { mergedAt: pr.mergedAt ?? null });
          written.add(key);
          if (r.warning !== null) {
            warn(r.pushed ? `${id}: Done recorded; ${r.warning}` : `${id}: Done recorded locally, not pushed (${r.warning})`, `done ${id}`);
          }
        } catch (error) {
          warn(`${id}: Done couldn't be recorded on ${REQUESTS_BRANCH} (${error instanceof Error ? error.message : String(error)}); retrying at each refresh`, `done ${id}`);
        }
      }
    }
  };
}
