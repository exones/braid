# Report: 0204/C, moves, Hold and Release go out the same way

## What changed

- **Saved first.** Queue, Unqueue, Back to the queue, the order, To backlog, Undo drop, Hold, Release, Hold all and Go all save the click and reply at once. The board then does today's action in its thread, tries it again after a fault, and goes on after a restart. Drop and Close programme stay as they were.
- **Each write once.** Every commit of such a click names the click and the write (`Braid-Click: <id> <step>`), on the plan's branch and on the record. A board killed between two writes goes on after the last one made.
- **In order.** Clicks on one programme and its braids go one after the other; another programme's don't wait. A Release waits until the agents have heard the Hold before it, 30 seconds at most; past that the order of the texts isn't sure, the end and the last text are.
- **A Hold passes what can't go out.** Without a network or with a refused push, the Hold of a braid and Hold all are recorded here and told at once, whatever waits before them. An earlier Release, Go all, "Only" or move off Held has one try first. The end is the one the clicks give in order: over a hold the older click would have ended, the Hold is a new one, later than every "Only", with its own words, its agents told; the older click leaves on what a later Hold holds and does the rest. The [brief](brief.md) has the table of pairs. A programme's Hold is tried first too, but has to reach `origin` (0180).
- **An old click undoes no later Hold.** A Release kept in the browser could arrive after a newer hold and end it. The page now says how old a kept click is, and the board refuses one that would end a hold made since, by a click, the PM or a terminal: "Not released: 0412 was held again after this click". The same for a click that waited on the board while the PM or a terminal held. See "What an old click is compared with".
- **No go is lost.** Everybody a release is for is noted as owed before it is written, so a board killed after it still tells them: also a thread that recorded the hold itself, and on a board with `--no-pause`.
- **The card** stands in its new lane at once, dashed, "going out: position 3". A hold reads "Holding: 1 of 3 agents told" until every agent was told, and "Held" only then; the cards and the programme that a hold covers say "Holding for …" too. A refused click puts the card back with the reason and OK; one not recorded after a minute, with the reason and Retry now.
- **In Working** a moved card has no position until the record has it. The counts take it like every card, by whether its agents run.
- **Notes.** "GitHub didn't answer for 0012: held as if open" and "0012 is done: its hold is cleared, nothing to start" stay on the card with OK, not in red, and in the Outgoing list; for Hold all and Go all, which have no card, as an FYI.
- **Clicks kept in the browser** are sent again one after another per project, in the order they were made. One without a reply holds the later ones back for three rounds at most, a refused one not at all.
- **Offline**, a change of a line writes nothing and waits.
- `endingsOf` in `test/board-outgoing-table.test.ts` fails when the request can't be read.

- **A hold text has the words of the hold it is for.** The board could send the older hold's words when a new hold replaced it while the text was being prepared (`src/board/steerer.ts`); it now takes them from the hold as read just before each send.
- **A programme's Hold tried again** no longer takes the commit that lifts its braids' "waits" for its own (`src/board/switch.ts`).

## What an old click is compared with

`overtaken` (`src/board/move-clicks.ts`) compares three facts:

1. When the click was pressed: when it came to the board, less the age the page gives if it waited there.
2. When each hold it would end was made: its time on the record.
3. The exceptions to 2, kept with the click (`holds`): a hold that a known Hold click made counts by that click's press; a hold that was on the board when a click pressed now came is older than that click.

It is checked when a kept click arrives, and for every click on the freshly fetched branches when it goes out. What a later Hold that passed the click holds is left out: the click's action leaves that on and does the rest.

`test/board-moves-late.test.ts` plays 19 rows (a braid's Release, a programme's Release, Go all, "Only this braid", Queue at 1 off Held; against a hold of the braid, of its programme, of everything, of another programme) in every order they can meet: 148 cases, each with its end stated. Go all against another programme is left out, as everything is under Hold all then.

