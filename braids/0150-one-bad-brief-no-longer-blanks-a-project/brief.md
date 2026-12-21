---
id: '0150'
title: "One bad brief no longer blanks a project: it shows in Needs You"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane. On 2026-12-10 a colleague's braid in a large project merged nine strand briefs with `status: In Review`, which braid doesn't accept; `braid check` failed and the board marked the whole project "not ready" with every lane at 0. The user, 2026-12-11: "I don't know if we should fail the whole project only because some of the strands are in unexpected state. I think we should survive that and handle it more gracefully", then: "We can show those bad briefs in Needs You lane because it basically needs us. So we do the best effort to read what we can and show it in Needs You."

Cause: the board loads braids with `loadLiveBraidsAsync` (`src/commands/board.ts`, `braids:`); one `FormatError` throws for the whole tree, and `readInputs` (`src/board/inputs.ts`, "Briefs the loader can't read ... the board is served without them") then serves no braids at all. 0148 (#538, merged) added an optional skipped list to `loadTree`, `loadBraid` and `loadLiveBraids` that only `braid clean` passes.

After this story, the board reads every braid and strand it can. Each item it can't read is a card in Needs You with the reason and what to do ("Brief can't be read: <file>: <reason>. Run braid check and fix it"), read as far as it goes: its id and title when the front matter gives them, else the folder name. A strand that can't be read shows under its braid like any other strand in Needs You; the rest of the project fills its lanes as usual. The project's "not ready" banner still lists the errors.

## Already decided

- The user decided the lane: Needs You, for anything braid can't read (a bad status value, broken front matter, a missing brief.md). No special case for unknown status values: they are unreadable items like the rest.
- Reuse 0148's skipped list for the board's loader (the async one too); `braid check`, `list` and `status` stay strict. Only `FormatError` is skipped; another error still fails the read as today.
- Best effort: the card takes the id and title from the front matter when those fields parse, else the folder name; the item is never treated as Done or To Do from a value braid couldn't read, and its branch copy doesn't replace it (as 0148 decided for clean).
- The card is an alarm, like `checks failed`: derived at each read, no request written, no push; it counts in Needs You. Reuse the existing Needs You card and reason mark; no new component. Two screenshots in the report from the board's demo data (a project with one unreadable strand: the braid card, and the banner with the lanes filled), never a real project's.
- Write the rule in `docs/board.md` ("How an item's lane is chosen" and the readiness part) and a decision row in `docs/decisions.md` with the user's words above.
- Runs after 0149 (an FYI doesn't move a card into Needs You), which also changes `src/board/model.ts`: start from `main` with 0149 merged.

## Completion

- [x] A project with one unreadable strand and one unreadable braid shows every other item in its usual lane, and each unreadable one as a Needs You card with its reason
  Proof: unit tests on the board's read and `derive` with such a fixture (a strand with an unknown status, a braid with no front matter, a strand folder with only report.md), failing on the old code (no braids served).
- [x] The card shows the title when the front matter gives it, else the folder name, and the item is not taken from its branch copy
  Proof: unit tests on both cases.
- [x] The Needs You count includes these cards, and the "not ready" banner still lists the errors
  Proof: a unit test on the count and the banner with the fixture.
- [x] docs/board.md and docs/decisions.md say so
  Proof: the diff of both files in the PR.
- [x] report.md written: what changed, the two screenshots, Verified, Assumed or not checked
  Proof: report.md in the PR, with the screenshots, ## Verified and ## Assumed or not checked.

## Plan

Plan: loadTree/loadBraid/loadLiveBraids(Async) get a `keep` flag next to 0148's `skipped` list; with it an item whose brief.md can't be read stays as a stand-in (`Item.unreadable`, id from the folder, title from the front matter else the folder name). `toCard` gives a stand-in a fixed Needs You need (new reason `unreadable`, no request, no time, so no push); lifecycle never makes it Done; its branch copy doesn't replace it. `readInputs` no longer swallows the loader's errors. Tests: test/board-unreadable.test.ts. Docs: board.md rule and Not ready line, decisions D0150.1. Screenshots from the api demo project.
