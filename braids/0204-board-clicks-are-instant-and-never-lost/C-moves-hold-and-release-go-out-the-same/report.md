# Report: 0204/C, moves, Hold and Release go out the same way

## What changed

- **Saved first.** Queue, Unqueue, Back to the queue, the order, To backlog, Undo drop, Hold, Release, Hold all and Go all save the click and reply at once. The board then does today's action in its thread, tries it again after a fault, and goes on after a restart. Drop and Close programme stay as they were.
- **Each write once.** Every commit of such a click names the click and the write (`Braid-Click: <id> <step>`), on the plan's branch and on the record. A board killed between two writes goes on after the last one made.
- **In order.** Clicks on one programme and its braids go one after the other; another programme's don't wait. A Release waits until the agents have heard the Hold before it, 30 seconds at most; past that the order of the texts isn't sure, the end and the last text are.
- **A Hold passes what can't go out.** Without a network or with a refused push, the Hold of a braid and Hold all are recorded here and told at once, whatever waits before them. An earlier Release, Go all, "Only" or move off Held has one try first. The end is the one the clicks give in order: over a hold the older click would have ended, the Hold is a new one, later than every "Only", with its own words, its agents told; the older click leaves on what a later Hold holds and does the rest. The [brief](brief.md) has the table of pairs. A programme's Hold is tried first too, but has to reach `origin` (0180).
- **An old click undoes no later Hold.** A Release kept in the browser could arrive after a newer Hold and end it. The page now says how old a kept click is, and the board refuses one that would end a hold made since: "Not released: 0412 was held again after this click".
- **No go is lost.** Everybody a release is for is noted as owed before it is written, so a board killed after it still tells them: also a thread that recorded the hold itself, and on a board with `--no-pause`.
- **The card** stands in its new lane at once, dashed, "going out: position 3". A hold reads "Holding: 1 of 3 agents told" until every agent was told, and "Held" only then; the cards and the programme that a hold covers say "Holding for …" too. A refused click puts the card back with the reason and OK; one not recorded after a minute, with the reason and Retry now.
- **In Working** a moved card has no position until the record has it. The counts take it like every card, by whether its agents run.
- **Notes.** "GitHub didn't answer for 0012: held as if open" and "0012 is done: its hold is cleared, nothing to start" stay on the card with OK, not in red, and in the Outgoing list; for Hold all and Go all, which have no card, as an FYI.
- **Clicks kept in the browser** are sent again one after another per project, in the order they were made. One without a reply holds the later ones back for three rounds at most, a refused one not at all.
- **Offline**, a change of a line writes nothing and waits.
- `endingsOf` in `test/board-outgoing-table.test.ts` fails when the request can't be read.

## Why

A move or a Release took seconds with nothing to see, was lost with a killed board or a lost network, and a Release could stop halfway: the braid placed in the line and still held.

## Screenshots

The demo beside the approved [frame 5](../mockups/outgoing.png). Desktop: [a hold with an agent not told and a Queue that came back](screens/desktop.png), [a queued card going out](screens/desktop-more.png). Phone: [all three](screens/phone.png). A note: [desktop](screens/desktop-note.png). The demo's cards and the refused card's reason differ from the mockup's made-up ones; its note stands on a Working card, where a real one would be on a card shown Done. The mockup doesn't show the links to the threads not told yet.

## Validation

- Tests one file at a time and the type check: see Verified. CI runs the rest.
- Docs checked (`docs` in `BRAID.md`): updated `docs/board.md` (new "Moves on their way", Hold and Go, drag and drop, Outgoing clicks), `docs/braids-format.md`, `docs/decisions.md` (D0204.3, D0162.5) and its history. Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI help text, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- Size: about 1570 added lines in 30 source files and 1390 in tests, against "about 700 lines in 12 files".
- Gone from the page, because the reply comes before the action: the toast after a move, Hold or Go , "Go sent to N threads", "Starting…", and the dialog naming failed go texts. A go T3 refuses is named by an FYI, as before.
- A Release of a programme held only by records from before 0180, or of a braid's own hold that only this computer's record from before the upgrade has, killed right after its write, comes back as "not held" though it was released.
- After a passed Hold, the order at the front of the line can differ among braids that work (brief, "What may differ").
- A board restarted between a kept Hold and a kept Release that were pressed in that order can refuse the Release, as it knows the Hold by its record's time only: the braid stays held and the card says why.
- A plan held by hand with no time (`state: held`), or a programme held only by records from before 0180: after a passed "Only", a Hold of that braid leaves it under the programme's hold too.
- `board-moves-pairs` runs in full on Ubuntu; on CI's Windows machines only the 11 cells with a path of their own, since each plays the clicks twice.
- A note is lost when the board is killed between the click's write and the note's save.
- Hold all has no card: "n of m agents told" shows on the cards it covers and in the Outgoing list.

