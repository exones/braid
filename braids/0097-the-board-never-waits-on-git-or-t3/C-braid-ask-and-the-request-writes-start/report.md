# 0097/C: braid ask and the request writes start fewer git processes

## What changed and why

- Every `git` command braid runs has `maintenance.auto=false` (`src/braids/gitio.ts`): braid's fetches and pushes start no automatic maintenance; no config is written.
- `ask`, `handover`, `withdraw`, `eta` and `wait` find an item in the checkout's own briefs before reading the braid branches.
- `ask --kind fyi` reads nothing after its write that it doesn't print; the snoozed line of `ask` and `handover` comes from the branch the write fetched.
- `answer`, `withdraw`, `eta` and the board's Answer resolve a full handle from the local record, with no fetch of their own; the write still fetches and checks the request's state. A wait is still looked up as origin has it, so one closed elsewhere is refused as closed. `eta` reads the earlier estimate inside its write instead of fetching twice.
- `withdraw`, `handover`, `eta` and `wait` run as read runs, as `ask` and `answer` did (D0097.1 in `docs/decisions.md`).

## Counts

Traced `git` processes per command (`GIT_TRACE2_EVENT`, one file per process, the local remote's own processes included). Script: `run/measure.ps1`; every run's value: `run/counts.csv`.

**Ordinary asks went only from 43 to 38.** An ordinary ask is a decision or a question; the 40 to 17 is `--kind fyi` alone. The old target (`ask` at most 18; `answer`, `withdraw` and `handover` at most half of main) is **not reached**, except for `ask --kind fyi`. The PM lowered Completion box 1 to the measured counts (`noisy-parrot-7p2l`); the rest is 0097/H (An ordinary braid ask and handover start fewer git processes).

| Command | main | branch | old target | reached | main s | branch s |
| --- | --- | --- | --- | --- | --- | --- |
| `ask --kind fyi` | 40 | 17 | at most 18 | yes | 47.6 | 16.3 to 20.0 |
| `ask --kind decision` | 43 | 38 | at most 18 | **no** | 24.3 | 23.5 |
| `answer` | 23 | 19 | at most 11 | **no** | 27.0 | 10.3 to 23.8 |
| `withdraw` | 25 | 19 | at most 12 | **no** | 18.4 | 13.0 to 17.1 |
| `handover` (stand-in `gh`) | 46 | 42 (43 with a report) | at most 23 | **no** | 41.3 | 18.8 to 30.5 (37.8) |
| `eta` | 30 | 19 | none | | 22.8 | 9.0 to 14.4 |
| `wait --until` | 23 | 17 | none | | 19.6 | 13.2 to 19.3 |
| `wait <n> --for pm` | 35 | 31 | none | | 30.6 | 23.1 to 33.0 |
| `edit <id> --status` | 6 | 6 | none | | 8.7 | 3.1 to 8.8 |
| `next <n>` | 101 | 101 | none | | 68.1 | 23.1 |

Of the 38 of an ordinary ask, 17 are the write and 21 make its "blocks …" line (the requests 3, `gh`'s own `git` calls 2, the braid branches' statuses 12, the plan branches 4). `handover` reads 43 once its branch has a `report.md`.

Times are only reported: the load was 90 to 100 % and no time verdict is drawn.

### Readiness

| Fact | main | branch |
| --- | --- | --- |
| build | `fac07e8` | the product code of `0b1c8e766` (`src/` is the same at `a7067d6e`); `handover-with-report` seeded at head `a7067d6e` |
| data set | seed: main `fac07e8`, `braid-requests` `1395136`; `ask --kind decision`: `6ae5d21` | the same seeds; `handover` with a report only on the branch, on `6ae5d21` |
| remote | local bare repository | the same |
| reset | fresh clone of the seed and fresh home folder per run | the same |
| environment | T3 off `PATH`, access `cli`, `gh` with a dummy token | the same |
| machine | one Windows 11 machine, shared with other agents | the same |
| CPU load, sampled once before each run | 100 % (`ask --kind decision` 90 %) | 99 to 100 % |
| other processes | not recorded | not recorded |
| free disk | not recorded per run | not recorded per run |
| power or thermal state | not recorded | not recorded |
| runtime config (memory, GC, threads) | not recorded (no memory claim) | not recorded |
| tool versions | not recorded at run time | not recorded at run time |
| runs | 1 per command | 3 per command; `next`, `ask --kind decision` and `handover` with a report 1 |

Main was run once, not three times: the coordinator asked for the PR at once. `run/counts.csv` holds the rows the script printed; its own CSV files were in a scratch folder that has since been removed. `run/measure.ps1` has no `ask --kind decision` case: that run used a scratch copy with `--kind decision` in the `ask` arguments. Runs of earlier builds of the branch, and failed case setups, are not listed.

## Open

- **The old target is not reached** (the table above). One record write alone is 16 to 17 traced processes against a local bare remote (fetch 3, push 7, the other writes and reads 7), of which about 6 belong to the remote's side and don't run here against GitHub. `handover` also prints a recap, about 20 processes of `src/commands/facts.ts` and `done.ts`, outside this strand.
- One `maintenance run --auto` remains in the trace, under the local remote's `receive-pack`. A client's `-c` doesn't reach it (git drops it on the local transport); against GitHub it doesn't run on this machine. braid's own fetch and push start none, and no `commit-graph` process appears.
- `next <n>` stays at 101: it reads the whole board (`src/commands/coordinate.ts`), of which 29 are `git log --follow` for Done dates (`src/board/done.ts`), with `git show` reads and `--merged` checks.
- `wait <n> --for pm` stays at 31: it reads every braid's live status and `gh` before it writes the programme's line.
- Inferred: the minutes another project saw come mostly from T3 and GitHub calls, which these runs leave out (background.md: `t3 thread list` 50 to 130 s; 0097/A changes those reads).

## For later items

- `handover`'s recap reads `braid-requests` three times over; `next` and `wait --for pm` read far more than they print.

Needs the user: none

## Docs

- Updated: `docs/decisions.md` (D0097.1).
- Unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, the CLI's help, docs/development.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md: no command, option, output or record format changed.

## Impact

- components: every `git` process braid starts (the CLI and the board) now has `-c maintenance.auto=false`, so braid no longer triggers maintenance in the user's repository; their own `git` commands still do. The board's Answer by full handle no longer fetches before its write (a wait's still does).
- components, shared functions: `itemId` answers from the checkout's own briefs when the item is there, for every user of it: `braid ask`, `handover`, `answer`, `withdraw` and `eta` by id, and also `braid launch`, `braid review`, `braid forward` and `braid wait` (including `--for pm`). The same ids are accepted and refused; on that path warnings about other unreadable briefs are no longer printed.
- components, shared functions: `openRequest` takes an optional `peek`, `addEvent` and `addEventAsync` also take a function that makes the event, `programmeSnoozedLine` takes optional snoozes. All additive; the other callers are unchanged (`rg "openRequest|addEvent|programmeSnoozedLine" src test`).
- data: record format and content unchanged; `withdraw`, `handover`, `eta` and `wait` now keep read caches in `.braid/`, as `ask` does.

## Verified

- Counts above: `run/counts.csv`, from `pwsh run/measure.ps1 -Cli <build> -Source . -Work <scratch> -Label <main|branch> -Runs <n>`; argv lists checked per command. The counts are from the build before the wait lookup changed, which changes only requests that are waits; no measured command acts on one.
- The pin: `ask and answer start no git process they don't need` (`test/requests-record.test.ts`) passes on the branch and fails on a build of main (main: ask 17, answer 11 spawns by braid in that fixture).
- `braid ask`'s budget in `test/process-budget.test.ts` is one lower before the first write and in all (5 and 13).
- No config change: `git config --list --show-origin` identical before and after a `braid ask` in a scratch clone (378 lines).
- Gate: `npm run verify -- -Tests <75 files>` in three runs (the picker suggests every test, `src/cli.ts` being shared): 345, 339 and 272 tests, 0 failed, typecheck, build and docs gate passed. Chosen: the test files that import or call the request, queue, wait, snooze and gitio code. The rest is left to CI. Run at `a7067d6e`, before the wait lookup change.
- The wait lookup and the stale local record: `node --test test/requests-record.test.ts test/process-budget.test.ts` after `npm run build`, 38 tests, 0 failed. `braid check`: passed.

## Assumed or not checked

- assumed: the new two-clone test fails without the wait lookup change; it was not run on the old code (one test run allowed). The review reproduced the wrong refusal by hand at `a7067d6e`.
- assumed: the board's Answer starts fewer processes; it was not traced.
- inferred: the remote-side processes don't run locally against GitHub.
- Not measured: times on a quiet machine; a real GitHub remote; main more than once.
