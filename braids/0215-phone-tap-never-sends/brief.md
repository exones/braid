---
id: '0215'
title: "On the phone one tap never sends an answer"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

On the phone, tapping an answer only picks it. A second tap on a large **Send** button sends it, after the page has shown in big letters what will go out. A tap the phone counts one button too low can then no longer send a wrong answer, however late the user notices.

Expected size: about 150 lines in 6 files (inferred, not counted).

## Start here

Line numbers aren't given: braid 0204 (Board clicks are instant and never lost) changes `web/src/Close.tsx` and `web/src/Questions.tsx` on its own branches. Keep to the places named here, so the two merge cleanly.

- `docs/board.md`, "On a phone: taking a tap back": today's rule.
- `src/board/tap.ts`, `createWaits`: the list of taps that wait (5 seconds, then sent; sent at once when the page is hidden).
- `web/src/waits.ts`: `visibilitychange` and `pagehide` flush the list; `useGuard`.
- `web/src/Close.tsx`, `WaitCard`: the card with the time left and Take back; used by `CardActions` there and by `List` in `web/src/Questions.tsx`.
- `test/board-tap.test.ts`; `docs/decisions.md`, "A slipped tap on the phone (0208)".

## Why

The user, 2026-12-28, after another slip: "again this bug with buttons, it really kills me. We have to do something with it." They aimed at A, B was counted and sent; the 5 seconds passed before they noticed.

The board's recording has 25 phone taps. The slipped one has the numbers of a normal tap: 7 px inside B's upper edge, and the same difference between screen and page place (39 px) as right taps. So the page can't tell a slip from a real tap, and a check on the tap's place would not have caught it. The cause in the phone's browser stays unknown.

## Change

- `src/board/tap.ts`: on the phone a tap picks and waits **without a time limit**. Nothing sends it but an explicit send of that request. Hiding, closing or reloading the page never sends a pick; the pick may be lost then, and the request is still open.
- `WaitCard` becomes the confirm card, top to bottom: the request's name, the picked answer in large letters (`A · Build it now`, `Dismiss`), the words "Not sent yet", a full-width **Send A** (for the others `Send: Dismiss`, `Send: Acknowledge`) at least 72 px high, then **Change** at least 56 px high with at least 24 px between them.
- **Send stands above Change on purpose:** a slip goes too low, so a tap meant for Send can at worst hit Change (nothing is sent), and a tap meant for Change never reaches Send. Only the two buttons act, not the rest of the card.
- Send uses the existing guard (`useGuard`): it is ignored in the first 400 ms after the card appears or moves, so a double tap on an answer doesn't send it.
- Change brings the answers back with nothing sent. The note says "Nothing was sent."
- While a pick waits, no other card opens by itself, and a request closed elsewhere says why nothing was sent, both as today.
- The recording goes on: the line of a sent answer has the numbers of the tap that **picked** it; Change writes the line Take back wrote (`button=take-back` with `of=`). No new field.
- A wide screen is unchanged: one click sends. The typed answer, Merge and Snooze are unchanged: they take a second step already.

## Already decided

- The PM chose the second tap over a longer countdown, wider rows or a check of the tap's place, because only it works without knowing where the phone counts the tap. It is easy to undo.
- It replaces 0208's 5 seconds; it isn't added to them.
- This merges into `main` before 0204 does; 0204 merges `main` before its final PR.

## Out of scope

- The cause in the phone's browser.
- A new look for the phone page (0209, Braid on the phone as an app).

## Completion

- [x] On the phone layout no single tap on an option, Dismiss or Acknowledge sends anything, after any time and also when the page is hidden, closed or shown again.
  Proof: tests that fail before the change (fake clock), and a browser run at 360 x 720.
- [x] Send sends exactly once; a double tap on an answer sends nothing.
  Proof: tests, and the browser run.
- [x] A tap 56 px lower than the middle of Send sends nothing or sends the picked answer, never another one; a tap at 0 to 56 px lower than any point of Change sends nothing.
  Proof: the measured places of both buttons at 360 x 720 and 360 x 664, and taps at the shifted points in the browser run.
- [x] A picture of the confirm card at 360 x 720 is in the PR, on test data without private names.
  Proof: the picture in the PR.
- [x] A wide screen still sends with one click.
  Proof: a test.
- [x] `docs/board.md` describes the new rule in place of the old one, its "Reading a slip" part fits it, and `docs/decisions.md` has the reasons.
  Proof: the passages are named in the report.
- [x] After a tap on an answer the confirm card, with its Send button, is fully inside the visible part of the window within 0.5 s on demo data, CPU slowed 4x, also with a long list scrolled far down (scroll place 1200 to 2600 px), at 360 x 664 and 360 x 720.
  Proof: a picture and the measured places of the card and of Send after such a tap, with the CPU slowed 4x.

## Plan

- `tap.ts`: no timer and no flush; an explicit `send(key)`. `waits.ts`: no page-hidden or page-closed send. `WaitCard` becomes the confirm card, Send above Change.
- `Questions.tsx`: the panel looks a pick up by the request's name, not its code (found while working; worded as on 0204's branches).
- Tests in `test/board-tap.test.ts`; a browser run on demo data (`run/phone-check.mjs`); `docs/board.md`, `docs/decisions.md`, README, getting-started.

