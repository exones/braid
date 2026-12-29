# 0204/D: Merge and Start show under way until they have happened

## What changed

- **Merge and Start are clicks of the outgoing list.** The dialog closes at the click and the board answers at once. They go out in a runner of their own, so a long launch holds no answer back. All of today's checks run on fresh reads right before T3 is asked; a refusal comes back on the card with its reason. A GitHub that can't be read, or a failed `git fetch`, is tried again.
- **The card says how far it is:** "Starting: launching the coordinator…" / "Merging PR #88: asking the coordinator…", then "Starting: its agent isn't running yet" / "Merging PR #88: asked at 14:02, not merged yet" until T3 shows the coordinator or GitHub shows the merge. A Merge says it on its request's row too. An hour later the line says so, with OK and, where known, Open thread. The model warning stands on the card.
- **Never twice:** what will be asked is written to the click's file before T3 is called. After a lost reply or a killed board the board looks for the thread or the message and asks nothing by itself; when it can't tell, the card says it may have happened, with Open T3 and Retry now, and it keeps looking on later passes (read-only), so it settles by itself when T3 is back. A launched thread is found by its title, or by the branch `t3 thread show` gives, among threads newer than the click; a message only counts if it was sent after the ask.
- **A Hold on its way stops a Start and a Merge:** one saved on the outgoing list but not on the record yet (the braid's, its programme's or Hold all) makes the click come back with that reason.
- **Take back** is on the card too while a Start or a Merge is tried again and nothing was asked yet.
- **A click no longer redraws the page.** The clock of the sends and both settling hooks are in a component that draws nothing; the after-click questions and the card marks are worked out in a component around the page, so only what reads them is drawn again.
- The demo board has a Merge, a Start and a lost Start on its cards.

## Why

A click on Merge or Start waited for GitHub and T3 with the dialog open, and a tap or each second of a click on the list redrew the whole page, which froze a phone.

## The merges of `main` (each a commit of its own)

The first, 54d1e116d:

- `docs/decisions.md`: both sides' rows kept.
- `web/src/Close.tsx`, imports: this braid's (the sends store), without `useState`, plus `fly`/`useFlight` from `main`'s `flight.ts`.
- `web/src/Questions.tsx`: this braid's handling of clicks and of what came back, with `main`'s `useKept` for the context, the draft, the typed answer and what is open in Decided. The open card stays in this braid's module store, which outlives the view as `main`'s kept state did.
- `web/src/App.tsx`: `main`'s `KeptBack` around the panel and the lanes, with this braid's `outgoing` prop on the panel.
- Added beyond the conflicts: `web/src/CameBack.tsx` keeps the facts it loaded with `useKept`, so an answer that came back survives a change of view on the phone.

The second, e1b27ef42, brings 0215 (on the phone one tap never sends an answer, PR #850). Nothing of its removed 5 second wait is kept; a pick alone puts nothing on the outgoing list, and Send does.

- `web/src/Close.tsx`: this braid's sends imports with `main`'s waits imports (no `useSecondsLeft`). `main`'s edit of `SendNotices` is dropped: this braid had replaced that component, and its stopped-pick lines and its hiding while a pick waits already live in `web/src/Outgoing.tsx` (only two comments there changed).
- `web/src/Questions.tsx`: `main`'s `send: () => void go(…)`, without `closing`.
- `web/src/api.ts`: this braid's signatures (click id, `change`), without `closing`.
- `test/board-tap.test.ts`: `main`'s tests; this braid's test of sending as the page closes is gone with that behaviour.
- `docs/board.md`: this braid's text with 0215's phone rule in it, and `main`'s "one tap never sends" section, which now also says that Send puts the click on the outgoing list.
- `test/board-page-redraw.test.ts` (no conflict) now counts a pick, the Send tap and a click on the list.
- `docs/board.md`, found by CI's docs check after the merge: the Outgoing line's sentence still linked to 0215's removed section and spoke of Take back. It now says what is hidden while a pick waits for Send.

## Fix round 1 (review of ad24510c)

- Findings 1 to 5 are fixed (the bullets above). Real `t3 thread list` rows carry no branch, so the look-up could not have found a launched thread.
- Field names compared with one real, read-only `thread list` and `thread show` (T3 0.1.17, 59 threads), and the fake now prints the same ones: the list row's (`threadId`, `title`, `status`, `createdAt`, `link`, `providerInstanceId`, `model` and the rest; no `branch`), the thread's in `show` (`branch`, `createdAt`, `status`, `activeRunId` among them) and a message's (`role`, `runId`, `text`; no time, so the messages already there are told apart by `runId`).
- Not compared: the output of `thread start` (it would launch a thread).
- `thread show`'s `branch` follows the thread's checkout, so the title is matched first.
- Tests changed and why:
  - `test/board-hold-go.test.ts`: `board/launch-clicks.ts` is on the list of files that send to a thread; it sends only the Merge message.
  - `test/board-questions.test.ts`: the phone tab's count is still `shownCount`, now read in `PhoneSwitch`; the match follows it and still refuses a count taken by length.
  - `test/board-launch-clicks.test.ts`: five tests for findings 1 to 4 and the card's Take back; its bound on the reply time is 10 s and only says that the reply doesn't wait for T3. The 1 s promise is proved in the next test.
  - `test/board-outgoing.test.ts`: "the reply comes once the click is on disk, though git, gh and t3 never answer" now posts a Start and a Merge too, under 1000 ms each on the real route.
- The unit test once took 2.2 s for its two clicks, beside other work. A save starts no `git` process: the list's folder is placed when the board is set up, from the files under `.git`, so `mainCheckoutOf` in `save` runs only for a folder that is no repository. Probed in three runs: no `git` call, 29 to 45 ms. The cause of the one slow run isn't known.
  - `test/support/launch-t3.ts`: rows and messages shaped as real T3's.

## After the re-check of 0c114b24 (not blocking)

- Suggestion 1: after a failed `thread start`, a `thread list` that fails too leaves the Start as **may have started**, looked up again by itself. With no `t3` at all it is still "Not started". So a `thread start` refused because T3 isn't running also reads "may have started" now; Retry looks and asks again. A `thread show` that fails during the search by branch is still passed over. The test's copy of `launch` treats a missing `t3` as the board's does.
- Suggestion 2: **Send … again**, the other send-again buttons and **Yes, change it** of a card that came back have 0215's guard (`useGuard`), with no extra pick. The test covers **Send … again**; **Yes, change it** uses the same guard and isn't tested.
- Suggestion 5: nothing removed. `postAction`'s `closing` has a caller: `tapBack` passes `true`, so a Change's line for the log outlives a page that is closed.
- Suggestions 3 and 4 are left for later.

## After the CI run and the re-check of 0a4adcc2

- CI at 0a4adcc2 (the Ubuntu and Windows `verify` jobs) failed one and the same test: `test/board-outgoing-page.test.ts` called `waits.flush()`, which 0215 removed. It now taps Send and lets the page go away: with the board away, and with a request that never gets a reply. Both clicks are sent once when the page is open again, and a pick without Send isn't sent. The page already kept that: a click is in the browser's store before its request leaves. No page change. No other test or page file calls anything 0215 removed.
- Retry while T3 can't be read keeps **may have started** (or the Merge's unsure line) and asks nothing: the look-up now says "unread" apart from "not there".
- **Retry now** on a card has 0215's guard on the phone.
- The launch test's last assertion now counts the starts after a look-up could run.
- Suggestion 4 is left for later.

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
- `test/board-tap.test.ts` fails on this Windows checkout when the shell's folder is written `c:\` rather than `C:\` (two copies of React in the bundle); it passes from `C:\`.

