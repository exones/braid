# 0178 report

## What changed
`readPlans` and `readPlansSync` (`src/board/plans.ts`) leave out a `pm/<slug>` branch whose plan file `pm/<slug>.md` is on neither the local nor the `origin/` ref. A plan missing on the chosen ref is looked up on the other ref first. A file that exists but doesn't parse keeps its "plan unreadable" error. A failed batch read (`catBatchChecked` / `catBatchSyncChecked` in `gitio.ts`: a throw, a spawn error, a non-zero exit or a timeout, told apart from a missing file) drops nothing: every slug stays with today's "no pm/<slug>.md" reason and the result isn't cached. The same holds when only the fallback read on the other ref fails. A successful read that left slugs out is cached. `catBatch` / `catBatchSync` keep their old contract. `docs/board.md` says a branch without a plan is no programme.

## Validation
New and changed tests in `test/programmes.test.ts`: the existing readPlans test now has a `pm/empty` branch and a stale `origin/pm/stale-pr` ref that must not come back (sync and cached reads too), and a new test covers the fallback to origin's copy, the cache and the failing batch read. Both fail on the old `plans.ts` and pass on the new.

## Verified
- Tests fail before the change: with the old `plans.ts` restored, `node --test test/programmes.test.ts` gave pass 18, fail 2; with the change, pass 20, fail 0.
- Worker gate (after fix round 1): `npm run verify` exit 0, tests 1609, pass 1608, fail 0 (one skipped). CI at 63e269c was green on ubuntu and windows.
- Docs checked: `docs/board.md` updated; `docs/braids-format.md` unchanged (no "plan unreadable" claim made untrue); the CLI messages `no programme <slug>: no pm/<slug> branch with a plan` are unchanged and now also cover a branch without a plan.
- Test picker: ran the full `npm run verify` default set; no tests added or dropped by hand.

## Assumed or not checked
none

## Impact
- components: the board's programmes section and every `readPlans` / `readPlansSync` caller (`braid programme`, `pause --programme`, `queue`, `start`, `launch`, `done`, `clean`) no longer see a plan-less `pm/` branch. Search: `rg "readPlans"` in `src`. `catBatch` / `catBatchSync` behave as before (two new checked variants).
- docs: `docs/board.md` on where programmes come from.

For later items: stop PMs from naming PR branches `pm/<something>` (skill text); prune stale remote-tracking refs.

Needs the user: none
