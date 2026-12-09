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

## 2026-11-30 21:06Z

Decided: box 2's proof ran as a .NET string search per file (in pwsh) instead of the `rg -n` its Proof line names, because rg is not on PATH in this checkout; the reviewer's rg run on ce72593e gave the same 9, 2 and 4 matching lines.

## 2026-11-30 21:06Z

Found: the review of ce72593e was right that the first round stated the proof-line marker only by line-number matches: braid-worker had "has a Proof: line" without "indented two spaces", "- [x]" or the proportionate rule, and the braid skill's Plan step 5 lacked three of the four evidence parts. A line-number grep can't show that wording is present; checking for the phrases themselves can.

## 2026-11-30 21:06Z

Measured: the marker phrases after the review fixes. A per-file string check for "indented two spaces", "starts with `Proof:`", "`- [ ] ` or `- [x] `", "one line", "## Verified" and "## Assumed or not checked" gives brief.md 6/6, braid-worker SKILL.md 6/6, braids-format.md 6/6; the braid skill's Plan step 5 holds "measured claim beats an inferred one", "readiness table (expected next to live) comes before" and "a check can be wrong too".

## 2026-11-30 21:15Z

Measured: the gate after the review fixes (`npm run verify`, working tree on top of ce72593e): exit 0 in 567 s; 1,004 tests, 1,003 pass, 0 fail, 1 skipped, the same counts as the first round.

## 2026-11-30 21:32Z

Measured: the stage lines by their first words (Select-String -SimpleMatch): braid-reviewer SKILL.md:19 "- Evidence: re-run at least one claim", braid-researcher SKILL.md:26 "A spike worker also puts its search log", braid-pm SKILL.md:101 "Re-run at least one claim under the report", braid SKILL.md:129 "4. **Evidence and capture.**", references/workflow.md:89 "- **Logs.** Every role's log follows".

## 2026-11-30 21:40Z

Measured: the gate after the re-check fixes (`npm run verify`, working tree on top of 4263a405): exit 0 in 496 s; 1,004 tests, 1,003 pass, 0 fail, 1 skipped.

## 2026-11-30 22:14Z

Decided: a converge-loop verdict is logged as `Decided:` with the user's verdict in their words, because it is a choice between real options and `braid decisions` then lists it for the recap, instead of `Found:` (not a finding about the code) or a new label (the log rule names a fixed set). The goal's closing entry is `Found:` (what it delivered, what stays open).