| Case | What happens |
|---|---|
| A Hold on the board passed the click, pressed now or kept | Holds: the Hold stays, the click does the rest (table). A kept one was refused until this round |
| It was passed, then released and held anew by the PM or a terminal | Holds: that hold stays too (table) |
| The click waits on the board, and the PM or a terminal holds meanwhile | Holds: refused, "held again after this click" (table). One pressed now ended that hold until this round |
| A kept click arrives after the hold, by a click or from outside | Holds: refused (table) |
| The hold isn't one the click would end | Holds: the click does what it is for (table) |
| The board just started, nothing read yet | Holds: the click is taken, then checked when it goes out (tested) |
| A hold made since the board's last read | Holds for a kept click, by the second check (tested). A click pressed now, after that hold but with the card still showing the older one, ends it: it was pressed later |
| The board restarts while a Release waits | Holds: the Release has the known holds in its file (tested) |
| A click pressed now, of a hold without a time or from a computer whose clock is ahead | Holds: it is released (tested) |
| A kept click, of a hold written by hand without a time | Counts as made now: refused; sent again, it is a press of now |
| The finished Hold click is forgotten (restart, too many finished, another board on the computer removed its file, killed between the hold and the note) | Doesn't hold: the hold counts by its time on the record, so a kept Release pressed after a kept Hold can be refused. The braid stays held and the card says why |
| A hold made on another computer whose clock is wrong, not on the board when the click came | Doesn't hold: with that clock behind, an old click can end the hold; with it ahead, a click pressed after it can be refused |
| Two devices whose clocks differ | Holds for clicks: the page sends an age, not a time. The time a click takes to arrive makes it look that much later |
| A Hold and a Release kept on two devices | They count by when they were pressed once the Hold is out. A Hold that finds the Release waiting on the board passes it, whichever was pressed first: held is the safe side |
| Two tabs | Holds: they share the kept clicks, and each click has its own id and age |

The rows without "(table)" or "(tested)" are inferred from the code.

## Why

A move or a Release took seconds with nothing to see, was lost with a killed board or a lost network, and a Release could stop halfway: the braid placed in the line and still held.

## Screenshots

The demo beside the approved [frame 5](../mockups/outgoing.png). Desktop: [a hold with an agent not told and a Queue that came back](screens/desktop.png), [a queued card going out](screens/desktop-more.png). Phone: [all three](screens/phone.png). A note: [desktop](screens/desktop-note.png). The demo's cards and the refused card's reason differ from the mockup's made-up ones; its note stands on a Working card, where a real one would be on a card shown Done. The mockup doesn't show the links to the threads not told yet.

## Validation

- Tests one file at a time and the type check: see Verified. CI runs the rest.
- Docs checked (`docs` in `BRAID.md`): updated `docs/board.md` (new "Moves on their way", Hold and Go, drag and drop, Outgoing clicks), `docs/braids-format.md`, `docs/decisions.md` (D0204.3, D0162.5) and its history. Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI help text, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- Size: about 1680 added lines in 31 source files and 1860 in tests, against "about 700 lines in 12 files".
- Gone from the page, because the reply comes before the action: the toast after a move, Hold or Go, "Go sent to N threads", "Starting…", and the dialog naming failed go texts. A go T3 refuses is named by an FYI, as before.
- A Release of a programme held only by records from before 0180, or of a braid's own hold that only this computer's record from before the upgrade has, killed right after its write, comes back as "not held" though it was released.
- After a passed Hold, the order at the front of the line can differ among braids that work (brief, "What may differ").
- "Only this braid" and Go all, both passed by Hold all: the braid, still held, gets a place in the line that it wouldn't have if the clicks had gone in turn. Known, left so and pinned by its test.
- The two cases marked "Doesn't hold" above: a forgotten Hold click, and a hold from a computer whose clock is wrong.
- A plan held by hand with no time (`state: held`), or a programme held only by records from before 0180: after a passed "Only", a Hold of that braid leaves it under the programme's hold too.
- `board-moves-pairs` runs in full on Ubuntu; on CI's Windows machines only the 11 cells with a path of their own, since each plays the clicks twice.
- A note is lost when the board is killed between the click's write and the note's save.
- Hold all has no card: "n of m agents told" shows on the cards it covers and in the Outgoing list.

For later items: none
Needs the user:
- process: at the final PR: `test/board-hold-toasts.test.ts` is deleted, because the toasts it tested are gone from the page; the card says it instead.
- process: at the final PR: CI's Windows machines run only 11 of the 34 pair cases in `test/board-moves-pairs.test.ts` (Hold passing an earlier click), and only 8 of the 148 cases in `test/board-moves-late.test.ts` (an old click against a later hold; each click, each kind of hold and each order at least once), because git is slow there; Ubuntu runs all 34 and all 148.

## Impact

