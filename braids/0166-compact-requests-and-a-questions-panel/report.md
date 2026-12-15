Braid 0166 makes the board's requests compact and the Questions panel readable by where a request comes from, as the user decided (snowy-mango-qji7, A; mockups approved in rainy-garden-ni19, A).

- 0166/A (PR #581): the Questions panel groups by owner (project, then programme or braid) by default, or by kind, urgency (today's order) or none, remembered in the browser; escalated requests and T3 approvals are pinned on top; each request is one line that expands to its context and answer buttons; filter chips for project, programme, braid, kind and who asked, and a search box, all in the address (`?qgroup=`, `?qproject=`, `?qprogramme=`, `?qbraid=`, `?qkind=`, `?qwho=`, `?qsearch=`). `Question` gains `owner`. The mockups for the whole braid were made first and approved by the user.
- 0166/B (PR #582): a programme card in the Programmes panel and the phone strip shows its open requests as one count chip by kind (`RequestChip`), counted from the panel's own list so the two agree; a click opens the Questions panel filtered to the programme (the Requests tab on the phone). One blocking review round: the first count missed the braids' FYIs.
- 0166/D (PR #583): the docs.
- 0166/E (PR #586): fixes from the PM's live check of the final PR: rows show the owner code (braid, strand or PM) as the approved mockup draws it, the request name moving into the opened card; every count of the panel (header, "x of N", rail, phone tab) reads one count, filter applied and FYIs included; a link to a braid with no open request keeps its chip and says so; repeated address parameters and lower-case kinds read; an empty programme card says "No open requests". One blocking review round (a docs sentence).

Deviations: on a narrow desktop (under 1600 px) a chip click closes the Programmes panel to open the Questions panel, where mockup `d-cards` shows both open: the layout allows one side panel there; above it both stay open.

The braid-card chip (planned as 0166/C) left this braid: the PM answered soft-lantern-a8bu B, ship A and B now; it is a follow-up story in the PM's plan, after braid 0162 reaches main, since 0162/E rebuilds the card it sits on. Its Completion box left with it.

Decisions: the user: snowy-mango-qji7 A (the design set), funny-robot-31xn A (the plan), rainy-garden-ni19 A (the mockups, as drawn); the PM: soft-lantern-a8bu B (ship A and B first; the braid-card chip becomes a follow-up). Own: reviews ran on Claude_Everix / claude-sonnet-5-5 / medium while the Cursor reviewer is paused (the user's standing override until 2027-01-03).
For later items: the follow-up story "Braid cards: the count chip" (brief sent to the PM); leftovers 2026-12-15-0v6n (asked-by filter reads the PM from free text), 2026-12-15-1uno (docs: chip click replaces filters; a shared link without ?qgroup=; unreferenced screenshots).
Needs the user: none

## Impact

- components: the board page (Questions panel, programme cards, phone strip and Requests tab); `src/board/question-list.ts` (grouping, filter, search, `KIND_ORDER`, `ownerQuestions`) and `src/board/filter.ts` (`?q…` parameters), shared by the server and the page; `src/board/questions.ts` (`Question.owner`). `programme.ts` and `model.ts` unchanged. Braid 0162/D also changes `question-list.ts`: whichever of 0166 and 0162 reaches main second merges main first (0162's coordinator was told through the PM).
- data: `/api/board` and `/api/all` questions carry `owner`; nothing stored changes.
- install: none.
- upgrade: none; an address without the new parameters opens the panel grouped by owner.
- docs: `docs/board.md`, `docs/decisions.md` (D0166.1), README, `docs/getting-started.md`, `docs/roadmap.md`.
- client communication: none (no skill change).

## Verified

- Grouping, pinning, filters, search and the address round trip: 0166/A's unit tests in `test/board-questions.test.ts` and `test/board-filter.test.ts`; the owner field's four cases through `questionsOf`, shown by the re-check reviewer to fail on a broken owner (PR #581 comment 7748659765).
- The programme chip equals the panel's filtered result, FYIs and a finished programme included: 0166/B's test on a fixed board; the re-check ran the touched tests, 26 pass (PR #582 comment 7749673367).
- CI green (verify on ubuntu and windows) on every strand head: #581 at c23978af, #582 at a7e20868, #583 at c4cbdab8; `braid wait 0166` green on the braid branch.
- The live-check fixes: 0166/E's tests (`ownerCode`, `shownCount`, `idleBraids`, the address edge cases), 29 pass at the re-check (PR #586 comment 7752084318); CI green at b98775b5.
- Screenshots from the demo board: `docs/design/board-screenshots/130-*`, `140-*`, `150-*` to `161-*`.

## Assumed or not checked

- assumed: a fresh browser open of a `?qprogramme=` or `?qbraid=` address shows the same view; covered by the address parser tests, not run in a browser.
- assumed: the stalled programme's one-line mark renders; the demo has no stalled programme, so only the code path exists.
- inferred: a board with many projects stays readable; only the demo's projects were seen.
