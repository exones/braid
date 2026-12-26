# 0201/D report: weekly share and price weights

## What changed and why

The weekly share used one factor over all history, so past days showed what they never took (176% for a week that gained 147 points). Calls were weighed at prices that had changed.

- **Points of the weekly allowance.** Between two changes of the provider's percentage, the points gained are shared out by usage; a programme's, role's or day's points are the sum of its parts. The page's tile, `braid stats --window` and the comparison read one function (`shareOf` and `partOf` in `src/trace/calibrate.ts`). The factor over all history, its spread and the wrong sentence are gone.
- **Windows.** A later reset time (by more than 5 minutes: the stored one jitters by 1.4 s) or a fall of more than 1 point starts a window at 0. A fall of 1 changes nothing.
- **What can't be shared out is said:** points gained with no usage seen, and usage before the first snapshot or after a window's newest change. With no points the figure is in effective units.
- **Label.** The tile reads "148.9, points of the weekly allowance, over 3 windows".
- **Comparison.** Two ranges (the tile with "Compare with", and `braid stats compare`) are in points only when at least 90% of the counted usage of both has some, else both are in effective usage and the reason is said. The tile's figure before has its unit and names what its points leave out: "101.0 points, leaves out 2.0% of its usage, which could not be shared out". Usage per strand is always in effective usage.
- **A renamed Claude instance.** The snapshots were read from the instance with the oldest one, so usage after a rename would have had no points. Now the one in use longest counts, and before its first snapshot the one used then. The real snapshots name a single instance, so no figure changes.
- **Prices.** Schema 5 adds the brief's seven rows, for new and existing databases; the four old rows stay. Both sources were read again on 2026-12-26 and agree with the table ([sources.md](sources.md), S1 for the prices, S2 for the dates).

## Figures on a corrected copy

The real trace database copied over a read-only connection and repaired. Range 2026-12-18 00:00 to 12-25 13:30 UTC. "X" is the other project's main programme, "this project" this project's programme.

| Stretch of the range | Points | The study's whole steps |
|---|---|---|
| to the extra reset on 12-22 | 52.91 | 52 |
| to the regular reset on 12-24 06:00 | 74.00 | 74 |
| to 12-25 13:30 | 21.96 | 21 |
| Sum, over 3 windows | **148.87** | 147 |

The range's two ends cut a step each (18 to 19, 21 to 22), and those parts count: 0.91 and 0.96. The programmes take 142.66, no programme 6.21, unseen 0: together 148.87. 41.4M of 3,238M units lie after a window's newest change and have no points.

The old way gives 169.9 for the same range today, 181.0 with the snapshots known at its end and 177.7 with those of 06:00 that day (the page showed 176): its answer for a past week kept moving.

Usage per role, M effective units, old weights and new:

| | PM | Coordinator | Worker | Reviewer | Checker | Sprinter | Researcher | Unknown | Total | Ratio |
|---|---|---|---|---|---|---|---|---|---|---|
| All, old | 549 | 1038 | 1158 | 654 | 146 | 92 | 43 | 58 | 3738 | |
| All, new | 441 | 900 | 961 | 623 | 136 | 86 | 42 | 50 | 3238 | |
| X, old | 278 | 562 | 610 | 389 | 24 | 52 | 9 | 0 | 1925 | 0.775 |
| X, new | 209 | 494 | 504 | 389 | 23 | 48 | 10 | 0 | 1676 | 0.722 |
| This project, old | 116 | 344 | 406 | 158 | 93 | 17 | 23 | 0 | 1157 | 0.660 |
| This project, new | 93 | 290 | 335 | 131 | 86 | 17 | 23 | 0 | 975 | 0.648 |

**X's ratio falls by 0.053, as the study expected (0.72 to 0.67), but from 0.775.** The start is not a matter of weights. Matched thread by thread, at the old weights:

| Step | PM and coordinator, M | Work, M | Ratio |
|---|---|---|---|
| As stored after the repair | 840.824 | 1084.468 | 0.7753 |
| Without two PM sessions of programme Y of the same project (19.686M and 4.730M) | 816.408 | 1084.468 | 0.7528 |
| With 27 fast-lane threads that have no programme (47.940M, eight braids) | 816.408 | 1132.407 | **0.7209** |

- The two sessions' titles and first messages name Y. Before the repair they carried this project's programme. The repair gives them X, because `planTies` (`src/trace/tie.ts`) looks up the braid number the collector took from the session's text, one on X's plan, before the PM's thread id, session and title. 0201/J changes that order.
- X's plan log names all eight braids, no other plan of the project does, and the study's own rule, rerun on the copy, counts the same 27 threads and gives 0.7209 too.
- Unexplained: the study's 22M of checker usage against 23.9M here, about 0.001 of the ratio.

## Time of the uncached page view

One corrected copy per schema, a new process per run, base dfecc084 and this code alternating, 1,087 item records read beforehand, 7 days. One warm-up run dropped, 7 counted. The computer wasn't quiet, so indicative only.

