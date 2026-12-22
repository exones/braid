---
id: '0170/C'
title: "CLI and records leftovers"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: ['0170/A']
order: 30
---

## Goal

Fix the leftovers that 0170/A's `triage.md` assigns to `fix 0170/C`: the CLI and the records: requests, waits, holds, answers, `braid log`, `launch`, `facts`, `pr wait`, `accept`, error messages and help text, and `scripts/Install-Skills.ps1`. One PR into the braid branch.

Expected size: from `triage.md`'s estimate for this strand (about a day at most).

## Start here

- `braids/0170-…/A-…/triage.md`: the rows with verdict `fix 0170/C`, the list for this strand.
- `braid inbox show <id>` for each: the full text, source and links. The entries are taken into 0170, so use `braid inbox --all` to find them.

## Change

- The files each leftover names. One commit per leftover or per group of related ones, its message naming the leftover ids.

## Already decided

- See the parent brief. No change to a record format on braid-requests or braid-inbox, or to `.braid/` state files: a leftover that needs one is re-routed as `propose`.
- A listed leftover that turns out bigger than about an hour, or already fixed: don't fix it; say so in the report with why (re-route to an owner braid, `propose`, or closed with evidence).

## Out of scope

- Leftovers not assigned to this strand. Skills, AGENTS.md, CLAUDE.md, BRAID.md.

## Completion

- [x] Each leftover assigned to 0170/C is fixed, or the report says why not and where it goes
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

The 16 rows of `triage.md`: 14vt, k3fv, qt6g, hqaw, hb6t, iyeu, w3no, 10mr, 3go3, c7vj, gc4m, i5xx, 270u, 4jje, lb9o, vf91. Check each on this branch, fix what still holds in one commit per leftover or group, each behaviour fix with a test seen red on the old code, then docs, gate, report and PR.
