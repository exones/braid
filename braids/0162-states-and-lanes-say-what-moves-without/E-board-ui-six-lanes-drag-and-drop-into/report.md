# 0162/E (Board UI: six lanes, drag and drop into Queued) report

## What changed and why

- **Server (`src/board/lane-moves.ts`, registered in `src/commands/board.ts`):** six board actions, `queue { id, at? }`, `unqueue`, `order { order }`, `backlog`, `drop { id, why, force? }` and `undrop`. Each runs the command of the same name (`queueCommand`, `unqueueCommand`, `backlogCommand`, `dropCommand`), so a drop on the page and the terminal command make the same commit (to `pm/<slug>` for the queue) by the same code. A usage refusal, or a failure that isn't one (no network, a tip that kept moving), comes back as a message ending "nothing changed".
- **Page (`web/src/Lanes.tsx`, `App.tsx`):**
  - Queue, Unqueue, To backlog, Drop (a reason is required; over a running agent or an open PR the dialog shows the command's refusal and offers Drop anyway) and Undo drop are buttons. Hold and Release (`hold`, `go`) are as before.
  - Not started is two sections, Planned above Backlog. Queued cards carry a round place number, "next in line" on the first, and a drag handle.
  - A Planned card dragged into Queued takes the place under the pointer, a Queued card dragged inside Queued reorders the line (held braids keep their places), and a Queued card dragged to Not started is unqueued. The drop target outlines blue with a blue bar for the place.
  - A toast says what moved or why not. Nothing moves on the page until the board is read again, so a failed move leaves the card where it was and says so.
  - On a phone ▲ ▼ and 44 px buttons replace dragging.
  - Done has a filter, All / Merged / Dropped with counts (remembered per browser). A dropped row shows its why and Undo drop.
  - Every lane but Done starts open.
  - A Needs You card with Details off shows a band saying "Merge PR #n" or "Question: …" (`NeedsBand`, beside `BraidNeeds`/`ItemNeeds`/`NeedLine` in `App.tsx`, so the request display on a card is one place for story P70's request-count chip).
- **Start / Plan it:** a Backlog card's Start action reads **Plan it** (words, as in the mockup); a Planned card has Queue, To backlog and Drop only, no Start. The item's side panel keeps Start.
- **`holdOnCard`:** a Queued card now offers Hold with no thread (a Queued braid has none yet; a hold keeps the PM's auto-advance from starting it).
- **Docs and pictures:** `docs/board.md` (lane defaults, the Done filter, a new "Moving cards" section, Hold on Queued, Plan it on Backlog cards), `docs/decisions.md` D0162.5, README alt texts; the lane screenshots retaken from the demo board (below).

## Validation

- Gate: `npm run verify -- -Tests <53 files>`: docs gate, typecheck, build, **598 tests pass, 0 fail**, 4 min 47 s. After the review fix (Plan it, no Start on Planned) the touched tests (`board-start`, `board-lane-moves`, `board-actions`) pass again: 32 tests, 0 fail.
- The picker said "every test" (`web/src/App.tsx` and `Lanes.tsx` are unclassified). I ran the explicit set of every `board-*` test, plus `holds`, `pauses`, `hold-record`, `states`, `queue`, `plan-queue`, `coordinate`, `stored-statuses` and the new `board-lane-moves`. Not run: the Pester suites and the rest of the suite (CI).
- New `test/board-lane-moves.test.ts` (5 tests, on a temporary repository with a `pm/demo` branch and a remote): queue, order and unqueue each make one commit that changes only `pm/demo.md`; refusals (no programme, already queued, wrong line, bad bodies) leave the tip unchanged; a push that can't be made is refused with "nothing changed" and the line stays; backlog, drop (reason needed, one line), undrop; `holdOnCard` for Queued.
- Demo board (`braid board --demo`) in the preview browser: lanes and sections, the Done filter, phone tabs and a scripted drag from Planned into Queued (insertion bar shown, drop posted, toast shown). The demo never writes, so the commit itself is proved by the action tests, not by the screenshots.

## Docs

- Updated: `docs/board.md`, `docs/decisions.md`, `README.md` (two alt texts).
- Unchanged: `docs/cli.md`, `docs/getting-started.md`, `docs/braids-format.md`, `docs/autonomy.md` (no command, flag or format changed).
- Pictures: retaken from the demo board: `31-board.png` and `61-board-lane-order.png` (the board), `62-done-open.png` (Done with the Dropped filter), `63-phone-needs-you.png`, `64-phone-working.png`, `65-phone-done.png`, `docs/images/board.png` and `board-phone.png` (the README images); new `124-drag-into-queued.png`. Unchanged: the other screenshots (Held, programmes, hold-all, limits, details, inbox): they show content, not the lane layout, and remain true. `122-queued-lane.png` and `123-queued-phone.png` are 0145's pictures of the old Queued meaning; no doc references them (not deleted, not mine).

## Impact

- components: the board page (lanes, cards, Done lane), six new board actions, `holdOnCard`.
- data: queue changes are commits to `pm/<slug>` through the existing writer; backlog, drop and undo are events on `braid-requests` through the existing commands. No new format.
- docs: `docs/board.md`, `docs/decisions.md`, README alt texts, the board screenshots.
- upgrade: lane collapse choices already stored in a browser (`braid-lanes`) keep; browsers with none now see every lane but Done open.
- client communication: the README pictures show the new lanes.

## Overlap with braid 0166

- `src/board/question-list.ts`, `src/board/questions.ts` and `src/board/filter.ts` are **not changed**. `web/src/Questions.tsx` isn't either. `web/src/App.tsx` changed in `Card`, `Board`, `DoneLane`, the lane defaults and the new `NeedsBand`; its Questions panel code is untouched, so the merge with 0166's `App.tsx` edits is by area.

## Verified

- Gate: 598 tests pass, 0 fail, docs gate, typecheck and build clean: `~/.braid/artifacts/agento/0162/gate.txt` (4 min 47 s).
- One commit to `pm/demo` changing only the queue lines for queue, order and unqueue; refusals and a failed push change nothing: `test/board-lane-moves.test.ts`.
- Screenshots of the demo board, desktop and phone, every lane and section, each Done filter, a drag in progress: `run/` of the item.
- Mockups approved by the user: log, `Decided:` 2026-12-15 (request windy-potato-l0qj).

## Assumed or not checked

- not checked: the browser's drag events on a real mouse (HTML5 drag and drop, Chromium); I dispatched the drag events from a script in the preview browser. Touch devices use ▲ ▼.
- not checked: Undo drop, Drop and the Drop dialog in a browser against a real board (the demo doesn't write); the actions are covered by tests.
- not checked: a Held tooltip for the live board (from 0162/D's list): it is unclear what it asked for beyond today's pause marks; nothing was added.
- unchanged on purpose: the web strings `p.queued` / `waiting` (they already count the line and the waits badge as 0162/D defined them), and `demoPlans`' row words (they already use `running`, `queued`, `planned`).
- assumed: with several projects shown, a line is per project and programme (`lineKey`); only the demo has several projects.

## For later items

- 0162/F or G: the skills and `plan-format.md` row words stay with 0162/F as D listed.
- `docs/design/board-screenshots/122-queued-lane.png` and `123-queued-phone.png` show the old Queued meaning and are referenced nowhere.

Needs the user: none
