# 0166/D Docs: Compact requests and a Questions panel you can group and filter

## What changed

- `docs/board.md`: the Programmes section's screenshot was the old card listing a request in full; it is now the demo board's chip screenshot (150). The Questions panel section lost its old ranked-panel screenshot (120) and its opened-card screenshot (121), now the grouped one (130 owner list, 130 expanded). The mention of "0166/B and 0166/C" building the chip became "the programme cards' chip"; a sentence says only programme cards carry the chip for now, braid cards in the lanes get it in a later story after braid 0162.
- `docs/decisions.md`: D0166.1 now says why owner is the default (fresh items of one braid landed far apart in the urgency order) and why urgency stays a choice (it ranks by what a request blocks), and that braid cards get no chip yet.
- `README.md`, `docs/getting-started.md`: the Questions panel is described as grouped, filterable and searchable, and the programme card's count chip is named; "ranked by what it blocks" is gone.
- `docs/roadmap.md`: a "compact requests … (braid 0166, built)" line, with the braid-card chip listed as not built; the 0082 line no longer says "ranked by what it blocks".

## Why

The braid's A and B strands changed the panel and the programme cards; the docs had to say what ships, and nothing about a braid-card chip.

## Validation

Read `docs/board.md` (Programmes, Questions panel, phone) and D0166.1 whole against `question-list.ts`, `filter.ts` and `QuestionControls.tsx`: storage key `braid-questions-group`, the `?q…` parameters and the chip's counting match; nothing else needed a fix. All screenshots in the changed sections are from the demo board (`braid board --demo`).

Docs checked: `README.md` updated; `docs/getting-started.md` updated; `docs/roadmap.md` updated; `docs/board.md` updated; `docs/decisions.md` updated; `docs/cli.md` unchanged (no command changed); `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/npm-distribution.md` unchanged (not about the board's requests); CLI help unchanged (no product code).

## Verified

- Gate: `npm run verify`: exit 0, docs-gate passed (2503 text files, links checked), the picker selected no tests, typecheck or build: only docs changed (0 tests run).
- No doc says braid cards carry the chip: `rg "0166/C|braid card"` on `docs/board.md` and the other docs finds only the "not yet" sentences.

## Assumed or not checked

- not checked: the new `rg` for other mentions of "ranked" in `docs/braids-format.md` and skills; skills aren't edited here.
- assumed: the old screenshots 94, 120 and 121 stay in the folder unreferenced (not deleted).

## Impact

- docs: `README.md`, `docs/board.md`, `docs/decisions.md`, `docs/getting-started.md`, `docs/roadmap.md`.

For later items: the braid-card chip story after 0162 should update the "Only programme cards carry the chip" sentence in `docs/board.md`, the roadmap line and D0166.1.

Needs the user: none
