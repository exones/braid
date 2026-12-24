---
id: '0187/J'
title: "Drop names what still runs, and board service refuses unknown arguments"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 90
---

## Goal

Two small, dangerous gaps are closed before the final PR (#678) goes into `main`:

1. `braid drop` names a running agent or an open PR it knows of, also when GitHub or T3 can't be read. Found by the PM's live check on 2026-12-23, a regression of 0187/B: with a worker running on 0031, T3 readable and `gh` failing, `braid drop 0031` says only that GitHub could not be read, and the board offers Drop anyway with the same text. `main` says "0031 has work under way: a worker of 0031 is running. Stop it first, …".
2. Every `braid board service` subcommand refuses unknown arguments and changes nothing, and `-h` and `--help` print the help. Today `braid board service remove -h` really removes the board's Windows task. It is already so in `main`; the PM asked to fix it here.

One PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`, aimed at under an hour: #678 waits for it.

## Start here

- `src/commands/moves.ts`: `underWay` throws on the first unreadable source before it lists what it knows; `dropCommand` words the refusal.
- `web/src/dropForce.ts` and its test in `test/stored-statuses.test.ts`: the board offers Drop anyway for refusals that say `drop it anyway with --force`, and shows the message as it is.
- `src/commands/service.ts`, `serviceCommand`: only `install` checks its arguments. `src/cli.ts`: `helpFor` and `boardHelp`.
- `test/board-service.test.ts`: the fake `schtasks` (`deps.schtasks`).

## Change

- The drop refusal first names everything known to be under way, then each source that couldn't be read, with its reason, both sources when both fail. It keeps the words `drop it anyway with --force`.
- `remove`, `stop`, `start`, `restart` and `status` refuse any argument they don't take, before any `schtasks` call, on every platform. `stop`, `start` and `restart` keep `--if-installed`, which `scripts/Install-Skills.ps1` uses.
- `-h` and `--help` after `braid board service` or any of its subcommands, `install` included, print the help, exit 0 and call nothing.
- The docs that describe either: `docs/cli.md`, `docs/braids-format.md`, `docs/board.md`, where the change makes them untrue.

## Already decided

- `braid drop` still refuses without `--force` when a source can't be read, also when nothing is known to run (0187/B).
- See the parent brief (0187). Skills, AGENTS.md, CLAUDE.md and BRAID.md are not changed.

## Out of scope

- `-h` or unknown arguments of other commands: name any you see under "For later items", don't fix them.

## Completion

- [x] With one source unreadable, the refusal names what the other shows to be under way, then the unreadable source; the board offers Drop anyway with that text
  Proof: tests in both directions (GitHub unreadable with a running worker; T3 unreadable with an open PR) and with both unreadable, each also through `canForceDrop`; the first two fail on today's code.
- [x] Each `board service` subcommand refuses an unknown argument, and `-h` and `--help` print the help, with no `schtasks` call
  Proof: a test over all subcommands with the fake `schtasks` that counts its calls (none); it fails on today's code for `remove -h`. `--if-installed` still works.
- [x] The docs from BRAID.md `docs` that this makes untrue are updated
  Proof: the diff.
- [x] The worker gate from BRAID.md passes
  Proof: `braid gate -- npm run verify -- -Tests <files>` on the few tests the change reaches; CI runs the full suite.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

`underWay` returns what is known and what is unread; `dropCommand` words both. `serviceCommand` handles `-h`/`--help` and unknown arguments before any platform check or `schtasks` call.
