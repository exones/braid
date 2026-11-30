## 2026-11-30 20:17Z

Decided: the report template puts the Decisions, For later items and Needs the user lines before `## Verified` and `## Assumed or not checked`, because lines after the last heading would read as part of the Assumed section that 0091 parses, instead of keeping them at the end as before.

## 2026-11-30 20:17Z

Decided: the log push rule says "at a natural boundary while the branch has no PR; never push a log commit on its own to a PR branch", because background.md's "push at a natural boundary" and the brief's failure mode (no lone log push to a PR branch) otherwise conflict, instead of either wording alone.

## 2026-11-30 20:17Z

Decided: the coordinator's acceptance check went into "Accept and hand over" step 4 (now "Evidence and capture"), because a new step would renumber steps 5 and 6, instead of a separate step.

## 2026-11-30 20:17Z

Measured: markers in place. Select-String for `Proof:|## Verified|## Assumed or not checked` (rg is not on PATH in this pwsh): braid/assets/brief.md 9 lines (53,61,63,65,67,69,109,113,118), braid-worker/SKILL.md 2 lines (23 Proof:, 57 both headings), docs/braids-format.md 4 lines (72,76,85,86). `braid check` with this brief's proof lines: braids OK: 86 braids, 222 strands. New test "Proof: lines and a proof design under a box are not counted as boxes" in test/done.test.ts: 15/15 pass; it guards current behaviour (no code changed), so there is no failing-before run.

## 2026-11-30 20:35Z

Measured: the gate (`npm run verify`: typecheck, build, Node tests) passed at the working tree on top of d3e3d46b: exit 0 in 1,077 s; 1,004 tests, 1,003 pass, 0 fail, 1 skipped. The 1,004 count is plausible against the existing suite plus the one new test.
