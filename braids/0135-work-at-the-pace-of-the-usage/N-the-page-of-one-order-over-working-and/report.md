# 0135/N: the page of one order over Working and Queued

## What changed and why

The page now shows who goes back to the queue first when too many braids are at work, and lets the user choose the rule.

- **Usage panel:** "Too many at work: who goes back first?" (Started first, Closest to done) above the providers. It posts the new action `pace-goes-back`, which writes only that rule in `pace.json` (`src/board/goes-back.ts`).
- **Working:** grouped by programme, sorted by the rule, positions from 1 per programme, "N at work, M waiting" over the lane and per programme against its limit, small fixes apart (a PM's live check of a braid counts as at work, and its card says so), "Goes back after this step" on the cards the pace marked (only with the mode `on`). The order's facts and "at work" come from the server (`src/board/rank.ts`, with the tick's own `rankOf`); the sorting and counting are in `src/board/working.ts`, the lane in `web/src/Working.tsx`.
- **Queued:** a held braid of the line stands dimmed at its own position and isn't counted; the fold is gone.
- **Words:** the back line, the held note, the hold dialog and "joins at position N" say "position"; "place" stays the pace's word.
- **Even use:** one calculation (`evenUse`, `src/board/pace-view.ts`) for a diamond on each chip's bars, both windows' words in the chip's tooltip, and an "even use" line on the week's chart. It only shows.
- **From 0135/K's re-check:** kept places are worked out only with the mode `on`, once; a place is named as kept also between the merge and the `done` record; a failed launch gives its programme's turn back; a count for which the pace was turned on halfway only measures.

## Pictures

Approved (`../K-one-order-over-working-and-queued/mockups/round-3/`) against built, on made-up data:

| Approved | Built, in `docs/design/board-screenshots/` |
|---|---|
| `working-started-first.png` | `201-working-started-first.png` |
| `working-closest-to-done.png` | `202-working-closest-to-done.png` |
| `working-phone.png` | `203-working-phone.png`, `204-queued-held-phone.png` |
| `setting-desktop.png` | `205-who-goes-back-setting.png` |
| `setting-phone.png` | `206-who-goes-back-setting-phone.png` |
| none (even use) | `207-chip-even-use.png`, `208-chip-even-use-phone.png`, the chart in 205 and 206 |

Differences:

- "My order" is left out everywhere, as decided.
- The Queued note says "0215 and 0219 join the queue when they go back", not "join the front of the queue": a marked braid goes behind the started braids in its line that the rule puts higher (201).
- A card stopping for a hold has no "Back to the queue", as the brief says; the picture shows one.
- A story (no strands) says "1 strand left" under closest to done (202).
- Cards keep what the page already shows and the pictures leave out: the programme chip, "▸ strands", the strand marks, the pause and drop buttons (201).
- A braid whose card already says why it waits (its waits badge) has no second "waiting" line.
- With the pace only measuring, the panel still says "Only measuring: nothing waits today.", not "nothing waits or goes back" as the setting picture's caption has it: the page's existing line is unchanged.
- Not in the pictures: the even use diamond and line (205 to 208), and "1 small fix" in the counts (201).

## Validation

The worker gate and the test files of the changed modules, one at a time (Verified). CI on the PR's final head is the proof for the full suite on both systems.

## Docs

- Updated: `docs/board.md` (Working, Queued, held braids, headings, the chip, the setting, the action, pictures), `docs/cli.md` (the setting on the page, the kept place), `docs/decisions.md` (D0135.11; D0170.1, D0180.7 and D0180.8 marked changed), `docs/roadmap.md` (the fold), the picture of the opened fold (175) removed.
- Unchanged, checked: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/braids-format.md` (`pace.json` keeps its format), `docs/npm-distribution.md`.

## Open

- One run of `test/board.test.ts` failed once with `read ECONNRESET` ("serves the built page"); the next run passed 11/0.
- `braid pace` (CLI) reads no GitHub data, so between a strand's merge and its `done` record only the board names the kept place.
- In another listed project, a strand's merge is known to the board only after that project's own first limits computation since the board started.

Decisions: the user's (brief, "Already decided"). Mine: the order's facts are worked out on the server, so `model.ts` only got two optional fields; the queued note's wording above.
For later items: `src/board/lane-moves.ts` is unchanged. Shared files changed: `src/board/model.ts` (`rank`, `atWork`, `pmCheck` on a card, `pmChecked`, the held note's words), `web/src/App.tsx` (the Working lane, the card's position and lines, the Queued badge; the old "waiting for the PM #N of M" line is gone), `docs/board.md`. `HeldFold`, `keepWords` and `workingOrder` no longer exist. The toasts of the commands the page runs (a queue or order move, a release putting a braid back) still say "place"; they are the CLI's own output.
Needs the user: none

## Impact

- components: the board only (its page, one action `pace-goes-back`, two optional card fields); `braid launch` gives a programme's turn back after a failed launch; the tick acts as `on` only when the mode was `on` for the whole count.
- data: `pace.json` keeps its format; the page can now write `settings.goesBack`, and nothing else.
- docs: `docs/board.md`, `docs/cli.md`, `docs/decisions.md`, pictures 201 to 208.
- client communication: none for skills; the board's users see the new Working order.

## Verified

- Worker gate: `braid gate` (`npm run typecheck`) exit 0 on the final code.
- After the review's fixes, run one at a time, passed/failed: board-working 13/0, board-switch-ui 15/0, board-pace-ui 7/0, board-limits 14/0, pace-goes-back 24/0, pace-gate 12/0, pace-tick 39/0, board 11/0 (second run), lanes 19/0, held-lane 13/0, line 11/0, board-held-ui 5/0, board-hold-toasts 4/0, board-card-chip 5/0, board-page-small-faults 9/0.
- The claims of a launch made while the pace is turned on during a count stay: `test/board-working.test.ts`, "turned on halfway"; it failed before the fix.
- The radio keeps the chosen value through a slowed board read and goes back on a refusal: clicked in headless Chrome on the temporary board, the checked value sampled every 10 ms.
- Test files at the first push, one at a time with `braid gate -- npm run test -- test/<file>`, passed/failed: board-working 13/0, board-switch-ui 15/0, board-pace-ui 7/0, board-pace 11/0, board-pace-read 1/0, board-limits 14/0, pace-goes-back 24/0, pace-gate 12/0, pace-tick 39/0, pace-refresh 10/0, pace-work 10/0, launch 42/0, board-held-ui 5/0, board-card-chip 5/0, board-hold-toasts 4/0, board-page-small-faults 9/0, board-page-token 13/0, board-questions 17/0, board-t3-requests 13/0, board-line 25/0, board-queue 13/0, board-lane-moves 6/0, board 11/0, board-snapshot 7/0, board-sprinter 2/0, board-tree 4/0, held-lane 13/0, programme-card-words 8/0, programme-switch 36/0, board-filter 12/0, board-promote 9/0, metrics-page 9/0, board-unblocks 7/0, board-question-first 9/0, board-release-last-word 21/0, board-actions 8/0, board-service 21/0, board-action-refusals 4/0, board-tailnet 31/0.
- The rule can be changed and nothing else can: `test/board-working.test.ts`, "the action writes the rule and nothing else" (both values; an unknown value, another setting and the mode refused) and "on the board the action needs the guard's headers".
- Working's order and marks: the same file, both rules, and no mark with the pace only measuring.
- The counts and no braid in two lanes: the same file (an agent at work, only CI, a timed wait, a braid in the line, a held braid of the line, a small fix) and `test/board-switch-ui.test.ts`. A braid with all its strands merged and nothing running reads waiting.
- Even use at the window's start, middle and end and with an unknown start or reset: the same file.
- K's four points: `test/board-working.test.ts` ("a launch that fails", "a kept place", "a count for which the pace was turned on halfway").
- The page on a phone and a desktop, the radio posting to the action: screenshots 201 to 208, taken from the built page in headless Chrome over a demo board on its own port with a temporary home and replaced card data.

## Assumed or not checked

- assumed: the screenshots' cards are replaced data over the demo board, so they show the page, not the server's facts; those are covered by the tests.
- assumed: the browser clicks went to the picture proxy, not to a real `pace.json`; the write is covered by the HTTP test.
- assumed: the full suite on Windows and Ubuntu passes; CI on the final head decides.
