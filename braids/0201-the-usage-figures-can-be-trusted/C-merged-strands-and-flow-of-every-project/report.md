# 0201/C report: merged strands and flow of every project

## What changed and why

Usage per merged strand, the By braid table and the flow times read one checkout's records and matched braid numbers without the project.

- **Items of every project.** The item facts are read for every project in braid's list, one after another, and for the checkout a command runs in when it isn't listed. Each item carries its project and the programme its own project's plans give its braid.
- **Project and id.** Usage per strand, fix rounds, the By braid rows and the opened row, the flow pairs (ask to answer, hold to resume) and a thread trace's hand-off marks match on project and id. When the range holds more than one project, `--by braid|strand` and the page name it ("web 0138"); `--json` has `project` as its own field and `key` stays the id.
- **Flow follows the filters.** `--programme` and `--project` narrow the item times too.
- **Said, not silent.** "no strands from X: …" for a project that can't be read, and a line where GitHub's list of 1000 pull requests was full: in `braid stats` (`warnings` in `--json`), the comparison's caveats, under the tiles and in the By braid table.
- **A label that says what it counts.** The tile reads "Per merged strand (own threads)", "without coordinator and PM".
- **Only while in use.** The board no longer reads the records at its start.

## Figures on a corrected copy

A copy of the real trace database, repaired by this build. Range 2026-12-18 13:30 to 12-25 13:30 UTC. "Programme X" is the other project's main programme. M = million effective units.

| Reading | strands | mean |
|---|---|---|
| Programme X, this build, from this checkout | 80 | 11.4M |
| Programme X, this build, from the other project's checkout | 80 | 11.4M (every row equal) |
| Programme X, installed braid, from this checkout, uncorrected (the fault) | 4 | 21M |
| Programme X, installed braid, from the other checkout, corrected | 53 | 11.4M |
| Programme X, installed braid, the other checkout as of 12-25 13:30, uncorrected | 41 | 12.3M |

Flow, launch to PR / PR to merge: 244 / 239 items without a programme, 84 / 81 under programme X.

**Deviation from the brief's proof:** it expected "close to the 36 strands with a mean of 13.0M". The mean is close, the count is not:

- The study's figure depended on which briefs that checkout had that day. The old rule on a clone of it at 12-25 13:30 gives 41 strands (12.3M), today 49 to 50.
- This build counts 80. Against the old code's 53 on the same corrected copy: 20 merged strands without a brief in that checkout (shown as `untiered`), and 7 more from taking a strand's programme from the plan instead of its calls.

## Decisions

- A merged strand without a brief in the read checkout counts, untiered. Otherwise a braid not yet merged into `main` would be missing from its own project's figure, and the count would depend on how old the listed checkout is.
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

- The other project's list of pull requests is already at GitHub's limit of 1000, so its oldest are missing today. Reading pull requests another way is already an idea in the inbox.
- `braid times` says nothing when its own list is cut.
- A strand without a brief in the listed checkout has no tier; reading the braid's branch would give it one.

Needs the user: none

## Impact

- components: `braid stats` (`--by braid|strand`, `cost-per-strand`, `flow`, `compare`) and the board's Metrics page. Searched `src`, `web/src` and `test` for `ItemFact`, `keyOf`, `loadItemFacts`, `mergedStrandSpend`, `prsByItem`, `groupOf`, `flowTimes`: `ItemFact` has two new optional fields (`src/trace/compare.ts`, `src/board/item-facts.ts`, tests with their own lists: as before); `keyOf` is unchanged and `grouping` wraps it (`computeStats`, the metrics of `metrics.ts`, `metrics-items.ts`, `metrics-events.ts`); `loadItemFacts` (`stats-metrics.ts`, `stats-compare.ts`, the board's worker) now reads the project list from braid's home; `prsByItem` keeps its result (`braid times`), `readPrs` adds whether the list was full; `groupOf` takes the range's calls (only `metrics-page.ts`).
- data: nothing stored changes.
- upgrade: nothing to do.
- docs: the list above.
- client communication: `--json` rows of `--by braid|strand` gain `project`, metrics gain `warnings`; the figures per merged strand change.

## Verified

- Two projects with equal ids stay apart in the tile, the table, an opened row and `braid stats`; the same strands from a main checkout, a worktree, another project's checkout and an unlisted one; flow under a programme and a project; an unreadable project and a cut list are said: `test/trace-merged-strands.test.ts`, `braid gate -- npm run test -- test/trace-merged-strands.test.ts`: pass 6, fail 0. On the code before this change (commit f93b5e1c) all 6 fail.
- The figures on the copy: log, 2026-12-26, `Plan:`, `Measured:`, `Found:`. The copies and the clone are deleted; the real databases were only read.
- The page with one and two projects, phone and desktop: the pictures above; the page is as wide as the window in each.
- Type check (the worker gate): `braid gate`, `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`, exit 0.
- Links in the changed docs: `node scripts/check-markdown-links.mjs`, none broken.

## Assumed or not checked

- assumed: `test/metrics-speed.test.ts` passes unchanged and the other suites pass on Windows and Ubuntu; CI runs them.
- not checked: the time a first read of the item records takes with several projects on a slow GitHub; on the copy one `braid stats` reading three projects took 14 to 16 s. The page doesn't wait for it.
- inferred: the 7 extra strands come from the programme rule; counted as the difference between the two builds on one copy, not listed one by one.
