## 2026-12-04 19:33Z

Measured: the new test through the real noticeGate fails on the old valve.ts (22 pass, 1 fail) and passes with the fix (23 pass, 0 fail). Found: the valve re-read baseline and asked on every attempt, including the queued one, so the record held values taken after the hand-off was written.
