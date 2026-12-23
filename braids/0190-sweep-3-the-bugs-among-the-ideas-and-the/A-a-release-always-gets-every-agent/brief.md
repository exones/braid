---
id: '0190/A'
title: "A release always gets every agent working again"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 10
---

## Goal

Releasing a hold ends with every released agent working, also when the release runs in another process while the board is still sending Holds, and agents that had not started stay put.

Expected size: 2 entries, about 5 h of work by triage.md's estimates.

## Start here

- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/triage.md`: the rows with verdict `fix -> 0190/A`, each with what is wrong, where, and the shape of the fix.
- `braid inbox show <id>` for each entry's full text (once taken, `braid inbox --all` finds them). For an id with a part number, only that part is this strand's.

## Change

- 2026-12-21-1hjd, A late Hold leaves released agents stopped (3h): `src/board/steerer.ts`, `src/braids/holdrecord.ts`
- 2026-12-21-kkky(5), Go doesn't tell unstarted braids to stay put (2h): `src/board/holding.ts`
- One commit per entry or per group of related ones, its message naming the ids.
- Shared: `loadPublicHolds` (src/braids/holdrecord.ts), read by the board's steering and the hold commands; `sendGo` (src/board/holding.ts), used by the board's Go and the release commands.

## Already decided

- Starts: At once.
- See the parent brief: the triage is settled. An entry that turns out bigger than about half a day, already fixed, or a change to decided behaviour is not fixed here: the report says so with why.
- 1hjd was reproduced during the triage with a fake T3 (`braid release <n>` and `release --all` in a second process during the sending pass): write that as the failing test first.
- 0135/A (Pace and slots, in shadow, PR #655) changes 14 other lines of src/board/steerer.ts: keep the hunk small; whoever reaches main second takes the other in.

## Out of scope

- Entries not listed above. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Completion

- [x] Each listed entry is fixed, or the report says why not and where it goes
  Proof: report.md maps all 2 ids to a commit, or to a reason and a new verdict.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Failing tests first: `braid release` in a second process during the board's sending pass and during its stops; unstarted braids on Go all and one braid's Go.
2. 1hjd: `src/board/steerer.ts` reads the holds again before each check, and checks between stopping and sending.
3. kkky(5): `sendGo` and the board's own late go text work out the never started braids for every release.
4. Docs, gate, report.
