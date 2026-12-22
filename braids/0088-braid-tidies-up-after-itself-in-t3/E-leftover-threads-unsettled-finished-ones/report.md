# 0088/E: The board archives subagents whose parent is deleted

## What changed

- Signed in, the acting board now archives the settled subagents of deleted threads at each full read: at most 20 per project per read, each once (`.braid/t3-tidy.json`, keys `archive:<id>`), with `<project>: tidied: archived <n>` on standard error. Never a top-level thread, a subagent whose parent has a row that isn't deleted (or no row), a pinned one, or one with a run under way. Signed out, nothing.
- `src/t3/store.ts` (new): T3's database read-only, `SELECT`s only; a missing, locked or changed store gives a reason, never a guess. 0088/D can reuse `readT3Store` and `t3StorePath`.
- `src/board/orphans.ts` (new): the select. `src/board/tidy.ts`: the archive step.
- `src/board/orphans-read.ts` and `orphans-worker.ts` (new): the board reads in a worker thread and doesn't wait for it; the archiving follows when the read answers. A worker that fails, stops or takes longer than 10 s gives "nothing to do, because ...". One worker at a time over every project, and a project whose read or archive calls are under way starts no second one. The next read waits for a given-up worker to be gone.

## Why

T3's lists hide a deleted thread's subagents and nothing archives them, so they build up and keep their checkpoint refs from being pruned (0088/D).

## Choices

- A parent with no row at all doesn't count as deleted: nothing says it was.
- Pinned threads are left, as 0184 leaves them.
- Archive memory entries don't expire after 90 days, so a thread you unarchive stays unarchived.
- A thread T3 refuses is asked again only after the others, so refusals can't fill every batch. If T3 stops answering, the batch ends at the first failure.
- The store path is `BRAID_T3_DB` (as `braid usage` reads it), else `<T3CODE_HOME or ~/.t3>/userdata/statev2.sqlite`.
- The read is in a worker because it takes 0.1 to 0.4 s per project and 0097 has to keep the board's event loop free. `store.ts` and `orphans.ts` stay callable directly (0088/D's command).
- The archive step doesn't call `untouchable()` (0187/E's split): settled threads aren't in the list it judges, so the busy check is the select's live-run filter.

## Anything open

- A board signed in to a remote T3 reads this machine's database; its project ids don't match, so it finds nothing.
- The finding for an upstream issue is not needed: T3 archives these threads.

## Docs

- `docs/board.md` ("Tidy threads"): updated.
- `docs/decisions.md`: D0088.1 added.
- `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, `src/cli.ts` help, `docs/development.md`, `docs/braids-format.md`, `docs/npm-distribution.md`: unchanged. `docs/roadmap.md`: not touched (0088/H is editing it).

For later items:
- 0088/F (docs): nothing further for E.

Needs the user: none

## Impact

- components: the acting board archives T3 threads (new T3 write: `t3_thread_organize` `archive`), and reads T3's database (new read). The read runs in a worker thread (`orphans-read.ts`, `orphans-worker.ts`). New module `src/t3/store.ts` for 0088/D.
- data: `.braid/t3-tidy.json` gains `archive:<thread>` entries without `state`. Readers and writers are `readTidy`, `writeTidy`, `notDone` and `pruned` in `src/board/tidy.ts` (`rg "t3-tidy|readTidy|tidyFile" src test`: only tidy.ts and its tests). Existing entries load unchanged. In T3, threads are archived, which `unarchive` reverses; nothing is deleted.
- client communication: standard error gains the `archived <n>` line and the `nothing to do ...` warning; no skill changed.

## Verified

- Archives exactly the orphaned settled subagents, once each, in batches; nothing signed out: `test/board-orphans.test.ts`; with `test/board-tidy.test.ts` and `test/startup-modules.test.ts`, 61 tests, 61 passed.
- Each "never" case fails without its guard: each condition of the select, and the signed-out return, removed in turn in the built `dist/` (run at 95caadbe; the select hasn't changed since) made `test/board-orphans.test.ts` exit 1 with that case's test failing (project, archived, deleted, parent deleted, parent row missing, subagent, settled, pinned, live run, signed out).
- Scratch check (threads I made: `t3_thread_launch` "scratch 0088/E archive check parent", which delegated one subagent): the child was `settledOverride: settled`; `t3_thread_organize {action: "archive"}` on the parent answered `{"sequence":3360242}` and left the child unarchived (no cascade); the same call on the child answered `{"sequence":3360402}`, and the store then showed its `archived_at` 2026-12-22T19:44:49.637Z. Both scratch threads are archived.
- T3 has archived subagents whose parent is deleted: a read-only count in the real store gave 505 archived and 74 unarchived subagents with a deleted parent.
- Real store, read-only, nothing applied (2026-12-22, `orphanSubagents(t3StorePath(), <project>)` per project): the tidier would archive **35** in agento, 39 in two other projects, 0 in the rest (74 in all). The select:

```sql
SELECT t.thread_id AS thread FROM orchestration_v2_projection_threads t
JOIN orchestration_v2_projection_threads p ON p.thread_id = json_extract(t.payload_json, '$.lineage.parentThreadId')
WHERE t.project_id = ? AND t.archived_at IS NULL AND t.deleted_at IS NULL AND p.deleted_at IS NOT NULL
  AND json_extract(t.payload_json, '$.lineage.relationshipToParent') = 'subagent'
  AND json_extract(t.payload_json, '$.settledOverride') = 'settled'
  AND json_extract(t.payload_json, '$.pinnedAt') IS NULL
  AND NOT EXISTS (SELECT 1 FROM orchestration_v2_projection_runs r WHERE r.thread_id = t.thread_id AND r.status IN ('queued','preparing','starting','running','waiting'))
ORDER BY t.created_at, t.thread_id
```

- The board's thread never loads `node:sqlite` while it reads and archives (with a control that shows the check sees it); a failing worker and a hanging one archive nothing, and the hanging one isn't waited for or started twice: `test/board-orphans.test.ts`.
- Event-loop delay while the worker reads all 11 projects of the real store (74 candidates, 2.6 s in all, read only): p99 36 ms, max 44 ms (`monitorEventLoopDelay`, resolution 10 ms, around `readOrphans` per project).
- Gate at 95caadbe, before the worker change: `npm run verify` exit 0; the picker ran 37 of 178 test files: 512 tests, 512 passed, 0 failed, 1244 s; typecheck and build passed.

## Assumed or not checked

- Not checked: the gate on the worker change; it runs with the review's fixes.
- inferred: `t3_thread_organize` archives a subagent whose parent is deleted. Checked with an archived parent only (no interface deletes); the 505 archived ones in the store and the brief's 569 archived by hand on 2026-11-28 point the same way.
- assumed: archiving a subagent doesn't archive its own children; only the parent-to-child direction was measured.
- Not checked: the running board archiving on the real store; it does once it runs the merged code.
