## What changed

The board now has the user's moves for the line, built to the approved mockups.

- **Back to the queue** on a started Working card puts the braid last in line. The card reads "Going back to the queue after this step · place 3", and its coordinator is told once to finish the step, start nothing and wait for the PM's continue. A move by the coordinator, the PM or a Go sends no such message.
- **Queued** shows started braids ("Started 1/3 · waits for the PM's “continue”"), a dashed card for a plan row with no braid ("P73 · not planned yet", "planning · 0041") that moves and unqueues like a braid card, and old records as "not in the line". Moving an old record on the board now writes it into the line (the finding from [#600's review](https://github.com/exones/braid/pull/600#issuecomment-7777558789)).
- **Go** returns a started braid of a running programme to the line (its place, else the front, one commit). The held card says where it was and where Go puts it. The coordinator's and PM's Go texts name the place. `braid release`, `braid resume`, Go all and the board's Go share the one path (`sendGo`).

## Why

Planning decisions 8 and 9 of [0171](../brief.md): a braid put back or released waits its turn and does not start by itself.

## Validation

- Worker gate, on a picked set of 55 test files: 669 tests, 668 passed, 0 failed, 1 skipped. The picker suggested every test (`src/cli.ts` and unclassified `web/` files), so I took the files that reach the changed modules, commands and Go texts, plus the CLI and web tests; CI runs the rest.
- New `test/board-line.test.ts` (8 tests): 7 fail on the code before this change, 1 pins behaviour that stays.
- Two expectations in `test/board-hold-go.test.ts` changed on purpose: the coordinator's Go text for a braid back in the line now says so.
- Built board on the mockups' test data: [1a](run/built-1a-back-to-the-queue.png), [1b](run/built-1b-after-this-step.png), [2](run/built-2-queued-lane.png), [3a](run/built-3a-held.png), [3b](run/built-3b-after-go.png) (`node run/screenshots.mjs` after `npm run build`). The user approved the mockups as shown (request mighty-parrot-xong, A).

## Differences from the mockups

- Cards keep today's buttons: a Queued card has Unqueue, Drop and Hold, and no Start. The mockups drew Start and left out Drop.
- In a Go of a braid back in the line, only the coordinator's text changes. Its other held threads get the usual go text and finish their step.

## Docs

Updated: `docs/board.md`, `docs/cli.md`, `docs/decisions.md` (D0171.5, D0171.6), the `release` help line in `src/cli.ts`. Checked and unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

Nothing blocking. The change is larger than the brief's estimate (about 400 lines in 8 files) because the row card and the lane counts reach the web page in several places.

For later items: a board screenshot for `docs/board.md` showing a row card and "Back to the queue" (the existing screenshots predate them).

Needs the user: none

## Impact

- components: the board gets the `requeue` action, row cards, the started Queued card and the coordinator message; `braid release`, `braid resume` and Go all put a started braid back in its programme's line.
- data: a Go may commit `queue <n> at the front (by a Go)` to `pm/<slug>`; a board move may write an old "not in the line" braid into `queue:`. No format change.
- upgrade: records from before 0171 read as before; ones with the same time now sort by braid id.
- docs: `docs/board.md`, `docs/cli.md`, `docs/decisions.md`, the `release` help line.
- client communication: none before 0171/C, which changes the skill text.

## Verified

- The gate passes with 669 tests, 668 pass, 0 fail, 1 skipped: `pwsh ./scripts/Verify.ps1 -Tests <55 files>`, exit 0 (2026-12-16).
- The new tests fail before the change: `node --test test/board-line.test.ts` on d516d2c0 gave 1 pass, 7 fail; with the change 8 pass.
- The built board matches the mockups' scenes: the five `run/built-*.png`.
- The user approved the mockups: log `Decided:` of 2026-12-16 (mighty-parrot-xong).

## Assumed or not checked

- assumed: the coordinator message works against a real T3 thread; it was tested with a fake T3 only.
- assumed: the toast and drag behaviour in a real browser; the screenshots show the cards, not a click or a drag.
- inferred: a board that was not running when a braid was put back sends no coordinator message (its first look is the baseline); the launch refusal of 0171/A still holds.
