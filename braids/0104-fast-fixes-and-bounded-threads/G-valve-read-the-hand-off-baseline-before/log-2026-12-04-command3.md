## 2026-12-04 18:34Z

Measured: The new regression test fails on the old code (20 pass, 1 fail: the hand-off written during the send became the baseline) and passes with the fix (21 of 21 in test/board-valve.test.ts).

## 2026-12-04 18:34Z

Decided: The fresh-session re-ask guard is left as a leftover. cacheOn already skips a context read before the last fresh session, but the resume message is itself a turn, so a guard against a fresh session that starts over the limit needs a stored post-restart context baseline: a new record field and more than this item.
