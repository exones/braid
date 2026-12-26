# Report: Paperwork: messages per merged strand, no reacting share

## What changed

- New figure `paperwork`: messages between the PM and the coordinators sent through T3, per strand merged in the range, with both numbers, in all and by programme. It is a tile beside the coordination ratio and `braid stats --metric paperwork`, both saying in the same words what is counted (also a message that tells of a board question or answer; not the board's own record of it) and that it doesn't judge whether a message was needed. No merged strand reads "no data".
- The reacting share is gone from `braid stats`, its help and the figures' code; it was never on the page. `--metric reacting` answers like any unknown name. What only it read in `claims.ts` went with it.
- `communication` says that a board question and the message that carried it count as two when both are stored.
- A message counts for the programme and project of its coordinator, whose strands it is divided by, so each counts once. On the copy about one message in eight goes between a PM and a coordinator of different programmes.
- **On data already stored, the figures by programme are right only after `braid trace repair --write`**, which this braid plans after its merge into `main`. The total over all programmes doesn't depend on it.
- For speed: the grouped query scans the table instead of using its index on time, the thread read normalises each id once and is kept until the database file changes, and the page with every programme makes the total only.
- No schema change, nothing written: the new code only reads.

![The tile, on made-up data](pictures/tile.png)

## Why

The user wants to see whether passing messages around makes more paperwork than needed. The share of usage spent reacting also counted the useful work a message unblocks (D0201.7).

## Validation

Change 1, the check on a copy, came first: over 2026-12-18 00:00 to 12-25 13:30 UTC the copy held 1,456 messages from coordinators to PMs and 1,207 from PMs to coordinators (earlier: 1,466 and 1,223), with the stored roles equal to the threads' and a programme on both sides of every one. The count holds, so the figure was built.

**Figures by programme depend on the stored ties.** The review found that the first copy still carried wrong programmes on some coordinator threads, and that the first hand count had placed half of one programme's messages by the code's own rule. Its own copy, over the same seven days:

| messages / merged strands | before `braid trace repair --write` | after |
| --- | --- | --- |
| programme Y (another project) | 142 / 7 | 217 / 7 |
| programme X | 1,046 / 140 | 891 / 136 |
| programme Z | 1,501 / 115 | 1,581 / 116 |
| all | 2,713 / 265 | 2,713 / 265 |

([review](https://github.com/exones/braid/pull/838#issuecomment-8104146444))

**Redone on a new copy**, 2026-12-19 23:00 to 12-26 23:00 UTC. `braid trace repair --write` of this build, run on the copy, found nothing to correct: the real database had been repaired a few minutes before the copy was made (not by this work), so the copy already stood as "after".

| | messages | merged strands | per strand | page | `braid stats` | by hand |
| --- | --- | --- | --- | --- | --- | --- |
| programme Y | 217 | 7 | 31 | 31 | 31 | 217 over 7 |
| programme X | 891 | 136 | 6.55 | 6.55 | 6.55 | |
| all | 2,713 | 265 | 10.24 | 10.24 | 10.24 | |

The page's column is what `metricsView`, the function behind `/api/metrics`, gave for the copy.

The hand count does not read a thread's stored programme. Each PM and coordinator message goes to the braid number in its coordinator's title, and that number to the plans of the coordinator's own project that list it (the `rows:` block and the Braids table): 217 messages for Y from five braids, the same number as the code, so no message differs. Every one of the 2,713 had its braid in some plan, none in two. The review's count by plan gave 214; inferred: the 3 are the messages of the fifth braid, which has exactly 3.

Strands: the merged pull requests of those braids give six (a goal's own pull request is no strand); the page and `braid stats` count seven. The seventh is a fast-lane story that the programme's plan names in its change log, not in its rows; the code takes a running plan's fast lanes as its braids (0134). With it the hand count is 7.

**Speed** on the same copy: a page view of 7 days, each sample in a new process (nothing kept in it), runs with and without the figure alternating, 7 each, median and range in ms:

| view | without | with |
| --- | --- | --- |
| programme X | 1,881 (1,662 to 1,919) | 1,843 (1,725 to 2,105) |
| programme Y | 1,446 (1,238 to 1,581) | 1,526 (1,299 to 1,969) |
| all programmes | 2,058 (1,815 to 2,486) | 2,128 (1,829 to 2,252) |
| programme X, with the range before | 2,243 (1,769 to 2,566) | 2,334 (1,905 to 2,459) |
| programme Y, with the range before | 1,810 (1,539 to 1,989) | 1,858 (1,713 to 2,130) |
| all, with the range before | 2,863 (2,483 to 3,213) | 2,982 (2,555 to 3,381) |

The differences (-40 to +120 ms) are inside the spread of either side. Repeated views in one process differ by 7 to 31 ms. What is left: the grouped query (about 14 ms a range) and, with a programme chosen, one read of the threads after a write (about 0.1 s before the id change).

Docs, from `docs` in BRAID.md: updated `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md` (D0201.7 added; D0201.3 and D0132.7 marked) and the help in `src/cli.ts`. Unchanged: `README.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items: none

Needs the user: none

## Impact

- components: the `braid` CLI (`stats --metric paperwork` new, `reacting` gone; `--metrics` follows) and the board's Metrics page (a sixth tile). `mergedInRange` is now the one filter for merged strands (`cost-per-strand`, By braid, the new figure; `rg "mergedInRange"`); `claimsOf` no longer returns the calls only the reacting share read (`rg "claimsOf"`: `communication` alone). `threadsOf` now normalises each row's id once, with the same result (`rg "threadsOf"`: `communication`, the new figure, the collect of remote runs). `Ctx` has a new optional `totalOnly`, set only by the page's tile.
- data: figures by programme on already stored data are right only after `braid trace repair --write`, planned after this braid's merge into `main`. Nothing stored changes by this PR.
- docs: `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md`, the `stats` help.
- client communication: the README needs nothing; a script that asks for `--metric reacting` now gets an error.

## Verified

- Type check passes: `npm run typecheck` (`tsc` on both projects), exit 0, on the final code.
- `test/trace-figures.test.ts`: 9 tests, 9 pass (a message in each direction, between coordinators, to a worker, a question whose message is stored, another programme's, no merged strand, the tile and `braid stats` in the same words, the page's total with every programme, `reacting` unknown).
- The counts and times above: log, 2026-12-26, the `Measured:` entries.
- No `reacting` left in `src` or `web/src`: `rg -i reacting src web/src` finds nothing.
- No write to `messages` in the diff: the only new statements are `SELECT`s.
- A message that carries a board question is stored as a `t3` row too and so counts: the [review](https://github.com/exones/braid/pull/838#issuecomment-8104146444) found 1 of 2,713 PM and coordinator messages in T3 without a `t3` row, and 624 stored ones naming a board request near its opening or answer.
- The messages between PMs and threads of unknown role (about 225) are with errand threads (scheduled ticks, watchers, one-off tasks), no coordinator among them, so the figure is not low for it: the same [review](https://github.com/exones/braid/pull/838#issuecomment-8104146444), which read their titles and texts.

## Assumed or not checked

- assumed: the other test files pass, `test/trace-metrics.test.ts` with its reacting lines removed included: CI runs them.
- not checked: the live page on the real database; the installed braid is older.
