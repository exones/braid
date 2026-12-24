# Readiness, both sides (expected next to live)

Run https://github.com/exones/braid/actions/runs/51638775790, one job, 2026-12-24 17:55 to about 18:56 UTC. Live values are from the artifact `load-runs-main` (`tables.txt`, `rows.json.gz`), unless a row says otherwise.

| Fact | Expected | A live (A1 to A4) | B live (B1 to B4) |
| --- | --- | --- | --- |
| commit, built with `npm ci` and `npm run build` in the job | A `fe591352f`, B `2190c94a5` | `fe591352f` | `2190c94a5` |
| data | made up, seed 1, made once; prepare step on the saved copy | the same job's saved copy | the same |
| reset before each run | saved copy restored, fresh board process (cold) | done by `load.mjs` | the same |
| machine | `windows-latest`, 4 cores, 16 GB, one job | 4 cores, 16 GB | 4 cores, 16 GB |
| Node | 26 | v26.15.1 | v26.15.1 |
| process start cost, measured once in the job | not fixed | git 1.89 ms, cmd 2.38 ms (median of 200) | the same job |
| CPU before the run | idle | 18, 3, 5, 4 % | 5, 3, 3, 2 % |
| CPU during the run | full beside three gates | 98 to 100 % | 97 to 100 % |
| ready queue, median per run | alike | 11, 11, 10, 9 | 11, 9, 10, 10 |
| available memory, lowest | not short | 11 081 MB or more | 10 745 MB or more |
| free disk | alike | 218 GB | 218 GB |
| power and thermal state | not observable on a hosted runner | not recorded | not recorded |
| gates beside the board | 3, same 12 test files | 3 throughout; none finished in a run | the same |
| stub delays | `gh` 1.5 s, `t3 thread list` 2 s, other `t3` 0.5 s | set in the tools, not read back | the same |
| T3 | signed in to the stand-in; list 1 s, send and read 0.5 s | signed in | signed in |
| way of the accepted answer's wake | A command line, B stand-in | command line: 0 sends over the stand-in | stand-in: 2 sends per run |
| run order | A1 B1 B2 A2 B3 A3 A4 B4 after the known bad case | as expected | as expected |

One row differs between runs, not between sides as built: A1 started at 18 % CPU before its gates began, the others at 2 to 5 %. A1's first read was also the slowest (55 s against 42 to 45 s). No box's verdict turns on it: box 1 and 2 judge B's times, and A's median accepted answer without A1 is 5847 ms, the same as with it.
