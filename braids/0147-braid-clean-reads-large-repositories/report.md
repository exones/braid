# 0147 report

## What changed
- `src/braids/remove-worktree.ts`: its `git()` passes `maxBuffer` 256 MB (was Node's 1 MB, so `git ls-files --stage` overflowed with ENOBUFS in a large repository). New `failureReason`: the spawn error's message first, else the first line of stderr, capped at 200 characters; stdout is never part of a reason.
- `src/commands/clean.ts`: its `git()` passes the same `maxBuffer`. No other `gitSync` call is on clean's path (`src/t3`, `cleanup-request.ts`, `worktrees.ts` have none).
- `test/clean-large-index.test.ts`: a worktree with a 1.2 MB index listing is removed by `clean --yes`; unit test of `failureReason`.

Docs: none affected (no behaviour or option changes beyond the fix).

## Verified
- Fixture test fails on the old code and passes on the new: both tests failed with the `src` changes stashed, `pass 2 fail 0` with them.
- Gate (`npm run verify -- -Tests` with the picker's clean-related files: clean-large-index, clean-submodules, clean-sweep, clean-request, start-clean): `tests 47, pass 47, fail 0`, 254 s.
- The listing in the fixture passes 1 MB: asserted in the test itself.

## Assumed or not checked
- assumed: the other 16 test files the picker suggested (they import `clean.ts` only through shared fixtures) are unaffected; I ran only the clean-related ones; CI runs the full suite.
- not checked: a real repository with submodules of 1 MB+; the fixture has no submodules (the buffer is the cause, per the brief).

## Impact
no impact outside its own code
