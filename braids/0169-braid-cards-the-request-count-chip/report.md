# 0169 Braid cards: the request count chip

## What changed

- A braid card (lanes and Done rows, Details on or off) shows its open requests, its own and its strands', as the 0166 count chip instead of request text. A click opens the Questions panel filtered to the braid (`?qbraid=`). The card's Merge buttons are gone: Merge is on the request in the panel (the item's page keeps its own).
- Lines that are no request stay: failing checks, a stall, a broken wait, the waits, holds and the PM's "is handling" line. The PM line in its forwarded and FYI forms is a request to the user, so the chip counts it instead.
- A line under a request (a long turn, a broken wait) is shown as what it is: no "Question:" prefix with Details off (only a PR to merge keeps "Review:"), and it names its strand with Details on (the board now records the strand on the lines under a braid card's headline, `src/board/model.ts`).
- The chip wraps inside a narrow lane instead of spilling out, and no longer opens the card when clicked.
- The programme card's `Next` is one clamped line that expands on a click. The phone's Needs-you programme cards showed no `Next` line, though the approved `p-cards` mockup draws one; they now do. The compact Working rows on the phone keep none.
- `braid check --plan` warns on stderr when `next` is over 120 characters and still passes; help, `docs/cli.md` and `docs/braids-format.md` say so.
- The Done lane's All / Merged / Dropped filter wraps inside its lane.

## Why

The user's approved 0166 design (one chip per card, no request text), and two small card fixes the PM asked for with it.

## Screenshots (demo board)

- Desktop, 1920 px: chips, the panel filtered to 0004, the Done filter and the clamped `Next`: [run/d-cards-panel-done.png](run/d-cards-panel-done.png)
- Desktop, `Next` expanded: [run/d-next-expanded.png](run/d-next-expanded.png)
- Phone: [run/p-cards.png](run/p-cards.png), [run/p-next.png](run/p-next.png), [run/p-next-expanded.png](run/p-next-expanded.png)

The demo's `next` was lengthened only for these shots and reverted.

## Docs

Updated: `docs/board.md`, `docs/cli.md`, `docs/braids-format.md`, `docs/roadmap.md` (the braid-card chip line), `docs/decisions.md` (D0166.1). Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/npm-distribution.md` (nothing in them describes these).

## Open

The reviewer saw the `Next` clamp test fail once (`useState` of null, a React hooks error) and pass about ten times after; it has not shown here or in Ubuntu CI, and the cause is not known.

Review at 3ea69632: one blocking finding (the line under a request), fixed.

For later items: none

Needs the user: none

## Impact

- components: the board model (`Need.who` is now set on the lines under a braid card's headline; its readers, `marks.ts` and the cards, don't read it there except to name the strand); the board's braid cards, programme cards and Done lane; `RequestChip` (also on programme cards: it now wraps and stops the click's propagation); `braid check --plan` output.
- docs: `docs/board.md`, `docs/cli.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/decisions.md`; the `check` help line.
- client communication: the README is unaffected; users see the new card look.

## Verified

- One chip per braid card, counted as the panel's `?qbraid=` filter selects, with its target, in every lane and Details on or off, no request text: `test/board-card-chip.test.ts` (requests on two strands).
- The test fails when the card counts its own data: log, `Measured:`, 2026-12-16 (1 fail, 2 pass; restored, 3 pass).
- `Next` clamped until a click: the screenshots above, desktop and phone, and `test/board-card-chip.test.ts`.
- 121 characters warn with exit 0, 120 are silent: `test/programme-close.test.ts`.
- The Done filter inside the lane at 1920 px: `run/d-cards-panel-done.png`; measured group right edge 1254 px, lane right edge 1264 px.
- Gate: `npm run verify -- -Tests <15 files>` passed (typecheck, build, 127 tests, 127 pass, 0 fail). The picker suggested every test (shared and unclassified web files); I ran the ones that reach the change: the new card test, board-questions, board-filter, board-merge, board, board-projects, board-copy, board-tree, md, programmes, programme-close, plan-queue, cli, startup-modules, check-changed. CI runs the rest.

- After the review fix: `test/board-card-chip.test.ts` (a line under a request, Details on and off) and `test/long-turn.test.ts` (another strand's long turn names its strand); `npm run verify -- -Tests <9 files>`: 102 tests, 102 pass (card chip, long-turn, held-lane, board-remind, board, board-questions, programmes, programme-close, md).

## Assumed or not checked

- not checked: why the `Next` test once failed for the reviewer.
- assumed: the chip's click works in a real browser on the card's other lanes as it did on the one clicked (0004, `aria-pressed` true, panel filtered).
- not checked: a real phone device; the phone shots are a 390 px wide viewport.
