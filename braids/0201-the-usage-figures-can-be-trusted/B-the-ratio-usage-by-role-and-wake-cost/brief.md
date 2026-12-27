---
id: '0201/B'
title: "The ratio, usage by role and wake cost say what they mean"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0201/A']
order: 20
---

## Goal

The coordination ratio follows the user's definition everywhere and stands beside usage by role, and "reacting to messages" counts each call once. The page says when work of another computer is missing.

Expected size: about 350 lines in 9 files, half of it tests.

## Start here

- `../brief.md`: faults 3, 7 and 8.
- `src/trace/metrics.ts` (`coordinationRatio`), `src/trace/compare.ts` (`seriesFor` has the ratio a second time).
- `src/trace/metrics-events.ts`: `wakes`, `communication`, `reactingShare`. `src/trace/messages.ts`: `costOf` measures from the message's time to its run's end.
- `src/board/metrics-page.ts` (`tilesOf`), `web/src/Metrics.tsx`.
- `src/usage/t3db.ts`, `src/trace/collect-t3.ts`: how T3's database is read, and what happens when its layout surprises. Remote children: `orchestration_v2_projection_subagents`, `driver` "remote", `remoteChild` in the payload.

## Change

1. **One function for the ratio**, used by `braid stats`, the tile and the comparison: PM + coordinators over workers, reviewers, researchers, checkers and sprinters. The metric's columns show coordination, work and unknown; unknown is on neither side and its size is named when it isn't zero. Tile text: "PM + coordinators per unit of all other work". A thread's own native helpers count with the thread's role, as now; the help says so.
2. **Usage by role** on the Overview: one small table for the range, with units and percent per role and, with "compare", the range before. The same numbers as `braid stats --by role`. It stands near the ratio and per-strand tiles, so the three are read together.
3. **Reacting to messages:** each call counts once, under the newest message to that thread that was sent before it and whose run covers it. So the shares are at most 100%, and the wake cost in `communication` adds up to at most what the receivers used. It works for messages already stored. A thread that has two rows counts as one thread with one programme.
4. **Work of another computer:** at a collect, each child T3 marks as remote becomes one event with its parent's project and programme and, from its title, the braid and strand. The page and `braid stats` then say "Not included: N runs of agents on another computer" for the range and its filter; nothing is said when there are none. No name, address or id of that computer is stored.

- Shared: `wakes`, used by the reacting share and communication; `METRICS`, used by the CLI and the page.

## Already decided

- The ratio's definition is the user's (braid brief).
- Remote children are kept as events (`kind`), so no schema change is needed.
- Saved baselines hold a period, not figures: both sides are computed anew, so nothing has to be converted. Reports and pictures with the old ratio stay; the docs name the date the definition changed.
- Nothing in the repository, the PR or a request names another project, its client, its programmes, a local path or a host: "another project", "programme X".
- **The real trace database is read-only for you.** Any command of your build that opens it for writing migrates it, and the installed braid then refuses it as newer; almost every braid command does, because it records an event. Run your build only with `HOME` and `USERPROFILE` pointing at a scratch folder. For a trial, copy the database there with one `VACUUM INTO` over a read-only connection, and delete the copy at the end.

## Out of scope

- Reading the other computer's trace, and guessing the size of its work.
- The per-strand figure (0201/C) and the weekly share (0201/D).

## Plan

1. One `coordinationOf` in `src/trace/metrics.ts`, read by the metric, the tile and `compare.ts`.
2. The page's view carries usage by role (`computeStats`), shown under the tiles.
3. `src/trace/claims.ts` reads the stored messages and calls and gives each call to one message; `communication` and `reacting` read it, rows of one thread joined by their sessions.
4. `src/trace/collect-remote.ts` turns T3's remote children into `remote-child` events after the tie; the page and `braid stats` count them.
5. Tests in `test/trace-figures.test.ts`, the trial on a copy, pictures on made-up data, docs.

## Completion

- [x] The ratio is PM + coordinators over all other known roles in `braid stats`, the tile and the comparison
  Proof: one test with every role, unknown included, that reads all three; it fails on today's code.
- [x] The Overview shows usage by role for the range, equal to `braid stats --by role`
  Proof: a test, and pictures of the page before and after at phone and desktop width, light and dark, on made-up data.
- [x] The share of usage spent reacting is at most 100% for each role, and the wake cost of a thread's messages is at most its usage
  Proof: tests for several messages in one run, a message sent while an earlier run still works, and a thread with two rows. On a copy of the real database for the study's seven days about 5,039 of the PMs' 11,193 calls are covered; the old way gives 16,397.
- [x] A range with children on another computer says how many runs are missing, and a range without says nothing
  Proof: tests with a T3 database that has such children, has none, and has a changed layout (skipped with a reason, the collect goes on). On the copy, the seven days give about 342 runs with no filter.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI runs the suites on the PR.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
