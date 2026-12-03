## 2026-12-03 21:18Z

Plan: Count git spawns per test file with a child_process wrapper preloaded through NODE_OPTIONS (also counts the CLI processes the tests spawn), on the base commit 492f7a4c. Expect the fixtures' own setup (init, config, remote add, commit, push) to be a minor part, the product's `git -c core.quotePath=false` calls the major part.

## 2026-12-03 21:18Z

Measured: all 94 test files at 492f7a4c, one file per node --test process, 3 at a time (29 min): 30591 git spawns in all. 21784 are `git -c core.quotePath=false ...` (the product's own calls from src/braids/gitio.ts), the rest are fixture setup and test assertions: push 1192, config 1190, cat-file 1089, commit 1022, add 921, checkout 904, init 884, remote 412. The heaviest: board-wake 1795, start-clean 1755, board-wake-delivery 1717, requests 1703. Counter check: a script running one spawnSync("git",["status"]) logs 1 line.

## 2026-12-03 21:18Z

Decided: The sample is the ten heaviest files of that run (board-wake, start-clean, board-wake-delivery, requests, requests-awaited, reviews, requests-record, done-merge, start, requests-several). The coordinator then said to pick it from a static count and not run every file; the full count already existed, so it is used only to name the ten and is not repeated. Reason: the data was in hand before the message came; after-counts run on the ten only.

## 2026-12-03 21:37Z

Measured: the ten-file sample, same counter, same script (3 files at a time), before 13275 git spawns, after 11311 (-14.8%): board-wake 1795 to 1322, start-clean 1755 to 1558, board-wake-delivery 1717 to 1426, requests 1703 to 1637, requests-awaited 1157 to 972, reviews 1092 to 1014, requests-record 1049 to 1007, done-merge 1028 to 777, start 1000 to 754, requests-several 979 to 844. Of the 11311 left, 9486 are the product's `git -c core.quotePath=false` calls (src/braids/gitio.ts). All ten files pass (160 tests), as do the 9 other changed files (101 tests). The machine ran at 55-90% CPU from other programs in both runs.

## 2026-12-03 21:37Z

Measured: quick gate in a clone, one appended comment, CPU 40-99% from other programs (a UI demo, the board service, an editor; not quiet). launch.ts, tests picked 4 of 94: after this change 177 s then 111 s (fixed steps 27 and 12 s, tests 150 and 98 s), before it 108 s (tests 97 s). src/braids/store.ts after this change: 79 of 94 files, 908 tests, 503 s (fixed 23 s, tests 480 s). The first launch run was slower only through load; the repeat matches the pre-change run, so the 4 picked files gain nothing measurable from the fixture change.

## 2026-12-03 21:37Z

Found: Most of the git starts in the suite are the product's own (21784 of 30591 are `git -c core.quotePath=false ...` from src/braids/gitio.ts), so fixtures can cut at most about a fifth; the rest needs product code to call git less (out of scope here). Stopped at what batching removes cheaply: the next steps (one clone template for every file's own world(), batching add+commit) mean rewriting each test's setup.

## 2026-12-03 21:58Z

Decided: The quick-gate timings stay ticked on numbers measured under 40-99% CPU load from other programs (spread unmeasured); CI job times are the controlled comparison. The PM accepted the caveat (tall-river-x9h8, B). Why: the other programs could not be stopped.

## 2026-12-03 21:58Z

Measured: CI Verify step, run 47208813080 at bffcf8ad against #458 at 64d8913d (same 1020 node tests): windows 18m13s against 18m12s (node tests 15m14s against 15m23s), ubuntu 3m30s against 2m38s (node tests 1m58s against 1m35s). CI did not get faster: windows is the same within noise, ubuntu slower; one run each.