For later items: none.

Needs the user: none.

## Impact

- components: the board (server and page). The runner of Start and Merge now also reads the `hold` clicks on the outgoing list. `merge` and `start` of `POST /api/action/…` now reply `{ ok, saved }` at once instead of after GitHub and T3; their one caller is the page (`rg "postAction\(|act\(project"` in `web/src`). `mergeAction` and `startAction` are split into the checks and the send; the send behaves as before. `useSends` is still used by `CameBack`, `Close`, `Outgoing` and `Snooze`; `QuestionsPanel` uses the list without the clock.
- data: the click files in `.braid/outgoing/` get `ask`, `unsure` and `retried` for `start` and `merge` only; files of the other actions are read and written as before. Nothing new on the record branches.
- install: a new dev dependency, `happy-dom` (tests only).
- upgrade: click files braid already wrote still load. The page's old `sessionStorage` memory of an asked Merge is no longer read.
- docs: the new section in `docs/board.md`, the file format, D0204.4.
- client communication: none beyond the docs.

## Verified

- Worker gate, `npm run typecheck`, on the final code: exit 0, no errors (both `tsc` runs).
- A Start and a Merge reply within 1 s on the real route with git, gh and t3 hanging: `node --test test/board-outgoing.test.ts`, 29 pass, 0 fail.
- The docs check, `scripts/Test-DocsGate.ps1`, on the final docs: passed. `braid check`: nothing about this item.
- A slow GitHub and T3, a moved head, red checks, a lost reply, a board killed before and after T3 took the launch, the look-up by title and branch, an earlier identical message, a Hold on its way, Take back and the card's words: `node --test test/board-launch-clicks.test.ts`, 16 pass, 0 fail. The test of a failed launch with an unreadable list fails on 0c114b24's `launch-clicks.ts`; the test of Retry while T3 can't be read fails on 0a4adcc2's `launch-clicks.ts` and `outgoing.ts`.
- Known bad case of the kill test: with the look-up switched off, "a board killed after T3 took the launch" failed ("waited 90000 ms in vain: it finds the thread"); then restored. Run on a5c36354f's code.
- `node --test test/board-page-redraw.test.ts`: 1 pass; `App` draws neither for a pick that waits (2.5 s), nor for its Send tap, nor for a click on the list with its clock (3.5 s). Known bad case: with `useSettleWaits(null)` or `useSettle(null)` put back into `App` it fails (on e1b27ef42).
- `node --test test/board-tap.test.ts`: 25 pass, 0 fail.
- `node --test test/board-outgoing-page.test.ts`: 16 pass; `node --test test/board-moves-view.test.ts`: 9 pass.
- `node --test test/board-hold-go.test.ts`: 25 pass; `node --test test/board-questions.test.ts`: 17 pass (on a5c36354f).
- `node --test test/board-async.test.ts`: 5 pass, 0 fail; `node --test test/board-action-threads.test.ts`: 18 pass, 0 fail (on 8296b49db).
- The demo's phone screenshot after the second merge differs from `screens/phone-merging.png` only in the time, so the screenshots stand.
- The suites, the page tests of 0204, 0215, 0217 and 0218 among them (Completion boxes 4 and 5): CI on the PR's final head; the PR isn't accepted before it is green.

## Assumed or not checked

- assumed: a message sent with `t3 thread send` shows in `thread show` with role `user`.
- A Hold already on the record but not on the outgoing list isn't checked by Merge, as before this PR.
- assumed: `t3code://` alone opens the T3 app (Open T3 on a lost reply, where there is no thread link). Not tried on a device.
- The redraw time on a real phone isn't measured again (the brief: it needs a quiet moment agreed with the PM); the test counts draws only.
- Merge and Start were not run against a real T3 or GitHub; the tests use a fake of each. Only the reads of T3 were compared with the real one.
