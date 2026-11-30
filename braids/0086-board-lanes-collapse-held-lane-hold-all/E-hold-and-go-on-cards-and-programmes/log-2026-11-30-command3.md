## 2026-11-30 03:55Z

decided: signed-out holds send their texts; the limit pause is kept under a hold (limit field) and put back by Go; Go sends to the told threads, the coordinator and the PM; "Go sent" lives in the page. Gate green in four batches: 1061 tests, 0 failed.

## 2026-11-30 04:41Z

fixed the review of 32953b00 (comment 7268592003): T3 down leaves the hold unacted; failed hold sends retried at each refresh; the record is read again before each hold send; go texts match the limit resume; Hold refused under the pauses lock and a same hold is unchanged; resume.ts goes through the seam, and the one-sender test scans src/; the CLI docs and help fixed. Gate green in four batches: 1065 tests, 0 failed.
