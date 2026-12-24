---
id: '0190/I'
title: "Requests under an open plan"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 90
---

## Goal

An agent can ask its PM while its plan is still open, a refused forward lists every request that is already the user's, and releasing one braid says when a usage-limit pause stays.

Expected size: 3 entries, about 3 h of work by triage.md's estimates.

## Start here

- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/triage.md`: the rows with verdict `fix -> 0190/I`, each with what is wrong, where, and the shape of the fix.
- `braid inbox show <id>` for each entry's full text (once taken, `braid inbox --all` finds them). For an id with a part number, only that part is this strand's.

## Change

- First: 2026-12-04-xvkk, Can't ask the PM while the plan is open (2h): `src/commands/requests.ts`, `src/braids/branches.ts`
- 2026-11-29-meog(3), Forward names only one of several requests (0.5h): `src/commands/requests.ts`
- 2026-12-21-kkky(6), Release doesn't say a usage-limit pause stays (0.5h): `src/commands/pauses.ts`
- One commit per entry or per group of related ones, its message naming the ids.
- Shared: `pmOfBraid` (src/commands/requests.ts), used by ask and handover.

## Already decided

- Starts: after 0190/H and 0190/N are merged into the braid branch, beside 0097/N (A write to the record makes fewer trips to GitHub, #760), which also changes `forwardTarget` and `releaseBraid`. xvkk touches neither and comes first; the two in those functions are the smallest possible change. 0190 reaches main after 0097/N and resolves the overlap (the PM, bumpy-kitten-1knl).
- The two clean entries (2026-12-17-3ofg, 2026-12-17-wagu) are 0190/O's.
- One CI run for the whole strand: the runners are busy (the PM). So no separate red run on the old code.
- See the parent brief: the triage is settled. An entry that turns out bigger than about half a day, already fixed, or a change to decided behaviour is not fixed here: the report says so with why.

## Out of scope

- Entries not listed above. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Completion

- [x] Each listed entry is fixed, or the report says why not and where it goes
  Proof: report.md maps all 3 ids to a commit, or to a reason and a new verdict.
- [ ] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, each with what the old code printed or did instead and the line that did it; CI runs them green.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. xvkk: in `pmOfBraid`, after the brief's line and the sprinter record, read the line from the briefs of unmerged `plan/` branches that change this braid's brief (`openPlanCopies`, src/braids/branches.ts). Last in the order, so no answer given today changes.
2. meog(3): in `forwardCommand`'s "already the user's" answer, name them all when asked by id. `forwardTarget` stays as it is.
3. kkky(6): print the release of everything's usage-limit line after a single release, from one helper.
4. One commit each, a test each, docs, type check, one PR.
