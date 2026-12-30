# 0204/H: Take back stops a Merge during a try, and a Hold shows from the click

## What changed

- **Take back during a try.** A Start or a Merge can be taken back until the board has written `ask` to its file, also while a try runs, the first one too. Take back and that write are decided under the list's lock, so T3 is either never asked or the Take back is refused in words of its own. A click that may have been asked before (unsure, or a Retry of one) is never taken back.
- **Offered** on the card and in the list by the same rule.
- **A refusal is shown** on the card for Take back, OK and Retry now, until the next press or until the click has ended. A board that can't be reached says so.
- **No gap after a click.** The page keeps its own mark and list entry of a saved click until a read that began after the save. Hold, Go, "continue how?" and a programme's Start no longer ask for a whole new read once saved (that read dropped the quick one). Hold all and Go all stand in a line above the lanes. A Hold that is out before a read has it is named in `/api/all` as `landed`, and its card says so.
- **A released Hold stays gone.** `landed` leaves out a Hold that a later click ended (by the moves' own rule, `passes`), and the page's own copy of a Hold gives its card mark up once a read had it in `landed`. A Take back pressed as the click turns `noted` is refused.
- **Phone.** The programme strip shows the mark of a Hold or a Start of a programme; it showed none. A pass over a Start or a Merge that changed nothing no longer makes open pages read again.

## Why

The PM's live check of the final PR (#855) failed on Take back during a try and on the blank after a Hold. Both causes named in the brief held. Two more were found: the page dropped a saved click from its own list at once, judged by the read from before the click; and a Hold that was out before any read had it was nowhere.

## Validation

Pictures of the page right after each click, with a whole read that never answers, on the sample board in a headless Chrome. The page's `fetch` was wrapped for them: the action was answered "saved" and the quick read listed that click, so they show the page's side, not a real write.

| | Desktop | Phone |
| --- | --- | --- |
| Hold | [after-hold-desktop.png](after-hold-desktop.png) | [after-hold-phone.png](after-hold-phone.png) |
| Release | [after-release-desktop.png](after-release-desktop.png) | [after-release-phone.png](after-release-phone.png) |
| Go all | [after-go-all-desktop.png](after-go-all-desktop.png) | [after-go-all-phone.png](after-go-all-phone.png) |
| A held programme's start | [after-programme-start-desktop.png](after-programme-start-desktop.png) | [after-programme-start-phone.png](after-programme-start-phone.png) |

Docs: `docs/board.md` updated (Moves on their way, the Outgoing line, the list behind it, Start and Merge on their way). Checked and unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/decisions.md` (nothing the user decided), `docs/braids-format.md` (no stored format changed), `docs/roadmap.md`, `docs/npm-distribution.md`.

The first two new test files were run against b013ded4 too: the 7 board and 5 page tests of then all fail there. For the review's two findings, `src/board/outgoing.ts` as at 1b6984e9 was put back: the 7 cases of `test/board-hold-landed.test.ts` where a later click ends the Hold fail, and so does the `noted` test.

For later items:

- The phone's collapsed programme strip shows no sign of a click on a programme; the Outgoing bar does.

Needs the user: none

## Impact

- components: the board. `src/board/outgoing.ts` (Take back, the signals, `landed`), `move-words.ts`, `outgoing-view.ts`, `sends.ts` (`settle` takes the read's start time and its `landed` ids) and the page; every click of every project's board goes through them.
- data: nothing new in stored files. `GET /api/all` has a new field `landed`, only when there is one; a page that doesn't know it ignores it.
- upgrade: click files and the browser's `braid-sends` load as before.
- docs: `docs/board.md`, as above.
- client communication: none; no skill changed.

Shared changes, searched with `rg`: `settle` has one caller (`web/src/sends.ts`), `cardMarks` of `move-words.ts` one (`web/src/App.tsx`), the `Outgoing` interface two implementers (`outgoing.ts`, `demo-outgoing.ts`). One existing test expected no Take back on a card during the first try; it now expects it (`test/board-launch-clicks.test.ts`), and its helper takes a check that hangs (`test/support/launch-clicks.ts`).

## Verified

- Type check: `braid gate` (`npm run typecheck`), exit 0.
- Take back during a try, a written `ask`, one that may have been asked, and no signal from a waiting Merge: `npm run test -- test/board-take-back.test.ts`, 8 of 8.
- The page after each click, the refusals and `landed`: `npm run test -- test/board-click-shows.test.ts`, 5 of 5.
- A Hold that a later click ended is in no `landed` and no mark, also the page's own copy; one pressed again shows: `npm run test -- test/board-hold-landed.test.ts`, 14 of 14.
- `npm run test -- test/board-sends.test.ts`, 6 of 6, and `test/board-moves-view.test.ts`, 9 of 9.
- `npm run test -- test/board-launch-clicks.test.ts` (at 9b2c8441): 30 of 31, the one failure passing alone (log, Measured 2026-12-29).
- The new tests fail before the change: `src` (and `web`) of b013ded4 checked out, rebuilt, each file run: 7 of 7 and 5 of 5 fail; the waiting Merge signalled 27 changes against 0.
- Pictures: the files above.
- The whole suite: CI on the PR's final head.

## Assumed or not checked

- assumed: the other suites pass; only the files above were run here.
- inferred: a Release saved and finished by a second board on the same list, entirely between two looks of the first (5 s), leaves the first board's `landed` with the Hold until its next read; not tried.
- assumed: the timing on a real project with a slow GitHub is as in the tests; the PM's live check can show it.
