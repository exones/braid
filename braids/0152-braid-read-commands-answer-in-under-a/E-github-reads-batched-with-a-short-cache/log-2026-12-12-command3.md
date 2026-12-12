## 2026-12-12 02:48Z

Plan: Trace of the four read commands shows one gh pr list each, so no GraphQL batch or parallel start can help; the lever is the cost of that call and a 30 s cache. Measured with gh alone: open+checks 0.7 s, all without checks 2.3-2.7 s, all with checks 8.1-8.6 s (500 PRs). Splitting the full read in the first two and adding the cache; measuring A, A/A, B --fresh and B warm interleaved on this repository.

## 2026-12-12 02:48Z

Decided: No GraphQL query and no parallel starts: each of view, list, requests and status starts one gh pr list (BRAID_TRACE_PROCESSES, gh 1 each), so batching has no second call to merge. The gain comes from the field split (checks only for open PRs) and the cache; if the user wants GraphQL anyway it is a different store of the same data and would not be faster than gh's own paginated list.

## 2026-12-12 02:48Z

Found: The cache file path needs the main checkout. mainCheckoutOf starts a git rev-parse, which added one git process to view (budget count 5 to 6); reading the worktree's .git file and commondir gives the same folder with no process, and the count is back to 5.

## 2026-12-12 02:48Z

Measured: this repository, medians (min-max, n=7; status n=5), A/A noise in brackets, CPU 5-76% per round (other agents; not quiet). view: before 4.16 s [5%], --fresh 3.59 s (can't decide: same call), warm 1.19 s (faster, 0.29). list: before 4.20 s [2%], --fresh 4.15 s (same), warm 1.56 s (faster, 0.37). requests: before 12.63 s [4%], --fresh 7.34 s (faster, 0.58; gh 2 calls), warm 3.58 s (faster, 0.28). status: before 16.24 s [5%], --fresh 10.50 s (faster, 0.65), warm 7.15 s (can't decide, ranges touch: one 20.9 s outlier). gh processes: 1,1,1,1 before; 1,1,2,2 with --fresh; 0 warm. Raw runs: run/bench-e*.json.
