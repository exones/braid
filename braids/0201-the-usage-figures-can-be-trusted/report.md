The figures on the Metrics page and in `braid stats` now mean what they say, for every project in braid's list. A study on 2026-12-25 found eight faults in them; seven are corrected, and for the eighth (work on a second computer) the page says how many runs are missing.

| # | Fault | Now | Strand |
| --- | --- | --- | --- |
| 1, 2 | Threads carried another project's programme, or none | Project and braid must both match, over the plans of every listed project; records lost to a lock are kept and written later; `braid trace repair` corrects what is stored | A, J |
| 3 | The coordination ratio divided by workers only | PM and coordinators over all other work, beside usage by role | B |
| 4 | Usage per merged strand and flow times came from one checkout | Every listed project, matched on project and id; coordinator and PM left out for stories too | C, E |
| 5 | A week showed 176% where 147 points were used | Points really gained, shared out by usage, "over n windows" | D |
| 6 | Old price weights | List prices per model from the day each came into force | D |
| 7 | "Share spent reacting to messages" passed 100% | Dropped by the user; messages between the PM and the coordinators per merged strand instead | B, I |
| 8 | A second computer's work was missing without a word | "Not included: N runs of agents on another computer" | B |

Found on the way: the collector held the database's lock for about 9 s and made other commands lose records (F: under 1 s), and one collect took over 5 minutes (G: about 10 s on a copy).

**An incident.** On 2026-12-26 at 21:50 UTC a reviewer of this braid ran `braid trace repair --write` on the user's real trace database, before the user's go. The command ran with a scratch home, but with a copied `trace.json`, which holds the real file's full path. The installed braid could then neither read nor write the database for about an hour. The user chose to put it back as it was, and the PM did so from the repair's backup: usage and messages of the gap were read in again, some events and limit readings between 22:00 and 22:50 UTC are lost. The docs now warn about it (`docs/cli.md`); a guard in the code is leftover 2026-12-26-gmx9.

**After the merge**, with the PM: a copy of the real database, the install from `main`, `braid trace repair` without `--write` with its table to the PM (the two PM sessions of 0201/J stand in it inside a grouped row, not by name), and `--write` only on the user's own separate go. Until then the figures by programme on stored data are still partly wrong.

Decisions: the user: drop the reacting share and show paperwork (snowy-mango-ita8); keep a list of sessions in the database (windy-zebra-7ypg); put the real database back (humble-helmet-vkau). The rest: `braid decisions 0201`.
For later items: the leftovers named under Assumed or not checked, and those the strands' log entries name.
Needs the user:
- data: trace schema 5 (seven price rows added, nothing changed or deleted; in the approved plan). An older braid refuses the database afterwards.
- process: three tests of the removed factor over all history went with it (0201/D).

## Impact

