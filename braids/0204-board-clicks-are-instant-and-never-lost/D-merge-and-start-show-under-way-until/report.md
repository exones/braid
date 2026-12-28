# 0204/D: Merge and Start show under way until they have happened

## What changed

- **Merge and Start are clicks of the outgoing list.** The dialog closes at the click and the board answers at once. They go out in a runner of their own, so a long launch holds no answer back. All of today's checks run on fresh reads right before T3 is asked; a refusal comes back on the card with its reason. A GitHub that can't be read, or a failed `git fetch`, is tried again.
- **The card says how far it is:** "Starting: launching the coordinator…" / "Merging PR #88: asking the coordinator…", then "Starting: its agent isn't running yet" / "Merging PR #88: asked at 14:02, not merged yet" until T3 shows the coordinator or GitHub shows the merge. A Merge says it on its request's row too. An hour later the line says so, with OK and, where known, Open thread. The model warning stands on the card.
- **Never twice:** what will be asked is written to the click's file before T3 is called. After a lost reply or a killed board the board looks for the thread or the message and asks nothing by itself; when it can't tell, the card says it may have happened, with Open T3 and Retry now.
- **A click no longer redraws the page.** The clock of the sends and both settling hooks are in a component that draws nothing; the after-click questions and the card marks are worked out in a component around the page, so only what reads them is drawn again.
- The demo board has a Merge, a Start and a lost Start on its cards.

## Why

A click on Merge or Start waited for GitHub and T3 with the dialog open, and a tap or each second of a click on the list redrew the whole page, which froze a phone.

## The merge of `main` (a commit of its own, 54d1e116d)

- `docs/decisions.md`: both sides' rows kept.
- `web/src/Close.tsx`, imports: this braid's (the sends store), without `useState`, plus `fly`/`useFlight` from `main`'s `flight.ts`.
- `web/src/Questions.tsx`: this braid's handling of clicks and of what came back, with `main`'s `useKept` for the context, the draft, the typed answer and what is open in Decided. The open card stays in this braid's module store, which outlives the view as `main`'s kept state did.
- `web/src/App.tsx`: `main`'s `KeptBack` around the panel and the lanes, with this braid's `outgoing` prop on the panel.
- Added beyond the conflicts: `web/src/CameBack.tsx` keeps the facts it loaded with `useKept`, so an answer that came back survives a change of view on the phone.

## Validation

See Verified. Screenshots from the demo board, beside [frame 5 of the mockups](../mockups/outgoing.png):

| | |
|---|---|
| Desktop: merging, may have started, starting | ![desktop](screens/desktop.png) |
| Desktop: may have started | ![may have started](screens/desktop-may-have-started.png) |
| Phone: merging | ![phone merging](screens/phone-merging.png) |
| Phone: starting | ![phone starting](screens/phone-starting.png) |

As in frame 5: a plain edge and a spinner line once T3 has the click. The dashed blue edge is only while the click is still going out.

## Docs

- Updated: `docs/board.md` (new section "Start and Merge on their way"; Merge on request, Start, Outgoing clicks), `docs/braids-format.md` (the click file's `ask`, `unsure`, `retried`, the second lock), `docs/decisions.md` (D0204.4).
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI help text, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- D0204.3's sentence is 0204/E's to correct.
- 0215 (PR #850) is not in `main`; see below.

For later items: none.

Needs the user: none.

## Impact

- components: the board (server and page). `merge` and `start` of `POST /api/action/…` now reply `{ ok, saved }` at once instead of after GitHub and T3; their one caller is the page (`rg "postAction\(|act\(project"` in `web/src`). `mergeAction` and `startAction` are split into the checks and the send; the send behaves as before. `useSends` is still used by `CameBack`, `Close`, `Outgoing` and `Snooze`; `QuestionsPanel` uses the list without the clock.
- data: the click files in `.braid/outgoing/` get `ask`, `unsure` and `retried` for `start` and `merge` only; files of the other actions are read and written as before. Nothing new on the record branches.
- install: a new dev dependency, `happy-dom` (tests only).
- upgrade: click files braid already wrote still load. The page's old `sessionStorage` memory of an asked Merge is no longer read.
- docs: the new section in `docs/board.md`, the file format, D0204.4.
- client communication: none beyond the docs.

## Verified

- Worker gate, `npm run typecheck`, on the final code: exit 0, no errors (both `tsc` runs).
- A slow GitHub and T3, a moved head, red checks, a lost reply, a board killed before and after T3 took the launch, and the card's words: `node --test test/board-launch-clicks.test.ts`, 9 pass, 0 fail.
- Known bad case of the kill test: with the look-up switched off, "a board killed after T3 took the launch" failed ("waited 90000 ms in vain: it finds the thread"); then restored. Run on 8296b49db's code.
- `node --test test/board-page-redraw.test.ts`: 1 pass; `App` draws neither for a waiting tap (2.5 s) nor for a click on the list with its clock (3.5 s). Known bad case: with `useSettleWaits(null)` or `useSettle(null)` put back into `App` it fails.
- `node --test test/board-async.test.ts`: 5 pass, 0 fail; `node --test test/board-action-threads.test.ts`: 18 pass, 0 fail (on 8296b49db).

## Assumed or not checked

- Not run here, left to CI: the page tests of 0204, 0217 and 0218, the sends and waiting-taps tests, and the other suites (Completion boxes 4 and 5 are unticked until then).
- 0215 (PR #850) was open and not merged at the last look, so its Send button isn't here; the coordinator sends a message when it is in.
- assumed: `t3code://` alone opens the T3 app (Open T3 on a lost reply, where there is no thread link). Not tried on a device.
- The redraw time on a real phone isn't measured again (the brief: it needs a quiet moment agreed with the PM); the test counts draws only.
- Merge and Start were not run against a real T3 or GitHub; the tests use a fake of each.
