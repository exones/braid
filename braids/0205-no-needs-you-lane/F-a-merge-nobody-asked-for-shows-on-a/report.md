# Report: a merge nobody asked for shows on a snoozed or queued braid too

## What changed and why

An accepted PR with no merge request disappeared from the panel, count, pushes and card when any question of its braid was snoozed, or its braid was queued with nothing running (found by the final PR's review).

- `hushOf` (`src/board/model.ts`) now returns `soft` for a snoozed question or a braid not active. `hushed` (`src/board/alarms.ts`) silences every alarm under `soft` but the merge: the PM is told, the row comes at 60 minutes (at once without a PM), counted and pushed once.
- A hold, a snoozed programme or a limit pause still sends nothing and shows no row. The card now keeps a quiet mark, "Merge PR #N" (`mergeSign`). A snoozed question together with a limit pause counts as `all`.
- A pause with a need of its own (weekly, failed, partial, lapsed) took the card's headline and with it the merge's mark (review, fix round 1). `withStalls` now keeps the mark as a line under the pause's need (`mergeNeed`); `pauseBroken` is as before.
- A row pushed before a quiet time is cleared with it and pushes again when it comes back, as every row does (the user's decision below); no agent is told again.
- `docs/board.md`: both places the brief names.

## Validation

22 tests added to `test/board-rows.test.ts`: the seven of the first round, 12 pause states and items, three pushes before a quiet time. In `test/board-climb.test.ts` the only changed expectations are the merge's own rows: "an accepted PR with no request" × "a snoozed question", "queued" and "not started" now say it is sent. Its other rows are unchanged; `test/held-lane.test.ts` is unchanged.

## Decisions

- The user, 2026-12-31 (fresh-carrot-01m3): a merge that comes back after a quiet time may push to the phone again ("A. Allow the second push"). The brief's Change and second proof line say so.

## Docs

Updated: `docs/board.md`. Unchanged (nothing in them is made untrue): `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/decisions.md` (no new user decision), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

A merge under a hold, limit pause or snoozed programme whose card shows a question for the same item first gets no separate merge mark: the question is the need, as before.

For later items: none

Needs the user: none

## Impact

- components: the board only. A merge with no request now goes on under a snoozed question or a braid not active, and has a quiet card mark under a hold, limit pause or snoozed programme. `Signals.hush` gains `soft`; its readers are `hushed` and `holdsOf` (`rg "\.hush\b" src`), where `soft` behaves as `all` did for every other alarm.
- upgrade: no stored format changes. A merge that was quiet before this is told and shown once the board runs the new code.
- docs: `docs/board.md`, "Held, paused, snoozed, not active" and the sentence on rows of quiet braids.

## Verified

- A merge reaches the user with a snoozed question and on a queued braid, with and without a PM, and under a hold, limit pause and snoozed programme sends nothing, keeps the mark, and after it gives one row, one push and one message: `braid gate -- npm run test -- test/board-rows.test.ts`, 69 pass, 0 fail.
- A pause's own need keeps the merge's mark: the same run; with the earlier `src/board/model.ts`, 9 of the 12 pause tests fail (every story and final PR case, and a strand under a lapsed pause).
- A row pushed before a hold, limit pause or snoozed programme is cleared, pushed once more after, and the PM told once: the same run.
- Slots, places and tidying are unchanged: `braid gate -- npm run test -- test/held-lane.test.ts`, 17 pass, 0 fail, the file unchanged.
- The new tests fail before the change: the same command with `src` of the parent commit, 47 pass, 7 fail (all seven tests of the first round).
- Every alarm's table holds: `braid gate -- npm run test -- test/board-climb.test.ts`, 111 pass, 0 fail.
- Type check: `npm run typecheck` on this head, exit 0.

## Assumed or not checked

- assumed: the rest of the suite pass; CI runs them.
- assumed: the quiet mark looks as a merge the PM still has (`red: false`, asserted in the test); not looked at on a running board.
