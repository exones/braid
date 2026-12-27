# The merged tests know the new trace format

**What changed**

- `test/pace-tick.test.ts`: the last assertion of the returning-items test expects `String(SCHEMA_VERSION)` instead of `"4"`. It still proves that the tick migrates nothing.
- `src/trace/compare.ts`: the merged strands come from `mergedInRange`, replacing a copy of the same filter.

**Why:** the test came with `main` and expected schema 4; this braid makes it 5, so CI failed on the final PR.

**Validation:** `test/pace-tick.test.ts` failed before the change and passes after it; `test/stats-compare.test.ts` passes; the type check passes.

**Docs:** none affected; no behaviour or usage changes.

**Open:** nothing.

For later items: none
Needs the user: none

## Impact

no impact outside its own code

## Verified

- Before the change the test fails with `actual: '5'`, `expected: '4'` ("no migration"): `npm run build`, then `braid gate -- npm run test -- test/pace-tick.test.ts`.
- After the change the same command gives `tests 39, pass 39, fail 0, skipped 0`.
- The comparison tests pass: `braid gate -- npm run test -- test/stats-compare.test.ts`, run alone after `npm run build`, gives `tests 9, pass 9, fail 0, skipped 0`.
- Worker gate: `braid gate` ran `npm run typecheck` (`tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`) with no errors, exit 0.
- `compare.ts` keeps its result: `mergedInRange` in `src/trace/metrics-items.ts` is the same expression as the removed filter.

## Assumed or not checked

none
