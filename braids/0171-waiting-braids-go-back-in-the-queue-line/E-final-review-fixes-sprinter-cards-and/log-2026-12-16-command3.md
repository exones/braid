## 2026-12-16 19:47Z

Found: The reviewer's case reproduces: with a plan of rows [0404] and sprinters [0403], toBoard gave the Working sprinter card 0403 requeue=true (the new test failed on 'no row: no Back to the queue' before the change). The board tagged it through programmeOfBraid (rows, then sprinters); the CLI reads plan.rows only. The board now builds the row set from the running plans' rows; the test passes.
