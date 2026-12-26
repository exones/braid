# 0201/A report: every thread counts for its own programme

## What changed and why

The collector matched a thread's braid number with the plans of whichever checkout it ran in. Braid numbers repeat between projects, so another project's usage was filed under this project's programme, and many threads had none.

- **Ties by project and braid.** A collect reads the plans of every project in braid's list and gives a programme only where project and braid both match. A PM thread is still tied by its thread id; the programme's name in a PM's title counts only within the thread's own project. No match: no programme.
- **A hash becomes a project's name** when its transcript folder or T3 project belongs to a listed project's checkout or worktree. Only the name is stored.
- **Events** get their programme the same way, or from the thread that made them (compactions). The board's own pause and resume events now store their project.
- **Launch and title records that can't be written are kept** in `<database>.kept.jsonl`, counted as a failure, and written once at the next collect, or before the next launch or title that can be written, so an older record never overwrites a newer one. A record the table refuses is counted and dropped.
- **`braid trace repair [--write]`** shows what is stored wrong and, with `--write`, backs the database up and corrects it in one transaction.
- **`braid stats` and the Metrics page** say how much of the range's usage has no programme, in units and percent, also with a programme chosen.
- **One `git` process per unmoved project and collect:** a digest per plan branch is kept in `meta`.

No schema change.

## The trial on a copy of the real database

Seven days, 2026-12-18 to 2026-12-25 13:30 UTC, in millions of effective units.

| | before | after | the study's hand count |
|---|---|---|---|
| Another project's usage filed under this project's programme | 319.86 (102 threads) | 0 | 332 (103 threads), expected 0 |
| The other project's usage with no programme | 591 (185 threads) | 94.72 (70), 3.7% of its usage | 462, expected under 5% |
| The other project's main programme X | 1,280 | 1,929 | 1,946 |
| This project's programme, by project filter | 1,156 | 1,156 | 1,155 |
| All programmes and none | 3,738.204650466674 | the same | |

The "before" figures differ from the study because calls were added and re-read since, and because 591 includes threads the study saw only under a hash.

The other project's 70 threads left over, by kind:

- fast-lane items that stand in no plan (their sprinters, workers and reviewers);
- threads that watch the nightly CI;
- research and operations threads that name no braid.

199 threads lost a programme over the whole database; none is named by its own project's plan. 414 moved to another programme.

**The backup and the way back.** The backup's rows equal the copy's before the correction, by count and by a hash over every table: threads 6,241, calls 248,937, events 14,580, messages 22,428, limits 11,346, prices 4, cursors 4,490, meta 9, pace decisions 645. Tried once: delete `trace.sqlite-wal` and `trace.sqlite-shm`, copy `trace.before-repair-<date>-<time>.sqlite` over `trace.sqlite`, then `braid trace status` opens it and all hashes equal the backup's. Repaired again after that, with the same result. The copies are deleted. The real database was only read. Going back loses the events and the launch and title rows recorded after the backup; calls are read again.

## Decisions

- Events get their programme at the next collect, not when written: a braid may join a plan later, and no command should pay for reading the plans.
- Plan digests live in `meta` by commit, so threads that never match don't cost a full read at each collect.
- The repair clears or replaces a programme only when the thread's own project could be read. An unreadable plan leaves things as they are.
- A launch or title that can be written writes the kept records first, then its own, so the rows are as if nothing had waited. Comparing with `last_seen` instead would drop kept records that are the newer ones: the collector moves `last_seen` at every activity of the thread.
- Two listed checkouts of one repository name count as one project; a braid their plans disagree on is left out.

## Docs checked

- Updated: `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md` (D0201.1), `docs/roadmap.md`, the CLI's help text (`src/cli.ts`, the usage line of `braid trace`).
- Unchanged, nothing untrue in them: `README.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/npm-distribution.md`.

For later items:

