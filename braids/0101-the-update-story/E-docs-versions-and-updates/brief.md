---
id: '0101/E'
title: "Docs: Versions and updates"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0101/A', '0101/B', '0101/C', '0101/D']
order: 90
---

## Goal

A user knows what a version number promises and how to update; an agent changing braid knows what counts as breaking and what it owes to older data.

Expected size: about 200 lines in 9 files.

## Start here

- Everything the braid changed, from 0101/A on; the reports of its strands; the user's answers in the braid's log.
- The files under `docs` in `BRAID.md`; `AGENTS.md`, "Impact areas".

## Change

- `docs/versions.md` (new): the version rule, what counts as breaking and what doesn't, when the format number is raised, how to update, what a machine that is behind sees, what is asked of npm and how to turn it off.
- `CHANGELOG.md` (new): its form, and an "Unreleased" part. 0102 fills in the first release.
- `AGENTS.md`, "Impact areas", the `upgrade` line only (the user merges it with the final PR). New text: "upgrade: data braid already wrote (briefs, `.braid/` state, the record branches), from before 0101 too, still loads, here and in other projects. A change an older braid can't handle raises the format number (docs/versions.md); older code is owed nothing else."
- `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/development.md`, `docs/npm-distribution.md`, `docs/roadmap.md`: `braid update` instead of the script where a user updates.
- `docs/decisions.md`: the user's choices and why.
- `.agents/skills/braid/references/setup.md`: the line on updating names `braid update`; no other skill text, and the skill gets no longer.

## Already decided

- The AGENTS.md line and the skill line are part of the plan the user approves.

## Out of scope

- The outsiders' README, the release workflow and the first changelog entry (0102).

## Completion

- [ ] The version rule and the list of breaking changes are in one place, and every other text links to it
  Proof: a search for "breaking" and "semver" in the docs, listed in report.md.
- [ ] No doc tells a user to update with the script or from a checkout
  Proof: a search for `Install-Skills` in the docs and skills, each hit explained in report.md.
- [ ] Every doc in BRAID.md `docs` is true as a whole after this braid
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
