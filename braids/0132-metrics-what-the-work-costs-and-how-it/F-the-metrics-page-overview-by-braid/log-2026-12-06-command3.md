## 2026-12-06 04:49Z

Decided: No schema change for the user's own markers: `braid trace mark "<label>"` writes an event with kind `mark:<label>` (the kind column is free text), the label one line of at most 60 characters. Alternative was a label column (migration, 0132/G may take the next number); the coordinator preferred none.

## 2026-12-06 04:49Z

Decided: Deviations from the mockups, each named in report.md: the chart stays in effective units (a % of the weekly window per day would count non-Claude usage), the percentage is the first tile; the per-strand tile is the mean with the median by tier in its detail (the metric prints per tier); no valve/border-reset threshold lines in the context chart (the limits are not read by the board's trace API); the Control view is 0132/G.

## 2026-12-06 04:49Z

Found: The first Overview request took 4 s to 10 s on the user's 106k-call database (item facts from GitHub, the whole-history read of cost-per-strand, the calibration). Reads of the same range are now shared within a request (sharingReads), item facts are cached 5 minutes and a page answer 20 s; a request after that still takes about 4 s. Measured on a VACUUM INTO copy.
