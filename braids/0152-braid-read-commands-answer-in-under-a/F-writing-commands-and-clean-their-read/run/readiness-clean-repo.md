| Fact | Expected |  |
|---|---||
| build: source commit (HEAD of the folder it was built from) and file | 2a3627bd for A and A2 (plus the trace-only patch), the PR head for B |  |
| build command and flags | `tsc -p tsconfig.build.json`, no other flag |  |
| data: repository and its head | the same folder for every build |  |
| data: branches and worktrees | the same for every build |  |
| reset: caches under .braid | the same state for every build |  |
| machine: CPU busy, other processes | under 30% for a timed round; no other build or scan |  |
| machine: free disk on the temp drive; power | >= 20 GB; mains |  |
| runtime config: memory limit, GC mode, threads | node defaults, no NODE_OPTIONS |  |
| tool and runtime versions | node v26.13.0, git 2.55 |  |
