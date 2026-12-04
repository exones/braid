---
id: '0113'
title: "Review starts alongside CI"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The coordinator launches the independent reviewer as soon as the worker reports an open PR, at that PR's head, while CI runs, instead of after CI is green. The user, 2026-12-03, an emergency fix: reviews run in series after CI, so every round waits for CI (the Windows job takes 12 to 16 minutes) before the review (10 to 20 minutes) even starts.

Expected size: about 20 to 60 changed lines in 5 to 8 files, all skills and docs.

## Cause

- `.agents/skills/braid/SKILL.md`, "Accept and hand over", starts "When the item PR's checks are green: 1. Review…", and "Run an item", step 3 ("On the worker's result"), only watches the PR while CI is pending. So each round is: worker pushes, then CI, then the reviewer, then fixes, then CI again, then the re-check.
- Reviewers already rely on CI for the full suite (#439, braid-reviewer: "Rely on CI for the full suite"), so they don't need green CI to start.

## Start here

- `.agents/skills/braid/SKILL.md`: "Run an item" step 3 and "Accept and hand over" steps 1, 3 and 5.
- `.agents/skills/braid/references/workflow.md`: "One writer per branch" (the Acceptance bullet), "Tiers", "Checks and reports".
- `.agents/skills/braid-pm/SKILL.md`: wherever it says or implies review after green.
- `.agents/skills/braid-reviewer/SKILL.md`: the line about relying on CI.
- `.agents/skills/braid-worker/SKILL.md`: follow-ups (failed checks and review findings may now arrive together or in either order).
- Docs from `BRAID.md` `docs` that describe the order, e.g. `docs/getting-started.md`, `docs/autonomy.md`; `rg -n -i "green|review" ` over them.
- `docs/decisions.md`: the Numbering paragraph at the top, and `docs/decisions-history.md` (decision log).
- `braid accept` (`src/commands/done.ts` and what it calls): check whether it assumes the review came after CI.

## Change

Change the step order rather than adding sections; keep the text short.

1. **Reviewer on the worker's result.** When the worker reports an open PR, launch the reviewer at that head at once, and watch CI as today. Acceptance needs both: the review not blocking, and CI green on the same head.
2. **CI fails while the review runs:** the failure goes to the worker. A finished review stays valid for the parts the fix doesn't touch; the fix's head gets the usual fresh re-check of the delta. A CI failure and blocking findings can be one fix round: the worker gets one message with both.
3. **Blocking findings before CI ends:** send them to the worker at once; don't wait for CI. The fix-round limits stay (the tier rules for braids; two rounds for the fast lane).
4. **Acceptance and `braid accept`** still need green CI at the reviewed head (or a re-check covering the head CI passed on). Change code only if `braid accept` assumes the review came after CI; otherwise say in report.md that it doesn't, and why.
5. **The same rule everywhere** the skills or docs say "after green, review": braid, braid-pm, the workflow (Checks and reports, Tiers), braid-reviewer (a reviewer may find CI still running; it doesn't wait for it), braid-worker if it implies the order, and the public and internal docs. Consistent wording across all of them.
6. **Decision** `D0113.1` in `docs/decisions.md` in the Numbering paragraph's form, with its dated line in the history's decision log. Reason: saves one CI wait per review round, about 15 minutes. If it changes part of an existing row, follow the Numbering paragraph (former wording).

- Shared: the braid skills that every coordinator, PM, worker and reviewer reads.

## Already decided

- The user asked for these skill changes; the user merges the PR (AGENTS.md).
- The `ci` check names, the green requirement and the re-check rules stay; only the order changes.
- Another open PR, #444 (fresh coordinator sessions at every strand border), also edits `braid/SKILL.md` and `braid-pm/SKILL.md`. If it merges first, merge `main` and resolve, keeping both.

## Out of scope

- CI itself, its duration, and the review depth rules.
- Code changes beyond what point 4 requires.

## Completion

- [x] The braid skill launches the reviewer on the worker's PR result, alongside CI, and accepts only with a non-blocking review and green CI on the same head
  Proof: the diff of `.agents/skills/braid/SKILL.md` ("Run an item" step 3, "Accept and hand over").
- [x] A CI failure during review, and blocking findings before CI ends, go to the worker at once, combinable into one fix round with a re-check of the delta
  Proof: the diff lines in the braid skill and the workflow.
- [x] braid-pm, the workflow, braid-reviewer, braid-worker and the docs say the same order, with no "review after green" left
  Proof: an `rg` over `.agents/skills` and `docs` for the old order, its command and output in the log.
- [x] `braid accept` is checked for a review-after-CI assumption
  Proof: report.md names the code read (file and function) and the result; a code change, if any, with its targeted test.
- [x] Decision D0113.1 is recorded with its reason
  Proof: the `docs/decisions.md` row and the decision-log line in the diff.
- [x] The docs check and the gate from BRAID.md pass
  Proof: the gate's summary line in the log, and the PR's `ci` checks.

## Plan

Reorder the braid skill steps (Run an item step 3, Accept and hand over 1 and 5), then say the same in the workflow, reviewer, worker, getting-started and README; add D0113.1 and its log line; read braid accept.
