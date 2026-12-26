---
id: '0201/H'
title: "Every request in the window finds its message"
status: Planned
labels: ["kind:story", "tier:M", "experiment", "ask:data"]
dependencies: ['0201/G']
order: 35
---

## Goal

Every request in the collector's window is searched for the message that carried it, not only the oldest 400, so the share of usage spent reacting to messages includes recent work.

Expected size: about 80 lines in 3 files, most of it tests.

## Background

To say what a question or an answer cost, the collector looks in T3's messages for the one that carried each request (a board's wake, a text naming it) and counts the receiver's work after it. It does so for the first 400 requests of its window only. On 2026-12-26 the window held about 800, because it reaches back to early November (one T3 message whose run has no end stored), so the newest requests find no message and their cost is missing. Since 0201/G (A trace collect takes seconds, not minutes) the search is one pass, so the limit saves little.

## Start here

- `src/trace/messages.ts`: `SEARCHED_REQUESTS`, `carriersOf`, `requestRows`, and in `collectMessages` how a message that carries a request gets no row of its own (`used`).
- `src/trace/claims.ts` and `reactingShare` (`src/trace/metrics-events.ts`): what the figure counts, each call once.
- `../G-a-trace-collect-takes-seconds-not/report.md` and its `run/`: the copies, the measuring script, the row comparison and the lock probe.
- `test/trace-messages.test.ts`: the tests of the limits. Two of them fail or hang when run alone by name; run the whole file.

## Change

1. **Measure first, on a copy, before anything else is built:** the number of requests in the window; the message rows that are new, changed and gone between the present code and one without the limit, by kind; and every figure of `braid stats` and the Metrics page that moves, before and after, for this project's programme and for all.
2. **Stop and report those numbers if they surprise:** another figure than the reacting share, or one that is plainly made of it, moves; or a row changes other than the missing requests' own. Look at one case in particular: a message already stored with a row of its own that now also carries a request. Is it then in the database twice, and does a figure count it twice?
3. Otherwise search all requests of the window. Keep the other limits: 5 messages per name, from 1 minute before the request.
- Shared: `collectMessages`, used by `braid trace collect` and the board's ticker.

## Already decided

- The user, 2026-12-26, on the board (tiny-river-5s77, Fix the figure that shows how much usage goes into reacting to messages?): "A. Yes, fix it (recommended)". The answer covers the new rows in the local trace database and the measuring.
- The PM, 2026-12-26: after 0201/C (Merged strands and flow of every project), before the docs strand; no format change; 0201/G's gains stay; the figure before and after is in the report, because a trial of sending fewer messages is judged on it.
- No schema change, no deleting of stored rows, no change to a command. If the measurement shows one is needed, stop and ask.
- Nothing in the repository, the PR or a request names another project, its client, its programmes, a local path or a host.
- **The real trace database and T3's database are read-only for you.** Run your build only with `HOME` and `USERPROFILE` pointing at a scratch folder. For a trial, copy the databases there with one `VACUUM INTO` each over a read-only connection, and delete the copies at the end.

## Out of scope

- The message whose run has no end stored, which makes the window long.
- A message stored under another thread of the same title (leftover 2026-12-26-n7jk).

## Completion

- [ ] Every request in the window is searched for its message
  Proof: a test with more than 400 requests, the newest carried by a message: it finds none on today's code and one after. On a copy: requests in the window, and how many have a message, before and after.
- [ ] Only the missing rows are added
  Proof: on the same copy and fixed inputs, all rows of `messages` from both builds compared: the new ones all belong to requests past the first 400, every other row is equal, and one changed value is caught. A difference beyond that is explained row by row or it fails.
- [ ] The reacting share is named before and after
  Proof: on that copy, `braid stats --metric reacting` from both builds, for the last 7 days and per day, for this project's programme and for all; and a list of the other figures compared, equal or explained.
- [ ] A collect stays under 30 s, its peak memory bounded and its write lock under 1 s
  Proof: 0201/G's script on the copy, three collects of each build in turn: duration, peak memory and longest lock, called indicative, since the machine isn't quiet. It fails if a collect takes over 30 s, the peak grows by more than 100 MB or a lock passes 1 s. The memory test of `test/trace-messages.test.ts` passes unchanged.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI runs the suites on the PR.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Measure on copies, with and without the limit (`run/`). Done: it surprised (see the log), so it stops here for a decision.
