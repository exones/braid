---
id: '0093/C'
title: "The decisions record says what a review blocks on"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 30
---

## Goal

D0093.1 in the decisions record says the same as the braid-reviewer skill about which private data blocks a review. The review of the final PR #736 found that it still names the older, wider rule: https://github.com/exones/braid/pull/736#issuecomment-8009227203

Expected size: about 1 line in 1 file.

## Start here

- `docs/decisions.md`, the row D0093.1.
- `.agents/skills/braid-reviewer/SKILL.md`, "Private data" and "Blocking bar": the rule as it is now.

## Change

- `docs/decisions.md`, D0093.1: private data blocks in a PR's text, its commit messages and the lines its diff adds, not in the lines it removes. Give the reason in a few words if the row has none: a cleanup has to be able to remove such data.
- Any other doc under `docs/` or `README.md` that states the older rule.

## Already decided

- The skill's wording stays; the approved brief of 0093/B asked for it.

## Out of scope

- Skills, code and tests. Past briefs, logs and reports.

## Plan

- Reword D0093.1 in `docs/decisions.md` to the braid-reviewer rule, with the reason.
- Search `docs/` and `README.md` for other places stating the older rule.
- Type check and `braid check`, PR, one wait for CI, then the boxes and report.md.

## Completion

- [x] D0093.1 and every other doc say what the braid-reviewer skill says about private data in a PR
  Proof: report.md quotes both texts and the search over `docs/` and `README.md` for other places; a place that still says "anywhere in the diff" would fail it.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes, and CI is green on Windows and Ubuntu
  Proof: the gate's exit code and the CI run in report.md's Verified section.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
