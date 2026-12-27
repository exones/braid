# Report: 0204/C, moves, Hold and Release go out the same way

## What changed

- **Saved first.** Queue, Unqueue, Back to the queue, the order, To backlog, Undo drop, Hold, Release, Hold all and Go all save the click and reply at once. The board then does today's action in its thread, tries it again after a fault, and goes on after a restart. Drop and Close programme stay as they were.
- **Each write once.** Every commit of such a click names the click and the write (`Braid-Click: <id> <step>`), on the plan's branch and on the record. A board killed between two writes goes on after the last one made.
- **In order.** Clicks on one programme and its braids go one after the other; another programme's don't wait. A Release waits until the agents have heard the Hold before it, 30 seconds at most.
- **The card** stands in its new lane at once, dashed, "going out: position 3". A hold reads "Holding: 1 of 3 agents told" until every agent was told, and "Held" only then. A refused click puts the card back with the reason and OK; one not recorded after a minute, with the reason and Retry now.
- **The counts** in Working leave a moved card out, and it has no position there, until the record has it.
- **Offline**, a change of a line writes nothing and waits. The hold of one braid is recorded here and told, then pushed later.
- `endingsOf` in `test/board-outgoing-table.test.ts` fails when the request can't be read.

## Why

A move or a Release took seconds with nothing to see, was lost with a killed board or a lost network, and a Release could stop halfway: the braid placed in the line and still held.

## Screenshots

The demo beside the approved [frame 5](../mockups/outgoing.png). Desktop: [a hold with an agent not told and a Queue that came back](screens/desktop.png), [a queued card going out](screens/desktop-more.png). Phone: [all three](screens/phone.png). The demo's cards and the refused card's reason differ from the mockup's made-up ones. The mockup doesn't show the links to the threads not told yet.

## Validation

- Tests one file at a time and the type check: see Verified. CI runs the rest.
- Docs checked (`docs` in `BRAID.md`): updated `docs/board.md` (new "Moves on their way", Hold and Go, drag and drop, Outgoing clicks), `docs/braids-format.md`, `docs/decisions.md` (D0204.3, D0162.5) and its history. Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI help text, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- Size: about 990 added lines in 27 source files and 800 in tests, against "about 700 lines in 12 files".
- Gone from the page, because the reply comes before the action: the toast after a move, Hold or Go (also "GitHub didn't answer for 0012: held as if open"), "Go sent to N threads", "Starting…", and the dialog naming failed go texts. A go T3 refuses is named by an FYI, as before.
- A Release of a programme held only by records from before 0180, killed right after its write, comes back as "not held" though it was released.

For later items: none
Needs the user: none

## Impact

- components: the board page (cards, lanes, Hold, Hold all), the board's actions and its outgoing runner. Shared code: `NotNow` is a `UsageError`, so commands print the same words (`rg -l NotNow src`: `ghfailure`, `holding`, `switch`, `lane-moves`, `outgoing`, the action thread and worker). `liftLines` is used by `queue`, `holding`, `switch`, `lane-moves`. `holdProgramme` is also called by `commands/pauses.ts`; outside a click no step is written or looked up, so commands behave as before.
- data: `.braid/outgoing/` files with new `action` names; commits on `pm/<slug>` and `braid-records` made from the board carry a `Braid-Click: <id> <step>` line. Readers of either don't change.
- docs: the board page and the format, as listed above.
- client communication: the toasts after moves and Go are gone; the card says it.

## Verified

- Worker gate: `braid gate` (`npm run typecheck`), exit 0, no errors.
- Each action replies with runners that never answer, and the card stands where it goes; the PM's changes meanwhile; offline order; refused push; Hold then Release; an agent not reached and one told late; `--no-pause`; two boards: `test/board-moves-clicks.test.ts`, 26 pass, 0 fail.
- The same file on the base fails: the log, `Measured:`, 2026-12-27.
- A real board process killed before and after each write: `test/board-moves-kill.test.ts`, 9 pass, 0 fail. Known bad case (no look-up of the release's step): 7 pass, 2 fail, the log, `Measured:`, 2026-12-27.
- What the page shows, keeps and sends again: `test/board-moves-view.test.ts`, 5 pass; `test/board-switch-ui.test.ts`, 15 pass.
- No action leaves a synchronous `git` or `gh` on the board's thread, and all finish while its locks are held: `test/board-action-threads.test.ts`, 18 pass.
- Neighbours: `board-outgoing-table` 6, `board-outgoing-page` 16, `board-sends` 6, `board-held-ui` 5 pass, 0 fail.
- The first commits' CI run failed only in `test/board-action-threads.test.ts`, fixed since.
- Screens: `braid board --demo` in headless Edge with a home of its own, 1280×800 and 390×844; stopped afterwards.

## Assumed or not checked

- assumed: the new tests fail on `main` as on the base; only the base was run (`main` lacks 0204/A).
- assumed: T3 takes the texts as the fake T3 of the tests does; no hold was sent to real agents.
- assumed: dragging in a browser makes the call the tests make; no test drags in a real browser.
- inferred: "Only this braid" and Go all after a kill go on like a Release, from the shared steps; no kill test of their own.
