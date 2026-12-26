---
id: '0208'
title: "A slipped tap on the phone can be taken back"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

On the phone, a tap that lands on the wrong answer no longer sends it at once: the user sees which answer is about to go out and has 5 seconds to take it back. The next slip leaves numbers that show its cause.

## Start here

- `web/src/Questions.tsx`: `Opened` (the option buttons, Dismiss and Acknowledge; a tap sends at once) and `useAnswering` (`go`, `send`, `close`; after a recorded answer the next card opens by itself).
- `web/src/sends.ts` and `src/board/sends.ts`: what each send does, kept by request, and the green "sent" line that shows it.
- `web/src/api.ts` (`answerRequest`, `closeRequest`) and the `answer` action in `src/commands/board.ts`; the board's log `board-<port>.log`.
- `docs/board.md`: "The Questions panel", "Acknowledge and Dismiss", the phone section, the `answer` action.
- Tests: `test/board-questions.test.ts`, `test/board-question-first.test.ts`, `test/board-answer.test.ts`.

What is known (leftover 2026-12-26-iv1e, idea 2026-12-26-dmo2):

- Measured on the user's phone, 2026-12-26 (Chrome 159 on Android, 360x804): five test taps in a row landed exactly one option too low (options stand 50 px apart). After locking and unlocking the phone 27 of 27 were right, 3 on the board and 24 on freshly opened copies of the page.
- Measured there: the page is 664 px high with the address bar and 720 px without it, a difference of 56 px. In the good state the tap's screen position minus its page position is 96 with the bar and 40 without.
- Inferred: a state of Chrome in which it draws the page and counts a touch about 56 px apart, cleared by waking the phone. What starts it is not known, so this story makes a slip harmless and records it; it doesn't claim a cure.
- Measured in a computer's browser, a separate fault of the page: when the request row just above the open card disappears, the options jump up 59 to 77 px, and a tap where A was sends B, 5 of 5.
- Measured: the green "sent" line at the bottom can cover options for up to 30 seconds.

## Change

On the phone layout only; on a wide screen a click sends at once as today.

1. A tap on an option, Dismiss or Acknowledge sends nothing yet. For 5 seconds the card shows, in large text, what will go out (`A · Build it now`, `Dismiss`) with the time left, and one large **Take back** button. Then it goes out exactly as today.
2. Take back works for a tap that lands too low: the area that takes back reaches at least 80 px below the visible button, or is the whole card. Nothing else that reacts to a tap is within 80 px below the button. The green "sent" line doesn't cover it.
3. After Take back the card shows its answers again and says that nothing was sent.
4. During the 5 seconds no other card opens by itself, and a refresh doesn't end or restart the wait. A card or row the user opens in the meantime doesn't stop it: the answer still goes out once.
5. When the page is hidden or closed during the 5 seconds, the answer goes out at once, in a way that survives the page closing. It is never lost silently.
6. When the request is answered or withdrawn elsewhere during the 5 seconds, nothing is sent and the card says why.
7. A tap on an option, Dismiss or Acknowledge is ignored when these buttons moved on the screen within the last 400 ms without the user scrolling, or moved while the finger was down.
8. **The recording.** An answer, Dismiss or Acknowledge from the phone layout, and a Take back, writes one line to the board's own log on the computer: the request's name, which button was counted, the tap's page and screen position, the button's top and height, the page's inner height, the visual viewport's height and offset, the scroll position, how long the page has been open and how long since it was last shown again. No text of a question or an answer. Nothing goes to the public record, the trace database or anywhere else. The server takes only these fields, as numbers in a sane range and the known button names; anything else is dropped, and a bad recording never stops an answer. It adds no touch listener to the page: a click carries all of it.
9. `docs/board.md` says what now holds on the phone, what is recorded, where, and how to read a slip from it.

Expected size: about 170 lines of code and 170 of tests.

## Already decided

- The user, 2026-12-26 (busy-lamp-legt): "Both: net and recording", with 5 seconds and one large Take back.
- The PM, 2026-12-26: only on the phone, instead of everywhere, because the slips happen only there and each answer waits 5 seconds longer.
- The PM, 2026-12-26: a hidden page sends at once, instead of dropping the answer, because the user who puts the phone away believes they answered.
- The PM, 2026-12-26: Dismiss and Acknowledge too, because they stand below the options and a low tap can hit them.
- The look is the worker's to choose in the page's style; pictures go in the PR, without a stop for mockups.
- Related to 0204 (Board clicks are instant and never lost), planned, not started: its Take back acts after the click is saved, this one before anything is sent. 0204/B builds on what is in `main` then.

## Out of scope

- The typed answer (✎ and ➤), Merge and Snooze: each already takes a second step.
- A cure for the shift (a fixed-height page with an inner scroll area, for example): only when the recording has shown the cause.
- A browser test tool as a new dependency.

## Completion

- [x] On the phone layout a tapped option, Dismiss or Acknowledge goes out once, 5 seconds later, and not at all after Take back
  Proof: tests of the waiting logic with a fake clock, red without the change.
- [x] A refresh, another opened card and a request closed elsewhere behave as Change 4 and 6 say; a hidden page sends at once, once
  Proof: tests for each.
- [x] A tap just after the buttons moved by themselves sends nothing; a tap after the user's own scroll still counts
  Proof: tests of the rule; and in a browser at phone size on demo data: the row above the open card removed, then a tap where A was, sends nothing (today it sends B).
- [x] A tap 56 px and 76 px below the middle of Take back still takes back
  Proof: tried in a browser at 360x640 and 412x785 on demo data, results in report.md.
- [x] On a wide screen a click sends at once as today
  Proof: the existing tests and one new one.
- [x] Each phone answer and Take back leaves one line in the board's log with the numbers of Change 8 and no text; a missing or malformed recording leaves the answer as it is
  Proof: tests of the server's side with a good, a missing, an oversized and a malformed recording; one line from the browser check in report.md.
- [x] Pictures of the card during the 5 seconds and after Take back, at phone size
  Proof: in the PR.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [ ] CI's full suite is green on Windows and Ubuntu at the final head; it stands in for the local gate
  Proof: the run's link.
- [x] report.md written, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR; it says that a real phone was not tried.

## Plan

1. Tests of the waiting, moving and recording rules first, as plain functions outside the component, pushed alone to a draft PR so CI shows them red.
2. The waiting state, kept outside the card so that a refresh or another card doesn't end it; the card's look.
3. The recording, page and server.
4. The browser check on demo data, the pictures, `docs/board.md`.

## Autonomy

The project default. No local test suites, builds or gates beyond what BRAID.md allows a worker, except the build the browser check needs: CI stands in. The browser check uses demo data and a scratch home, never the installed board, `braid board service` or the clipboard. Don't install braid on this computer. Stop no process you didn't start.
Reviewer for now: Claude_Everix / claude-sonnet-5-6 / effort=medium, instead of the one in BRAID.md (the user's choice until about 2027-01-03).
