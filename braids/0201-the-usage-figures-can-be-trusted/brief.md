---
id: '0201'
title: "The usage figures can be trusted"
status: Working
labels: ["kind:goal"]
dependencies: []
related: ['0135', '0200', '0132', '0140', '0141']
delivery: epic
---

## Goal

Every figure on the board's Metrics page and in `braid stats` means what it says, for every project on the board, so that decisions on usage can rest on them.

## Background

A study on 2026-12-25 recounted seven days of transcripts: the totals are right (the same calls and tokens), several figures built on them are not. It named eight faults. The plan checked the causes marked "likely" or "not checked", read-only, over the same days (2026-12-18 to 2026-12-25 13:30 UTC). M = million effective units, at today's weights.

| # | Fault | Cause, as checked while planning | Strand |
| --- | --- | --- | --- |
| 1 | Threads carry another project's programme: 332M, 103 threads | `tieProgrammes` (`src/trace/record.ts`) looks the braid number up without the project. Confirmed in the code and the data | A |
| 2 | Threads carry no programme: 462M, 127 threads | Three causes, not one. (a) The launch record was lost: 57 threads of the other project whose launch braid did record have no launch row in the trace; the failure counter stands at 4,637, the last one "database is locked". (b) 11 threads (105M) were tied by `braid title` with no programme, and nothing fills them later; inferred: their braid stood in no plan yet. (c) The repair reads only the plans of the checkout the board's collector runs in. Who holds the lock is not known, and the fix doesn't need it | A |
| 3 | The coordination ratio divides by workers only | `coordinationRatio` (`src/trace/metrics.ts`) and, a second time, `src/trace/compare.ts` | B |
| 4 | Usage per merged strand rests on the wrong strands; flow times ignore the programme | `loadItemFacts` reads one checkout; `mergedStrandSpend` and the By braid table match a number without its project | C |
| 5 | Share of the weekly window: 176% shown, 147 points used | `calibrate` takes one median factor over all history. The provider's percentage fell from 71 to 0 on 2026-12-22 with the reset time unchanged. Eleven other falls are exactly 1 point, rounding noise, and must not count as a new window | D |
| 6 | Price weights are out of date | Checked at the source, dates in 0201/D. Every call stored for these models is later than its price's start | D |
| 7 | "Share spent reacting to messages" passes 100% (334%) | Wider than reported. A message's cost runs from its sending to the end of its run, and these spans overlap: 1,771 messages to PMs add up to 16,397 calls, but cover 5,039 different ones, of the PMs' 11,193. Messages in one run explain only a small part. One thread can also have two rows (T3's and the transcript's) with different programmes. The stored rows are enough to count each call once | B |
| 8 | A second computer's work is missing without a word | T3 marks such children (`remoteChild`): 342 runs in the seven days, from all projects | B |

Found while planning, the same kind of fault as 2: the recorded events (holds, CI waits, asks) carry no programme in almost every row, so under a programme filter "waiting on the user", "CI wait" and "held" are nearly empty. It goes with A.

**0135 is not affected by 5 and 6:** its speed and forecast (`src/pace/`) use only the provider's percentage and import neither the calibration nor the prices.

## Order

