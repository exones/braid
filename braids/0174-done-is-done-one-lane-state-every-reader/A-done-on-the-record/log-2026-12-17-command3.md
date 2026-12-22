## 2026-12-17 17:46Z

Decided: "the item's own branch" for `braid edit --status` is its braid or strand branch, local or on origin; an item with no branch yet (a strand being planned on plan/ or the braid branch) is still written in the working tree, so planning keeps working. Only an item that has a branch and is edited from another checkout is recorded without a brief write. Reversible: one function (`ownBranches`, src/commands/edit.ts).

## 2026-12-17 17:46Z

Decided: `--status Done` needs the counted merge on the item's own branch too, not only away from it: Done comes from a merge everywhere, and the old pre-0075 stamp before the merge is gone. Without GitHub it refuses rather than guess.

## 2026-12-17 17:46Z

Decided: `braid check` judges a stored Done only for items the record saw start or whose PR the listing found. Found: GitHub lists the 500 newest PRs, so an old item (before the record) with no PR found would warn falsely. Measured: `node dist/cli.js check` on this repository (166 braids, 309 strands) prints no Done warning.

## 2026-12-17 17:46Z

Decided: `braid check --plan` reads `live()` over `loadKnownBraids` (wherever a braid lives), as `braid list --dropped` does, also for the queue refusal: a braid Done or Dropped only on its branch is now refused in the line too.

## 2026-12-17 17:46Z

Measured: the new tests catch the bug. With the `done` rule removed from `statusOf` (rebuilt), test/done-record.test.ts fails 5 of 12 (statusOf x2, clean --yes, edit --status Done, check --plan); restored, 12 of 12 pass.

## 2026-12-17 17:47Z

Found: two tests in test/accepted-prs.test.ts built their world with `braid accept --merge` and then made GitHub read the merged PR as open, to show the `accepted` event alone is no merge. That accept now also records `done`, so the world reads Done. They now build the older shape (merge, then an `accepted` event alone), which keeps their point; a new test pins that a strand accept merged reads Done with GitHub down.

## 2026-12-17 18:00Z

Decided: the bulk writers (the board's step, `braid clean --yes` over every braid) record `done` only for merges of the last 14 days, the board at most 5 a refresh; `braid clean <id> --yes`, accept and edit record whatever the age. Found while writing the Impact: without it an upgraded board would write one commit and push per item ever merged in its PR listing (hundreds here) on its first refresh, while those items read Done from their PR anyway. Reversible: `DONE_RECENT_MS` and `DONE_WRITES_PER_REFRESH`.

## 2026-12-17 18:27Z

Fixed: CI (ubuntu) failed two guards at 6d59b0a7. `braid check` started a gh process (process budget 0) and src/cli.ts asked for a GitHub cache age (only the four read commands may). Cause: `check --plan` went through `live()` and the stored-Done warning read the PR listing. `braid check` must stay offline: CI runs it on every braids-only PR. Fix: `check --plan` reads `recordStatuses` (the record and the stored status, no PRs) and doesn't judge a row that says done for a braid the record doesn't carry as Done. The warning now judges only a started item stored Done with no `done` event, and names `braid edit <id> --status Done` and `braid drop --why`.

## 2026-12-17 18:28Z

Measured: the offline `braid check` on this repository names one item, 0084/F: its PR #388 merged (gh pr list), its brief says Done, and its record has a `started` event but no `done`. A true case: `braid edit 0084/F --status Done` would record it. The warning doesn't fail the check.

## 2026-12-17 18:52Z

Fixed: review at 6d59b0a7, blocking 1. The `done` writers wrote over a later drop or backlog move, and that newer `done` then won, so the next board refresh undid the user's drop. `doneBlocked` (last move `dropped` or `backlog`, or `planned` after a `done`) now stops the board step and `braid clean --yes` before they write, and `recordDone` again under the lock. `braid edit --status Done` is refused over a drop or backlog move, naming the undo (D0162.1 holds again); it may still lift a Done item moved back to Planned. Checked: with `doneBlocked` always false, 3 of the new tests fail.

## 2026-12-17 18:52Z

Fixed: review at 6d59b0a7, blocking 2. `braid edit --status` still wrote the main checkout for a merged story whose branch was deleted, and for an unstarted strand of a braid that lives on its braid branch. The brief's home is now the item's own branch, also the one its `started` event names after a deletion, else for a strand its braid's branch. A `plan/` checkout still writes an unstarted strand, as planning does. Decided: that `plan/` exception keeps the planning flow (the reviewer agreed it covers braid-branch and plan checkouts, not main). Checked: with the old rule, 2 of the new tests fail.

## 2026-12-17 19:19Z

Fixed: Re-check at c534f006: round 2's doneBlocked read the last of done/backlog/planned/dropped and ignored started, so an item backlogged, then started and merged, never got its done (while statusOf read it Working). It now reads the last move as lastMove does: a drop or backlog blocks only while it is last; for an item Done before and moved back (planned, maybe started), only a merge after that move counts, each writer passing the PR's mergedAt (accept reads it with mergeCommit), an unknown time counting as before. Round 2's guard put back into the build fails 4 of 19 done-record tests and the new accept test.

## 2026-12-17 19:19Z

Decided: The earlier Decided entry that check --plan reads live() (GitHub) is superseded: since round 2 check and check --plan are offline (recordStatuses over the record), as CI's process budget requires.
