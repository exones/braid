---
id: '0190/E'
title: "braid accept says what happened and what to do next"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 50
---

## Goal

When accept refuses or fails, it names the PR's head, the step that failed after a merge and the command that finishes it, a PR stuck in a GitHub stack, and a story already merged but missing locally.

Expected size: 4 entries, about 7.5 h of work by triage.md's estimates.

## Start here

- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/triage.md`: the rows with verdict `fix -> 0190/E`, each with what is wrong, where, and the shape of the fix.
- `braid inbox show <id>` for each entry's full text (once taken, `braid inbox --all` finds them). For an id with a part number, only that part is this strand's.

## Change

- 2026-12-17-rkem, The accept refusal doesn't show the PR's head (0.5h): `src/commands/done.ts`
- 2026-12-22-lkh2(1), accept fails without explanation after merging (3h): `src/commands/done.ts`
- 2026-12-21-8r3c(2), accept explains a PR stuck in a stack (2h): `src/commands/done.ts`
- 2026-12-20-j456, accept can't find a merged story missing locally (2h): `src/commands/coordinate.ts`
- One commit per entry or per group of related ones, its message naming the ids.
- Shared: `read` in src/commands/coordinate.ts, used by accept, status, next and launch.

## Already decided

- Starts: now. 0187's braid branch (Sweep #2: the small unowned fixes, #678) is merged into this braid branch at c086603e, before #678 is in `main`; its changes to src/commands/done.ts are here.
- 0190/E, F, G and L run side by side: E writes src/commands/done.ts and src/commands/coordinate.ts, the others don't.
- See the parent brief: the triage is settled. An entry that turns out bigger than about half a day, already fixed, or a change to decided behaviour is not fixed here: the report says so with why.
- No check is loosened: every refusal stays a refusal. The options for named open boxes, an accepted red check and squash are on the user's list (5mdn, ncxm, z4it).
- lkh2(1), seen live: accepting 0190/C merged its PR, then failed at the log step on a git ref lock; the entry had to be written by hand.
- lkh2(1): a rerun with --log writes a missing log entry once and never a second one.
- j456 is inferred from code: reproduce it in a test first; the fallback reads main on origin, as `braidOf` in src/commands/requests.ts does.
- 0097/B (braid clean ends in seconds) changes src/commands/coordinate.ts too: keep that hunk small.

## Out of scope

- Entries not listed above. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Plan

1. rkem: both open-PR refusals name the head.
2. lkh2(1): every step after a merge names itself and the finishing command; a rerun with --log writes a missing entry once.
3. 8r3c(2): a stacked PR's merge refusal names the PRs below and the unstack step.
4. j456: read() falls back to origin's main when no source has the braid.
5. Tests in test/accept-says.test.ts, red on the old code.

## Completion

- [x] Each listed entry is fixed, or the report says why not and where it goes
  Proof: report.md maps all 4 ids to a commit, or to a reason and a new verdict.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI run at the last commit that changes code, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
