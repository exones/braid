## 2026-12-06 07:38Z

Decided: The default compare period ends at today's midnight (whole days), rather than naming today as partial: nothing documented needs today in it.

## 2026-12-06 07:38Z

Decided: The weekly-window factor is the usage-weighted median, like its quartiles. Found: the pooled ratio can leave its own quartiles (test case: 0.00344 against an upper quartile 0.00141), so the point has to share the spread's weighting.
