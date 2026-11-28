---
id: '0078/R'
title: "Updating braid restarts the board safely"
status: To Do
labels: ["kind:task", "tier:M"]
dependencies: ['0078/Q']
order: 87
---

## Goal

Updating braid from a checkout never fails because the running board holds files, and never leaves the board running on a half-built install. Idea 2026-11-28-9dir, added to 0078 by the PM (2026-11-28). `npm install -g .` from a checkout makes the global braid a link to it, so the running board service holds `node_modules\@napi-rs\keyring-win32-x64-msvc\*.node`, and `npm ci` then fails with EPERM. It hit three installs on 2026-11-28. `braid board service` has no stop or start.

Expected size: about 100 to 200 lines in 4 to 6 files.

## Start here

- `src/commands/service.ts`: `braid board service install|remove|restart|status` (Windows Task Scheduler; the systemd recipe elsewhere).
- `scripts/Install-Skills.ps1`: lines ~17 and ~205: it installs the CLI and the skills and ends with `braid board service restart --if-installed`.
- `docs/board.md`, "Updating" (around line 509), and `docs/getting-started.md` for the install steps.
- `test/pester/Install-Skills.Tests.ps1` and the service tests in `test/`.

## Change

- `braid board service stop` and `braid board service start` (with `--if-installed`, as `restart` has), on Windows; elsewhere they point to the systemd recipe as the other subcommands do.
- One update sequence, in `scripts/Install-Skills.ps1` or as `braid board service update`: stop the board task if installed, `npm ci` (stop on failure), build, install, then start it again; print the board address on success, or the failing step and its output. If any step fails, the board is not started on the half-built install: say so and how to recover (rerun, or start the old one if it is intact).
- Tests where feasible (the order of steps and the stop-on-failure, with fake commands), and the docs line in docs/board.md "Updating" and docs/getting-started.md.

## Already decided

- Tier M, after 0078/Q and before the docs strand 0078/I (the PM, 2026-11-28).
- Never stop, kill or restart a board or process the update did not start or does not own (the task's own board only); the user's other boards and agents keep running.
- Tests use temporary destinations and never the real installation or task (BRAID.md).

## Out of scope

- The board's own code; other platforms' service managers beyond pointing to the recipe.

## Completion

- [x] `braid board service stop` and `start` exist, tested
- [x] The update sequence stops the task, runs npm ci (stopping on failure), build and install, then starts it, and never starts it on a failed install; tested with fake steps
- [x] docs/board.md "Updating" and docs/getting-started.md describe the sequence
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open

## Plan

- `braid board service stop|start [--if-installed]` (src/commands/service.ts). `/end` alone isn't enough: the task's 5-minute repetition would start the board again in the middle of an install, so `stop` disables the task (`/change /disable`), ends its run and waits for the port; `start` enables it and runs it. `restart` also enables it first, so it recovers a stopped one.
- Update sequence in scripts/Install-Skills.ps1 (it already does ci, build, pack, install): stop, ci, build, pack, install, checks, skills, start. An installed `braid` that can't stop (missing, broken, or older than `stop`) is retried with the freshly built `dist/cli.js` before the global install. A failure leaves the task disabled and prints how to recover.
- Success prints the board address without its token (install output lands in agent logs); `braid board --url` prints the tokened one.
- Tests: service tests with the fake schtasks; Pester with the stub npm and braid. One throwaway scheduled task with its own name checks that `/change /disable|enable` needs no password or administrator; never the `braid board` task.
- Docs: cli.md, the help line, board.md "Updating", getting-started.md, D95.
