---
id: '0170/F'
title: "Docs: Inbox sweep: close, route and fix the open leftovers"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0170/A', '0170/B', '0170/C', '0170/D', '0170/E']
order: 60
---

## Goal

Bring the docs up to date with everything 0170 changed, and fix the docs and stale-comment leftovers 0170/A's `triage.md` assigns to `fix 0170/F`.

Expected size: from `triage.md`'s estimate, plus the docs pass.

## Start here

- `git diff origin/main...` on the braid branch: everything the braid changed, from 0170/A.
- `braids/0170-…/A-…/triage.md`: rows with verdict `fix 0170/F`; `braid inbox show <id>` for each.
- `docs` in BRAID.md: the public and internal docs.

## Change

- The docs from `docs` that the braid made untrue (README, getting started, cli.md, board.md, roadmap status, decisions record, help text), as a whole.
- The stale docs and comments assigned to `fix 0170/F`.

## Already decided

- See the parent brief. No skill, AGENTS.md, CLAUDE.md or BRAID.md text: those leftovers were routed to 0092 or 0036.

## Out of scope

- Behaviour changes.

## Completion

- [ ] Each leftover assigned to 0170/F is fixed, or the report says why not and where it goes
  Proof: report.md maps every assigned id to its commit, or to its reason.
- [ ] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
