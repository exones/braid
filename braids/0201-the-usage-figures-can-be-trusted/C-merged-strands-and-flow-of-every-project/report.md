# 0201/C report: merged strands and flow of every project

## What changed and why

Usage per merged strand, the By braid table and the flow times read one checkout's records and matched braid numbers without the project.

- **Items of every project.** The item facts are read for every project in braid's list, one after another, and for the checkout a command runs in when it isn't listed. Each item carries its project.
- **Programme.** From the item's own project's plans; a plan always wins. When no plan names its braid, the one programme the item's own calls carry in that project; with none or several, none. The same for the figure per strand, fix rounds, the By braid table's merged counts and the flow item times.
- **Project and id.** Usage per strand, fix rounds, the By braid rows and the opened row, the flow pairs (ask to answer, hold to resume) and a thread trace's hand-off marks match on project and id. When the range holds more than one project, `--by braid|strand` and the page name it ("web 0138"); `--json` has `project` as its own field and `key` stays the id.
- **Flow follows the filters.** `--programme` and `--project` narrow the item times too.
- **A goal's own pull request is no strand.** A number counts as a story only when no pull request or record holds a strand of it and its folder has none.
- **Said, not silent.** A project that can't be read ("no strands from X: …"), plans that can't be read or parsed, and a full list of 1000 pull requests: in `braid stats` (`warnings` in `--json`), the comparison's caveats, under the tiles and in the By braid table. The texts are fixed, so no message of `git`, `gh` or the file system carries a local path into them.
- **While the records are read the first time**, By braid says so and the Control view asks again by itself.
- **A label that says what it counts.** The tile reads "Per merged strand (own threads)", "without coordinator and PM".
- **Only while in use.** The board no longer reads the records at its start.

## Figures on a corrected copy

A copy of the real trace database, repaired by this build. Range 2026-12-18 13:30 to 12-25 13:30 UTC. "Programme X" is the other project's main programme. M = million effective units.

| Reading | strands | mean |
|---|---|---|
| This build, from this checkout | 92 | 10.85M |
| This build, from the other project's checkout | 92 | 10.85M (every row equal) |
| Installed braid, from this checkout, uncorrected (the fault) | 4 | 21M |
| Installed braid, from the other checkout, corrected | 53 | 11.4M |
| Installed braid, from the other checkout, uncorrected, as of 12-25 06:00 | 36 | 12.56M |

Flow, launch to PR / PR to merge: 244 / 239 items without a programme, 98 / 93 under programme X.

### From the study's 36 to 92

The brief expected "close to the 36 strands with a mean of 13.0M". The study's own list of strands doesn't exist. The set compared here is rebuilt with the old rule as of 12-25 06:00, and all 36 of that rebuilt set are among the 92; that they are the study's 36 is inferred from the count and the time. The installed braid, run from the other project's checkout over the same range, gives a count that depends on which briefs that checkout had that day:

