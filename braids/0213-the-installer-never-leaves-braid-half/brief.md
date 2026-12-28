---
id: '0213'
title: "The installer never leaves braid half removed"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Installing braid never breaks it for the agents that use it: when another braid command still runs after the wait, the installer stops before anything is removed, starts the board again and names the command to wait for. For everyone who updates braid while agents work.

Expected size: about 80 lines in 3 files (inferred, not counted).

## Plan

- At the wait's deadline: restart the task by the braid that stopped it unless its definition said disabled before the stop, then `Fail`, naming each command by its arguments. Stop of left board processes stays before the wait.
- Pester: change the three tests of "installing anyway", add tests for the board cases and for a command that ends in time.

## Start here

Line numbers are from `main` at ef578c0d8. Check them against today's `main` first.

- `scripts/Install-Skills.ps1:301-316`, `Wait-BraidCommand`: at the deadline it prints "installing anyway" and returns.
- `scripts/Install-Skills.ps1:424-442`: the wait, then `npm install -g`, tried three times.
- `scripts/Install-Skills.ps1:92` and `Fail`: what a failure says about the board at each stage.
- `scripts/Install-Skills.ps1:30-40`: the header comment that describes the wait.
- `test/pester/Install-Skills.Tests.ps1:437,853,875,985`: tests that expect "installing anyway" with `-WaitSeconds 0`.

## Change

- At the deadline, with a braid command still running: end with a failure before `npm install -g` starts, and start the board again if it was running before. The message names each command and its process, says that the old braid is unchanged, and says to run the installer again afterwards or with a longer `-WaitSeconds`.
- Change the tests that expect the old behaviour; delete none.
- Shared: the installer is what every project's machine runs.

## Already decided

- The user chose this fix on 2026-12-28 (bumpy-lemon-dc9f).
- Seen on 2026-12-27 (leftover 2026-12-27-imkg): after 120 s the installer went on, `npm install -g` failed three times and left the package folder without its package.json. braid was unusable for about two minutes, and the board was off.
- Stopping is chosen over installing beside the old version and switching over, because it is the smaller change.
- The installer still ends no process but the installed package's own board processes.

## Out of scope

- Installing side by side, versioned releases and updates: 0101 (The update story).
- What happens when `npm install -g` itself fails with no command running.

## Completion

- [x] With a braid command still running at the deadline, nothing of the installed braid is changed, `npm install -g` isn't started, and the exit code isn't 0.
  Proof: a Pester test that fails before the change.
- [x] The board that ran before runs again after that failure, and a disabled or absent board stays so.
  Proof: Pester tests with the script's own test doubles for the board service.
- [x] The message names the running command and what to do next.
  Proof: the test checks the text.
- [x] With no command running, or one that ends within the wait, the installer works as today.
  Proof: the present tests for it pass.
- [x] The header comment, and any doc that describes the wait, say the same as the code.
  Proof: the passages are named in the report.
