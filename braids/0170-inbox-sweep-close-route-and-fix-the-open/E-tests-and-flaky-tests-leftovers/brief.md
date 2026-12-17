---
id: '0170/E'
title: "Tests and flaky tests leftovers"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: ['0170/A']
order: 50
---

## Goal

Fix the leftovers that 0170/A's `triage.md` assigns to `fix 0170/E`: tests: flaky tests that fail under machine load (wait on a condition instead of a fixed time) and missing tests the reviews named for code that is otherwise right. One PR into the braid branch.

Expected size: from `triage.md`'s estimate for this strand (about a day at most).

## Start here

- `braids/0170-…/A-…/triage.md`: the rows with verdict `fix 0170/E`, the list for this strand.
- `braid inbox show <id>` for each: the full text, source and links. The entries are taken into 0170, so use `braid inbox --all` to find them.

## Change

- The files each leftover names. One commit per leftover or per group of related ones, its message naming the leftover ids.

## Already decided

- See the parent brief. A test that shows a real bug: fix the bug only if it is small and in the test's own area, else report it as a new leftover.
- A listed leftover that turns out bigger than about an hour, or already fixed: don't fix it; say so in the report with why (re-route to an owner braid, `propose`, or closed with evidence).

## Out of scope

- Leftovers not assigned to this strand. Skills, AGENTS.md, CLAUDE.md, BRAID.md.

## Plan

1. E's 13 rows first, one commit per group: request and lock tests (7s0b, ggsk, j9au, x4s2), launch --child research (ny2x), git-pin and leak check (cmec, f8aj, 822w), braids-repo fixture (56x9), board-async (mpu0), clean pool (uja7, with a test seam for the worker script), Pester suites (ao0y, 47bh).
2. x4s2's push for a Done item's escalation changes documented behaviour ("nothing new is pushed for it"), so it is proposed, not built.
3. Then 0170/F's 16 rows (folded in by the PM) and the braid-wide docs pass.

## Completion

- [ ] Each leftover assigned to 0170/E is fixed, or the report says why not and where it goes
  Proof: report.md maps every assigned id to its commit, or to its reason and new verdict; the count matches `triage.md`.
- [ ] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code for at least the behaviour fixes.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] Each leftover assigned to 0170/F (folded into this strand) is fixed, or the report says why not and where it goes
  Proof: report.md maps every assigned id to its commit, or to its reason.
- [ ] Docs from BRAID.md `docs` that this braid makes untrue are checked and updated
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