- The collector itself most likely causes the lock of over 5 s: `collectMessages` costs every stored message again in one write transaction, about 8.7 s on the copy, every 5 minutes. Costing only messages whose run is still open, or committing in parts, would end it.
- `docs/cli.md` says the trace database has schema version 1; it is 4.
- `messages` rows keep a hash as their project; no figure filters on it today.
- Fast-lane items that stand in no plan stay without a programme once their launch record is gone; a plan row or a stored programme at launch would tie them.

Needs the user: data: the stored figures are still wrong until `braid trace repair --write` runs once on the real database. It makes a backup first (about the size of the database). After this is merged and installed, look at the dry run (`braid trace repair`), then say whether to run it.

## Impact

- components: `braid trace collect` (also run by the board) ties by project and braid; `braid trace repair` is new; the Metrics page has one more line. Searched `src` for every caller: `recordThread` and `programmeOf` of `src/trace/record.ts` (`src/commands/launch.ts`, `src/commands/braids.ts`: unchanged calls and results; a failed write is now also kept), `insertEvent` (`src/commands/trace.ts`, `src/trace/collect.ts`, `src/trace/events.ts`: unchanged), `upsertThread` (`src/trace/collect.ts`, `src/trace/collect-t3.ts`, `src/trace/record.ts`: a project's name is no longer replaced by a hash), `tieProgrammes` (`src/commands/trace.ts` only; moved to `src/trace/tie.ts`), `programmeMap` (`src/trace/record.ts`, one test: same result).
- data: `threads.project`, `threads.programme`, `calls.project` and `events` get values where they had none or a hash; `meta` gets one row per listed project; a kept-records file and, after a repair, a backup stand beside the database. An older braid reads the database as before.
- upgrade: rows already stored are filled at the first collect where they were empty; wrong ones wait for the repair.
- docs: the list above.
- client communication: `braid stats --json` has a new field `untagged`; the figures of a programme change after the repair.

## Verified

- Two projects with one braid number, from each checkout: `test/trace-programmes.test.ts`, 16 of 16 pass. The first 15 against the code before this change: 14 fail (the passing one pins the behaviour without a list), the first with the other project's thread and the unlisted ones all in `prog-a`.
- A kept record never overwrites a newer title or launch of the same thread: a test in the same file, which fails without the fix (the old braid, role and programme came back).
- Every failure mode of the brief: a test each in the same file. The kills are real (`SIGKILL` of a child process after the backup and before the commit); the full disk is SQLite's own error raised by a stand-in.
- `git` processes: 3 for 3 unmoved projects, one with ten plans, with a thread still untied (same file).
- The repair on the copy: log 2026-12-26, `Plan:` (readiness) and `Measured:`; repeated with the final build, 0 of 6,241 threads differ from the first trial, the dry run's text equals the real run's, a second run says "Nothing to correct."
- Events filtered by this project's programme, before and after on the copy: asks 0 and 205, answers 0 and 162, CI waits 0 and 59, holds 0 and 8.
- Type check (the worker gate): `npm run typecheck` ends without an error.
- Test files run here, one at a time, all passing: trace-programmes 16, stats 11, trace 11, trace-events 12, metrics-page 9, metrics-speed 17, trace-metrics 9, stats-compare 11, trace-calibrate 7, sprinters 12.
- The Metrics page's note: seen in headless Edge on made-up data.
- Links in the changed docs: `node scripts/check-markdown-links.mjs` finds none broken.

## Assumed or not checked

- inferred: if a record gives up on the lock in the same moment as a newer one of the same thread succeeds, it can still be kept after it and win at the next collect; there is no stored time of a tie to tell them apart without a schema change.
- inferred: the collector is what holds the lock; its transaction was timed on the copy, but no launch was caught failing on it.
- not checked: 4 of the 414 moved threads that an independent check by braid number didn't explain; they go by the PM thread rules, and I didn't look at each.
- not checked: the board's own pause and resume events with their project; the type check covers the call, no test asserts the row.
- assumed: the full suite passes on Windows and Ubuntu; CI runs it.
- Run inside a checkout, a collect also starts the one `git` process it always did, for the requests on `braid-records`; the count of 3 above is without it.
