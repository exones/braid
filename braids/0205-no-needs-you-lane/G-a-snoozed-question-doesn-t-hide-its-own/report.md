# Report: a snoozed question doesn't hide its own item's merge

## What changed and why

Any open request of an item counted as if its merge had been asked for, so an accepted PR with a snoozed question of its own item had no row, no message to the PM and no mark until the snooze ended.

- `src/board/model.ts`: the merge is asked for only by a request for that merge (`forMerge`): done when that PR merges, or a `review` naming no other PR; open, snoozed or with the PM. An FYI never counts, also one done at that merge (review, fix round 1). It decides the merge alarm, the quiet mark and whether a review with the PM holds the merge back. `busy`, `off` and the other alarms read every request as before.
- A review of another PR with the PM no longer counts as "the PM is checking this PR".
- `src/board/rows.ts`: the merge row's detail said "No request is open.", now false beside a question: "No request for its merge is open."
- `docs/board.md`: "Held, paused, snoozed, not active" and the sentence on rows of quiet braids say which request counts; the other places that said "no request" now say "no request for its merge", and so do the comments in `climb.ts` and `Rows.tsx`.

**Failing checks beside the item's own snoozed question.** Before, the card showed no mark. Now it has the merge row and its "Merge PR #n" mark; the head need stays the merge, and no "Checks failed" need or alarm (the snoozed question holds it off, as before).

## Validation

`test/board-rows.test.ts`: a table of every kind of request (none, review, action done when the PR merges, review of another PR, action done when another PR merges, question, decision, plan, action, FYI, FYI done when the PR merges) by open, snoozed, with the PM, by story, final PR and strand, with and without a PM (156 cells). Each cell checks the row, the message to the PM, the count and the card's marks, and that the request is on the board in that state. Cells that can't occur: "none" has no state (one cell per item and PM), and a request can't be with the PM where no PM runs the braid. Plus nine tests (hold, limit pause, snoozed programme by story, final PR, strand, each with the item's own question snoozed) and one for failing checks.

With `src` of 90ff7c69, 103 of the first round's new tests fail: every cell of the requests that don't ask for the merge (the FYI only with the PM, as an open or snoozed FYI never hid it), the nine quiet ones and the failing-checks one. With `src` of 36aac124, the 15 cells of the FYI done when the PR merges fail.

Existing expectations in `test/board-rows.test.ts` are unchanged and pass. No merge expectation was changed. `test/board-climb.test.ts` and `test/held-lane.test.ts` are untouched and left to CI.

## Decisions

- A `review` without a PR number counts as asking for the item's merge; one with a `pr:<other>` done condition does not.

## Docs

Updated: `docs/board.md`. Unchanged (nothing in them is made untrue): `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items: none

Needs the user: none

## Impact

- components: the board only. `asksOf` (`rg "asksOf" src`: `derive` for open and Done items, and the braid card in `toCard`) returns two more fields; only the merge reading uses them. A merge now shows beside a question, decision, plan, action or FYI of its item (with the PM or not), where before only its quiet-braid cases (0205/F) or nothing did.
- upgrade: no stored format changes. A merge hidden this way is told and shown once the board runs the new code.
- docs: `docs/board.md`, the two places above.

## Verified

- Every cell, the quiet causes, failing checks and the existing tests: `braid gate -- npm run test -- test/board-rows.test.ts`, 319 pass, 0 fail.
- The new tests fail before the change: the same command with `src` of 90ff7c69, 201 pass, 103 fail (the first round's table). The FYI cells with `src` of 36aac124: 304 pass, 15 fail.
- Type check (the worker gate): `braid gate` (`npm run typecheck`), exit 0.

## Assumed or not checked

- assumed: the rest of the suite passes, `test/board-climb.test.ts` and `test/held-lane.test.ts` included; CI runs them.
- assumed: how the rows and marks look on a running board; not looked at (no markup change).
