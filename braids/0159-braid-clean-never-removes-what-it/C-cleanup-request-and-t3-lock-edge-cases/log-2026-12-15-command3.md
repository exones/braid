## 2026-12-15 00:04Z

Plan: scrub (one path-end rule, left boundary, hosts), request refresh/reopen/move, the T3 lock rule in the dry run; on 92bf977b, temp repositories only.

## 2026-12-15 00:04Z

Measured: the new tests over the base source (92bf977b, only the race hook added) gave 55 tests, 10 failed (vui4, unlock paths, u4a8 early return, race, move, same list, koyl, xp60, ifsi, changed 0158 assertions); the quoted-submodule-path test passes there, so u4a8 case 2 was already fixed by 0154 (status -z). On the branch the gate gives 266 of 266.

## 2026-12-15 00:04Z

Decided: one end rule for every unquoted path, a word list of message words that end it; in doubt the word is scrubbed (brief). A locked folder a live thread owns also reads retry later and asks nothing, like any running thread.
