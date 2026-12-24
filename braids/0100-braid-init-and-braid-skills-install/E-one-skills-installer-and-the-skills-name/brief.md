---
id: '0100/E'
title: "One skills installer, and the skills name the new commands"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0100/B']
order: 35
---

## Goal

There is one implementation that installs the skills, `braid skills install`; this repository's own script uses it. The braid skill's setup text says "run `braid init`" instead of explaining how to do it by hand, and is shorter for it.

Expected size: about 150 changed lines in 5 files, more removed than added.

## Start here

- `scripts/Install-Skills.ps1` and `test/pester/Install-Skills.Tests.ps1`.
- `.agents/skills/braid/references/setup.md` and `assets/braid-md.md`; every other place the skills name the script or a hand-made BRAID.md (search).

## Change

- `scripts/Install-Skills.ps1`: after it has built and installed the CLI, the skills come from that braid's `braid skills install`; its own copying goes. Its switches keep their meaning; `-SkipCli` still installs the ref's skills. It keeps installing into every folder it does today on a machine where those agents exist. At its start it checks node (the version), npm and git, each with one line on what to install, and says nothing about a board task when there is none (0188/A, row 6).
- `references/setup.md`: missing BRAID.md, missing CLI and missing skills become the commands. `assets/braid-md.md`: comments that explain what init now fills go; it names `clean-sweep` (leftover 2026-12-23-tmdm) and the nested `steering` form.
- Shared: the skills every running coordinator and PM reads; the script the PM installs with.

## Already decided

- The user's approval of the plan is their request for these skill edits; the user merges them.
- "don't overblow skills" (the user): the braid skill's total word count goes down.
- Starts after 0093 (Nothing personal in what agents publish) is in `main`: it edits the same skills.
- Not here: starting a hand-started board again (2026-12-23-icb2) and an install that survives running commands (2026-12-23-oh1a): 0101 replaces that part of the script.

## Failure modes

- The script installs the old version's skills because it runs the braid it is replacing: a test installs a ref whose skills differ and compares the files.
- A failed skills step leaves the board stopped with no word: the script's recovery lines still say so.
- The stamp loses the commit the PM checks after an install: the script passes it on.
- Tests write into the real home: they use a scratch home only (it happened on 2026-12-07).

## Plan

1. `braid skills install --from <folder>`: installs the braid skills of that folder instead of the package's own, and keeps a `.braid-install.json` a skill there already has. Tests in `test/init-skills.test.ts`.
2. `scripts/Install-Skills.ps1`: exports the ref's skills and writes their stamps as today, then calls `braid skills install --from <export> --target <each folder>` with the braid it just installed (with `-SkipCli`: the installed one); its copying, swapping and removing go. The files come from the ref, so no braid's own skills can be installed by mistake. The check for foreign folders before the board is stopped stays. At the start: node (the version), npm, git. Board lines only when the task exists.
3. Pester: the running braid is the built CLI, so `verify:full` builds before the Pester suites. New tests: a second ref installed with the CLI step, a failing skills step, each missing tool, no board task, and the comparison with the old script (taken from the commit before this change) on two scratch homes.
4. Skills: `references/setup.md`, `assets/braid-md.md`, one line in `SKILL.md`. Docs: cli.md, getting-started.md, board.md, development.md, decisions.md, the help text.

## Completion

- [ ] The script installs exactly the files, stamps and folders it did, through `braid skills install`
  Proof: the Pester suite in CI; a comparison of both scripts' results on a scratch home for the same ref, equal except the time in the stamp.
- [ ] Without node, npm or git it stops at once with one line naming what to install
  Proof: a Pester test each; today it takes 68 s and talks about a board task (0188/A).
- [ ] The setup text and the template hold nothing that init does by code, and the braid skill has fewer words
  Proof: word counts before and after in report.md; the docs gate passes; the template still produces a BRAID.md that `braid check` accepts once filled (0100/A's job).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
