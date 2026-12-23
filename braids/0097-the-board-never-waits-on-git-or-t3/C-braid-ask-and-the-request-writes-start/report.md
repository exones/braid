# 0097/C: braid ask and the request writes start fewer git processes

## What changed and why

- Every `git` command braid runs has `maintenance.auto=false` (`src/braids/gitio.ts`): braid's fetches and pushes start no automatic maintenance; no config is written.
- `ask`, `handover`, `withdraw`, `eta` and `wait` find an item in the checkout's own briefs before reading the braid branches.
- `ask --kind fyi` reads nothing after its write that it doesn't print; the snoozed line of `ask` and `handover` comes from the branch the write fetched.
- `answer`, `withdraw`, `eta` and the board's Answer resolve a full handle from the local record, with no fetch of their own; the write still fetches and checks the request's state. `eta` reads the earlier estimate inside its write instead of fetching twice.
- `withdraw`, `handover`, `eta` and `wait` run as read runs, as `ask` and `answer` did (D0097.1 in `docs/decisions.md`).

## Counts

Traced `git` processes per command (`GIT_TRACE2_EVENT`, one file per process, the local remote's own processes included), fresh clone per run of one seed (main `fac07e8`, braid-requests `1395136`), local bare remote, same machine at CPU load 87 to 100 %, T3 off, `gh` with a dummy token. Script: `run/measure.ps1`.

| Command | main (1 run) | branch (3 runs) | main s | branch s |
| --- | --- | --- | --- | --- |
| `ask --kind fyi` | 40 | 17, 17, 17 | 47.6 | 16.3 to 20.0 |
| `answer` | 23 | 19, 19, 19 | 27.0 | 10.3 to 23.8 |
| `withdraw` | 25 | 19, 19, 19 | 18.4 | 13.0 to 17.1 |
| `eta` | 30 | 19, 19, 19 | 22.8 | 9.0 to 14.4 |
| `handover` (stand-in `gh`) | 46 | 42, 42, 42 | 41.3 | 18.8 to 30.5 |
| `wait --until` | 23 | 17, 17, 17 | 19.6 | 13.2 to 19.3 |
| `wait <n> --for pm` | 35 | 31, 31, 31 | 30.6 | 23.1 to 33.0 |
| `edit <id> --status` | 6 | 6, 6, 6 | 8.7 | 3.1 to 8.8 |
| `next <n>` | 101 | 101 (1 run) | 68.1 | 23.1 |

Times are only reported: the load varied and main has one run. `main` was measured once, not three times: the coordinator asked for the PR at once; the counts are exact and repeated unchanged on the branch.

## Open

- **`answer` and `withdraw` are not at half of main** (19 of 23 and 25; half is 11 and 12), and **`handover` is not** (42 of 46; half is 23). One record write alone is 16 to 17 traced processes against a local bare remote (fetch 3, push 7, the other writes and reads 7), of which about 6 belong to the remote's side and don't run here against GitHub. Keeping the fetch and push as the brief requires, the box can't be met as counted. `handover` also prints a recap, about 20 processes of `src/commands/facts.ts` and `done.ts`, which is outside this strand.
- One `maintenance run --auto` remains in the trace, under the local remote's `receive-pack`. A client's `-c` doesn't reach it (git drops it on the local transport); against GitHub it doesn't run on this machine. braid's own fetch and push start none, and no `commit-graph` process appears.
- `ask` of another kind than `fyi` still reads every braid for its "blocks …" line, plus `gh`: in the test fixture's budget 13 processes (14 before). Not measured in the scratch clone.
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

- components: every `git` process braid starts (the CLI and the board) now has `-c maintenance.auto=false`, so braid no longer triggers maintenance in the user's repository; their own `git` commands still do. The board's Answer by full handle no longer fetches before its write.
- components, shared functions: `openRequest` takes an optional `peek`, `addEvent` and `addEventAsync` also take a function that makes the event, `programmeSnoozedLine` takes optional snoozes. All additive; the other callers are unchanged (`rg "openRequest|addEvent|programmeSnoozedLine" src test`).
- data: record format and content unchanged; `withdraw`, `handover`, `eta` and `wait` now keep read caches in `.braid/`, as `ask` does.

## Verified

- Counts above: `pwsh run/measure.ps1 -Cli <build> -Source . -Work <scratch> -Label <main|branch> -Runs <n>`; argv lists checked per command.
- The pin: `ask and answer start no git process they don't need` (`test/requests-record.test.ts`) passes on the branch and fails on a build of main (main: ask 17, answer 11 spawns by braid in that fixture).
- `braid ask`'s budget in `test/process-budget.test.ts` is one lower before the first write and in all (5 and 13).
- No config change: `git config --list --show-origin` identical before and after a `braid ask` in a scratch clone (378 lines).
- Gate: `npm run verify -- -Tests <75 files>` in three runs (the picker suggests every test, `src/cli.ts` being shared): 345, 339 and 272 tests, 0 failed, typecheck, build and docs gate passed. Chosen: the test files that import or call the request, queue, wait, snooze and gitio code. The rest is left to CI.

## Assumed or not checked

- assumed: the board's Answer starts fewer processes; it was not traced.
- inferred: the remote-side processes don't run locally against GitHub.
- Not measured: times on a quiet machine; a real GitHub remote.
