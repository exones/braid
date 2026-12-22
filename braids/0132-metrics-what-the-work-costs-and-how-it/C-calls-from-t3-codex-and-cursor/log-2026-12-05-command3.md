## 2026-12-05 21:39Z

Measured: On the real machine the Codex files' per-call sums equal T3's turn total exactly for all four sessions that have a file (e.g. 150 calls, 28,884,599 prompt and 68,537 output both ways), so counting a covered session from the file loses nothing; the other ~90 Codex sessions have no file here and come from T3 per turn. Cursor's grok turns (472 of 936 T3 rows) are only in T3.

## 2026-12-05 21:39Z

Decided: no schema change, so migration 2 stays with 0135. Codex keeps its model in cursors.title and last running total in cursors.hint, T3 its watermark and status in meta. A T3 turn with only the last call's tokenUsage is not stored until its total arrives, since it would undercount.
