# 0221 report

A coordinator that looked at a red check says so with `braid wait <id> "<why>" --until <time>`; the failed-checks alarm is off until then.

## What changed

- `src/board/model.ts`: an open timed wait (not a queued record) of the item or its braid, its time ahead, opened after the board first saw each red check fail, makes the alarm's condition false. The card carries `expected`: `Checks failed: verify · expected until 14:20: <why>`. The alarm's message names the command.
- `src/board/signals.ts`: `.braid/broke.json` gets the key `<id> red` (each check's first sighting), a check is kept while pending and dropped once it passes, the record when the PR is closed. A file without it takes the alarm's own first sighting.
- `web/src/App.tsx`: the quiet line on the card (also for a strand, closed or open). `Rows.tsx` is not touched.
- Docs: `docs/board.md` (Broke, Alarms climb), `docs/cli.md` (`wait`), `docs/decisions.md`, the `wait` help line.

A check that fails again after a re-run stays expected; once it has passed, its next failure is new.

For later items: none

Needs the user: none

## Verified

- Gate (`npm run typecheck` through `braid gate`): exit 0.
- New tests, `test/board-climb.test.ts` (name pattern `timed wait|^failed checks:`): 10 of 10 pass. With `src` and `web` of the base commit, 8 of the first 9 fail; the one that passes pins today's behaviour (a wait opened before the failure changes nothing). The tenth, for a check that passed and failed again, fails with `src` of 11c9f690.
- New test in `test/board-rows.test.ts` passes (with the two existing failed-checks cases, 3 of 3) and fails with the base code.
- `test/cli.test.ts` 7 of 7, `test/cli-wording.test.ts` 3 of 3, `npm run build`: exit 0.

## Assumed or not checked

- The quiet line was not looked at in a browser: type-checked and built only.
- The whole of `board-climb.test.ts` and `board-rows.test.ts` and the other suites: left to CI.

## Impact

- components: the board (the failed-checks alarm, a new quiet line on cards) and the `wait` help text of the CLI.
- data: a new key `<id> red` in `.braid/broke.json`; a file of today loads, and no other reader of the file looks at this suffix.
- docs: `docs/board.md`, `docs/cli.md`, `docs/decisions.md`.
- client communication: running coordinators and PMs learn the command from the alarm's message; no skill changed.
