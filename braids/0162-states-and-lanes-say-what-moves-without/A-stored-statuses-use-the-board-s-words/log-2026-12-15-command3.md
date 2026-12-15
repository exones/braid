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
