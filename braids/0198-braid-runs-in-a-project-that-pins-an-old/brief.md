---
id: '0198'
title: "braid runs in a project that pins an older Node"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

`braid` works in every project on a computer, whatever Node.js version that project pins for itself.

## Start here

- `scripts/Install-Skills.ps1`: the block that replaces a Volta launcher (search for `volta run`). It writes `braid` and `braid.cmd` that call plain `node`.
- `src/node-check.ts` (0100/C): the check that refuses an unsupported Node.js, and its message.
- `test/pester/Install-Skills.Tests.ps1`: "replaces a Volta launcher that hides exit codes with one that runs node directly".
- `docs/getting-started.md`, "Node.js versions switched per project".

The cause: under Volta, plain `node` is the version the current project pins. In a project that pins 22, every braid command now ends with "braid needs Node.js 24 ...; this is v22.19.0". Before 0100/C braid ran there on 22 unnoticed. Seen at the first install of PR #802 (2026-12-24, leftover 69tj).

## Change

1. The launcher the installer writes calls the Node.js that braid was installed with, by its full path (`process.execPath` of the Node.js the script selected), in both files, `braid` and `braid.cmd`. Paths with spaces work.
2. The installer replaces the launcher under Volta always, not only when an exit code is lost, and then proves it: with an unsupported `node` first on PATH, `braid --version` still answers.
3. The message of `src/node-check.ts` adds one sentence for whoever installed braid another way (`npm install -g` under Volta, nvm or fnm): a version manager may have picked the version this project pins. No other change to the check.
4. `docs/getting-started.md` says what now holds, for the installer script and for `npm install -g`.

If the Node.js in the launcher is removed later, `braid` stops with the shell's "not found"; the docs say that installing braid again repairs it.

Expected size: about 30 lines of script and code and 60 of tests.

## Already decided

- The user, 2026-12-24: "queue the fix at the top slot".
- The PM, 2026-12-24: the full path, because it was tried by hand on the computer where the fault showed, and works there in three projects, in PowerShell and Git Bash. No wider support for old Node.js versions.
- The PM installs braid nowhere until this is in `main`: an install overwrites the fix made by hand.

## Completion

- [x] In a folder where plain `node` is an unsupported version, both launchers the installer writes run braid and keep its exit codes
  Proof: Pester tests with a stand-in `node` of an old version first on PATH, red without the change, on Windows and, for the shell launcher, on Ubuntu.
- [x] The message for an unsupported Node.js names a version manager's pin as a possible reason
  Proof: a test in `test/node-check.test.ts`.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [x] CI's full suite is green on Windows and Ubuntu at the final head; it stands in for the local gate
  Proof: the run's link.
- [x] report.md written, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Tests first (Pester for the launchers, `test/node-check.test.ts` for the message), pushed alone to a draft PR so CI shows them red.
2. `scripts/Install-Skills.ps1`: a Volta launcher is replaced before the version check, always, with the full paths of Node.js and `cli.js`, then proved with a stand-in `node`. Off Windows Volta's link is removed, not written through.
3. The message sentence, `docs/cli.md` and `docs/getting-started.md`.

## Autonomy

The project default. No local tests, builds or gates: CI stands in (the user, 2026-12-23: "Ci rule yes"). Don't install braid on this computer, and don't touch its launcher. Temporary rules for this computer: stop no process, no scripts that list or watch all processes, no bursts of commands.