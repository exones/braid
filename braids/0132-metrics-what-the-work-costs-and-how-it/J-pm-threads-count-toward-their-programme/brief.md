---
id: '0132/J'
title: "PM threads count toward their programme"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 45
---

## Goal

The user asked why the board's Metrics page shows almost no PM usage. Measured by the PM on the live trace database (2026-12-06): of the threads with role `pm`, 45 have no programme and 4 have `autonomous-dev-machine`; their calls are 15,091 with no programme against 726 tied. The page filters by programme, so the PM's usage is almost absent. Cause: a PM thread is tied by the programme slug in its title, but the braid-pm skill titles it `🧭 <repo> pm: <short goal>` (for example "🧭 agento pm: autonomous dev machine": spaces, no slug), so the match fails; and every resumed PM session is a new thread row. Tie PM threads to their programme reliably, also for the rows already stored.

Expected size: about 100 lines in 3 files.

## Start here

- `src/trace/record.ts`: `programmeMap` (reads the `pm/*` plans from Git) and the function under it that fills `threads.programme` at collect, with today's title match for PM threads.
- A `pm/*` plan file's front matter (`git show origin/pm/autonomous-dev-machine:pm/autonomous-dev-machine.md`): its `thread:` field holds the PM thread id; the plan's change log and `pm/<slug>/handoffs/` name earlier PM thread ids.
- `src/trace/threads.ts` and the collector: how a PM session from the Claude Code transcripts becomes a `threads` row and which key (T3 thread id or session) it carries.

## Change

- `src/trace/record.ts`: tie a PM thread to its programme by its T3 thread id from the plan's front-matter `thread:`, and the earlier PM thread ids the plan's change log and hand-offs name; keep the title match as the fallback, and let it also match the skill's spaced title against the slug (spaces for hyphens).
- Re-run the tie at every collect on rows without a programme, so existing rows are fixed without a migration.
- Tests with a fixture plan: a PM thread named by `thread:`, an earlier PM thread named in the hand-offs, a title-only match with spaces, and a known bad case (a PM thread of another programme stays untied to this one).

## Already decided

- Placement: a fix strand after 0132/D and before 0132/E, decided by the coordinator on the PM's proposal (cheap to reverse).
- No schema change: the trace schema stays version 1 (migration 2 belongs to 0135); only `threads.programme` values are filled.
- Collect order stays Claude, Codex, T3, then snapshots and messages; the tie runs after the threads are in.

## Out of scope

- Renaming PM threads or changing the braid-pm skill's title rule (skills are the user's).
- Other roles' programme ties.

## Completion

- [ ] PM threads are tied to their programme from the plan's `thread:` and the earlier PM thread ids, with the title match as fallback; existing rows are fixed at collect
  Proof: the new tests pass and the known bad case stays untied; on the user's live trace database, after the branch build's `braid trace collect`, `braid stats --by role --programme autonomous-dev-machine` shows `pm` calls in the thousands (before: 726), output in Verified.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
