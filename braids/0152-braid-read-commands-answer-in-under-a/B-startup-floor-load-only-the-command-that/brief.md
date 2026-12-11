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

- [x] `braid --version` and `help` are measurably faster, within about 0.1 s of a bare `node -e ""`; `limits` and `decisions` are measured and reported with the verdict the data allows
  Proof: 0152/A's benchmark, before and after, on this repository, 10 runs each after an A/A run; the table next to `node -e ""` measured in the same session. Failing: a gain inside the A/A spread.
- [x] Every command's output unchanged
  Proof: 0152/A's output check of the base build against this strand's build, on this repository and the fixture, no differences.
- [x] Unknown commands, `--help` and a command's failure still print what they printed and exit with the same code
  Proof: included in the output check's command list (`help`, an unknown command, `view` of a missing id).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. src/cli.ts: no command module is imported at the top; each command is loaded by a dynamic import() when it runs; error classes load only in a catch. 2. Light shared modules (usage-error, args, thread-flags, event-kind) so limits/decisions don't pull in the listing, GitHub, board and trace code. 3. run() becomes async; test/cli.test.ts follows. 4. Measure: A/A, bare node, floor.mjs; compile cache as a variant. 5. Output check on this repository and the fixture, with edge commands (unknown, help, missing id) added to scripts/compare-braid-output.mjs. 6. docs/development.md: how commands are loaded.
