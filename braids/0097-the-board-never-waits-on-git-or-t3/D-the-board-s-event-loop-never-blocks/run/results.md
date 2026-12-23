# Runs so far (2026-12-22/23), as `sum.mjs` prints them

Side A: base f3b528d5. Side B in `bad` and `B1`: 4bfd2ee2; in `B2`: that plus the kept JSON bytes, `readOnce` and the fingerprint without a count. A1 and B1 read a trace database neither build accepts, so their `/api/metrics` is an empty page; B2 reads it.

One run each: no verdict between the sides. The next runs use the copy that both builds read (`prepare.mjs`), on both sides.

Next, on the final code, 15 minutes each, in this order: main (A), branch (B), main again (A'), branch again (B'). The two main runs show the noise. Two runs a side are too few for a "faster" or "slower" verdict: if both of the branch's values lie outside both of main's, by more than main's two differ from each other, that is an indication; otherwise it is "can't decide". Box 3's limits are judged on each branch run by itself.

What decides box 3: the loop's p99 over the whole 15 minutes, from the run's one histogram ("loop over the window"), under 200 ms, and each path's p99 over all its answers in them, at most 1 s. The per-minute p99s and how many minutes reached 200 ms are reported beside them and decide nothing.

The work folder is made with `setup.mjs`: `data`, `gates <repository> <commit>`, then `side A <checkout>` and `side B <checkout>`, which build the checkouts themselves. `load.mjs` starts nothing when the saved data's paths don't point into `template`, a side has no `build.json` or was built from uncommitted changes, or a gate checkout is missing. These runs' data was prepared the same way by hand.
```

bad (side B): settle 1 min, measured 4 min, T3 in, ready after 84 s
  load: before 97 %, CPU 93 (65 to 100) %, queue 0 (0 to 0), memory free 0 (0 to 0) MB, gates 0 (0 to 0), disk free 61 GB, gates finished
  refreshes (project reads, whole run): 37; refused or stubbed: 0
  loop over the window: p99 117 ms, max 3124 ms; per minute p99 79 (61 to 198), minutes at 200 or more: 0 of 4
  spawns from the loop: 0 (0 to 0) a minute, 0 (0 to 0) ms a minute; synchronous: 0
  /api/projects: n 119, not 200: 0, p50 25, p95 1292, p99 2492, max 2720 ms
  /api/all: n 119, not 200: 0, p50 86, p95 1403, p99 2782, max 3033 ms
  /api/metrics: n 119, not 200: 0, p50 93, p95 1632, p99 2763, max 3034 ms
  /: n 119, not 200: 0, p50 94, p95 1671, p99 2817, max 3036 ms

A1 (side A): settle 4 min, measured 15 min, T3 in, ready after 89 s
  load: before 100 %, CPU 100 (94 to 100) %, queue 137 (2 to 201), memory free 3310 (1734 to 7174) MB, gates 3 (3 to 3), disk free 57 GB, gates finished
  refreshes (project reads, whole run): 133; refused or stubbed: 0
  loop over the window: p99 163 ms, max 4803 ms; per minute p99 139 (80 to 489), minutes at 200 or more: 3 of 15
  spawns from the loop: 147 (111 to 226) a minute, 5541 (4140 to 9751) ms a minute; synchronous: 0
  /: n 441, not 200: 0, p50 22, p95 894, p99 2679, max 3327 ms
  /api/projects: n 441, not 200: 0, p50 67, p95 1077, p99 3002, max 3422 ms
  /api/all: n 441, not 200: 0, p50 149, p95 1198, p99 3190, max 3476 ms
  /api/metrics: n 441, not 200: 0, p50 170, p95 1357, p99 3152, max 3509 ms

B1 (side B): settle 4 min, measured 15 min, T3 in, ready after 84 s
  load: before 97 %, CPU 97 (69 to 100) %, queue 95 (0 to 175), memory free 8749 (5674 to 11063) MB, gates 3 (3 to 3), disk free 57 GB, gates finished
  refreshes (project reads, whole run): 144; refused or stubbed: 0
  loop over the window: p99 117 ms, max 4812 ms; per minute p99 107 (50 to 232), minutes at 200 or more: 1 of 15
  spawns from the loop: 0 (0 to 0) a minute, 0 (0 to 0) ms a minute; synchronous: 0
  /: n 445, not 200: 1, p50 80, p95 1604, p99 3065, max 4605 ms
  /api/projects: n 445, not 200: 0, p50 24, p95 1300, p99 2414, max 3279 ms
  /api/all: n 445, not 200: 1, p50 71, p95 1514, p99 3044, max 4573 ms
  /api/metrics: n 445, not 200: 1, p50 75, p95 1567, p99 3025, max 4588 ms

B2 (side B): settle 4 min, measured 15 min, T3 in, ready after 93 s
  load: before 100 %, CPU 100 (78 to 100) %, queue 99 (0 to 218), memory free 4514 (2767 to 6321) MB, gates 3 (3 to 3), disk free 57 GB, gates finished
  refreshes (project reads, whole run): 103; refused or stubbed: 0
  loop over the window: p99 139 ms, max 2482 ms; per minute p99 116 (66 to 475), minutes at 200 or more: 2 of 15
  spawns from the loop: 0 (0 to 0) a minute, 0 (0 to 0) ms a minute; synchronous: 0
  /api/projects: n 445, not 200: 0, p50 32, p95 350, p99 755, max 1973 ms
  /api/all: n 445, not 200: 0, p50 97, p95 585, p99 789, max 2015 ms
  /api/metrics: n 445, not 200: 0, p50 108, p95 681, p99 1096, max 1992 ms
  /: n 445, not 200: 0, p50 108, p95 704, p99 1100, max 2006 ms
```
