# Readiness of the second run, both sides (expected next to live)

Run https://github.com/exones/braid/actions/runs/51673096000, one job, 2026-12-24 21:49 to 22:58 UTC. Live values are from the artifact `load-runs-main` (`summary.txt`, `tables.txt`, `rows.json.gz`), unless a row says otherwise. Rule: [`before-2.md`](../before-2.md), which keeps [`before.md`](../before.md)'s readiness.

| Fact | Expected | A live (A1 to A4) | B live (B1 to B4) |
| --- | --- | --- | --- |
| commit, built with `npm ci` and `npm run build` in the job | A `fe591352f`, B `8cab5d2da` | `fe591352f` | `8cab5d2da` |
| data | made up, seed 1, made once; prepare step on the saved copy | the same job's saved copy | the same |
| reset before each run | saved copy restored, fresh board process (cold) | done by `load.mjs` | the same |
| machine | `windows-latest`, 4 cores, 16 GB, one job | 4 cores, 16 GB | 4 cores, 16 GB |
| Node | 26 | v26.15.1 | v26.15.1 |
| process start cost, measured once in the job | not fixed | git 2.1 ms, cmd 2.7 ms (median of 200) | the same job |
| CPU before the run | idle | 4, 3, 3, 4 % | 5, 3, 4, 5 % |
| CPU during the run | full beside three gates | 84 to 100 % | 74 to 100 % |
| ready queue, median per run | alike | 11, 8, 9, 11 | 9, 10, 10, 9 |
| available memory, lowest | not short | 11 476 MB or more | 11 565 MB or more |
| free disk | alike | 218 GB | 218 GB |
| power and thermal state | not observable on a hosted runner | not recorded | not recorded |
| gates beside the board | 3, same 12 test files | median 3 in each; in A3 all three finished (exit 0) and started again | median 3 in each; the same in B3 and B4 |
| stub delays | `gh` 1.5 s, `t3 thread list` 2 s, other `t3` 0.5 s | set in the tools, not read back | the same |
| T3 | signed in to the stand-in; list 1 s, send and read 0.5 s | signed in | signed in |
| way of the accepted answer's send | A command line, B stand-in | command line: 0 sends over the stand-in | stand-in: 2 sends per run |
| other sends over the command line | alike | 1 per run | 1 per run |
| run order | A1 B1 B2 A2 B3 A3 A4 B4 after the known bad case | as expected | as expected |

Validity by the rule: the known bad case showed (`/` 2691 ms, over 1500); every path has 720 answers in every run, all 200; three gates beside every run; every B start has answers that say a project is on its first read (174, 174, 166, 156); every refusal has its expected words; every accepted answer of both sides counted (one send its side's way, one "sent" mark).

The gates that finished did so about six minutes after their run started, after the last timed action. Faster gates this time than in the first run, where none finished; no verdict turns on it.
