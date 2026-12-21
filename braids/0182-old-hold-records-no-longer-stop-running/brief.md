---
id: '0182'
title: "Old hold records no longer stop running braids"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

After 0180 (a programme hold is one switch), hold records written before it are read wrongly. After this story an upgrade stops no running braid, holds no programme that isn't held, and a programme's release wakes only the threads that have something to go on with.

Expected size: `src/braids/holdrecord.ts`, `src/braids/holds.ts`, `src/board/steerer.ts`, `src/board/steer.ts`, `src/board/holding.ts` or `src/board/switch.ts`, and their tests; one PR, a day or less.

## The faults (seen 2026-12-21, after the install)

1. **A released braid read as held again, and its working agents were told to stop.** The braid had a hold of its own (no `programme` in the record) from 12-17; its programme was held on 12-18; the braid was released on 12-20 and worked. `despiteOf` (`src/braids/holdrecord.ts`) counts as "let run despite" only a release with `despite`, or one that follows a hold tagged with the programme. So the programme's hold covered the braid, and the board sent Hold to its coordinator and its worker.
2. **A programme read as held that isn't.** `.braid/pauses.json` still had local hold records from 12-07 tagged with the programme, from before holds were kept on `braid-requests`. The plan's `hold:` line was empty and the programme had run since. `holdOfProgramme` (`src/braids/holds.ts`) made them a hold over every open braid, also braids created later, and three coordinators were told Hold.
3. **The release of that hold told 21 threads to go on.** Finished braids' sprinters were woken ("Continue ... from your checkpoint"), and the coordinators of three Planned braids nobody had queued got "Go on where you left off".

## Change

- A braid's release later than its programme's hold counts as let run, whether the released record was tagged or not, when both come from before 0180. Since 0180, releasing a braid's own hold must still leave its programme's hold on it: tell the two apart, for example with a mark that new releases write and older readers ignore.
- A local record in `.braid/pauses.json` tagged with a programme holds at most the braid it names. It never makes a hold over braids it doesn't name, and it holds nothing when its programme's plan is running, has no hold line, and the record is older than the braid's later work or the plan's last release; if that can't be told from what is stored, it holds only the braid it names. Its release still clears it.
- The board sends no Hold and stops no thread for a programme hold older than 0180 that it takes over on upgrade, when that braid's thread is working and was never told of it. It names those braids to the PM once instead, with `braid release <n> --only` as the way to let one run. Holds made since 0180 behave as today.
- A programme's release sends no go text for a braid that is Done or Dropped. A braid that was never started gets a text that says the hold is released and to start nothing until its PM's or the user's Start.

## Already decided

- The user asked for this fix now (2026-12-21), in the fast lane, during the programme's full stop.
- No change to the plan format or to a skill file. If one seems needed, stop and tell the PM.

## Out of scope

- Hold wording leftovers 0180 filed, `--help` on subcommands, a held mark in `braid list`.

## Plan

Mark new releases (`leaves`), keep local tagged records to the braid they name, flag programme holds older than 0180, quiet the board's hold step for working untold braids, and filter the release's go texts.

## Completion

- [x] Fault 1: the braid runs despite its programme's hold, and a release of an own hold made since 0180 still leaves the programme's hold on
  Proof: tests with records of exactly the shape above, failing on the base commit and passing on the head.
- [x] Fault 2: old local records hold no braid they don't name, and one release still clears them
  Proof: a test with a `.braid/pauses.json` of that shape, an empty `hold:` line and a braid added later; fails on the base, passes on the head.
- [x] An upgrade stops no working thread, and the PM is told once which braids are concerned
  Proof: a board test with a working worker under a hold from before 0180; a second refresh sends nothing.
- [x] A release tells no Done or Dropped braid's thread, and tells a never started braid to start nothing
  Proof: a test of the texts sent on a release over a Working, a Planned and a Done braid.
- [x] The behaviour of holds made since 0180 is unchanged
  Proof: `test/holds.test.ts`, `test/hold-record.test.ts`, `test/programme-switch.test.ts` and the board's hold tests pass; any expectation changed is named with its reason in report.md.
- [x] The worker gate from BRAID.md passes, and report.md is written with the Impact, Verified and Assumed or not checked sections
  Proof: the gate's output with the test counts, in report.md.
