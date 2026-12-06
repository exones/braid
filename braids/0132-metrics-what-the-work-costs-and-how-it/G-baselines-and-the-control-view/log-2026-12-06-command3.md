## 2026-12-06 05:36Z

Decided: Baselines are stored in ~/.braid/baselines.json (name, scope, period), not in the trace database: the schema stays at version 1 and migration 2 is untouched. Why: a table buys nothing the file does not, and a baseline holds definitions; numbers are read from the calls on each comparison so a price change or late collect shows on both sides alike.

## 2026-12-06 05:36Z

Decided: Verdict thresholds named before looking at data: better/worse only if daily ranges don't overlap AND the median moves more than the baseline's own spread (max - min) AND more than 5% of its median, with >= 5 days with a figure per side; otherwise can't decide. Periods with another day count or scope get no verdict at all; a different weekday mix is only named (7 consecutive days always match, so it only matters for odd lengths).

## 2026-12-06 05:36Z

Measured: on a VACUUM INTO copy of the user's trace.sqlite (106456 calls, 2026-11-03 to 2026-12-06, schema 1, temporary USERPROFILE, real file only read), baseline 'week of Nov 23' (Nov 23-29) against Nov 30-Dec 6: all five metrics say can't decide, every pair of ranges overlaps (usage per day 22.1% median vs 12.5%, coordination 1.70x vs 1.78x, cold re-reads 12.7% vs 16.4%, cache 97.9% vs 97.3%, per merged strand 0.11% vs 0.13%). The board's Control view shows the same verdicts. Found: the per-day usage share sums past 100% over a week (22%/day), because the current window's factor is applied to the whole range; verdicts are scale-free so not affected; stated on the output.