| As of (UTC) | strands | mean |
|---|---|---|
| 12-23 13:30 | 20 | 10.75M |
| 12-24 13:30 | 35 | 12.24M |
| 12-25 06:00 (the study's count) | 36 | 12.56M |
| 12-25 13:30 | 41 | 12.34M |
| 12-26, uncorrected | 49 | 11.77M |
| 12-26, corrected copy | 53 | 11.36M |

The study gives 13.0M for its 36; this reading gives 12.56M. The difference is unexplained: the study's command isn't recorded.

So 92 = the rebuilt 36 + 17 the same checkout has gained since + 39 the old rule doesn't count:

- **20** have no brief in that checkout (counted here as `untiered`; 3 of them also had another project's calls under the same id first).
- **19** had this project's calls first under the same id, and the old rule took the item's programme from that first call: 6 strands and 13 stories (7 of the stories in no plan).

12 of the 92 are stories no plan names, counted through their calls: 5 the installed braid counted too, 7 it didn't (among the 19). Each of the 39 and of the 12 has exactly one merged pull request in the range, none a planning or final pull request.

Usage, M: 602.1 (the 53) − 48.4 (the 5 unplanned stories as the old rule measured them) − 32.7 (another project's calls under the same ids, 10 of the other 48) + 37.0 (those 5, own calls) + 53.1 (the 7) + 387.2 (the other 32 of the 39) = 998.2 (the 92). One further merged strand has no traced call and is listed as such.

## Time of the uncached page view

One corrected copy, the same clock for both, the braid checkout, 7 days, a new process per run, base f93b5e1c and this code alternating. One warm-up run dropped, 7 counted. The computer wasn't quiet, so these are indicative. Item records are read beforehand (the page reads them in a worker thread): 520 items for the base, 1081 now.

| Programme | compare | base: median (min to max), ms | this code: median (min to max), ms |
|---|---|---|---|
| X | off | 3908 (2538 to 4968) | 4328 (3695 to 4723) |
| X | on | 3798 (2117 to 4680) | 4417 (2368 to 6153) |
| default (most recently active) | off | 3782 (2952 to 4713) | 3544 (3211 to 4623) |
| default | on | 4152 (1889 to 5061) | 3960 (1945 to 4745) |

Every difference is inside the spread. Under programme X the median is 0.4 to 0.6 s higher: the view counts 115 merged strands there, the base 44, because it reads only one project's records. An earlier reading of this round, with 95 braids' calls read for the strands, took about 1.5 s more; only the merged strands' own threads are read now (40k calls instead of 103k). The programme lookup runs once per view, also with compare, and took 31 ms.

## Decisions

- The programme of a braid in no plan: the coordinator's (above, and in the brief).
- A merged strand without a brief in the read checkout counts, untiered. Otherwise a braid not yet merged into `main` would be missing from its own project's figure.
- Under `--programme`, `fix-rounds` picks the items by their programme (so it now reads the briefs and GitHub too); cost per review, a figure of usage, still follows the threads' own programme.
- The startup read of the records is gone, for "only while it is in use". The first open after a board start gets the strand figures a few seconds later.
- A project is named by its repository (as threads are); only a project that can't be read is named by its entry in the list.
- An item fact without project or programme (a caller's own list) is matched as before, by id.

## Pictures (made-up data)

- By braid, two projects: [desktop](pictures/braids-two-desktop.png), [phone](pictures/braids-two-phone.png)
- By braid, one project: [desktop](pictures/braids-one-desktop.png), [phone](pictures/braids-one-phone.png)
- Overview: [two projects](pictures/overview-two-desktop.png), [one project](pictures/overview-one-desktop.png)

## Docs checked

- Updated: `docs/cli.md`, `docs/board.md`, `docs/decisions.md` (D0201.4), the CLI's help text (`src/cli.ts`).
- Unchanged, nothing untrue in them: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items:

- A story without strands is counted only where its brief is, so a checkout behind `main` can miss stories; reading the braid's branch would give them, and the tier of unbriefed strands.
- The other project's list of pull requests is already at GitHub's limit of 1000, so its oldest are missing today. Reading pull requests another way is already an idea in the inbox.
- `braid times` says nothing when its own list is cut.

Needs the user: none

## Impact

- speed: the programme of a braid in no plan is looked up once per page view, from the threads and the index on `calls (thread, at)`; the strands' usage reads only their own threads (`Query.threads`). No schema or index change.
- components: `braid stats` (`--by braid|strand`, `cost-per-strand`, `flow`, `fix-rounds` under a programme, `compare`) and the board's Metrics page. Searched `src`, `web/src` and `test` for `ItemFact`, `keyOf`, `loadItemFacts`, `mergedStrandSpend`, `prsByItem`, `groupOf`, `flowTimes`, `fixRounds`: `ItemFact` has two new optional fields (`compare.ts`, `item-facts.ts`, tests with their own lists: as before); `keyOf` is unchanged and `grouping` wraps it; `Query` gains an optional `threads`; `sharedOnce` is new beside `sharingReads`; `loadItemFacts` now reads the project list from braid's home; `prsByItem` keeps its result (`braid times`), `readPrs` adds whether the list was full; `ControlView` gains `itemsPending`.
- data: nothing stored changes.
- upgrade: until `braid trace repair --write` has run, threads stored under a folder hash count for no strand and show as their own project name, and a braid in no plan can take another project's programme (a thread tied to it wrongly before 0201/A). That run is planned after the merge and install.
- docs: the list above.
- client communication: `--json` rows of `--by braid|strand` gain `project`, metrics gain `warnings`; the figures per merged strand change.

## Verified

- Equal ids of two projects stay apart; the same strands from a main checkout, a worktree, another project's checkout and an unlisted one; flow under a programme and a project; an unreadable project, an unparsed plan and a cut list are said, without local paths; a goal's own pull request is not counted and an unbriefed merged strand is; the programme of a braid in no plan (one, two, a plan that disagrees, equal numbers in two projects) for cost, fix rounds, By braid and flow; the Control view's pending flag; the programme lookup once per view and with compare, none when every braid in range is planned, and no scan of the calls: `test/trace-merged-strands.test.ts`, `braid gate -- npm run test -- test/trace-merged-strands.test.ts`: pass 11, fail 0. With the source of 6c90cdc3, 5 of the first 10 fail (the four new tests and the changed message); with the source of 61be24ec the lookup test fails (3 lookups).
- The figures on a fresh corrected copy are the same after the speed change: 92 strands from both checkouts, flow 244 / 239 and 98 / 93, 106 items and 301 reviews in fix rounds under X. Commands: `braid stats --metric cost-per-strand|flow|fix-rounds` with the range and programme above.
- The figures on the copy: log, 2026-12-26, `Measured:`, `Found:`. The copies are deleted; the real databases were only read.
- The page with one and two projects, phone and desktop: the pictures above; the page is as wide as the window in each.
- Type check (the worker gate): `braid gate`, `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`, exit 0.
- Links in the changed docs: `node scripts/check-markdown-links.mjs`, none broken.

## Assumed or not checked

- inferred: the identity of the study's 36 (see above).
- not measured: no timing case with items in CI; a time limit there wouldn't be stable, so the test counts the lookups and checks the query plan instead.
- assumed: `test/metrics-speed.test.ts` passes unchanged and the other suites pass on Windows and Ubuntu; CI runs them.
- not checked: the Control view's and By braid's pending state in a browser.
- not checked: the time a first read of the item records takes with several projects on a slow GitHub; on the copy one `braid stats` reading three projects took 12 to 16 s. The page doesn't wait for it.
