---
id: '0170/B'
title: "braid clean leftovers"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: ['0170/A']
order: 20
---

## Goal

Fix the leftovers that 0170/A's `triage.md` assigns to `fix 0170/B`: `braid clean` (src/commands/clean.ts, src/braids/remove-worktree.ts, cleanup-request and the dry run). One PR into the braid branch.

Expected size: from `triage.md`'s estimate for this strand (about a day at most).

## Start here

- `braids/0170-…/A-…/triage.md`: the rows with verdict `fix 0170/B`, the list for this strand.
- `braid inbox show <id>` for each: the full text, source and links. The entries are taken into 0170, so use `braid inbox --all` to find them.

## Change

- The files each leftover names. One commit per leftover or per group of related ones, its message naming the leftover ids.

## Already decided

- See the parent brief. A fix that changes what clean removes keeps the never-lose-work rule: a folder is removed only when the existing checks say it is safe; a new keep reason is fine, a new remove reason is a stop for the coordinator.
- A listed leftover that turns out bigger than about an hour, or already fixed: don't fix it; say so in the report with why (re-route to an owner braid, `propose`, or closed with evidence).

## Out of scope

- Leftovers not assigned to this strand. Skills, AGENTS.md, CLAUDE.md, BRAID.md.

## Completion

- [x] Each leftover assigned to 0170/B is fixed, or the report says why not and where it goes
  Proof: report.md maps every assigned id to its commit, or to its reason and new verdict; the count matches `triage.md`.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code for at least the behaviour fixes.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Check each of the 10 rows against this branch first: several name the 0159 work that already landed.
2. Fix what still holds, with a test that fails first:
   - v0sg: a record with no folder whose `thread show` got no answer is kept and said so; only "no such thread" drops it.
   - irv3: `clean <id>` also asks T3 about another braid's record whose folder is this braid's worktree.
   - 5y6e: a research or sprinter record with no folder says why.
3. Gate, docs check, report, PR into the braid branch.
