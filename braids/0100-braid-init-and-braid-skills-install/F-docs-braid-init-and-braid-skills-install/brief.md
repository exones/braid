---
id: '0100/F'
title: "Docs: braid init and braid skills install"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0100/A', '0100/B', '0100/C', '0100/D', '0100/E', '0100/G', '0100/H']
order: 60
---

## Goal

The docs from BRAID.md `docs` tell the new way as a whole: install, `braid skills install`, `braid init`, `braid doctor`, a first braid.

Expected size: about 200 lines in 7 files, more removed than added.

## Start here

- Everything this braid changed, from 0100/A on; `README.md` "Quick start"; `docs/getting-started.md` "The skills", "Install the skills" and "BRAID.md".

## Change

- README and getting-started: the short path first, by command; copying the template by hand goes. PowerShell is named only for working on braid itself.
- The Node.js versions stay as 0100/H wrote them: use a current 24 or 26; 24.22.0 is named only as the lowest 24 that works.
- getting-started, short: with a Node.js version switched per project, a global braid belongs to one version; what to do when `braid` is missing under the project's version. Here and not in `braid doctor` (0100/D), which can't run when braid is missing.
- `docs/cli.md`, `docs/braids-format.md`, `docs/npm-distribution.md`, `docs/roadmap.md` and the help text agree; `docs/decisions.md` has the decisions with their reasons.
- getting-started says what an existing project does when `braid check` now refuses its BRAID.md (a missing file or required key, a `<…>` left in it): the impact of 0100/B on projects set up before.

## Already decided

- The requirements table, known limits and the README for outsiders are 0102's; npm isn't named as a source before the user has published.

## Plan

- README Quick start and getting-started: the path by command (pack from a checkout, `npm install -g`, `braid skills install`, `braid init`, `braid doctor`, a first braid), without PowerShell; updating, and Node.js versions switched per project; `Install-Skills.ps1` under working on braid.
- getting-started: what an existing project does when `braid check` refuses its `BRAID.md`, with the messages from `src/braids/braid-md.ts`.
- `board.md`, `cli.md`, `roadmap.md`: only what that path makes untrue or leaves out. `decisions.md`: rows for the 0100 decisions that have none. Check the help text against the code.

## Completion

- [x] Each doc in BRAID.md `docs` is true after this braid, and the Quick start's commands are the ones CI walks
  Proof: report.md lists each doc as updated or unchanged; the Quick start's commands compared line by line with `first-run.yml`.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
