// The subagents of a deleted thread (0088/E, docs/board.md "Tidy threads"). T3 keeps them when their parent is deleted, hides them
// from its lists and never archives them, so which they are comes from its database (src/t3/store.ts). T3's archive cancels what a thread
// has under way and unarchive doesn't bring it back, so whether one still works is `braid clean`'s own rule (0088/O, src/t3/thread-folders.ts).
import { readT3Store, type StoreRead } from "../t3/store.js";
import { childGoesOn, readStoredThreads } from "../t3/thread-folders.js";

const THREADS = "orchestration_v2_projection_threads";
const TABLES = { [THREADS]: ["thread_id", "project_id", "created_at", "archived_at", "deleted_at", "payload_json"] };

/**
 * The thread ids of one T3 project that are all of: a subagent, settled, not archived, not deleted, not pinned, whose parent's row says it is
 * deleted, and with nothing going on for it or its own subagents (`childGoesOn`). A parent with no row at all doesn't count: nothing says it
 * was deleted. Oldest first. Every thread's work is read only when there is a candidate; when that read can't tell, none is given.
 */
export function orphanSubagents(store: string, projectId: string): StoreRead<string[]> {
  const found = readT3Store(store, TABLES, (select) =>
    select(
      `SELECT t.thread_id AS thread FROM ${THREADS} t
       JOIN ${THREADS} p ON p.thread_id = json_extract(t.payload_json, '$.lineage.parentThreadId')
       WHERE t.project_id = ? AND t.archived_at IS NULL AND t.deleted_at IS NULL AND p.deleted_at IS NOT NULL
         AND json_extract(t.payload_json, '$.lineage.relationshipToParent') = 'subagent'
         AND json_extract(t.payload_json, '$.settledOverride') = 'settled'
         AND json_extract(t.payload_json, '$.pinnedAt') IS NULL
       ORDER BY t.created_at, t.thread_id`,
      projectId,
    ).map((r) => String(r["thread"])),
  );
  if ("unavailable" in found || found.value.length === 0) {
    return found;
  }
  const stored = readStoredThreads(found.value, store);
  return "why" in stored ? { unavailable: stored.why } : { value: found.value.filter((id) => childGoesOn(stored, id) === null) };
}
