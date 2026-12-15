## What changed

The PM's live check of #584 on the demo board found the Questions panel off the approved mockup (`d-owner`) and three address edge cases. Fixed here:

- **Code column.** A row shows the owner (`0006`, `0004/B`, `PM` for a programme's own request) in a light chip as the mockup draws it, not the request's name. The name (`q-a001`) shows in the opened card, as before. (`ownerCode` in `src/board/question-list.ts`.)
- **Every count agrees.** "Questions N", the "x of N requests" line, the collapsed rail badge and the phone's Requests tab badge all read one `shownCount` (the filter applied, FYIs included): 27 unfiltered, 11 with the working-product filter on the phone. A test pins the count and scans that no other count is shown.
- **Address.** A braid in `?qbraid=` with no open request (`demo/0011`) keeps its chip, shows "0 of N" and the line "Braid demo/0011 has no open requests."; a repeated parameter (`?qproject=api&qproject=mail`) reads like commas; kinds and askers are read in any case (`?qkind=fyi`).
- **Programme card.** A programme with no requests shows "No open requests" (the demo's launch-v1).
- Screenshots 130-*, 140-*, 150, 151, 160, 161 retaken (160, 161, 171 and the new 172 again after the badge fix: phone tab 27 / 11, the empty braid shows one line) from the demo board; new 170 (launch-v1) and 171 (empty braid filter).

- A typo such as `?qbraid=demo/9999` now reads like an idle braid ("Braid demo/9999 has no open requests."), since any `<project>/<number>` is kept. The old test expected `demo/9999` to be dropped, so I changed that test to use `junk` (not of that shape).

## Deviations

- Chip click on a narrow desktop (< 1600 px) closes the Programmes panel. The layout allows one side panel there by design (`useSidePanels`, 0084), so I kept it. At 1900 px both stay open (screenshots 150/151).

## Validation

Gate and tests below; every screenshot looked at on the demo board (`braid board --demo`).

## Docs

- docs/board.md: updated (header count, owner code on a row, address forms and the empty braid, "No open requests", two new screenshots).
- README.md, docs/cli.md, docs/getting-started.md, docs/autonomy.md, CLI help, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md: unchanged (not affected).

## Open

- none (the phone badge and the empty-braid double line, raised in review, are fixed in this PR).

For later items: none.
Needs the user: none.

## Impact

- components: the Questions panel (row code, header count, filter line), the programme card, `parseQuestionView`.
- docs: `docs/board.md` and its screenshots.

## Verified

- Quick gate (`npm run verify -- -Tests` on board-filter, board-questions, board-several-requests, programmes, board-projects, board-acknowledge-dismiss, board-copy, held-lane, board-t3-requests; the suggestion was every test, so I took the tests that read the panel, the filter and the programme card; typecheck and build ran): exit 0, 110 tests, 110 pass, 0 fail.
- New tests: `shownCount`/`idleBraids` and the no-other-count scan in `test/board-questions.test.ts`; `test/board-filter.test.ts` (idle braid kept, repeated parameter, lower-case kinds and askers) and `test/board-questions.test.ts` (`ownerCode`, the filtered count with an FYI).
- Screenshots on the demo board: owner codes and header 27 (130-questions-owner), filtered header 2 of 27 (130-questions-filtered), launch-v1 "No open requests" (170), empty braid filter (171).

## Assumed or not checked

- assumed: the new filter tests fail on the old code (reasoned from the old `list()` that dropped unknown and case-different values; not run against the old build).
- not checked: the full CI suite; it runs on the PR.
