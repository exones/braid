---
id: '0088/E'
title: "The board archives subagents whose parent is deleted"
status: To Do
labels: ["kind:story", "tier:M", "ask:data"]
dependencies: []
order: 50
---

## Goal

Settled subagent threads whose parent thread is deleted stay in T3's store for ever: T3's panel hides them, nothing archives them, and their checkpoint refs can't be pruned while they count as unarchived (806 settled subagents were still active on 2026-11-28, 570 with a deleted parent; the PM archived 569 of them by hand that day, so new ones build up from near zero). The acting board archives them, as 0184 (The board tidies T3 threads by itself) settles a finished braid's threads, so they never build up again. Archived threads leave T3's active lists, and 0088/D can prune their refs.

Expected size: about 200 lines in 4 files.

## Start here

- `src/board/tidy.ts` (0184's tidier: `tidyPlan`, `tidier`, the memory `.braid/t3-tidy.json`) and `docs/board.md`, "Signed in, the acting board tidies".
- `src/t3mcp/client.ts`, `src/board/t3-mcp.ts`: the signed-in client; `t3_thread_organize {action: "archive", threadId}`.
- 0088/D's read-only store reader, if 0088/D has merged; otherwise the recipe in `braids/0083-how-braid-can-read-t3-lightly/report.md` (`unmatched.mjs`).

## Change

- At each full read, signed in, the acting board finds settled, unarchived subagent threads of this project whose parent thread is deleted, and archives them with `t3_thread_organize`, in small batches per read (state the size). T3's lists hide these threads, so which ones they are comes from T3's store, opened read-only (only `SELECT`s), as 0083 and 0088/D read it.
- Same rules as 0184's tidier: once per thread (its memory), a refused call said once and tried at the next full read, standard error says `<project>: tidied: archived <n>`, signed out nothing is done and the board says so once.
- Shared: `src/board/tidy.ts` (the board's tidier, every full read).
- Tests on a synthetic store and a fake client.

## Already decided

- 0088's PM, 2026-12-22, as the user's proxy: E is narrowed to settled subagents whose parent is deleted; 0184 already settles finished braid threads.
- Archive, never delete (no T3 interface deletes); archiving is reversible (`unarchive`).
- Only subagents whose parent is deleted; never a top-level thread, never a subagent with a live or existing parent.
- If the live check shows `t3_thread_organize` can't archive a subagent whose parent is deleted, the strand records it as a finding for the user's upstream issue in report.md, and the board lists them on standard error instead.
- No older braid versions run anywhere (the PM, 2026-12-22); existing data still loads.

## Out of scope

- Settling or snoozing (0184), deleting threads, other T3 data.
- Archiving on the real T3 store during this strand: it happens once the board runs the merged code.

## Plan

1. `src/t3/store.ts`: T3's database read-only, `SELECT`s only, a reason instead of a guess (0088/D reuses it).
2. `src/board/orphans.ts`: the select of this project's settled subagents whose parent row is deleted.
3. `src/board/tidy.ts`: at each full read archive 20 of them over the signed-in client, once each.
4. Tests on a synthetic store and a fake client; archive check on scratch threads; read-only count on the real store; `docs/board.md`; gate.

## Completion

- [x] On a synthetic store and a fake client, the board's tidier archives exactly the settled, unarchived subagents whose parent is deleted, once each, in batches; never a top-level thread, a subagent with an existing parent, or anything signed out
  Proof: the new tests pass; each "never" case has a test that fails when its guard is removed.
- [x] On scratch threads: `t3_thread_organize` archives a settled subagent whose parent is archived (the closest safe stand-in for deleted); recorded in report.md, or the finding for upstream
  Proof: the calls and T3's answers under report.md's Verified, on scratch threads only.
- [x] Read-only check against the real store: how many threads the tidier would archive now, in report.md (nothing applied)
  Proof: the count and the select that gave it under report.md's Verified.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (`docs/board.md`), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
