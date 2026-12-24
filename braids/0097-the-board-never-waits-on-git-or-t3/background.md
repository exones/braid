# 0097 background: where the board and the CLI block (measured 2026-12-22)

Measured by 0097's coordinator on the user's machine at main 5621d7b/306e796, CPU load 100 % (24 logical cores; other projects' agents and gates running), board service on port 7800 serving three projects, signed in to T3 (access `auto`).

## Readiness

| What | Expected | Live |
| --- | --- | --- |
| Machine busy | other agents running | CPU load average 100 % before and after the runs; 37 `git` and 8 `node` processes at the start |
| Board version | main | running 0.2.0, installed 0.2.0 (the service restarted at 11:57:38 after #639 merged) |
| T3 sign-in | signed in | `braid t3 status`: signed in, access auto |

## The board's own answers

Probe: GET `/`, `/api/projects`, `/api/all` every 2 s with the token header (scratch script, not in the repo).

| Run | Path | n | p50 | p90 | max | over 1 s |
| --- | --- | --- | --- | --- | --- | --- |
| steady, 2 min | `/` | 49 | 5 ms | 143 ms | 377 ms | 0 (2 failed) |
| steady, 2 min | `/api/projects` | 49 | 12 ms | 33 ms | 157 ms | 0 |
| steady, 2 min | `/api/all` | 49 | 45 ms | 65 ms | 79 ms | 0 |
| 5 min, across a service restart | `/` | 35 answered | 5 ms | 460 ms | 9,366 ms | 2 |
| 5 min, across a service restart | `/api/projects` | 37 answered | 6 ms | 133 ms | 60,345 ms | 1 |
| 5 min, across a service restart | `/api/all` | 37 answered | 17 ms | 47 ms | 131 ms | 0 |

Read: in steady state the read endpoints hold 1 s even at 100 % CPU (0077's 5.8 s outlier on `/` did not show in these minutes). The misses are right after a start: `/` 9.4 s and `/api/projects` 60 s (it awaits each feed's first read, `src/commands/board.ts` `answer`), and two `ECONNRESET` on `/` just after the start. The board was down 2 min during the install (refused connections); that is the install's, not the board's.

## The board's actions (service log, `~/.braid/board-7800.log`, today)

| Action | Took |
| --- | --- |
| POST /api/action/answer (4 runs) | 22.3, 26.9, 27.2 s; one refused 400 after 32.3 s: "already answered" |
| POST /api/action/merge | done after 20.5 s; one refused 400 after 44.6 s: "the PR isn't open" |
| POST /api/action/order (2 runs) | 10.1, 14.5 s |

A refusal the board could have known from its snapshot took 32 to 45 s.

## `braid ask`: git processes (GIT_TRACE2_EVENT, one file per process)

In a scratch clone of this repository with a local bare remote (no network), `braid ask 0097 "Probe" --kind fyi --context-file -`: **36 git processes, 31.4 s**, git's own time summed 33 s. In order: `for-each-ref`, `fetch` (2.2 s, plus upload-pack, rev-list, `maintenance run --auto` 0.6 s, `commit-graph write`), `for-each-ref`, `worktree list`, `ls-tree`, `cat-file --batch`, `var -l`, `fast-import`, `unpack-objects`, `push` (7.2 s, receive-pack 6.2 s, pack-objects, rev-list 2.6 s, `maintenance run --auto` 1.2 s, `commit-graph write`), `update-ref`, then a second read of about 6 s: `for-each-ref` x5 (two `--merged`), `remote -v`, `config --get-regexp remote.*.gh-resolved`, `diff-tree`, `cat-file --batch` x2, `ls-tree` x2. Against GitHub the fetch and push add network time.

Other commands, same tracing, in this checkout: `braid requests` 21 git processes, `braid status 0097` 15, `braid view 0097` 5, `braid inbox --no-fetch` 4.

## T3 list times

| Read | Took |
| --- | --- |
| `t3 thread list --json` in this repository (89 kB) | 49.9 s |
| `t3 thread list --json` in the big other project (170 kB) | 131.0 s, past 0186's 2-minute limit |
| MCP `t3_thread_list` (all projects, subagents, live statuses) | about 1 s (an agent's tool call) |

The board reads T3 over the sign-in (0080/F, `src/board/t3-mcp.ts`). The CLI's `accept`, `next`, `start`, `launch`, `drop`, `status` and the pause commands still call `readT3` (`src/commands/coordinate.ts`, `src/commands/pauses.ts`), which runs `t3 thread list` and one `t3 thread show` per thread, even when signed in. `braid clean` already lists live threads over the sign-in (`src/t3/live.ts`) but asks about records with the CLI.

## Reported elsewhere

- Idea 2026-12-22-sbie (another project's PM): `braid clean <n> --yes` ran about 16 minutes; its 60 s T3 timeout fired (keeping the worker and reviewer checkouts), but T3 reads went on until 993 s, then it checked 148 old records of other braids one by one.
- Leftover f9y0 (review 0175): a try that hits the limit isn't cancelled and keeps starting `thread show` calls while the retry runs; a stalled PR-check read is reported as the list not finishing.
- Leftover sqmn (0175): launch, start, next and drop still make the project-wide T3 read.
- Leftovers jni7 (0077/G) and 5phl (review 0141): spawning on the board's event loop stalls it 0.2 to 1.6 s per refresh on Windows; 0141 measured Metrics answers of 40 to 70 ms waiting 200 to 520 ms behind it.
- Leftover zqfe (review 0080/C): `src/board/failure.ts` fires one `t3 thread show` per newly failed thread with an unbounded `Promise.all`.
- Leftover d1zk (0077/J): on the CLI path the board's first read shows every record in `.braid/reviews.json`, and asks about unknown (deleted) threads on every read. 0088/B, which would have covered this, was dropped (0088's re-plan, 2026-12-22); 0088's coordinator left it to 0097.
- Synchronous spawns still on the board's process: `gitSync` in `src/board/done.ts` and `src/board/plans.ts`, `runGh` (spawnSync) in `src/board/switch.ts`, `readFileSync` for static files in `src/commands/board.ts`.
