---
id: '0187/A'
title: "Done, PR and CI reads come out right"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 10
---

## Goal

Fix the leftovers triage.md assigns to 0187/A: braid reading Done, PRs and CI right. An open strand PR read as "no PR" (8hr9), Done lost when a merged PR leaves the 500 newest (y0sm), a relaunched item read as accepted (mipi), a recorded Done that sticks over a new strand (l9nz), check --plan advice for a braid Done by its merged PR (jzu6), 0084/F's stored Done with no done record (to3q), `braid ci` green at a main sha on a braid branch with an open PR (6qg2), `braid wait`/`ci` answering 3 after a cancelled run (kncv), `braid pr wait`'s zero startedAt and vacuous grace test (fzoz). One PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`.

Expected size: 9 leftovers, about 7.4 h by triage.md's estimates.

## Start here

- `braids/0187-sweep-2-the-small-unowned-fixes/triage.md`: the rows with verdict `keep → 0187/A`, the list for this strand, each with its evidence on main at 306e79617.
- `braid inbox show <id>` for each: the full text, source and links (once taken, `braid inbox --all` finds them).
- `src/board/github.ts` (`joined`, the `--state all --limit 500` list): 8hr9 and y0sm share it; fix them together, confirming the cause first (the researcher's reading, not a run).

## Change

- The files each leftover names. One commit per leftover or per group of related ones, its message naming the leftover ids.
- y0sm: only the 2 h core (look a missing PR up by its head branch and record Done; `edit --status Done` uses the same lookup); widening the 14-day limit is not in it.

## Already decided

- See the parent brief (0187): the triage is settled; a listed leftover that turns out bigger than about 2 h, or already fixed, is not fixed here: the report says so with why (re-route, propose, or closed with evidence).
- 6qg2: `braid ci` reading a merge's second parent is by design (D71); the fix is about not reporting green for a branch whose open PR is the real signal, not about changing D71.

## Out of scope

- Leftovers not assigned to this strand. Skills, AGENTS.md, CLAUDE.md, BRAID.md. f9y0, pruw, sqmn and sbie (0097's).

## Completion

- [x] Each leftover assigned to 0187/A is fixed, or the report says why not and where it goes
  Proof: report.md maps every assigned id to its commit, or to its reason and new verdict; the count (9) matches triage.md.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code for the behaviour fixes.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

One commit per leftover, each with a test that fails on the old code: 8hr9 and y0sm in `src/board/github.ts` and `accepted-prs.ts`, mipi in `statusOf`, l9nz in `newStrand`, jzu6 in `planNotes`, kncv and 6qg2 in `wait.ts`, fzoz in `pr-wait.ts`, to3q one `braid edit 0084/F --status Done`. Gate: `npm run verify -- -Tests` with the tests the change reaches.

