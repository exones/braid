---
id: '0122'
title: "Re-checks review only the delta"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Each review round after the first reviews only what changed since the last review. User, 2026-12-04: re-checks should review only the commits since the last review. A re-check today costs about as much as a first review, so this halves the review cost of a fix round and stops re-rated, repeated suggestions.

Expected size: about 10 to 25 changed lines in 3 to 5 files (two skill files, one or two docs, decisions).

## Cause

- `.agents/skills/braid-reviewer/SKILL.md`, `## Re-check`: "In a re-check, judge the whole PR as above, and do these first", and its steps' diff line reads the full diff (`git diff origin/<base branch>...<head commit>`) as well as the delta.
- The coordinator already asks for the delta (`.agents/skills/braid/SKILL.md`, "Accept and hand over" step 1: "Re-check: review the commits since <reviewed head sha>"), but the reviewer skill overrides it.
- Evidence, 0087/D (#463): four rounds; each re-check re-rated the whole PR and repeated earlier non-blocking suggestions; the last round reviewed a merge-only head whose `git diff <reviewed head> <new head>` was empty. From `braid usage`: 0087/A 113k first review vs 101k re-check context; 0119 126k vs 127k.

## Start here

- `.agents/skills/braid-reviewer/SKILL.md`: steps 1 and 3, `## Re-check`, and the report format (`Depth`, `Earlier findings`).
- `.agents/skills/braid/SKILL.md`: "Accept and hand over" step 1, the bullet "Where a reviewer ran, on every new head …", and step 5 "Hand over".
- `src/commands/done.ts`: `ready()` and `acceptCommand`: how `--head` is checked (it is compared with the PR's current head only; the review link is not tied to a head).
- `rg -n -i "re-check" docs .agents/skills`: every place that describes re-checks.
- `docs/decisions.md`: the Numbering paragraph, and D0113.1 (review alongside CI) for the form.

## Change

Wording only: change lines, don't add sections.

1. Reviewer skill: a re-check reviews the delta `git diff <sha> <head commit>`, not the whole PR; it checks each earlier blocking finding against the code (fixed / not fixed / withdrawn); it doesn't repeat earlier non-blocking suggestions; it reads beyond the delta only where the delta touches shared code, or code the earlier review relied on beyond the fixed lines, and says which and why. The blind pass on the delta stays. The report format stays: the Earlier findings line, and the Depth line refers to the delta (and names any widening).
2. Coordinator skill, the re-check bullet: when `git diff <reviewed head> <new head>` has no file changes (a pure merge), launch no reviewer; record "no file changes since the reviewed head <sha>" in the log and the handover, and rely on CI at the new head.
3. `braid accept` for that case: inferred from `done.ts` (not yet run): `--head` must match the PR's current head, and nothing ties the review link to a head, so the coordinator passes the new head with `--head` plus the earlier review's link. Confirm this by reading the code (and a run against a test or a dry case if cheap); say it in the coordinator line. If it turns out wrong, stop and tell the coordinator before any code change (the tier becomes M).
4. Docs: every place under `docs/` that describes re-checks (search), and `D0122.1` in `docs/decisions.md` per the Numbering paragraph, with its dated line in `docs/decisions-history.md`: a re-check reviews the delta since the reviewed head, widening only where the delta touches shared or relied-on code; no reviewer for a head with no file changes. Reason: a re-check cost about a full review; a reviewer's job on a fix is the fix.

## Already decided

- The user's request above (2026-12-04); the delta and widening rule as written under Change.
- No new sections; skill text passes the docs gate's rule (no `docs/`, `src/`, `scripts/`, `test/`, `../../` paths and no decision ids in skill files; skills don't tell agents to read AGENTS.md or CLAUDE.md).
- This PR changes skills at the user's request; the user merges it.
- Nearby: 0087/D (#463) edits the coordinator skill's "Launch a subagent" step 4 and the worker skill's waiting rules; keep to the re-check lines; if it lands first, merge `main` and keep both. #456 (worker pre-PR self-check) is postponed: don't touch it.
- Nothing personal in any commit.

## Out of scope

- Any change to the review's depth rules for a first review, the blocking bar or the report's other lines.
- Code changes, unless step 3 finds them needed (then stop first).

## Completion

- [x] The reviewer skill's re-check reviews only the delta since the reviewed head, checks earlier blocking findings against the code, repeats no earlier suggestions, widens only where the delta touches shared or relied-on code and says which and why; the blind pass and report lines stay consistent
  Proof: the diff of the reviewer skill's re-check lines in report.md; `rg -n "judge the whole PR" .agents/skills` finds nothing.
- [x] The coordinator skill launches no reviewer for a new head with no file changes since the reviewed head, records that in the log and the handover, and says how `braid accept` takes that head
  Proof: the diff of the coordinator line; report.md cites the `done.ts` lines showing `--head` is compared only with the PR's current head (or a run showing it).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected; `D0122.1` is in `docs/decisions.md` with its history line
  Proof: report.md lists each doc checked (from `rg -n -i "re-check" docs`) as updated or unchanged.
- [x] The docs gate and its Pester suite pass, and `braid check` prints `braids OK` (targeted checks; CI runs the full suite)
  Proof: the commands and their summary lines in report.md's Verified section.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
