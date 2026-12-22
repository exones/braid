## 2026-12-17 09:40Z

Found: 7 of the 10 rows (7uiu, 4x01, u4a8, hnu4, vui4, vwss, xv4b) are already fixed on this branch by 0158/0159 (eacb7926, d8cbfe57), most with a test named after the leftover; 0170/A judged them from the entry text. Only 5y6e, v0sg and irv3 still held, each shown red by a new test.

## 2026-12-17 09:40Z

Decided: a thread show answer counts as "T3 has no such thread" only when the CLI says "is no longer available" (measured: t3.cmd thread show on an unknown id, exit 1) or "not found"; any other failure keeps the record. Cheap to reverse; wrong wording errs to keeping.
