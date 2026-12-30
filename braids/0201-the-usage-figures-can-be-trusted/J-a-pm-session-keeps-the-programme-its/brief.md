---
id: '0201/J'
title: "A PM session keeps the programme its title names"
status: Planned
labels: ["kind:task", "tier:M", "ask:data"]
dependencies: ['0201/A']
order: 45
---

## Goal

A PM session whose title names one programme of its project is filed under that programme, not under one whose braid number happens to stand in the session's text. So the repair of the real database writes no wrong tag.

Expected size: about 60 lines in 3 files, most of it tests.

## Start here

- `../log-2026-12-26-f46249cf.md`: the entry `Measured:` on the ratio of the first box, and the `Found:` below it.
- `src/trace/tie.ts`, `planTies`: the first pass gives every open row the programme of the plan that lists its braid; a PM row's thread id, sessions and title come after it.
- `src/commands/trace.ts` and `src/trace/repair.ts`: the collect calls `planTies` without `correct`, the repair with it.
- Where the collector takes a braid number from a session's text (`tieSession` in `src/trace/collect.ts`).

## Change

1. In `planTies`, for a thread of role `pm`: a title that names exactly one programme of the thread's own project wins over the braid number in its row. A programme's name inside a longer one counts as the longer one only. No name in the title, or several: as now.
2. Check that the collect uses the same order for new sessions, and let the same change cover it. If a wrong tag is written elsewhere, before `planTies` sees the row, say where; fix it only if it is as small.
- Shared: `planTies`, used by `braid trace collect`, the board's ticker and `braid trace repair`.

## Already decided

- The PM, 2026-12-26: leaving a small old error alone is fine, our own repair writing a wrong tag is not. Only the order in this one rule changes.
- A programme stored for a thread that belongs to its own project is still never taken back.
- Threads of other roles are tied as before.
- Nothing in the repository, the PR or a request names another project, its client, its programmes, a local path or a host: "programme X", "programme Y".
- **The real trace database is read-only for you.** Run your build only with `HOME` and `USERPROFILE` pointing at a scratch folder. For a trial, copy the database there with one `VACUUM INTO` over a read-only connection, and delete the copies at the end.

## Out of scope

- Fast-lane threads whose braid stands in no plan (leftover 2026-12-26-dd24).
- What the collector reads from a session's text.
- A schema change, or writing to the real database.

## Failure modes

Each needs a test: the title and the text name different programmes; the title names two programmes; one programme's name is part of another's; the title names a programme of another project only; a worker or coordinator with such a title.

## Completion

- [x] The title wins over a braid number from the text, for the collect and the repair
  Proof: a test with a title and a braid number of different programmes, through both; it fails before the change and passes after. The tests of the failure modes pass.
- [x] The repair moves exactly the two known sessions differently, and nothing else
  Proof: two equal copies of the real database, one repaired by the present build and one by the changed one, all rows of `threads`, `calls` and `events` compared: exactly the two PM sessions of the log's entry differ in their programme, with events of theirs named one by one, and both stand in the table that `braid trace repair` prints without `--write`. One changed value is caught by the comparison. If any other thread moves, stop and report it.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI runs the suites on the PR.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `planTies`: for a PM thread whose title names exactly one programme of its own project, the first pass doesn't take the braid number; a name inside a longer one is not a name of its own. Test through collect and repair, red before.
2. Repair two copies of one `VACUUM INTO` snapshot, one with the build of eebe7a15 and one with the change; compare all rows of `threads`, `calls` and `events`.
