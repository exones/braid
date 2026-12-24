---
id: '0100/C'
title: "The CLI says at start which Node it needs"
status: Planned
labels: ["kind:story", "tier:S"]
dependencies: ['0100/A']
order: 30
---

## Goal

On a Node version braid doesn't support, every braid command stops at once with one line: which Node it needs, which one is running, where to get it. Today npm only warns at the install and a command fails later with some other error. Plan row P91.

Expected size: about 80 lines in 5 files.

## Start here

- `src/cli.ts`, the first lines: static imports load before any code runs, so the check has to come first and use only old syntax.
- `package.json` `engines`: the one place that names the range. `docs/npm-distribution.md`.

## Change

- A small module that loads before everything else and compares `process.version` with `engines` from package.json: outside it, one line on stderr and exit 1. `dist/cli.js` stays the entry: the installer, the board service and the Volta launcher run it by path.
- The first run workflow: one extra job on Linux that installs the package on Node 18, 22 and 24 and expects that line.
- The report says what the full suite does on Node 24, from one CI run on a throwaway branch, not merged.

## Already decided

- The range stays what it is, 26.13 or newer within 26. Node 26 is the current LTS and the default download. A wider range is a decision for the PM with the Node 24 result in hand, not made here.

## Out of scope

- Changing `engines`, supporting Node 24 or 27, checking T3's version (0100/D).

## Plan

- `src/node-check.ts`: compares `process.version` with `engines.node`, writes the line, exits 1; `src/cli.ts` imports it first. A module of its own raises the startup-module ceiling by one.
- `first-run.yml`: job `node floor` (matrix 18, 22, 24). One throwaway branch from the base: the full suite on Node 24, and the same job without the check.
- Unit test of the range reader; docs: cli.md (exit codes), development.md.

## Completion

- [x] On Node 18, 22 and 24 `braid --version`, `braid list` and `braid board` print the one line and exit 1; on Node 26 nothing changes
  Proof: the CI job on the PR's head; the same job on the code before the change shows `braid list` running on Node 22 (0188/A measured it).
- [x] The Node 24 result is in the report
  Proof: the linked CI run with its pass and fail counts.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
