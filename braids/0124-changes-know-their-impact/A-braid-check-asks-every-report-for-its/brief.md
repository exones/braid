---
id: '0124/A'
title: "braid check asks every report for its Impact"
status: To Do
labels: ["kind:task", "tier:M"]
dependencies: []
order: 10
---

## Goal

`braid check` reports a strand's or story's `report.md` that has no `## Impact` section, or an empty one, so a report that skips its impact fails the check that CI and every agent already run. From braid 0124 on (or a later `evidence-from`), so older reports and other projects' earlier braids are never checked.

Expected size: about 60 to 120 lines in 4 to 6 files, tests included.

## Start here

- `src/braids/evidence.ts`: the existing shape checks (D0091.1): `missingProofs` for `braid check`, `reportProblem` and `REPORT_SECTIONS` for `braid accept`, the cutoff `evidenceFrom`/`isChecked`.
- `src/braids/check.ts`: `checkBrief` and the loop over braids and strands, where the proof-line check runs; the report is not read here today.
- `test/evidence.test.ts`, `test/check-changed.test.ts`: how the shape checks are tested, and `braid check --changed` (CI's fast path for `braids/`-only PRs, `scripts/Test-PlanDocs.ps1`, `.github/workflows/ci.yml`).
- `docs/braids-format.md` "report.md" and "Commands" (`braid check`), `docs/cli.md` (`braid check` row), `src/cli.ts` (its usage line), `docs/decisions.md` D0091.1.

## Change

- `src/braids/evidence.ts` and `src/braids/check.ts`: when an item's folder has a `report.md` and the item is checked, an error `<folder>/report.md: lacks ## Impact` (or `has an empty ## Impact`), naming the cutoff the way the proof-line error does. A missing `report.md` is not an error (an item not yet reported).
- The cutoff: braid 0124, or `evidence-from` when it names a later braid; an `IMPACT_FROM` constant next to `EVIDENCE_FROM`.
- Help text and the docs rows for `braid check` (`src/cli.ts`, `docs/cli.md`, `docs/braids-format.md`), and a decision line in `docs/decisions.md` (a D0124.x next to D0091.1).
- Shared: `braid check`, used by every agent after a brief edit, by CI's plan-only path (`scripts/Test-PlanDocs.ps1`) and by `braid check --changed`; `src/braids/evidence.ts`, also used by `braid accept`.

## Already decided

- Only strand and story reports; a goal's own report.md is not checked (a goal's total is the final review's, 0124/B).
- Only the section's presence and that it isn't empty; never what it says (D0091.1's rule: code checks shape, not truth).
- `braid check`, not `braid accept`: the check already runs on every PR; `braid accept`'s report check stays as it is.
- No new `BRAID.md` key: the cutoff reuses `evidence-from` when that is later than 0124.
- The section's expected content (areas, or the one line "no impact outside its own code") is 0124/B's; this strand only checks it is there.

## Out of scope

- Skills and the brief template (0124/B); the AGENTS.md checklist (0124/C).
- Checking the impact's content, the plan's Impact estimate or the braid's boxes.

## Completion

- [x] `braid check` reports a checked item's `report.md` with no `## Impact` or an empty one, and passes one that has it; items below the cutoff and items without a report pass
  Proof: new tests in `test/evidence.test.ts` (or a check test) for each case: missing, empty, present, a 0123 braid's report without the section, a strand of 0124, `evidence-from: 0130` moving the cutoff; each new failing test fails before the change.
- [x] `braid check` on this repository's `main` with the change still prints `braids OK` (no existing report from 0124 on lacks the section)
  Proof: the command and its output in report.md's Verified section.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
