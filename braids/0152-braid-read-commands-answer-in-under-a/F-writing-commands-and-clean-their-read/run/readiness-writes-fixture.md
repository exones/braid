# Readiness of the writing-command runs on the fixture (0152/F)

Read before the runs (expected next to live), the fixture's `repo/` as the data; the same table again after them is at the end.

| Fact | Expected | A | A2 | B |
|---|---|---|---|---|
| build: source commit (HEAD of the folder it was built from) and file | 2a3627bd for A and A2 (plus the trace-only patch), the PR head for B | 2a3627bd baseA/dist/cli.js, built 2026-12-12T10:08:37 | 2a3627bd baseA2/dist/cli.js, built 2026-12-12T10:08:44 | b347ce61 t3-4a24f8e4-b7ab10dc7a9c19f3/dist/cli.js, built 2026-12-12T13:07:14 |
| build command and flags | `tsc -p tsconfig.build.json`, no other flag | same | same | same |
| data: repository and its head | the same folder for every build | C:/Users/exon/AppData/Local/Temp/claude/aa489015502d6d2e/d20676bf-9110-4d0d-acec-ef7ecd25c745/scratchpad/fix1/repo @ 0dda287 | C:/Users/exon/AppData/Local/Temp/claude/aa489015502d6d2e/d20676bf-9110-4d0d-acec-ef7ecd25c745/scratchpad/fix1/repo @ 0dda287 | C:/Users/exon/AppData/Local/Temp/claude/aa489015502d6d2e/d20676bf-9110-4d0d-acec-ef7ecd25c745/scratchpad/fix1/repo @ 0dda287 |
| data: branches and worktrees | the same for every build | 20 refs, 1 worktrees, shallow false | 20 refs, 1 worktrees, shallow false | 20 refs, 1 worktrees, shallow false |
| reset: caches under .braid | kept files made by the fixture's own warm-up; every run is a fresh copy of one prepared project | none | none | none |
| machine: CPU busy, other processes | under 30% for a timed round; no other build or scan | 29% busy; node 9, claude 10, codex 2, git 1, gh 1 | 25% busy; node 9, claude 10, codex 2, git 1, gh 0 | 23% busy; node 9, claude 10, codex 2, git 1, gh 0 |
| machine: free disk on the temp drive; power | >= 20 GB; mains | 330 GB; win32 (power state not read) | 330 GB; win32 (power state not read) | 330 GB; win32 (power state not read) |
| runtime config: memory limit, GC mode, threads | node defaults, no NODE_OPTIONS | NODE_OPTIONS=(unset), 24 CPUs, 64 GB | NODE_OPTIONS=(unset), 24 CPUs, 64 GB | NODE_OPTIONS=(unset), 24 CPUs, 64 GB |
| tool and runtime versions | node v26.13.0, git 2.55 | node v26.13.0, git version 2.55.0.windows.3, gh version 2.103.3 (2026-10-26) | node v26.13.0, git version 2.55.0.windows.3, gh version 2.103.3 (2026-10-26) | node v26.13.0, git version 2.55.0.windows.3, gh version 2.103.3 (2026-10-26) |

## After the runs

| Fact | Expected | A | A2 | B |
|---|---|---|---|---|
| build: source commit (HEAD of the folder it was built from) and file | 2a3627bd for A and A2 (plus the trace-only patch), the PR head for B | 2a3627bd baseA/dist/cli.js, built 2026-12-12T10:08:37 | 2a3627bd baseA2/dist/cli.js, built 2026-12-12T10:08:44 | b347ce61 t3-4a24f8e4-b7ab10dc7a9c19f3/dist/cli.js, built 2026-12-12T13:07:14 |
| build command and flags | `tsc -p tsconfig.build.json`, no other flag | same | same | same |
| data: repository and its head | the same folder for every build | C:/Users/exon/AppData/Local/Temp/claude/aa489015502d6d2e/d20676bf-9110-4d0d-acec-ef7ecd25c745/scratchpad/fix1/repo @ 0dda287 | C:/Users/exon/AppData/Local/Temp/claude/aa489015502d6d2e/d20676bf-9110-4d0d-acec-ef7ecd25c745/scratchpad/fix1/repo @ 0dda287 | C:/Users/exon/AppData/Local/Temp/claude/aa489015502d6d2e/d20676bf-9110-4d0d-acec-ef7ecd25c745/scratchpad/fix1/repo @ 0dda287 |
| data: branches and worktrees | the same for every build | 20 refs, 1 worktrees, shallow false | 20 refs, 1 worktrees, shallow false | 20 refs, 1 worktrees, shallow false |
| reset: caches under .braid | the same state for every build | none | none | none |
| machine: CPU busy, other processes | under 30% for a timed round; no other build or scan | 36% busy; node 9, claude 12, codex 2, git 1, gh 0 | 21% busy; node 9, claude 12, codex 2, git 0, gh 0 | 29% busy; node 9, claude 12, codex 2, git 1, gh 0 |
| machine: free disk on the temp drive; power | >= 20 GB; mains | 330 GB; win32 (power state not read) | 330 GB; win32 (power state not read) | 330 GB; win32 (power state not read) |
| runtime config: memory limit, GC mode, threads | node defaults, no NODE_OPTIONS | NODE_OPTIONS=(unset), 24 CPUs, 64 GB | NODE_OPTIONS=(unset), 24 CPUs, 64 GB | NODE_OPTIONS=(unset), 24 CPUs, 64 GB |
| tool and runtime versions | node v26.13.0, git 2.55 | node v26.13.0, git version 2.55.0.windows.3, gh version 2.103.3 (2026-10-26) | node v26.13.0, git version 2.55.0.windows.3, gh version 2.103.3 (2026-10-26) | node v26.13.0, git version 2.55.0.windows.3, gh version 2.103.3 (2026-10-26) |
