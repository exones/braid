---
id: '0201/I'
title: "Paperwork: messages per merged strand, no reacting share"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0201/D']
order: 50
---

## Goal

The user sees whether passing messages around makes more paperwork than needed: the messages between the PM and the coordinators per merged strand stand beside the coordination ratio. The share of usage spent reacting to messages is gone, because it also counted the useful work a message unblocks.

Expected size: about 250 lines in 9 files, half of it tests.

## Start here

- `../brief.md`: the user's words under "Already decided".
- `src/trace/metrics-events.ts`: `reactingShare` (goes), `communication` (stays), `wakes`; `src/trace/metric-list.ts` and the metric names in `src/cli.ts`.
- `src/trace/metrics-items.ts`: `mergedStrandSpend`, how 0201/C (Merged strands and flow of every project) counts the merged strands of a range, a project and a programme.
- `src/board/metrics-page.ts` (`tilesOf`) and `web/src/Metrics.tsx`. A search on 2026-12-26 found the reacting share only in `braid stats`, not on the page: look again.
- `src/trace/messages.ts`: what a stored row is. Rows of channel `t3` are messages sent through T3; rows of channel `request` are the board's questions and answers.

## Change

1. **Check first, on a copy:** that the messages of a programme and a range can be counted as below, and how many can't be placed in a programme. If the count isn't reliable, stop and say what can be shown instead.
2. **The reacting share goes** from `braid stats` (`--metrics`, `--metric reacting`, the help) and from the page, if it is there. `--metric reacting` answers like any unknown name. No stored row changes, and the collector stays as it is.
3. **The new figure:** messages sent through T3 from the PM to a coordinator or from a coordinator to the PM in the range, divided by the strands merged in it, by programme. It shows the number of messages and of strands too. No merged strand in the range: "no data" with the reason, never 0 or infinity.
4. **On the page** it is a tile beside the coordination ratio, with one line that says what is counted (messages between the PM and the coordinators sent through T3, not the board's questions and answers) and that it doesn't judge whether a message was needed. `braid stats` has it under a metric name of its own, in the same words.
5. **`communication`** counts a board question and the message that carried it as two when both are stored: its text says so.
- Shared: `METRICS`, read by the page and `braid stats`; the merged strands of `mergedStrandSpend`, read by the page, `braid stats` and the comparison.

## Plan

1. On a copy of the trace database: count the T3 messages between the PM and the coordinators, check their roles against the thread rows and their programmes (done: the count holds, every message has a programme).
2. `paperwork` metric in `src/trace/metrics-events.ts` (all, one row per programme), over the merged strands of the range as `cost-per-strand` takes them; a tile beside the coordination ratio.
3. Remove `reactingShare` and what only it read in `claims.ts`; say in `communication` that a board question and its message can count twice.
4. Tests in `test/trace-figures.test.ts`; docs; counts by hand against the page and `braid stats` on the copy.

## Already decided

- The user, 2026-12-26 (snowy-mango-ita8): "A. Yes, drop it and show paperwork (recommended)".
- The PM, 2026-12-26: only messages between the PM and the coordinators, only those sent through T3, per merged strand, by programme; one line on the page as in Change 4; pictures in the PR, no mockups first.
- It is an average over a range, not a count for one strand: a message names no strand, and the PM's and the coordinators' threads have none.
- Channel `t3` alone, because a question and the message that carries it can both be stored (318 such messages in the measured window).
- No schema change, no stored row added, changed or deleted.
- The page stays as fast as now, also with a programme selected and items present.
- Nothing in the repository, the PR or a request names another project, its client, its programmes, a local path or a host.
- **The real trace database is read-only for you.** Run your build only with `HOME` and `USERPROFILE` pointing at a scratch folder. For a trial, copy the database there with one `VACUUM INTO` over a read-only connection, and delete the copy at the end.

## Out of scope

- Telling turns that only pass something on from turns that work (noted as an idea).
- Removing messages stored twice, and matching requests to messages (`SEARCHED_REQUESTS` stays).
- The comparison of baselines (`src/trace/compare.ts`).

## Completion

- [x] The figure counts each T3 message between the PM and the coordinators once, per merged strand, for the chosen programme and period
  Proof: tests with a message in each direction, one between coordinators, one to a worker, a board question whose message is stored too, another programme's message, and a range without a merged strand. On a copy: counted by hand (a plain query written apart from the code, and the list of merged strands) for one programme and one 7-day period, equal to the page and to `braid stats`.
- [x] The reacting share is gone from `braid stats`, its help and the page, and no stored row changed
  Proof: a search of `src`, `web/src` and the help finds none; `--metric reacting` answers like an unknown name (test); no write to `messages` is in the diff.
- [x] The page says what the figure counts and that it doesn't judge whether a message was needed
  Proof: a picture of the tile, on made-up data, in the PR.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; the decision that defined the reacting share (D0201.3) is marked for what is left of it.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI runs the suites on the PR.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
