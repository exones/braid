# 0166/B Programme cards: one count chip that opens the panel filtered

## What changed

- A programme card (the Programmes panel and the phone's Programmes strip) shows its open requests as one chip, "❓ 11 · 7 decide · 1 do · 3 merge", instead of listing them; none, no chip. It counts the board's open requests of the programme exactly as the panel's `?qprogramme=` filter picks them (`ownerQuestions`), by `act` in `KIND_ORDER`, so chip and filtered panel agree: FYIs, T3 waits and a finished programme's requests included. A stall keeps a one-line "⏳ Stalled for …", a long turn and a T3 wait their boxes. The details page still lists everything.
- A click opens the Questions panel filtered to the programme (`?qprogramme=<project>/<slug>`), expanding it if collapsed and, on the phone, switching to Requests. The panel shows the filter as its removable chip; the chip is highlighted while the panel is filtered to the programme, whatever else is filtered; the address opened fresh gives the same view (0166/A's parser).
- `web/src/RequestChip.tsx` takes an owner (`{ programme }` or `{ braid }`) and reads the page's requests from `QuestionsContext`, so 0166/C reuses it. `ownerQuestions`, `countByKind` and `chipText` are in `src/board/question-list.ts`, `ownerChipSearch` and `viewHasOwner` in `src/board/filter.ts`. Review round 1: the first build counted from `programme.ts`, which drops FYIs and shows no finished programme; it now counts from the panel's list.

## Why

The user wanted cards that take little room and open requests on click (0166 goal), built from the mockups approved as drawn; the build did not depart from them.

## Validation

Gate (quick, picker said every test: web files unclassified): the board tests plus the held-lane, lanes, marks, pauses, requests-options and T3 tests as in 0166/A; counts under Verified. Demo-board screenshots (`braid board --demo`, temporary HOME, no real board): `docs/design/board-screenshots/150-` (desktop cards), `151-` (after the click), `160-` (phone strip), `161-` (phone after a tap).

Docs checked: `docs/board.md` updated (the count chip, the card and details wording, the forwarded-requests bullets, two screenshots); `docs/decisions.md` unchanged (D0166.1 already records the chip and its kind order); `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` unchanged (they don't describe the card's request list).

## Verified

- Count by kind on a fixed list, kind order, unknown act, no chip when none: `test/board-questions.test.ts` (new test "the count chip reads kinds in KIND_ORDER …").
- The chip equals the filtered panel for a programme and a braid on a fixed list with a braid FYI and a finished programme's request: `test/board-questions.test.ts` (new test); on the demo board the api working-product card reads 4 · 1 decide · 1 merge · 2 FYI and the panel says 4 of 27 (screenshots 150, 151).
- The chip's link is the programme's filter address, replaces other filters, keeps grouping and other parameters, round-trips through `parseQuestionView`: `test/board-filter.test.ts` (new test).
- Gate: `npm run verify -- -Tests <board-*.test.ts, held-lane, lanes, marks, pauses, requests-options, t3-signin, t3, t3mcp>`: 638 tests, 638 pass, 0 fail, docs-gate passed, 232 s (output in the artifacts folder).
- Page: demo working-product chip reads 11 · 7 decide · 1 do · 3 merge and the panel says "11 of 27 requests"; on the phone a tap switches to Requests with the programme chip (161).
- The on state follows the address's programme filter whatever else is set: `test/board-filter.test.ts` (new test).

## Assumed or not checked

- not checked: the page opened fresh on a `?qprogramme=` address in the browser (covered by 0166/A's parser tests and this PR's round-trip test only).
- not checked: a stalled programme's new one-line mark in the demo (it has none; code path only).
- inferred: on a narrow desktop (under 1600 px) a click swaps the programmes panel for the Questions panel, as those panels already do.

## Impact

- components: the Programmes panel's cards and the phone's strip (`App.tsx`); a new `RequestChip` component; `question-list.ts` and `filter.ts` gain functions (nothing existing changes).
- docs: `docs/board.md`.
- data: none.
- install: none.
- upgrade: none.
- client communication: none.

For later items: 0166/C: pass `owner={{ braid: "<project>/<number>" }}` to `RequestChip` (it reads the page's requests itself).

Needs the user: none
