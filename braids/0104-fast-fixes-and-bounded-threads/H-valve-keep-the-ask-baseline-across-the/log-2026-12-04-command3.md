## 2026-12-04 19:33Z

Measured: the new test through the real noticeGate fails on the old valve.ts (22 pass, 1 fail) and passes with the fix (23 pass, 0 fail). Found: the valve re-read baseline and asked on every attempt, including the queued one, so the record held values taken after the hand-off was written.

## 2026-12-04 19:46Z

Fixed: review round: the first-attempt entry was dropped on any non-ask step, so a refresh with the thread running lost it and the later sent recorded the new hand-off as baseline. It is now kept until recorded, passed on, off for certain (safe, items and usage known, no trigger) or 30 min. Five gate paths tested; 4 fail on 4b85e1a1, 5 on b89ca5f0.

## 2026-12-04 20:00Z

Fixed: review round 2: the entry was dropped when the trigger was off at a safe moment, but the thread answering a cache ask turns the trigger off, so the gate sent was never consumed. The entry now ends only by the record, a restart or seen fresh, or 30 min; while it lives and the thread is safe the ask is made again whatever the trigger says. Seven gate paths tested, 3 fail on a36674de, 7 on b89ca5f0.
