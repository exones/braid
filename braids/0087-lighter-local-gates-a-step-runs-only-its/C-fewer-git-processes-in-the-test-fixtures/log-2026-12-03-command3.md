## 2026-12-03 21:18Z

Plan: Count git spawns per test file with a child_process wrapper preloaded through NODE_OPTIONS (also counts the CLI processes the tests spawn), on the base commit 492f7a4c. Expect the fixtures' own setup (init, config, remote add, commit, push) to be a minor part, the product's `git -c core.quotePath=false` calls the major part.

## 2026-12-03 21:18Z

Measured: all 94 test files at 492f7a4c, one file per node --test process, 3 at a time (29 min): 30591 git spawns in all. 21784 are `git -c core.quotePath=false ...` (the product's own calls from src/braids/gitio.ts), the rest are fixture setup and test assertions: push 1192, config 1190, cat-file 1089, commit 1022, add 921, checkout 904, init 884, remote 412. The heaviest: board-wake 1795, start-clean 1755, board-wake-delivery 1717, requests 1703. Counter check: a script running one spawnSync("git",["status"]) logs 1 line.

## 2026-12-03 21:18Z

Decided: The sample is the ten heaviest files of that run (board-wake, start-clean, board-wake-delivery, requests, requests-awaited, reviews, requests-record, done-merge, start, requests-several). The coordinator then said to pick it from a static count and not run every file; the full count already existed, so it is used only to name the ten and is not repeated. Reason: the data was in hand before the message came; after-counts run on the ten only.
