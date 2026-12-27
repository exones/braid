---
id: '0204/B'
title: "The page: the Outgoing line, its list, and what comes back"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0204/A']
order: 20
---

## Goal

The user sees at a glance what is still going out, and what failed comes back to where it was, with the answer kept and one button to send it again.

Expected size: about 600 lines in 10 files.

## Start here

- [The approved mockups](../mockups/outgoing.png), frames 1 to 4 ([page](../mockups/outgoing.html)).
- 0204/A's report: the list in `/api/all`, the new actions.
- `web/src/sends.ts`, `src/board/sends.ts`: today's list in the browser. `SendNotices` in `web/src/Close.tsx`: the line at the bottom of the window.
- `web/src/Questions.tsx`, `web/src/QuestionControls.tsx`, `web/src/Snooze.tsx`.
- `web/src/waits.ts`, `src/board/tap.ts` and `docs/board.md`, "On a phone: taking a tap back" (0208): what happens before a click is sent.
- `src/notify/`, `src/board/notices.ts` and `docs/board.md`, "Notifications".

## Change

- **The line:** "Outgoing: 2" at the bottom left, a bar at the bottom on a phone. It is there only while the list has something, turns red when an entry fails, and opens the list. It takes the place of today's line at the bottom of the window.
- **The list:** what was clicked, when, the four steps, the error in words with the next try, Retry now, and Take back while the click is only saved.
- **After a click** the question leaves and the next one opens at once; a snoozed one goes to Snoozed. "Sending…" and "still sending" go.
- **On the phone** 0208's card with the 5 seconds and its Take back comes first; the question leaves when that wait ends. While a tap waits, no other card opens by itself and the Outgoing bar is hidden, so it never covers Take back. A question that leaves moves the ones below it: taps right after stay ignored, as today.
- **A page being hidden** puts the click in the browser's own store before it sends, because no reply may come back; the store is cleared when the board confirms it.
- **Came back:** the card at the top of its group with the reason, the answer kept and marked, and "Send again". Somebody else was first: who, what and when, with "Keep theirs" and "Change it to mine" (0194's change, with its facts first).
- **The board doesn't answer:** the click stays in the browser under its id and is sent again when the board answers, for ten minutes; after that it asks before it sends. A board that was started anew refuses an old tab's token: the page says so and keeps the click.
- **The snooze sheet** closes at the click. A failed save comes back on the question, so closing the sheet hides nothing (leftover 2026-12-26-4n63).
- **One push** to the phone when something has been outgoing for ten minutes: the project and how many, never the text of an answer. One per spell, cleared when the list is empty.
- `braid board --demo` shows the states: outgoing, failing, came back.
- **From 0204/A:** the page calls `outgoing-retry` and `outgoing-take-back` for the two buttons (it uses only `outgoing-close` so far). A click that is recorded but not yet pushed or told has its place in the list; today only `/api/all` says so. Take back on a click that left before the press says it was already sent, not "no longer on the outgoing list" (`takeBack` in `src/board/outgoing.ts`).
- **A second answer after a failed try of the first** may take up to 10 s to be saved (soft-bridge-cell): the page shows it as being sent until the reply, and keeps the text when it is refused.
- Shared: `web/src/sends.ts` (the Questions panel and the cards).

## Already decided

- The page's look: the mockups, approved with the plan. A change to them goes to the coordinator first.
- The user, 2026-12-26 (happy-violin-6md8), on the push: A, after ten minutes ("Missed the button, I meant A", correcting B).
- **Isolation:** a test board or a demo runs with a home of its own (`~/.braid` is never used) and a `trace.json` of its own that names a copy of the database. A copied `trace.json` still names the real one. No `braid board service ...`, no real Scheduled Task, no clipboard.
- Errors are in plain words; what git said goes to the board's log.

## Out of scope

- The cards in the lanes (0204/C, 0204/D). The Needs You lane (0205).

## Completion

- [ ] The page matches frames 1 to 4, on a desktop and on a phone
  Proof: screenshots from the demo beside the mockups, in the PR.
- [ ] After a click the question is gone and the next one open before the record is written, also in a second tab
  Proof: a page test with a record write that never ends; it fails on `main`.
- [ ] On the phone nothing covers or shortens 0208's Take back, and a click sent by a hidden page is not lost
  Proof: 0208's tests (`test/board-tap.test.ts`) still pass, with new ones for the hidden bar and for a page hidden while the board is away: the click is sent once when the page is open again.
- [ ] A failed save shows on the question after the snooze sheet was closed
  Proof: a test that closes the sheet, then lets the save fail; it fails on `main` (leftover 2026-12-26-4n63).
- [ ] A click made while the board is away arrives once
  Proof: a test with the board stopped, then started with the same list: one entry. The same after a reply that got lost.
- [ ] A list that stays unsent pushes once, without the answer's text
  Proof: notifier tests at 9 and 11 minutes, after a restart, and after the list was empty and filled again.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `src/board/sends.ts`: the browser's list also holds clicks the board hasn't confirmed (answers, snoozes); which questions leave; when a kept click is sent again (ten minutes, then it asks).
- `src/board/outgoing-view.ts` (new, pure): what the line and the list say: counts, red, steps, error words, next try.
- `web/src/Outgoing.tsx` (new): the line, the list, the sheet; it replaces `SendNotices`. `web/src/Questions.tsx`: leave at the click, came-back cards. `web/src/Snooze.tsx`: the sheet closes at the click.
- Server: `takeBack` says "already sent"; one push after ten minutes (`src/notify/`); demo rows.
- Shared: `web/src/sends.ts` (panel and lane cards), `src/notify/notifier.ts` (every push).
- Proof: page tests on a server-rendered panel against a real board; notifier tests; screenshots from a scratch board on the mockups' data.
