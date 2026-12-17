---
id: '0170/D'
title: "Board leftovers"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: ['0170/A']
order: 40
---

## Goal

Fix the leftovers that 0170/A's `triage.md` assigns to `fix 0170/D`: the board: the web UI under `web/` and the board server's own behaviour (src/board/, src/commands/board.ts), not its git and t3 calls (0097). One PR into the braid branch.

Expected size: from `triage.md`'s estimate for this strand (about a day at most).

## Start here

- `braids/0170-…/A-…/triage.md`: the rows with verdict `fix 0170/D`, the list for this strand.
- `braid inbox show <id>` for each: the full text, source and links. The entries are taken into 0170, so use `braid inbox --all` to find them.

## Change

- The files each leftover names. One commit per leftover or per group of related ones, its message naming the leftover ids.

## Already decided

- See the parent brief. Small visual fixes keep the current look; a noticeable UI change is a stop for the coordinator (mockups first).
- A listed leftover that turns out bigger than about an hour, or already fixed: don't fix it; say so in the report with why (re-route to an owner braid, `propose`, or closed with evidence).

## Out of scope

- Leftovers not assigned to this strand. Skills, AGENTS.md, CLAUDE.md, BRAID.md.

## Completion

- [x] Each leftover assigned to 0170/D is fixed, or the report says why not and where it goes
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

1. Check each of the 7 rows on the branch; fix the small ones (lce1, 9vdb, k4ho) with tests; report cruc if already fixed.
2. Mockups on demo data for a6up, cimn and x4vc (real components, throwaway patch), then stop for the PM's verdict.
3. After the verdict: build the three with tests, update docs, run the gate, open the PR into the braid branch.

