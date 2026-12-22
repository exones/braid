// The subagents of a deleted thread (0088/E, docs/board.md "Tidy threads"). T3 keeps them when their parent is deleted, hides them
// from its lists and never archives them, so which they are comes from its database (src/t3/store.ts).
import { readT3Store, type StoreRead } from "../t3/store.js";
import { LIVE_STATUSES } from "./t3-mcp.js";

const THREADS = "orchestration_v2_projection_threads";
const RUNS = "orchestration_v2_projection_runs";
const TABLES = {
  [THREADS]: ["thread_id", "project_id", "created_at", "archived_at", "deleted_at", "payload_json"],
  [RUNS]: ["thread_id", "status"],
};

/**
 * The thread ids of one T3 project that are all of: a subagent, settled, not archived, not deleted, not pinned, with no live run,
 * and whose parent's row says it is deleted. A parent with no row at all doesn't count: nothing says it was deleted. Oldest first.
 */
export function orphanSubagents(store: string, projectId: string): StoreRead<string[]> {
  return readT3Store(store, TABLES, (select) =>
    select(
      `SELECT t.thread_id AS thread FROM ${THREADS} t
       JOIN ${THREADS} p ON p.thread_id = json_extract(t.payload_json, '$.lineage.parentThreadId')
       WHERE t.project_id = ? AND t.archived_at IS NULL AND t.deleted_at IS NULL AND p.deleted_at IS NOT NULL
         AND json_extract(t.payload_json, '$.lineage.relationshipToParent') = 'subagent'
         AND json_extract(t.payload_json, '$.settledOverride') = 'settled'
         AND json_extract(t.payload_json, '$.pinnedAt') IS NULL
         AND NOT EXISTS (SELECT 1 FROM ${RUNS} r WHERE r.thread_id = t.thread_id AND r.status IN (${LIVE_STATUSES.map(() => "?").join(", ")}))
       ORDER BY t.created_at, t.thread_id`,
      projectId,
      ...LIVE_STATUSES,
    ).map((r) => String(r["thread"])),
  );
}