- components: the board page (cards, lanes, Hold, Hold all), the board's actions and its outgoing runner. Shared code: `NotNow` is a `UsageError`, so commands print the same words (`rg -l NotNow src`: `ghfailure`, `holding`, `switch`, `lane-moves`, `outgoing`, the action thread and worker). `liftLines` is used by `queue`, `holding`, `switch`, `lane-moves`. `holdProgramme` is also called by `commands/pauses.ts`; outside a click no step is written or looked up, so commands behave as before. `holdAll`, `holdBraid`, `holdProgramme`, `releaseProgramme` and `letOnly` got optional arguments that only the board's actions pass (`rg "holdAll\(|holdBraid\(|holdProgramme\(|releaseProgramme\(|letOnly\(" src`: `holding`, `commands/pauses.ts`). In `holdrecord.ts` an event that names what it is `despite` no longer also counts as despite Hold all for the hold before it; `letRun` always named every switch, so stored files read as before.
- data: `.braid/outgoing/` files with new `action` names, a state `noted` and the fields `note`, `passed`, `over`, `made` and `holds`, and `clicked` in a body; `holds/all.json` can get a release and a hold in one commit, and a braid's hold file an "Only" and a hold, both in the events it has; `.braid/hold-delivery.json` gets more owed goes, in the shape it has; commits on `pm/<slug>` and `braid-records` made from the board carry a `Braid-Click: <id> <step>` line. Readers of either don't change.
- docs: the board page and the format, as listed above.
- client communication: the toasts after moves and Go are gone; the card says it.

## Verified

- Worker gate: `braid gate` (`npm run typecheck`), exit 0, no errors.
- Each action replies with runners that never answer, and the card stands where it goes; the PM's changes meanwhile; offline order; refused push; Hold then Release; an agent not reached and one told late; `--no-pause`; two boards: `test/board-moves-clicks.test.ts`, 26 pass, 0 fail.
- The same file on the base fails: the log, `Measured:`, 2026-12-27.
- A real board process killed before and after each write: `test/board-moves-kill.test.ts`, 12 pass, 0 fail. Known bad cases: no look-up of the release's step, 2 fail (the log, `Measured:`, 2026-12-27); no owed goes before the release, the 3 new cases fail (the log, `Measured:`, 2026-12-28).
- What the page shows, keeps and sends again: `test/board-moves-view.test.ts`, 9 pass; `test/board-switch-ui.test.ts`, 15 pass.
- No action leaves a synchronous `git` or `gh` on the board's thread, and all finish while its locks are held: `test/board-action-threads.test.ts`, 18 pass.
- Neighbours: `board-outgoing-table` 6, `board-outgoing-page` 16 pass, 0 fail; before this round, whose changes don't reach them, `board-sends` 6, `board-held-ui` 5.
- A Hold that passes, offline and refused, notes, the 30-second limit: `test/board-moves-passed.test.ts`, 35 pass, 0 fail. Among them the kept clicks against holds made without a click, another programme's hold, no first read, a restart, and a programme's Hold tried again.
- The pairs of the brief's table: `test/board-moves-pairs.test.ts`, 34 pass, 0 fail: 30 pairs with the same end, 1 with the known difference in the line, 3 with the Hold taken back. Each play proves that the older clicks weren't made when the Hold went. It finds faults: with these checks and the old `steerer.ts`, 9 of 34 failed (the log, `Measured:`, 2026-12-28).
- An old click against a later hold: `test/board-moves-late.test.ts`, 148 pass, 0 fail; as on CI's Windows machines, 8 pass in 170 seconds. Written before the fix; on the code before it, 16 cases failed (the log, `Measured:`, 2026-12-28).
- The hold texts and the board's other sends: `board-steer` 51, `board-stop` 11, `board-tidy` 31, `board-acting` 4, `board-wake` 23 pass, 0 fail, before this round, which doesn't reach them.
- CI at 25ada593, the head before this round: all green.
- Neighbours of the release and the list: `board-hold-all` 48, `board-hold-go` 25, `board-outgoing` 29, `board-release-last-word` 21, `board-action-threads` 18 pass, 0 fail. Before this round, left to CI since: `hold-record` 11, `programme-switch` 36, `board-lane-moves` 6, `board-line` 25, `board-tap` 16, `line` 11, `lookup-bound` 74, `sprinters` 12, `backlog-signed` 1, `board-answer-refused` 7, `cli-wording` 3 pass, 0 fail.
- The first commits' CI run failed only in `test/board-action-threads.test.ts`, fixed since.
- Screens: `braid board --demo` in headless Edge with a home of its own, 1280×800 and 390×844; stopped afterwards.

## Assumed or not checked

- inferred: the rows of "What an old click is compared with" that have no test, from the code.
- assumed: the 148 cases take 10 to 15 minutes of one core on CI's Ubuntu machines, beside the other files; from the pair test's times there.
- assumed: the new tests fail on `main` as on the base; only the base was run (`main` lacks 0204/A).
- assumed: T3 takes the texts as the fake T3 of the tests does; no hold was sent to real agents.
- assumed: dragging in a browser makes the call the tests make; no test drags in a real browser.
- inferred: "Only this braid" and Go all after a kill go on like a Release, from the shared steps; no kill test of their own.