| Programme | compare | base: median (min to max), ms | this code: median (min to max), ms |
|---|---|---|---|
| X | off | 2702 (2143 to 2906) | 2318 (1990 to 2886) |
| X | on | 3090 (2925 to 3363) | 2616 (2230 to 3097) |
| default (most recently active) | off | 2363 (2288 to 3070) | 1911 (1712 to 2307) |
| default | on | 2904 (2730 to 3445) | 2696 (2331 to 3079) |

No median is higher; the ranges overlap, so no gain is claimed.

## Decisions

- `window` in `braid stats --window --json` now holds provider, window, snapshots, windows and unseen; the factor, its spread and the stretch counts are gone, since the brief ends the one factor. Rows and totals gain `points`, the total `unshared`. `usageUnit` and `unit` in the comparison's `--json` say points.
- Only the Claude weekly window is computed: nothing read the other windows' calibration.
- The first snapshot starts the count, also when its reset time tells when the week began: the brief leaves usage before it out.
- Points in a comparison only from 90% covered on: on the real data the ranges are 95% or more covered, or 76% or less, and a day without points has no figure, which turned verdicts into "can't decide" (log, 2026-12-26).
- After an extra reset, points already there at the first reading belong to the time since the reading before it.
- An exact model name beats a family row, so a family row someone adds later doesn't change the named models.

## Pictures (made-up data)

- 7 days compared, both covered: [desktop](pictures/overview-desktop.png), [phone](pictures/overview-phone.png)
- 14 days compared, the range before mostly older than the snapshots: [desktop](pictures/partly-covered-desktop.png)
- One programme, 7 days: [desktop](pictures/programme-desktop.png)
- Control view: [phone](pictures/control-phone.png)

## Docs checked

- Updated: `README.md`, `docs/getting-started.md`, `docs/cli.md` (`--window`, the comparison, `limits`, `prices`, the schema version), `docs/board.md`, `docs/roadmap.md`, `docs/decisions.md` (D0201.5; D0132.2, D0132.4 and D0132.7 point to it), the CLI's help text.
- Unchanged, nothing untrue in them: `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/npm-distribution.md`.

For later items:

- A partial drop of more than 1 point without a real reset (a larger allowance in mid-week, say) would count as a window from 0 and add its whole percentage. The brief's rule; the data so far has no such case.

Needs the user: none

## Impact

- components: `braid stats --window`, `braid stats compare`, the Metrics page's first tile and Control view; every figure in effective usage changes with the weights. Searched `src`, `web/src`, `test` and `.agents` for `calibrate`, `claudeWeekly`, `countsFor`, `loadPrices`, `readEffective`, `usageUnit`, `SEED_PRICES`, `SCHEMA_VERSION`: the readers are `stats.ts`, `compare.ts`, `metrics-page.ts` and `metrics.ts` (changed); `metrics-events.ts` and `claims.ts` read the prices and need no change. 0135's pace (`src/pace/`) imports only `trace/config` and `trace/db`, for its own log: neither the calibration nor the prices.
- data: schema 5 adds seven rows to `prices`. No row is changed or deleted, no table or column added.
- upgrade: a database at schema 1 to 4 gets the rows at the first command that writes; an older braid then refuses it as newer, as with every schema. Baselines hold periods, so both sides are computed anew.
- docs: the list above.
- client communication: figures in effective usage from before and after this change are not comparable; the weekly share is in points; the `--json` changes above.

## Verified

- Points: the study's week (52, 74, 21), falls of 1 point as in the real snapshots, extra and regular resets, no reset time, a range cut inside a stretch, unseen points, parts that add up, and the page, `--window` and the comparison against each other: `braid gate -- npm run test -- test/trace-calibrate.test.ts`, pass 14, fail 0. The same file: what `--window` and the comparison's caveats say is left out, a baseline mostly older than the snapshots, a renamed and a second Claude instance.
- The tile compared: a mostly covered, a partly covered and an uncovered range before, points on one side only, and what this range's own points leave out: `test/metrics-page.test.ts`.
- Prices and migration: every schema from 1 to 4, opened twice; three processes at once; an own row kept; a failure half way; each model and date: the same command with `test/trace-prices.test.ts`, pass 9, fail 0.
- The changed suites, one at a time: stats-compare 9, metrics-page 10, trace-metrics 9, stats 11, metrics-speed 17, fail 0 in each.
- The migration on the copy: 52 ms; calls, threads, events, messages, limits, cursors, pace_decisions and the old price rows equal by hash before and after. Log 2026-12-26, `Measured:`.
- The figures on the copy, and how much of each range has points: the same log. The real databases were only read.
- `main` is still at schema 4, looked at before the first commit of the migration and before the last push.
- Type check (the worker gate): `braid gate`, `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`, exit 0.
- Links in the changed docs: `node scripts/check-markdown-links.mjs`, none broken.

## Assumed or not checked

- assumed: the other suites pass on Windows and Ubuntu; CI runs them.
- not checked: the release notes before 2026-09-10; no row is that old.
- not checked on real data: two Claude accounts used at once. The one in use longest is read and all Claude usage counts toward it, as before.
- not measured again: the page's times above, taken before the review round; the round adds no read of the calls.
