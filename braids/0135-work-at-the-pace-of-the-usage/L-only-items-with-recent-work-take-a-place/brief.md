---
id: '0135/L'
title: "Only items with recent work take a place"
status: Planned
labels: ["kind:story", "tier:L"]
dependencies: ['0135/C']
order: 32
---

## Goal

The number of places taken says how much is really being worked on, so the first number of places, the rule and the measurements can be trusted; and "Read again" shows the new reading at once. It goes into `main` with the early PR #808.

Expected size: about 250 lines in 8 files, tests included.

## Start here

- The live check of #808 at 6b20884d: 21 places counted as taken with 4 places, 12 of them with no work that day (one worker last active 16 days before). So every place always looks in use, and the first number is always the maximum.
- `src/pace/taken.ts` (`takenIn`: every open PR and every launched item still `Working` counts, however old), `src/pace/tick.ts` (`countPlaces`, `stepOf`), `src/pace/state.ts`, `src/board/pace-view.ts`, `web/src/Pace.tsx`, `src/commands/pace.ts`.
- The signs braid already reads: a launch record's `at` (`src/braids/reviews.ts`), `updatedAt` of a T3 thread (`src/board/t3.ts`), a running agent, `lastActivity` (`src/braids/stale.ts`: branches and logs of a braid), a pending check.
- `sharedPace` in `src/commands/board.ts`: cleared only in `refreshAll`.

## Change

- An item takes a place while an agent works on it, or while there was a sign of work on it within the last 24 hours (one constant): a run of its worker or reviewer, a commit on its branch, a checkpoint or log entry, a review, a CI run. A braid that is Queued, Held, Done or Dropped takes none, and an item whose PR waits only for the user takes none, as today.
- Use the signs braid reads already; add no new reads of GitHub, git or T3 to each refresh. If one named sign needs a new read, leave it out and say so in the report, with what would be missed.
- The sign is the item's own: a commit on one strand doesn't keep another strand's place.
- A sign that can't be read counts as recent: the item takes a place, and the panel and `braid pace` say that it couldn't be checked.
- While T3 hasn't been asked about every recorded thread of a project (`T3.unasked`, since 0097), that project isn't counted yet, so no first number of places is set from half a count.
- An item without a recent sign is quiet: the panel and `braid pace` (and its `--json`) name it apart, "quiet, holds no place", and it doesn't count. It takes a place again when it is launched or gets work.
- "Read again" and the header's refresh button show the newest reading at once: the shared pace is read anew after a successful reading and at each refresh somebody asked for.
- Shared: `takenIn` and `countPlaces`; 0135/J's gate (`src/pace/gate.ts`, PR #810, not merged) judges by the stored `taken`, and its next-step check may count on its own.

## Already decided

- The PM, 2026-12-25 (spicy-banana-ck5p B): the 24 hours, the signs, quiet items named apart, an unreadable sign counts as taken. If the code shows a better sign, say so instead of building something large.
- The aim, the rule, the settings and the approved panel stay as they are; the quiet items are one added line in the panel's style.
- `pace.json` keeps version 1. A key for the quiet items may be added; it is named in the report's Impact as a data change, because #808 lists them for the user.

## Out of scope

- Everything of 0135/J: launches that wait. The order over Working and Queued (0135/K).

## Plan

1. Per item signs from what is read already: launch records, T3's `updatedAt` (`T3.lastRuns`), the strand's own newest commit, events on the record, log entries (`stale.ts`, split per item).
2. `takenIn` returns every started item as taken or quiet, with `unchecked` where a sign can't be read; `countPlaces` and the tick keep both; `uncountable` also while `T3.unasked` holds a braid.
3. `pace.json` gets `quiet` per provider and `unchecked` on a taken item, version 1; the panel and `braid pace` print one line for each through `placesNotes`.
4. `sharedPace` is cleared after a successful "Read again" and at `?fresh=1`.
5. Tests per sign on both sides of 24 hours, the lanes, the failure modes, and a board test over fake `gh` and `t3`; then the docs.

## Completion

- [ ] An item counts only with an agent at work or a sign of work within 24 hours, by its own signs
  Proof: tests per sign, each just inside and just outside 24 hours, and a strand whose sibling has work while it has none; they fail on the count of 6b20884d.
- [ ] A Queued, Held, Done or Dropped braid, and an item whose PR waits only for the user, take no place
  Proof: a test for each.
- [ ] An unreadable sign counts as taken and is said; a project T3 wasn't fully asked about sets no first number
  Proof: tests of the count, the tick and the panel's words.
- [ ] A quiet item is named apart in the panel, `braid pace` and `--json`, and takes a place again when it is launched
  Proof: a tick test over the change, a page test and a command test.
- [ ] After "Read again" and after the header's refresh, the next answer of the board holds the new reading
  Proof: a board test with a fake T3 that asks for the page's data right after the action; it fails on 6b20884d.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Failure modes the tests cover (tier L): a `pace.json` without the new key, and one with it read by the code before; an item that flips between quiet and taken at each refresh; a clock set back; a long run of more than 24 hours with an agent still at work.