A first: it gives every thread and event its project and programme. Then B, F (the collector's long lock, found in A), G (the collector's long run, found in F), C, D, J (a PM session keeps the programme its title names, found in D), I (paperwork instead of the reacting share), and E for the docs. H was dropped. B, C, D and I share `src/board/metrics-page.ts` and `src/trace/compare.ts`, so they run one after another. 0200 (A programme's hold shows on its card, not above the board) and the part of 0135 (Work at the pace of the usage) that changes the trace database (#808, schema 4) are in `main`, checked at 496f810b on 2026-12-26. What 0135 still builds is in `src/pace/`, the queue commands and the lanes, not in `src/trace/`. `web/src/App.tsx`, `docs/board.md` and `docs/decisions.md` are still shared with it, and `docs/board.md` with 0202 (The question stands above its context, #816): whoever reaches `main` second merges `main` first.

## After the merge into `main`

The coordinator does this with the PM, not a worker, because an older collector would put wrong tags back: the PM first makes a copy of the real database (the first collect after the install already names projects and fills empty programmes, without a backup of its own), then braid is installed from `main` (the PM), `braid trace repair` runs without `--write` and its table goes to the PM (the two PM sessions of 0201/J stand in it), and on the user's go, which the PM gets, `braid trace repair --write` makes its backup and corrects the real database. Then the page and `braid stats` are read once more.

## Already decided

- The user, 2026-12-25: "Reviewers are an integral part of work. As well as researchers and other threads including fast lanes". The ratio is PM + coordinators over all other roles; unknown roles are on neither side and their size is named.
- The user, 2026-12-25: "Propose fixes to measurements etc if something pops up"; to the proposal of one braid with these eight, right after 0200 (A programme's hold shows on its card, not above the board): A, yes.
- The PM, 2026-12-25: few strands, the tags and the ratio first; stored tags are corrected on a copy first, and a backup is made before the real database; a visible change of the page is small, so pictures in the PR stand in for mockups.
- Beside the ratio the page shows usage by role and usage per merged strand: the ratio alone also improves when workers waste more.
- The user, 2026-12-26 (brown-forest-84yb): "Question response doesn't generate work, it just unblocks some development route. [...] What I meant in the beginning is if excessive message rerouting creates more paper work than needed, not which work it unblocks"; then (snowy-mango-ita8): "A. Yes, drop it and show paperwork". So the reacting share goes, and messages between the PM and the coordinators per merged strand come (0201/I).
- Stored data keeps loading. No support for an older braid reading a newer database.
- Related to 0135 (Work at the pace of the usage, on `braid/0135-work-at-the-pace-of-the-usage`): its schema 4 in `src/trace/db.ts` is in `main` (#808), so 0201/D takes 5 unless `main` moved again. Still shared: see Order.
- Related to 0200 (A programme's hold shows on its card, not above the board, on `braid/0200-a-programme-s-hold-shows-on-its-card-not`): in `main` (#812); no shared rule.
- Related to 0132, 0140 and 0141, all in `main`: they built the trace, the metrics, the page and its speed. 0141's rules stay: no request waits for `git` or `gh`, and the page's reads stay as fast as now.

## Out of scope

- Traces from a second computer: the page only says what is missing.
- `braid usage`, which has weights of its own.
- Two projects with a programme of the same name: the filter goes by name.
- Whether coordination costs too much, and what to change about it.

## Completion

- [ ] Over the study's seven days, at the old weights, the figures agree with its hand count on a corrected copy
  Proof: on a copy of the real database, repaired by the final build, with the period and the old weights fixed: the other project's main programme within 3% of 1,946M and a ratio of 0.72 ± 0.03, this project's programme within 3% of 1,155M and 0.66 ± 0.03. Known bad case: the same reading of the uncorrected copy gives about 1,280M and 1,488M. A difference beyond that is explained thread by thread or it fails.
- [ ] The page and `braid stats` give the same number for each figure, from any listed project's checkout
  Proof: both read on that copy, from two checkouts, in one table in report.md.
- [ ] No share passes 100% unless its label says it spans several windows
  Proof: the weekly share for 7, 14 and 30 days on the copy.
- [ ] The messages between the PM and the coordinators per merged strand stand beside the ratio, each message counted once
  Proof: counted by hand on a copy for one programme and one period, equal to the page and `braid stats` (0201/I).
- [ ] The docs agree with what the page and the commands now say
  Proof: 0201/E's report.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

Trial until 2027-01-01 (the PM's go, 2026-12-26), "Decide inside your braid": the coordinator decides alone, and logs as `Decided:`, what concerns only this braid's own files, is easily undone, and leaves the goal and every Completion box as strong as they are (a strand's size without new scope, order and split of strands, a small fix strand, inner shape, an equally good proof). Everything else goes to the PM as before: stored data, security, anything outside the braid, formats and commands others use, two fix rounds without success, and every question for the user.
