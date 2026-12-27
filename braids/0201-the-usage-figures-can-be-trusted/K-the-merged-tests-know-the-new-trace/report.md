# The merged tests know the new trace format

**What changed**

- `test/pace-tick.test.ts`: the last assertion of the returning-items test expects `String(SCHEMA_VERSION)` instead of `"4"`. It still proves that the tick migrates nothing.
- `src/trace/compare.ts`: the merged strands come from `mergedInRange`, replacing a copy of the same filter.

**Why:** the test came with `main` and expected schema 4; this braid makes it 5, so CI failed on the final PR.

**Validation:** the one test file failed before the change and passes after it; the type check passes. The comparison tests run only in CI, so their Completion box is left unticked until CI is green.

**Docs:** none affected; no behaviour or usage changes.

**Open:** nothing beyond CI.

For later items: none
Needs the user: none

## Impact

no impact outside its own code

## Verified

- Before the change the test fails with `actual: '5'`, `expected: '4'` ("no migration"): `npm run build`, then `braid gate -- npm run test -- test/pace-tick.test.ts`.
- After the change the same command gives `tests 39, pass 39, fail 0, skipped 0`.
- Worker gate: `braid gate` ran `npm run typecheck` (`tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`) with no errors, exit 0.
- `compare.ts` keeps its result: `mergedInRange` in `src/trace/metrics-items.ts` is the same expression as the removed filter.

## Assumed or not checked

- assumed: the existing comparison tests pass; CI runs them, and they were not run here.
