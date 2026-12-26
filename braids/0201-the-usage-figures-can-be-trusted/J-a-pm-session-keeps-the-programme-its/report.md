# 0201/J A PM session keeps the programme its title names

## What changed

- `planTies` (`src/trace/tie.ts`): a PM thread whose title names exactly one programme of its own project no longer takes the programme of the braid number on its row. A name inside a longer one counts as the longer one only. No name or several: as before. The thread id and session rules keep their place. Other roles are unchanged.
- The same function's events: a PM thread's compaction events follow the thread in that case, because the collector copies the row's braid number onto them.

## Why

The collector can take a braid number from a session's text, and the repair would have written another programme onto two PM sessions.

## Where else a wrong number is written

No programme is written before `planTies` sees the row. What is written is the braid and strand number from the text, on the thread row and on its compaction events (`src/trace/collect.ts`). The events are covered here. The number on the thread row stays, so figures by braid may still count such a session under that braid; changing what the collector reads from text is out of scope.

## Validation

Two copies of one `VACUUM INTO` snapshot of the real database, `braid trace repair --write` by the build of eebe7a15 and by this one:

| Table | Rows | Differ | What differs |
| --- | --- | --- | --- |
| threads | 6421 | 2 | programme only: session 1 (19.686M) and session 2 (4.730M), X before, Y after |
| calls | 254986 | 0 | |
| events | 15983 | 4 | programme only, X before, Y after: see below |

The events, all `compaction`: session 1: `40690299058538`, `142481354450784`, `216788285267947`; session 2: `201070426970016`.

In the table that `braid trace repair` prints without `--write`, the two sessions are part of one row (this project's programme to Y): 40 threads instead of 38, and the X row has 171 instead of 173. The table groups threads and doesn't name them.

## Docs

- Updated: `docs/cli.md` (the tie rules), `docs/decisions.md` (D0201.6), the `braid trace` help in `src/cli.ts`.
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

For later items: the collector's braid number from session text stays on the thread row.
Needs the user: none

## Impact

- components: `braid trace collect`, the board's ticker and `braid trace repair` share `planTies` (`rg planTies`: `tieProgrammes` in `tie.ts`, `repair.ts`). Only PM threads with exactly one programme name in their title tie differently.
- data: the real repair will give two PM sessions and four of their events programme Y instead of X. No schema change.

## Verified

- A new test ties through collect and repair, with the failure modes: `test/trace-programmes.test.ts`, 17 of 17 pass. Without the thread rule it fails (`pm` and `pm-longer` get the braid's programme); without the event line it fails on `compaction pm`.
- The repair moves only the two sessions and their four events: the log's `Measured:` entry of 2026-12-26 and the table above.
- The comparison catches one changed value: one `calls.output` raised by one gave 1 differing row.
- Gate `braid gate` (`npm run typecheck`, `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`): exit 0. CI runs the suites on the PR.

## Assumed or not checked

- assumed: the real database still gives the same difference when the repair runs; the snapshot is from 2026-12-26.
- The collect order (without `correct`) showed no difference on the snapshot because every row there already holds what it would fill; that path is covered by the test only.
