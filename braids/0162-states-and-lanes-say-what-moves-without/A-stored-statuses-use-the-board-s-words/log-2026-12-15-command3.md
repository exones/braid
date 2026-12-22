## 2026-12-15 17:03Z

Decided (architecture): `Status` is the five new words everywhere inside braid; `parseBrief` maps the old words through one `statusWord`, and `statusOf`, `derive`, `laneOfStatus` and `braidLane` also map an old word passed in directly. Options: keep the old words inside and translate at write time (every reader stays, but the type would lie about what is stored), or switch the type (the compiler then finds every comparison). Took the switch: tsc named 22 places; lanes are a separate type and keep their names until 0162/D.

## 2026-12-15 17:03Z

Decided (architecture): a `planned` event too, written by `braid edit --status Planned` when the record reads Backlog or Dropped. Without it a coordinator re-planning a backlogged item would be overruled forever by the older `backlog` event, since the brief has no time to compare. `edit --status` records `backlog`/`planned` where the record disagrees, refuses `Dropped` (needs `braid drop --why`) and `Working`/`Done` over a Backlog or Dropped record. A stored Backlog or Dropped stays while the record has no move event of its own, so repositories with only `started` events read as before (Outline stayed even with a started event).

## 2026-12-15 17:03Z

Decided (scope): a Done item is not droppable ("any state -> Dropped" read as any open state), and a Dropped item shows in the Done lane now (decision 19), with a Dropped badge on the card; the Done lane filter is 0162/E. Plan rows still read a Dropped braid as `done` from its lane: the plan-row words are 0162/D (decision 6). A dropped strand counts as finished for `braid accept` of its braid and for `braid list --open`.

## 2026-12-15 17:03Z

Measured: `braid check` went from 0 to 3 git processes on the process-budget fixture (for-each-ref, ls-tree, cat-file of braid-requests) to name briefs behind their record; the budget in test/process-budget.test.ts is raised to 3. The board also calls checkBraids and must start no synchronous git (board-async test failed on it), so the record warnings are opt-in (`record: true`), passed only by the `braid check` command.

## 2026-12-15 17:03Z

Found: test/braids.test.ts "usage errors exit 1" fails locally on `view 0009`: the fixture test/fixtures/braids-repo sits inside this checkout, so braid reads this clone's origin/plan/skills-diet-2 branch, which holds a braid 0009. Not from this change (the fixture has no git repo of its own); CI clones have no such branch.

## 2026-12-15 17:29Z

Decided (scope, the coordinator's decision on the review's question): a dependency on a dropped item does not count as done. `dependencyBlock` in src/braids/brief.ts is the one rule for `braid next`, `braid start` and the board: "depends on dropped <id>: drop it too or change its dependencies" (the board: "waiting on dropped <id>: ..."). Before, notReady and start released a dependant (they read the lane, which is Done for a dropped item) while the board kept it waiting.

## 2026-12-15 17:29Z

Fixed: the review found eleven readers that asked `status === "Done"` and so kept treating a dropped item as open: clean (the braid-branch skip, the running set, the request's host braid), the fast-lane slot count, the braid wait, programme holds (pauses, inputs), unblocksOf, goalMerged, accept's strand list, check --plan. My first search was for the old words only, and "Done" kept its name, so these never showed. All now go through `finished()`; rg '"Done"' src outside lanes and statusOf leaves no reader. New tests for clean and the launch slot fail with the old comparison and pass with it (checked by reverting the two lines and rebuilding).

## 2026-12-15 17:29Z

Decided (process): `braid drop` reads the item as `braid start` does (coordinate's `read`: GitHub and T3) and refuses while an agent of it runs, a braid's coordinator runs, or a PR of it (or of a braid's strand) is open, naming each; `--force` drops anyway. The check comes after the Done/Dropped refusals, so a refused move costs no T3 read. Mixed fleet and clock skew are documented (braids-format.md, D0162.1) rather than guarded; dropped strands in the card's done count go to For later items.
