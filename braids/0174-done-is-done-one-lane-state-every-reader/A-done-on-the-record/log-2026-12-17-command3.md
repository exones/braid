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
