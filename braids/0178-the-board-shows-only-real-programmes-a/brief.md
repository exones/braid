---
id: '0178'
title: "The board shows only real programmes: a pm/ branch without a plan is no programme"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The board's programmes section shows cards that are no programmes: "plan unreadable: no pm/<slug>.md on origin/pm/<slug>" for branches such as `pm/0004-done`, `pm/braid-ci-all`, `pm/fix-0048-briefs` or `pm/questions-daily-calibration`. They are short PR branches a PM named `pm/<something>` (a docs or config PR), or stale remote-tracking refs of such branches already deleted on GitHub. The user saw five of them in Working on 2026-12-18 (idea 2026-11-25-hhph, open since 2026-11-25). After this story a `pm/` branch is a programme only when its plan file `pm/<slug>.md` exists on it; the board and the CLI skip the others silently, and "plan unreadable" stays for a plan file that exists but can't be parsed.

Expected size: about 60–120 lines in 2–3 files, tests included.

## Start here

- `src/board/plans.ts`: `REFS` and `tipsOf` (every `refs/heads/pm/*` and `refs/remotes/origin/pm/*` is a slug), `readPlanFiles` / `readPlanFilesSync` (`catBatch` of `<ref>:pm/<slug>.md`; a missing file comes back null), `planOf` (null text gives `no pm/<slug>.md on <branch>`), and the cache (`last`), which stores only when every text is non-null.
- `src/board/programme.ts` around line 264: how a `PlanRead` with an error becomes the "plan unreadable" card.
- Callers of `readPlans` / `readPlansSync` (board, `braid programme`, `braid pause --programme`, `queue`, `start`, `launch`, `done`, `clean`, …): they all get the change through these two functions.

## Change

- In `readPlanFiles` and `readPlanFilesSync`: when the batch read succeeded and the plan file is missing on the chosen ref, the slug is no programme: leave it out. If the chosen ref lacks the file but the other one (local vs `origin/`) has it, read that one instead.
- When the batch read itself fails (git error), keep today's behaviour (no slug dropped on a transient failure).
- The cache: store the result when the batch read succeeded, also when some slugs were left out, so a project with such branches doesn't re-read every refresh.
- Commands that name one programme (`braid programme … <slug>`, `braid pause --programme <slug>`) already say `no programme <slug>: no pm/<slug> branch with a plan`: they keep that for a branch without a plan.

## Already decided

- The user chose a fast-lane fix now (2026-12-18, mighty-pickle-f67b), during the programme's full stop.
- No renaming or deleting of anyone's branches; no `git fetch --prune` added for this. Only how braid reads them changes.
- A plan file that exists but doesn't parse still shows "plan unreadable" with its line: that is a real programme with a broken plan.

## Out of scope

- Stopping PMs from naming PR branches `pm/<something>` (skill text; a later item if wanted, note it under "For later items").
- Pruning stale remote-tracking refs.

## Completion

- [x] A `pm/` branch (local, or only as `origin/pm/<slug>`) without `pm/<slug>.md` is not in `readPlans` / `readPlansSync`, so the board shows no card for it
  Proof: a new test in a scratch repo with a `pm/` branch without a plan, a `refs/remotes/origin/pm/<x>` ref without one, a good programme and a programme with a broken plan: only the good and the broken come back; the broken one still has its parse error. The test fails before the change.
- [x] A transient read failure drops no programme, and the cache holds when some slugs were left out
  Proof: a test, or the existing plans tests, show both.
- [x] Existing programme, board and plan tests pass unchanged
  Proof: the gate's test counts.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (for example where docs/board.md or docs/braids-format.md describe "plan unreadable"), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
