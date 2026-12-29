---
id: '0204/H'
title: "Take back stops a Merge during a try, and a Hold shows from the click"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 80
---

## Goal

The user can trust what a card says after a click. Take back on a Merge or a Start stops it as long as T3 wasn't asked, and says so when it can't. A Hold, a Release, a Go all or the start of a held programme is on the page from the click until it has happened.

The PM's live check of the final PR (#855, at b783823d) failed on these two. It ran a made-up project with a fake GitHub and a fake T3.

Expected size: about 250 lines in 10 files, most of it tests.

## Start here

- What was measured:
  - **Take back lost.** Merge pressed while GitHub can't be read; Take back pressed on the card while a try was running (each try hung for 8 s). The board replied 400 ("Its record write has begun, so it can't be taken back…"), the card showed nothing, and the coordinator was asked 27 s and 47 s after the press (2 of 2). Between two tries it works.
  - **Hold blank.** "Holding: saving…" for about 0.4 s, then no mark on the card and no Outgoing line until a whole new read is done: 5.5 s on the computer, 9 s on the phone, 60 s with `git` and `gh` hanging. Release the same; the start of a held programme 14 s, Go all 15 s. The calls: `POST hold` (0.2 s), two quick `/api/all` (30 ms), then `/api/all?fresh=1` (5 to 60 s).
  - **Phone kept busy.** With a Merge "asked, not merged yet" the page read `/api/all` 10 times in 35 s; with nothing under way once.
- `src/board/outgoing.ts`: `takeBack`, `begun` and `untouched`; `workOnce`, which writes `ask` to the click's file before T3 is asked; `askOnce`, which calls `hooks.changed()` after every pass.
- `web/src/CardMark.tsx`: `press` and `takeBack` drop the board's refusal (`.catch(() => undefined)`). `web/src/Outgoing.tsx` shows it in the list.
- `web/src/Hold.tsx` (`HoldButton`, `GoButton`, `ContinueButton`) and `web/src/HoldAll.tsx`: `refresh()` after the click was saved. `web/src/api.ts`: `useLoad` drops an earlier read once a new one starts; `reload` is the quick read, `refresh` the whole one. `deliver` in `web/src/sends.ts` already calls `reload()` once a click is saved.
- `cardMarks` in `src/board/move-words.ts`: a click in the phase `sent` gets no mark until a read has its row.

## Change

- **Take back during a try.** A Start or a Merge for which nothing was asked of T3 yet can be taken back while a try runs; the running try then asks nothing. The two are decided under the list's lock: either the Take back comes first and T3 is never asked, or the ask is written first and the Take back is refused with words that fit a Start and a Merge (they write no record). A click that may already have been asked once (Retry of an unsure one) is never said to be stopped as if nothing had been sent.
- **Take back is offered** on the card and in the list whenever it would work, so also while a try runs, the first one too.
- **A refusal is shown.** What the board refuses of Take back, OK or Retry now on a card stands on that card, in words, until the next press or until the click has ended. The same for a board that can't be reached.
- **From the click until it has happened.** After Hold, Release, Go all, Hold all, "continue how?" and the start of a held programme the page shows the click without a gap: the mark on the card, the programme or the banner, and the Outgoing line. Neither a slow whole read nor the moment between "saved" and the first quick read may leave it blank. Look at every other click that calls `refresh()` after it was saved, and at every mark of a `sent` click: the other moves, a Merge and a Start had a gap of about 0.1 s.
- **Hold all and Go all** have no card. Where the page shows nothing but the Outgoing line, the header or the banner says that it is on its way.
- **Phone.** A pass over a Start or a Merge that changed nothing doesn't make the open pages read again.

## Already decided

- The board's order stays: `ask` is written to the file before T3 is asked, and nothing is asked twice by itself.
- No new field in stored files unless it can't be done without; then say so in the report.
- The clicks that write the record (an answer, a snooze, a move, a Hold) keep their Take back rule: refused once a write may have begun. Only its refusal must be seen where the button was pressed.
- The two tabs, the wording after a restart and "Change it to mine" are leftovers, not part of this.
- Shared: `src/board/outgoing.ts`, `src/board/move-words.ts` and `web/src/sends.ts`, used by every click of every project's board.

## Out of scope

- The other findings of the live check and the leftovers of 0204.
- Making the whole read faster.

## Completion

- [ ] Take back pressed while a try of a Merge or a Start runs, with nothing asked yet, stops it: T3 is never asked
  Proof: tests with a check that hangs (GitHub for a Merge, the fetch or T3's look-up for a Start), Take back during it, then the check answers: no message and no launch, and the click is gone from the list, also with a second board on the same list. They fail before the change. A test where the ask is already written: Take back is refused, and T3 is asked once.
- [ ] A refused Take back, OK or Retry now on a card is said on that card
  Proof: a page test per button with a board that refuses; it fails before the change.
- [ ] After Hold, Release, Go all, Hold all, "continue how?" and a held programme's start the page is never without a sign of the click until it has happened
  Proof: page tests in which the whole read never answers and the quick one does, and one in which no read has arrived since the save: the mark or the banner and the Outgoing line are there at each step. They fail before the change. Pictures of the page right after Hold, Release, Go all and a programme's start with a whole read that hangs, desktop and phone width, in the item's folder.
- [ ] A Start or a Merge that only waits makes no open page read again
  Proof: a test that counts the board's change signals over several passes with nothing new (0), and one that still gets a signal when it is merged; the first fails before the change.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; `docs/board.md` says when Take back works for a Start and a Merge, in the Outgoing part and in "Start and Merge on their way".
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `outgoing.ts`: a Start or a Merge counts as begun once `ask` is written (or it may have been asked before: `retried`), not while a try runs; Take back decides that under the list's lock, with words of its own. A pass over one that changed nothing signals nothing.
2. Take back on the card and in the list by the same rule; the card says what the board refuses.
3. The page keeps its own mark and list entry of a saved click until a read that began after the save (`settle`), drops the `refresh()` after a saved Hold or Go, and Hold all and Go all stand in a banner. A Hold that is out before any read has it comes in `/api/all` as `landed`, so its card keeps a mark.
4. Tests, pictures, `docs/board.md`, report.
