---
id: '0201/D'
title: "Weekly share and price weights"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: ['0201/B', '0201/C']
order: 40
---

## Goal

The share of the weekly allowance is what was really used in the range, and calls are weighed at the prices in force on their day.

Expected size: about 450 lines in 9 files, half of it tests.

## Start here

- `../brief.md`: faults 5 and 6.
- `src/trace/calibrate.ts` (whole), `src/commands/stats.ts` (`renderWindow`, `windowStartOf`: its text names a factor the code doesn't use), `src/board/metrics-page.ts` (`tilesOf`), `src/trace/compare.ts` (`scale`).
- `src/trace/db.ts` (`SEED_PRICES`, `MIGRATIONS`), `src/trace/stats.ts` (`priceFor`, `priceIndex`: the longest matching model name wins, then the latest `since`).
- Anthropic's [prices](https://platform.claude.com/docs/en/about-claude/pricing.md) and [release notes](https://platform.claude.com/docs/en/release-notes/overview.md).

## Change

1. **Points used in a range.** Between two changes of the provider's percentage, the points gained are shared out by usage: a programme's, role's or day's part is its share of the counted usage seen in that stretch. These parts are summed over the range. The page, `braid stats --window` and the comparison use this one function. No factor over all history is applied to past days any more.
2. **A new window** starts when the reset time moves to a later one, or when the percentage falls by more than 1 point with the same reset time. It starts at 0. A fall of 1 point is rounding: it neither starts a window nor gains points when it climbs back.
3. **What can't be shared out is said:** points gained while no usage was seen, and usage from before the first snapshot or after the newest change. A share is never invented for them; with no points at all the figure is in effective units, as now.
4. **Label:** "N points of the weekly allowance", and with more than one window in the range "over n windows", so more than 100 explains itself. The wrong sentence in `braid stats --window` goes.
5. **Usage per strand** in the comparison is in effective units: a strand's work can span stretches with different factors.
6. **Prices:** new rows, relative to Sonnet 5.5's uncached input ($2 per million) = 1. The old rows stay as they are. A migration adds the rows to databases that exist; new ones are seeded with them.

| Model | Since | Input | Cache read | Write 5 min | Write 1 h | Output |
| --- | --- | --- | --- | --- | --- | --- |
| Opus 5.5 | 2026-09-22, its launch | 2 | 0.1 | 2.5 | 4 | 10 |
| Opus 5.6 | 2026-12-21 | 2 | 0.1 | 2.5 | 4 | 10 |
| Sonnet 5.5 | 2026-09-28, its launch | 1 | 0.1 | 1.25 | 2 | 5 |
| Sonnet 5.5 | 2026-10-07 | 1 | 0.05 | 1.25 | 2 | 5 |
| Sonnet 5.6 | 2026-12-21 | 1 | 0.05 | 1.25 | 2 | 5 |
| Haiku 5.5 | 2026-10-07 | 0.05 | 0.005 | 0.0625 | 0.1 | 0.25 |
| Fable 5.2 | 2026-11-09 | 4 | 0.1 | 5 | 8 | 20 |

- Shared: `calibrateAllKept`, `loadPrices`, `readEffective`, used by every figure of the page.

## Already decided

- The prices and dates above were read at the two sources on 2026-12-25. Read both pages again before writing the rows, and record them in `sources.md`.
- Haiku 5.5 costs five times as much for prompts over 100,000 tokens. The table has no place for that: the lower price is used and the docs say so. 91 of 1,711 stored calls are above it.
- The first stored call is of 2026-11-03, later than every price change here but the launches of the models themselves; the earlier Sonnet 5.5 row is there for the record.
- The subscription's own weights are unknown: weights between 0.05 and 0.2 for a cache read fit the percentage about equally well. List prices are the unit, and the docs say it is not the subscription's.
- A model with no row keeps today's default weights and is listed as unpriced.
- The next schema number: 5, since 0135's 4 is in `main` (#808); look at `main` again before writing it.
- 0135's pace doesn't use the calibration or the prices (checked in the code); look again and say so in the report.
- Nothing in the repository, the PR or a request names another project, its client, its programmes, a local path or a host: "another project", "programme X".
- **The real trace database is read-only for you.** Any command of your build that opens it for writing migrates it, and the installed braid then refuses it as newer; almost every braid command does, because it records an event. Run your build only with `HOME` and `USERPROFILE` pointing at a scratch folder. For a trial, copy the database there with one `VACUUM INTO` over a read-only connection, and delete the copy at the end.

## Plan

1. `src/trace/calibrate.ts`: `stretchesOf` cuts the snapshots of the Claude weekly window into stretches with their points and usage; `partOf` gives one call's points, `shareOf` sums them. The factor over all history, its quartiles and the calibration of windows nobody reads go.
2. The page's tile, `braid stats --window` and the comparison read these; the comparison uses points only when both periods have some.
3. `src/trace/db.ts`: schema 5 inserts the table's rows, and leaves a row that is there.
4. Tests, docs, then the figures and the speed on a copy.

## Out of scope

- Why a point has cost nearly twice the units since 22 December.
- `braid usage` and its weights.
- Prices of other providers.

## Failure modes

Each needs a test: a database at every earlier schema version opens and gets the rows once; two processes migrate at once; a row someone already added for the same model and date stays; a crash in the migration leaves the old version; a snapshot with no reset time; an extra reset; a 1-point fall; a range that starts or ends inside a stretch.

## Completion

- [ ] For the study's seven days the whole computer's usage gives 147 points over three windows, not 176
  Proof: a test on that week's percentages alone (times and percents, no names): 52, then 74 after the extra reset, then 21. And on a copy of the real database: 147 ± 2, with the programmes, "no programme" and what can't be shared out adding up to it. The old way gives 176.
- [ ] A 1-point fall changes nothing, and a real fall starts a window
  Proof: tests with the falls the braid brief names.
- [ ] The page, `braid stats --window` and the comparison agree
  Proof: one test that reads all three; pictures of the tile in the PR.
- [ ] Calls are weighed with the table's prices, in new and existing databases, and no old row changed
  Proof: tests per model and date, and the migration's tests. On the copy: usage per role before and after with the new weights, and the ratio, which the study expects to move from 0.72 to about 0.67 for the other project's main programme.
- [ ] `sources.md` in the item folder names both pages with their dates, and report.md cites them
  Proof: the file in the PR.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI runs the suites on the PR.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
