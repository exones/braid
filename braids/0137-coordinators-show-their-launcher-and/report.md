# Report 0137

## What changed
- `braid-pm/SKILL.md`, "Running" step 3: the coordinator launch "passes `delegatedFrom` (your environment id, thread id and title) so T3 shows the link back to you".
- `braid/SKILL.md`, "Plan" step 0.1: the launch of a new coordinator thread passes `delegatedFrom` (the launching thread's environment id, thread id and title).
- `braid/SKILL.md`, "Watch rule": a coordinator waits for a worker, reviewer or researcher by that subagent's own report, never through a PR watch or another indirect signal; it watches a PR only while that PR's own checks or review are the next event, and unwatches a green PR whose next event is elsewhere, saying what it really waits for.
- `D0137.1` in `docs/decisions.md`, dated line in `docs/decisions-history.md`.

## Docs
Only the decision records; no other doc is affected.

## Verified
- Gate: `npm run verify` exit 0; node tests `pass 1164, fail 0, skipped 1` (it ran the full set).
- `braid check`: `braids OK: 130 braids, 238 strands`.

## Assumed or not checked
- assumed: T3 shows the link when `delegatedFrom` is passed (per the brief; not launched here).

## Impact
none

For later items: none
Needs the user: none
