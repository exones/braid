---
id: '0201'
title: "The usage figures can be trusted"
status: Backlog
labels: []
dependencies: []
delivery: epic
---

## Goal

Every figure on the board's Metrics page and in `braid stats` means what it says, for every project on the board, so that decisions on usage can rest on them.

## Background

An outline by the PM; the coordinator plans it. A study on 2026-12-25 recounted seven days of transcripts: the totals are right (the same calls and tokens), several figures built on them are not. Eight faults, ranked, with the causes it found (checked by the PM in the code: 1 and 3; the rest as reported):

1. **Wrong programme.** `tieProgrammes` (`src/trace/record.ts`) matches the braid number only, so a thread of another project with the same number gets this project's programme: 332M units, 103 threads in 7 days. Match on project and braid; no match stays empty. Stored tags must be corrected.
2. **No programme.** 462M units, 127 threads: the launch record was probably lost to a locked database (likely, not proven per thread), and the later repair reads the board's own checkout only. Repair for every listed project, keep a failed launch record and write it later, and print how much usage has no programme.
3. **The coordination ratio** (`coordinationRatio` in `src/trace/metrics.ts`, and `src/trace/compare.ts`) divides by workers only. The user's definition: PM and coordinators over all other roles; unknown roles on neither side, their size named. One shared function, the tile's text, the docs.
4. **Usage per merged strand** (`src/board/item-facts.ts`, `src/trace/metrics-items.ts`) reads the board's own checkout and matches by id without the project; the flow figures ignore the programme filter.
5. **Share of the weekly window:** one factor over all history showed 176% where about 147 points were used, over an extra reset. Share out the points really gained in each window, and treat a falling percentage as a new window. Check what it means for 0135 (Work at the pace of the usage).
6. **Price weights:** cache reads and Opus are out of date (idea 2026-12-23-36vk has the Opus half). New dated rows, never an edit; look the prices and their dates up at the source.
7. **"Share spent reacting to messages"** can show more than 100% (334%), because a run counts under each of its messages.
8. **A second computer's work** is missing without a word: say so on the page.

Beside the ratio, the page should show usage by role and usage per merged strand: the ratio alone also improves when workers waste more.

## Already decided

- The user, 2026-12-25: "Reviewers are an integral part of work. As well as researchers and other threads including fast lanes".
- The user, 2026-12-25: "Propose fixes to measurements etc if something pops up"; to the proposal of one braid with these eight, right after 0200 (A programme's hold shows on its card, not above the board): A, yes.
- Data already stored keeps loading. Correcting stored programme tags is part of the work, on a copy first.
- It stands behind 0135 and 0200 where they share files.
