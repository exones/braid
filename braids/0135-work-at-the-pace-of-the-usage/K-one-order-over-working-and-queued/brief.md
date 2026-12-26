---
id: '0135/K'
title: "One order over Working and Queued"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0135/C']
order: 45
---

## Goal

With the pace on and more braids at work than there are places, the lowest in Working go back to the front of the queue after their current step, as many as there are too many, and no other. Who is lowest follows a setting with two rules: started first (the default) and closest to done. The page follows in 0135/N. The title is from the first plan (one numbering over both lanes), which the user dropped on 2026-12-26.

Expected size: about 300 lines of source and docs in 12 files, and its tests.

## Start here

- `src/pace/gate.ts` (`judge`, `claimPlace`, `turnsAfter`), `src/pace/tick.ts` (`stepOf`, `marked`), `src/pace/taken.ts` (`takenIn`, `nextStart`), `src/pace/places.ts` (`TakenPlace`), `src/pace/state.ts` (`settingsOf`, `placeOf`).
- `src/commands/launch.ts` (`backInLine`), `src/commands/queue.ts` (`pmWaitCommand`), `src/commands/pace.ts`, `src/board/pace-view.ts`.
- `mockups/round-3/`: `setting-*.png`, `working-started-first.png`, `working-closest-to-done.png` (without "My order").

## Change

- **The setting:** `goesBack` in `pace.json`'s settings, `started` (default) or `done`, one per computer. A name this version doesn't know loads without an error and reads as `started`.
- **The order of the braids at work**, one pure function that the page can use too. `started`: the earliest start of the braid's items on the record, oldest on top; an unknown start goes to the bottom. `done`: fewest strands left on top (a story counts as 1), then as `started`; it changes only when a strand is done, added or dropped.
- **The marks:** at each count with the mode `on`, as many places as are too many are marked on the taken places (one optional field in `pace.json`). Each time the programme with the most places in use gives one: its lowest braid. Equal: the programme whose lowest braid started last. Braids without a programme are one group per project. A braid that is already stopping for a hold is among those that go. No marks while the mode isn't `on`, while paused, or while a project can't be counted.
- **At a launch:** a marked braid's next strand is refused, and the braid goes to the front of its line, behind started braids there that the rule puts higher. A braid with a place and no mark goes on, also while the places are overbooked. A braid from the line needs a really free place, as today. A relaunch, a fix, a review and `--over-places` go ahead as today. A count that is too old changes nothing, as today.
- **Between two strands** a braid keeps its place for 20 minutes after the merge, when it has a next strand to start: it isn't offered to anyone meanwhile.
- **A free place** goes to started braids first, as today; within a programme to the first in its line.
- `braid pace` says which rule holds and which braids go back after their step. The setting's own command is `braid pace set goes-back started|done` (the PM's yes, windy-monkey-xv0k, A): an unknown value is refused and the message names the two words.
- The decision log keeps its columns and events: a braid sent back is a `refused` row.
- From #817's review: the comments on `quiet` that say "for a day" in `src/pace/state.ts` and `src/board/pace-view.ts` (it is two hours); one launch or take test for a timed wait whose time has passed while it is still open on the record.
- `docs/decisions.md`: a new D0135 decision for the setting, the marks and the kept place, with why; what it changes in D0135.6 and D0135.8 is named there. `docs/cli.md`, `docs/board.md` and `docs/braids-format.md` follow.
- Shared: `pace.json`, read by the board, `braid launch`, `braid queue --take` and `braid pace`. `src/commands/queue.ts` and `docs/board.md` are also changed by 0204 and 0205 later: keep the changes there small.

## Already decided

- The user, 2026-12-26 (noisy-lantern-m34n, B): the setting with two rules; the page's pictures; stored are only the rule and the mark, in the computer's own pace file. "My order" is an idea for later.
- Nothing is stopped midway. The plan file's `queue:` keeps its form; the word `taken` is not stored.
- The user's notes of 2026-12-25: "place" is the pace's word, "position" the order's.
- A braid that stops for a programme's hold goes to the front of the line, as today: D0180.2 stays.
- Nothing in this strand turns the pace on; tests use their own home folder.

## Out of scope

- The page (0135/N). "My order", dragging in Working, one numbering over both lanes, the "Order" list. Stopping an agent midway. Any write to holds or to the plan file's form. Skill texts.

## Completion

- [ ] With the pace on and too many at work, exactly as many of the lowest go back after their step, and no other
  Proof: gate and count tests: 5 at work and 3 places with a marked and an unmarked braid ending a strand, in both orders; two programmes; equal programmes; a stopping braid; a braid in the line while a lower one is at work gets nothing; the number at work comes down to the places and stays. One of them fails on today's code.
- [ ] Who is lowest follows the setting; the default is started first
  Proof: tests of the order for both rules, equals and an unknown start, and the same data marked differently under each rule.
- [ ] A braid keeps its place for 20 minutes between two strands
  Proof: a test in which a started braid waits in the line when a strand merges: it is offered nothing before the 20 minutes are over; it fails on today's code.
- [ ] A `pace.json` from before loads unchanged, and an unknown rule reads as started first
  Proof: tests with a file without the two fields and with `goesBack: "mine"`.
- [ ] With the mode `shadow` or `off` nothing is marked, refused or sent back
  Proof: tests for both modes.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `src/pace/order.ts` (new, pure): the two rules, the pick of who goes back, and the place in the line.
- `places.ts`, `state.ts`: `TakenPlace.goesBack` and the setting `goesBack`, the only new stored fields.
- `taken.ts`: what a braid's rank reads (start, strands left, programme), and the braids between two strands (a strand done under 20 minutes ago, a next strand not yet started).
- `tick.ts`: the kept place is an ordinary taken entry under the next strand's id, added only when the count before had a place of that braid, so a merge long after the place was let go makes none. Marks are set on the count's entries, over the count and the launches since.
- `gate.ts` (`claimPlace` only; takes are unchanged):
  - A braid is marked when any of its places in the last count carries the mark, finished ones included. So its next strand is refused while the count still shows the finished strand, and also after the next count, when the mark stands on the kept entry.
  - A braid with no mark whose places are all finished strands goes on in that place, also while overbooked: one out, one in.
  - A second strand beside a running one needs a free place, as today.
  - A refusal drops the braid's finished and kept entries at once, under the same lock, so the braid can't pass as holding a place before the next count.
- So the number never grows: a place is only reused by the braid whose strand ended, kept only if it was counted before, and everything else needs a free place. It comes down because each marked braid gives its place up at its next launch.
- `launch.ts`: the refused braid goes into its line behind the started braids the rule puts higher. A braid without a line is only refused.
- `commands/pace.ts`: says the rule and who goes back, and takes `braid pace set goes-back started|done`.
- A refused row keeps `why` empty, so the log gets no new value.
- Docs: `docs/decisions.md`, `docs/cli.md`, `docs/braids-format.md`, `docs/board.md`.
- Tests in one new file, `test/pace-goes-back.test.ts`.
