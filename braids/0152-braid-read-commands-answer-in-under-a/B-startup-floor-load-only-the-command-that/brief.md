---
id: '0152/B'
title: "Startup floor: load only the command that runs"
status: To Do
labels: ["kind:task", "tier:M", "experiment"]
dependencies: ['0152/A']
order: 20
---

## Goal

Lower the floor every command pays before it does anything: braid's `--version` takes 0.5 s while node itself starts in 0.2 s. The 0.3 s median of 0152 can't be met above that floor.

Expected size: about 250 lines in 5 files.

## Start here

- `src/cli.ts`: 47 static imports at the top, so every command loads every module (board, T3, trace, usage) before it runs.
- `package.json` `bin` and the built `dist/cli.js`: what node loads first.
- Node's `module.enableCompileCache()` (Node 22.1+; the project needs Node 26): caches compiled code between runs.
- 0152/A's benchmark (`docs/development.md`) for the before and after numbers.

## Change

- `src/cli.ts`: the dispatcher imports only what parsing needs; each command's module is loaded with a dynamic `import()` when that command runs.
- Turn on Node's compile cache at the start of the CLI (in the cache folder Node chooses, or one under the user's cache directory; never inside the repository), if it measurably helps; otherwise leave it out and say so.
- Anything else the startup profile shows (`node --cpu-prof` on `--version` and `view`): a module that does work at import time, a large JSON read at load.
- Shared: `src/cli.ts`, the entry of every command; the board service starts through it too.

## Already decided

- Output and exit codes of every command stay the same, checked with 0152/A's output check.
- No bundler or new dependency in this strand; if bundling would be the next big step, propose it under For later items with its measured gain.
- Can run before or after 0151 merges: it doesn't touch the strand-letter code. If 0151 has merged into `main` by then, merge `main` into the braid branch first anyway.

## Out of scope

- git and gh calls (0152/C, D, E).

## Completion

- [ ] `braid --version`, `limits` and `decisions` are measurably faster, within about 0.1 s of a bare `node -e ""`
  Proof: 0152/A's benchmark, before and after, on this repository, 10 runs each after an A/A run; the table next to `node -e ""` measured in the same session. Failing: a gain inside the A/A spread.
- [ ] Every command's output unchanged
  Proof: 0152/A's output check of the base build against this strand's build, on this repository and the fixture, no differences.
- [ ] Unknown commands, `--help` and a command's failure still print what they printed and exit with the same code
  Proof: included in the output check's command list (`help`, an unknown command, `view` of a missing id).
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