- components: the `braid` CLI and the board's Metrics page. New: `braid trace repair`, `stats --metric paperwork`. Gone: `--metric reacting`, and the factor fields of `stats --window --json`. `coordination` has other columns; `--json` gains `untagged`, `remote`, `project`, `warnings` and `points`. Handled in the strands; no skill reads any of them.
- data: schema 5; `meta` entries for the plans' digests and the receivers' sessions; a file of kept records beside the database; the first collect after the install names projects and fills empty programmes, without a backup of its own, so a copy is made first. `messages` rows keep an old project hash (read from the code). Wrong programmes wait for `repair --write` (owner: the user's go, through the PM).
- upgrade: a database at schema 1 to 4 loads and is brought to 5 at the first write.
- install: no change to the package or the scripts.
- docs: `README.md`, `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md`, `docs/decisions-history.md`, `docs/roadmap.md` and the help text, brought together in 0201/E.
- client communication: figures noted down before 2026-12-26 don't compare: the ratio's definition, the weights, the weekly share and usage per merged strand changed. No skill change.

## Verified

All on scratch copies of the real database, made read-only and deleted afterwards, with the build of 11a33e32 (all strands, `main` with 0135 merged in). Each scratch `trace.json` was checked with `trace status` to name its copy first. "X" is the other project's main programme, "Z" another one of that project.

**The study's seven days** (2026-12-18 00:00 to 12-25 13:30 UTC, old weights: the seven new price rows removed on the copy):

| | The study | Corrected copy | Uncorrected copy (known bad case) |
| --- | --- | --- | --- |
| X, usage | 1,946M | 1,901M (-2.3%) | 1,717M (-11.7%) |
| X, ratio | 0.72 | 0.753 as stored; 0.721 with the fast-lane threads below | 0.82 |
| This project's programme, usage | 1,155M | 1,157M (+0.1%) | 1,470M (+27%) |
| This project's programme, ratio | 0.66 | 0.660 | 0.65 |

- X's ratio as stored is 0.003 outside the band. The difference is accounted for (log, 2026-12-26, `Measured:`, with the usage of each braid): 27 fast-lane threads of eight braids, 47.9M, stand in no plan and so have no programme (leftover 2026-12-26-dd24). With them X is 1,949M and 0.721.
- The uncorrected copy no longer reads 1,280M and 1,488M, as the brief expected: X's empty threads have since been filled. It still fails both usage bands.
- A second repair of the corrected copy says "Nothing to correct."

**The page and `braid stats`, from two projects' checkouts** (2026-12-20 23:00 to 12-27 23:00 UTC, new weights; `metricsView`, the function behind `/api/metrics`, and `stats --metrics` / `--window`). All three readings are equal in every cell:

| | Points | Ratio | Messages per merged strand | Cache | Cold | Per merged strand |
| --- | --- | --- | --- | --- | --- | --- |
| All | 132.1 over 3 windows | 0.69 | 10.03 (2,658 over 265) | 96.4% | 10.4% | 5.96M over 259 |
| X | 73.6 over 3 windows | 0.68 | 13.60 (1,564 over 115) | 96.4% | 11.3% | 8.07M over 109 |
| This project's programme | 43.4 over 3 windows | 0.68 | 6.35 (876 over 138) | 96.8% | 6.3% | 4.03M over 138 |
| Z | 9.03 over 3 windows | 1.16 | 32.33 (194 over 6) | 94.5% | 18.7% | 12.83M over 6 |

Usage per merged strand counts fewer strands than the messages where a strand has no traced call of its own.

**The weekly share**, all programmes: 132.1 points over 3 windows (7 days), 226.8 over 4 (14 days), 338.0 over 5 (30 days). Every value over 100 says its windows.

- Messages per merged strand counted by hand for one programme and period, equal to the page and `braid stats`: 217 over 7, by the worker and again by the reviewer (report of 0201/I).
- Docs: report of 0201/E. After merging 0135, the links in the docs hold and nothing in them contradicts it.
- Merged strands moved between programmes from one copy to the next (265 in all, unchanged) because five stories stand in no plan and take the programme their calls carry: the repair corrected those ties, four to none and one to X.
- Type check after the merge of `main`: `braid gate`, exit 0. The suites: CI.

## Assumed or not checked

- assumed: a collect on the real board takes about 10 s; only copies were timed. It is seen after the install, with the page's load time under a programme filter and its "still being read" state.
- inferred: X's empty threads were filled by a collect of the older braid run from the other project's checkout; it fits the rule in its code, and no record names the run.
- not explained: about 0.001 of X's ratio (the study's 22M of checker usage against 23.9M).
- not checked: `braid trace repair --write` with this final build on the real database.
- Known gaps, noted as leftovers: fast-lane items in no plan have no programme (2026-12-26-dd24, 2026-12-26-qa1t); runs on another computer without a programme (2026-12-26-oosi); two Claude accounts on one computer (2026-12-26-igum); an older braid can't read the repair's backup (2026-12-26-h0il).
