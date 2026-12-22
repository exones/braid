# 0124/A: braid check asks every report for its Impact

`braid check` now reports a strand's or story's `report.md` that has no `## Impact` section (`lacks ## Impact`) or an empty one (`has an empty ## Impact`), from braid 0124 or a later `evidence-from` (an earlier one doesn't lower it). A goal's own report (a braid that has strands) is not checked, as the coordinator decided; an item without a report passes. Code: `IMPACT_FROM`, `isImpactChecked`, `impactProblem` in `src/braids/evidence.ts`; the call in `checkBrief` in `src/braids/check.ts`. `braid accept` is unchanged. Only presence and non-emptiness are checked.

Docs checked: `src/cli.ts` help, `docs/cli.md`, `docs/braids-format.md`, `docs/decisions.md` (new D0124.1) updated; README, getting-started, board, autonomy unchanged.

Decisions: goal reports are exempt (coordinator's decision, logged on the braid).
For later items: none.
Needs the user: none.

## Impact

- `braid check` (every agent after a brief edit, CI's plan-only path via `scripts/Test-PlanDocs.ps1`, `braid check --changed`): strand and story reports of braid 0124 or later now need a non-empty `## Impact`; older braids, goals' own reports and items without a report are unaffected.
- `src/braids/evidence.ts`: only added exports; `braid accept` and its users are unchanged.

## Verified

- Tests: `npm run verify -- -Tests test/evidence.test.ts,test/check-changed.test.ts,test/thread-check.test.ts` exit 0, 29 tests, 29 pass, 0 fail (picker suggested every test because `src/cli.ts` is shared; I ran the tests reaching `braid check`, not the full suite, as BRAID.md says CI runs it).
- The new goal-report test fails without the `check.ts` change (12 pass, 1 fail with it reverted to the earlier commit), passes with it (13 pass).
- `node dist/cli.js check`: `braids OK: 133 braids, 265 strands`.

## Assumed or not checked

- assumed: the earlier tests (missing, empty, cutoff) would fail without any impact check; I checked only the goal-report one against the previous commit, not a tree before the whole feature.
- not checked: the full suite locally; CI runs it.