For later items: none
Needs the user: none

## Impact

- components: the board page (cards, lanes, Hold, Hold all), the board's actions and its outgoing runner. Shared code: `NotNow` is a `UsageError`, so commands print the same words (`rg -l NotNow src`: `ghfailure`, `holding`, `switch`, `lane-moves`, `outgoing`, the action thread and worker). `liftLines` is used by `queue`, `holding`, `switch`, `lane-moves`. `holdProgramme` is also called by `commands/pauses.ts`; outside a click no step is written or looked up, so commands behave as before. `holdAll`, `holdBraid`, `holdProgramme`, `releaseProgramme` and `letOnly` got optional arguments that only the board's actions pass (`rg "holdAll\(|holdBraid\(|holdProgramme\(|releaseProgramme\(|letOnly\(" src`: `holding`, `commands/pauses.ts`). In `holdrecord.ts` an event that names what it is `despite` no longer also counts as despite Hold all for the hold before it; `letRun` always named every switch, so stored files read as before.
- data: `.braid/outgoing/` files with new `action` names, a state `noted` and the fields `note`, `passed` and `over`, and `clicked` in a body; `holds/all.json` can get a release and a hold in one commit, and a braid's hold file an "Only" and a hold, both in the events it has; `.braid/hold-delivery.json` gets more owed goes, in the shape it has; commits on `pm/<slug>` and `braid-records` made from the board carry a `Braid-Click: <id> <step>` line. Readers of either don't change.
- docs: the board page and the format, as listed above.
- client communication: the toasts after moves and Go are gone; the card says it.

## Verified

- Worker gate: `braid gate` (`npm run typecheck`), exit 0, no errors.
- Each action replies with runners that never answer, and the card stands where it goes; the PM's changes meanwhile; offline order; refused push; Hold then Release; an agent not reached and one told late; `--no-pause`; two boards: `test/board-moves-clicks.test.ts`, 26 pass, 0 fail.
- The same file on the base fails: the log, `Measured:`, 2026-12-27.
- A real board process killed before and after each write: `test/board-moves-kill.test.ts`, 12 pass, 0 fail. Known bad cases: no look-up of the release's step, 2 fail (the log, `Measured:`, 2026-12-27); no owed goes before the release, the 3 new cases fail (the log, `Measured:`, 2026-12-28).
- What the page shows, keeps and sends again: `test/board-moves-view.test.ts`, 9 pass; `test/board-switch-ui.test.ts`, 15 pass.
- No action leaves a synchronous `git` or `gh` on the board's thread, and all finish while its locks are held: `test/board-action-threads.test.ts`, 18 pass.
- Neighbours: `board-outgoing-table` 6, `board-outgoing-page` 16, `board-sends` 6, `board-held-ui` 5 pass, 0 fail.
- A Hold that passes, offline and refused, notes, the 30-second limit: `test/board-moves-passed.test.ts`, 27 pass, 0 fail.
- Every pair of the brief's table, played in order and passed: `test/board-moves-pairs.test.ts`, 34 pass, 0 fail. It finds differences: its first run failed 13 of 30 (the log, `Measured:`, 2026-12-28).
- CI at 9d3d3078, the head before this round: all green.
- Neighbours of the release and the list: `board-hold-all` 48, `board-hold-go` 25, `board-lane-moves` 6, `board-line` 25, `board-outgoing` 29, `board-release-last-word` 21, `board-tap` 16, `hold-record` 11, `line` 11, `lookup-bound` 74, `programme-switch` 36, `sprinters` 12, `backlog-signed` 1, `board-answer-refused` 7, `cli-wording` 3 pass, 0 fail.
- The first commits' CI run failed only in `test/board-action-threads.test.ts`, fixed since.
- Screens: `braid board --demo` in headless Edge with a home of its own, 1280×800 and 390×844; stopped afterwards.

## Assumed or not checked

- assumed: the new tests fail on `main` as on the base; only the base was run (`main` lacks 0204/A).
- assumed: T3 takes the texts as the fake T3 of the tests does; no hold was sent to real agents.
- assumed: dragging in a browser makes the call the tests make; no test drags in a real browser.
- inferred: "Only this braid" and Go all after a kill go on like a Release, from the shared steps; no kill test of their own.
