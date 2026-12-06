---
id: '0124/C'
title: "Docs: Changes know their impact"
status: To Do
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0124/A', '0124/B']
order: 30
---

## Goal

The braid's docs strand: the project's docs say, as a whole, what braid 0124 changed (impact per strand, the plan's Impact estimate, impact boxes, the reviewer's total, the `braid check` rule). And a new page, `docs/agents-md.md`, gives the checklist of what a project's `AGENTS.md` should contain for braid to work well, including its `## Impact areas`, which a user can hold their own file against; braid's own `AGENTS.md` follows it as the first example.

Expected size: about 150 to 250 lines in 6 to 10 files.

## Start here

- Everything the braid changed, from its first strand: `git diff main...braid/0124-changes-know-their-impact`, the reports of 0124/A and 0124/B, and the braid's log (impact boxes it added after each merge).
- `docs/getting-started.md` (its BRAID.md section and the line that says 0124 "will later add a fuller checklist of what a project's AGENTS.md should hold"), `AGENTS.md`, `BRAID.md` (`docs` lists).
- The skills as 0124/B left them: where they read `## Impact areas` and the default list.

## Change

- `docs/agents-md.md` (new): a checklist of what a project's `AGENTS.md` should hold for braid, one line each with why braid needs it and a short example: names and what to leave alone, the toolchain and how to build and test, commit and merge rules, hard limits (what needs the user), path stops, where to look, the reread-after-compaction line, and `## Impact areas` (each area and what it means in that project: where the docs and any external wiki live, what install and upgrade cover, who owns client communication, which data other components read). Only items braid's skills or CLI actually rely on: each line cites the skill or doc that reads it.
- `AGENTS.md`: held against the checklist; add what is missing, at least `## Impact areas` for braid (components such as the CLI, board, skills and record branches; data such as `braids/` briefs, `.braid/` state and the record branches; install through npm and `scripts/Install-Skills.ps1`; upgrade: older briefs, state and installed skills in other projects; docs: `BRAID.md` `docs`; client communication: the skill news to running coordinators and PMs, and the README for users). Keep it short; the hard limits stay as they are.
- `docs/getting-started.md`: point at the new page instead of the "will later add" line, and say in its `evidence-from` bullet that a later `evidence-from` also raises the cutoff of `braid check`'s `## Impact` check (from 0124/A; an earlier one does not lower it below 0124); `README.md`, `docs/braids-format.md` (report `## Impact`), `docs/autonomy.md` (impact boxes are not scope: the `careful` and `steady` descriptions that send "a change to the goal or a Completion box" to the user get the impact-box exception, from 0124/B), `docs/cli.md`, `docs/roadmap.md` status, `docs/decisions.md` (the user's rules of 2026-12-04 and the planning decisions in the braid's "Already decided", as D0124 lines) as the change needs.
- Shared: `AGENTS.md`, which every agent working here reads; the user merges it.

## Already decided

- The page is its own (`docs/agents-md.md`), linked from the getting-started guide and the README's docs list.
- The braid's "Already decided" holds.

## Out of scope

- Skills and code (0124/A, 0124/B): a docs finding that needs one goes back to the coordinator.
- Other projects' `AGENTS.md` files.

## Completion

- [ ] `docs/agents-md.md` holds the checklist, each line with why braid needs it and the skill or doc that relies on it, including `## Impact areas`
  Proof: the page in the PR; report.md lists each checklist line with the file and section that reads it.
- [ ] braid's own `AGENTS.md` follows the checklist, with an `## Impact areas` section
  Proof: report.md holds the checklist against `AGENTS.md`, line by line: present before, added, or not applicable and why.
- [ ] Docs from BRAID.md `docs` brought up to date as a whole for everything the braid changed, from its first strand: overview and README, getting started, roadmap status, the decisions record, help text
  Proof: report.md lists each doc in `docs.public` and `docs.internal` as updated or unchanged, with why.
- [ ] The impact boxes the braid added after its strands merged are covered, each named in report.md with where it is handled
  Proof: report.md maps each box from the braid's log to its change, or says there are none.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
