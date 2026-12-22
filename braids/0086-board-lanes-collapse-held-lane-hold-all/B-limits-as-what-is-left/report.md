# 0086/B report: limits as what is left

## What changed

- `limits:` in `BRAID.md` takes the percent **left** at which agents hold (`session: 3% left`; `%` optional; `0` to `99`). Defaults are `10% left` for session and weekly, the same behaviour as before. The old bare number still means percent used, read as `100 - n` left. No `BRAID.md` was edited.
- `braid limits` prints each window as left, `holds at N% left` and `HOLDS`, as frame 9d; the reason lines say left. For the old form it adds one line: `note: BRAID.md limits uses the old form (percent used), read as percent left; write instead: session: 3% left and weekly: 5% left`.
- `--json` keeps `usedPercent`, `threshold`, `limits.session` and `limits.weekly` as percent used and adds `leftPercent`, `thresholdLeft`, `sessionLeft`, `weeklyLeft`, `oldForm` (the keys written the old way) and `note`. The `reason` string now says left.
- Board: chips on one line (`S 82% · W 40%`) with a bar under each number that shrinks to the threshold tick; only the window concerned turns amber or red, and all are sky while paused. The tooltip and panel say left. Pause marks, the weekly Needs You text, pushes and the resume message say `N% left`; "back under its threshold" now reads "back above".
- qap7: the chip's window and resume time come from the same pause, the one that resumes first, in one project and merged.
- 7ija: the module comment of `src/board/limits.ts` says the board acts in `src/board/steerer.ts`.

## Why

The user wants to see how much is left, not how much is spent (the braid brief, "Already decided"; mockups 0086/A frame 9, Q5 A).

## Validation

- `npm run verify` passed: 997 tests, 996 pass, 1 skipped, 0 fail; about 31 min.
- New tests: both forms and bad values; the verdict just above, at and just below the threshold in both forms, float noise and `0% left`; the note and `--json`; chip text, meter share, tick, colour and tooltip; qap7 in one project and merged. Nine older expectations changed only because the texts now say left.
- Looked at a demo board (spare port, temporary home) in headless Edge: header chips, limits panel and the phone strip match frame 9a and 9c. Screenshots in `~/.braid/artifacts/agento/0086/`.

## Docs

Updated: `docs/board.md`, `docs/cli.md`, `docs/getting-started.md`, `docs/braids-format.md`. Unchanged and still true: `README.md`, `docs/autonomy.md`, the CLI help in `src/cli.ts`. The decisions record and the board's screenshots (`docs/design/board-screenshots/110` to `112` still show percent used) are 0086/I's by its brief.

## Open

- A project that reads `braid limits` text by its old shape (`22% of 90%`, `OVER`) would see the new one; nothing in this repository parses it (`braid launch` uses the exit code).

For later items: 0086/I retakes the limits screenshots 110 to 112 and records the "left" thresholds and the old form in `docs/decisions.md`.

Needs the user: none.
