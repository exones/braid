# 0204/E: Docs: Board clicks are instant and never lost

## What changed

- `docs/board.md`: **Outgoing clicks** is a section of its own: how a click goes out, what the page keeps, the Outgoing line, what comes back and the list behind it. "Answer from the board", "Start and Merge on their way" and "Wakes" say what differs and link to it. The log of actions moved to "Actions and the session token".
- Three screenshots from the demo board (made-up data): [the list](../../../docs/design/board-screenshots/209-outgoing-list.png), [a card that came back](../../../docs/design/board-screenshots/210-came-back.png), [the phone](../../../docs/design/board-screenshots/211-phone-outgoing-list.png).
- The cases that don't hold, from the reports of 0204/C and 0204/D, stand where a reader meets them: an old click against a later hold, the order after a passed Hold, a lost note, "may have started" when T3 isn't running, a Start after Hold and Go, Merge and a recorded hold.
- Fixed statements that were untrue: a board answer "replies once the answer is recorded" (Wakes), the step log's `merge: send`, D0204.3's last sentence, and D0097.7 (the reply now comes before the record).
- Which clicks wait for a failing one, what two computers give, and which wakes a board with `--no-pause` sends are said as the code does them (the review's findings and suggestions, two rounds), and statements that held only for some kinds of click are limited to them.
- `docs/decisions.md`: why the click is saved first, why the agent isn't told before the record has it, why one list.

## Why

0204/A to D each added to the docs in turn; the whole read as four additions, with the general rules under "Answer from the board".

## Docs

| Doc | Result |
| --- | --- |
| `README.md` | updated: a click shows its result at once, what fails comes back |
| `docs/getting-started.md` | updated: the same, under "See the board" |
| `docs/cli.md` | updated: what `braid board --demo` shows in its outgoing list |
| `docs/board.md` | updated |
| `docs/autonomy.md` | unchanged |
| the CLI's help text | unchanged: no command changed |
| `docs/development.md` | unchanged |
| `docs/decisions.md`, `docs/decisions-history.md` | updated |
| `docs/braids-format.md` | updated: what an update does; the files and `Braid-Click:` were there |
| `docs/roadmap.md` | updated: braid 0204 as built |
| `docs/npm-distribution.md` | unchanged |

## Open

A limit already in `main`, documented and not fixed here: the board's Merge doesn't look at a hold that is on the record, only (new in 0204/D) at a Hold still on the outgoing list.

For later items:
- Merge on the board refuses a braid held on the record, as Start does.

Needs the user: none

## Impact

- docs: the files above and three screenshots.

## Verified

- Link check, `pwsh -NoProfile -File scripts/Test-DocsGate.ps1`: `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=3915`.
- Worker gate, `braid gate`, exit 0: `> tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`.
- The behaviour described was read in `src/board/outgoing.ts`, `src/board/launch-clicks.ts`, `src/board/outgoing-view.ts`, `src/commands/clicks.ts`, `web/src/sends.ts`, `mergeAsk` in `src/commands/board.ts` and `retryWakes` in `src/board/wake.ts`.
- Screenshots: `braid board --demo` after `npm run build`, in headless Edge with a home of its own, 1280×800 and 390×844; board and browser stopped afterwards.
- The tests: CI on the PR's final head.

## Assumed or not checked

- assumed: the cases that don't hold are as the reports of 0204/C and 0204/D say; those of 0204/C without a test are inferred there from the code, and none was reproduced here.
- assumed: T3 that isn't running makes both `thread start` and `thread list` fail, as 0204/D's report says; not tried against a real T3.
