## 2026-12-15 00:04Z

Plan: scrub (one path-end rule, left boundary, hosts), request refresh/reopen/move, the T3 lock rule in the dry run; on 92bf977b, temp repositories only.

## 2026-12-15 00:04Z

Measured: the new tests over the base source (92bf977b, only the race hook added) gave 55 tests, 10 failed (vui4, unlock paths, u4a8 early return, race, move, same list, koyl, xp60, ifsi, changed 0158 assertions); the quoted-submodule-path test passes there, so u4a8 case 2 was already fixed by 0154 (status -z). On the branch the gate gives 266 of 266.

## 2026-12-15 00:04Z

Decided: one end rule for every unquoted path, a word list of message words that end it; in doubt the word is scrubbed (brief). A locked folder a live thread owns also reads retry later and asks nothing, like any running thread.

## 2026-12-15 00:59Z

Decided (the coordinator, after review of d8cbfe57): no message-word rule; an unquoted drive, share, ~ or private-root path goes to the line end or a clear end (hard characters, ": ", "? ", or a route/URL after a space). Privacy wins over kept words. A known prefix is spared only inside a route or http(s) URL.

## 2026-12-15 00:59Z

Measured: the word-list rule published name tails (review inputs); the new tests over d8cbfe57 src failed 6 of 24, over base 92bf977b 12 of 57; on the fix the worker gate gives 268 of 268.
