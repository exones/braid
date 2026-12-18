# 0178 report

## What changed
`readPlans` and `readPlansSync` (`src/board/plans.ts`) leave out a `pm/<slug>` branch whose plan file `pm/<slug>.md` is on neither the local nor the `origin/` ref. A plan missing on the chosen ref is looked up on the other ref first. A file that exists but doesn't parse keeps its "plan unreadable" error. If the batch read throws, every slug stays with today's "no pm/<slug>.md" reason. The cache now stores a result that left slugs out, but not when every text came back missing (a git that failed after `for-each-ref` gives nulls, so that case reads again next time). `docs/board.md` says a branch without a plan is no programme.

## Validation
New and changed tests in `test/programmes.test.ts`: the existing readPlans test now has a `pm/empty` branch and a stale `origin/pm/stale-pr` ref that must not come back (sync and cached reads too), and a new test covers the fallback to origin's copy, the cache and the failing batch read. Both fail on the old `plans.ts` and pass on the new.

## Verified
- Tests fail before the change: with the old `plans.ts` restored, `node --test test/programmes.test.ts` gave pass 18, fail 2; with the change, pass 20, fail 0.
- Worker gate: `npm run verify` exit 0, tests 1491, pass 1491, fail 0 (about 13 minutes).
- Docs checked: `docs/board.md` updated; `docs/braids-format.md` unchanged (no "plan unreadable" claim made untrue); the CLI messages `no programme <slug>: no pm/<slug> branch with a plan` are unchanged and now also cover a branch without a plan.
- Test picker: ran the full `npm run verify` default set; no tests added or dropped by hand.

## Assumed or not checked
- inferred: a hung or failed git in the synchronous reader gives all-null texts, so the CLI drops programmes for that one call (it isn't cached). The async reader's thrown failure is tested.
- inferred: a project whose only `pm/` branches have no plan re-reads each refresh (no cache); that is cheap.

## Impact
- components: the board's programmes section and every `readPlans` / `readPlansSync` caller (`braid programme`, `pause --programme`, `queue`, `start`, `launch`, `done`, `clean`) no longer see a plan-less `pm/` branch. Search: `rg "readPlans"` in `src`.
- docs: `docs/board.md` on where programmes come from.

For later items: stop PMs from naming PR branches `pm/<something>` (skill text); prune stale remote-tracking refs.

Needs the user: none
