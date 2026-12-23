---
id: '0190/I'
title: "Clean says why it keeps things; requests under an open plan"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 90
---

## Goal

braid clean counts a gone worktree as gone and names unpushed commits on a branch it keeps, an agent can ask its PM while its plan is still open, and a refused forward lists every request that is already the user's.

Expected size: 5 entries, about 6 h of work by triage.md's estimates.

## Start here

- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/triage.md`: the rows with verdict `fix -> 0190/I`, each with what is wrong, where, and the shape of the fix.
- `braid inbox show <id>` for each entry's full text (once taken, `braid inbox --all` finds them). For an id with a part number, only that part is this strand's.

## Change

- 2026-12-17-3ofg, Clean hides that a kept branch has unpushed commits (1h): `src/commands/clean.ts`
- 2026-12-17-wagu, Clean reports a removed worktree as kept (2h): `src/braids/remove-worktree.ts`
- 2026-12-04-xvkk, Can't ask the PM while the plan is open (2h): `src/commands/requests.ts`, `src/braids/branches.ts`
- 2026-11-29-meog(3), Forward names only one of several requests (0.5h): `src/commands/requests.ts`
- 2026-12-21-kkky(6), Release doesn't say a usage-limit pause stays (0.5h): `src/commands/pauses.ts`
- One commit per entry or per group of related ones, its message naming the ids.
- Shared: `removeWorktree` (src/braids/remove-worktree.ts), used by clean, the board's sweep and drop; `pmOfBraid` (src/commands/requests.ts), used by ask and handover.

## Already decided

- Starts: After 0088 (braid tidies up after itself in T3) and 0097/C (braid ask and the request writes start fewer git processes) are in main: they hold clean.ts, remove-worktree.ts and requests.ts.
- See the parent brief: the triage is settled. An entry that turns out bigger than about half a day, already fixed, or a change to decided behaviour is not fixed here: the report says so with why.
- Clean's never-lose-work rule stays: a new keep reason is fine; deleting a folder git no longer lists only after the existing work checks passed, else keep it.
- wagu: 0088's own fix for half-deleted worktrees (2026-12-22-357t) edits the same lines. If it already covers wagu, close wagu with that evidence.

## Out of scope

- Entries not listed above. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Completion

- [ ] Each listed entry is fixed, or the report says why not and where it goes
  Proof: report.md maps all 5 ids to a commit, or to a reason and a new verdict.
- [ ] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
