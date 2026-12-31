# Report: a merge nobody asked for shows on a snoozed or queued braid too

## What changed and why

An accepted PR with no merge request disappeared from the panel, count, pushes and card when any question of its braid was snoozed, or its braid was queued with nothing running (found by the final PR's review).

- `hushOf` (`src/board/model.ts`) now returns `soft` for a snoozed question or a braid not active. `hushed` (`src/board/alarms.ts`) silences every alarm under `soft` but the merge: the PM is told, the row comes at 60 minutes (at once without a PM), counted and pushed once.
- A hold, a snoozed programme or a limit pause still sends nothing and shows no row. The card keeps a quiet mark, "Merge PR #N". A snoozed question together with a limit pause counts as `all`.
- That mark is carried on the card apart from its needs (`heldMerge` on the braid and strand cards, set by `derive`, drawn by `brokeOf` in `src/board/signs.ts`), so no need on top can remove it. Before, it hung on the merge's need, which a pause's own need, a long turn or a T3 question replaced (review, fix rounds 1 and 2). The head need, and so slots, places, `pauseBroken`, lane counts, `braid status` and pushes, is as it was.
- A row pushed before a quiet time is cleared with it and pushes again when it comes back, as every row does (the user's decision below); no agent is told again.
- `docs/board.md`: both places the brief names.

## Validation

Tests in `test/board-rows.test.ts`: the seven of the first round, three pushes before a quiet time, and a table of every need that can stand on top (none, a T3 question, a stall, a long turn, failed checks, a broken wait, a weekly, failed, partial or lapsed pause) by quiet cause by story, final PR and strand, plus the same needs with nothing quiet (one row, no quiet mark). The pause needs run under a snoozed programme and with that pause as the only quiet cause, where the pause's own sign stands beside the merge's mark. Each cell also checks its need is on the card, or isn't where it doesn't show. Cells that can't occur: a pause's need under a hold (a braid has one pause record, and a hold replaces the limit pause) and under another limit pause. Cells whose need doesn't show: a stall (the merge holds it off), failed checks (the merge stands before them; the PR reads failing), and a long turn and a broken wait under a hold or a limit pause (a held or paused braid raises neither). In `test/board-climb.test.ts` the only changed expectations are the merge's own rows: "an accepted PR with no request" × "a snoozed question", "queued" and "not started" now say it is sent. Its other rows are unchanged; `test/held-lane.test.ts` is unchanged.

## Decisions

- The user, 2026-12-31 (fresh-carrot-01m3): a merge that comes back after a quiet time may push to the phone again ("A. Allow the second push"). The brief's Change and second proof line say so.

## Docs

Updated: `docs/board.md`. Unchanged (nothing in them is made untrue): `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/decisions.md` (no new user decision), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items: none

Needs the user: none

## Impact

- components: the board only (cards gain an optional `heldMerge`; `rg heldMerge src web/src`: `model.ts` writes it, `signs.ts` reads it). A merge with no request now goes on under a snoozed question or a braid not active, and has a quiet card mark under a hold, limit pause or snoozed programme. `Signals.hush` gains `soft`; its readers are `hushed` and `holdsOf` (`rg "\.hush\b" src`), where `soft` behaves as `all` did for every other alarm.
- upgrade: no stored format changes. A merge that was quiet before this is told and shown once the board runs the new code.
- docs: `docs/board.md`, "Held, paused, snoozed, not active" and the sentence on rows of quiet braids.

## Verified

- A merge reaches the user with a snoozed question and on a queued braid, with and without a PM; under a hold, limit pause and snoozed programme nothing is sent and the mark stays; a row pushed before is cleared and pushed once more: `braid gate -- npm run test -- test/board-rows.test.ts`, 153 pass, 0 fail.
- Every cell of the needs table has the mark once and no row, and its need as named above: the same run. With `src` of c277e72f, the T3 question and long turn cells of the then table failed (12 cells).
- The new tests fail before the change: the same command with `src` of the parent commit, 47 pass, 7 fail (all seven tests of the first round).
- Every alarm's table holds: `braid gate -- npm run test -- test/board-climb.test.ts`, 111 pass, 0 fail.
- Type check: `npm run typecheck` on this head, exit 0.

## Assumed or not checked

- assumed: the rest of the suite passes; CI runs them.
- assumed: the quiet mark looks as a merge the PM still has (`red: false`, asserted in the test); not looked at on a running board.
