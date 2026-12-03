# Report: Review starts alongside CI (0113)

The coordinator now starts the independent reviewer when the worker reports an open PR, at that head, while CI runs. Acceptance needs a non-blocking review and green CI on the same head. A CI failure and blocking findings go to the worker at once, in one message and one fix round; the fix's head gets the usual re-check of the delta. Recorded as D0113.1.

Changed (round 1: D117 reworded, its former row in the history; every new head gets one re-check; the reviewer is launched once per head): the braid skill ("Run an item" step 3, "Accept and hand over" steps 1 and 5), the workflow ("Tiers", "Checks and reports", Acceptance), braid-reviewer (CI may still run; don't wait), braid-worker (findings and failures in either order), getting-started and README, `docs/decisions.md` and the decision log. braid-pm had no review-after-green wording, so it is unchanged.

## Impact

- The braid skill and the workflow are read by every coordinator: it launches the reviewer earlier (at PR open), with unchanged fix-round limits and re-check rules.
- braid-reviewer may now see CI pending at its head; it reports CI state rather than waiting.
- braid-worker may get findings and a CI failure together or in either order.
- `braid accept` and other code: unchanged, no users affected.

## Verified

- `braid accept` doesn't assume review came after CI: `src/commands/done.ts`, the acceptance check (lines 238-243: it compares the PR head with the reviewed `--head`, then runs `checksProblem` on the CI rollup); the two checks are independent, so no code change.
- No review-after-green wording is left: `rg -n -i "when the item PR's checks are green|after green|review.{0,20}after (ci|the checks)" .agents/skills docs README.md` matches only braid-worker's review-bots threads "after green" (about bots, unchanged) and D43's "after review and green CI" (acceptance, still true).
- `braid check`: `braids OK: 103 braids, 222 strands`.
- Docs check: `pwsh scripts/Test-DocsGate.ps1` -> `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1658`.

## Assumed or not checked

- assumed: braid-pm needs no change; it has no wording on the review order (`rg` for green/checks found only the live-check and failure lines).
- not checked: a live coordinator run under the new order; the change is text only.
- not run: the full gate (`npm run verify`); the change is text only and CI runs it on the PR.
