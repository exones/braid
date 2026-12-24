---
id: '0101/B'
title: "braid update brings the CLI, the skills and the board to one version"
status: Planned
labels: ["kind:story", "tier:L", "ask:architecture", "ask:security"]
dependencies: []
order: 20
---

## Goal

`braid update` brings this machine's braid to the newest release: the CLI, the skills of every agent and the running board. Whatever goes wrong, a working braid is left behind.

Expected size: about 550 lines in 8 files, half of them tests.

## Start here

- `scripts/Install-Skills.ps1`: what an install has to deal with today (the board stopped and started, processes of the installed package, the retries, Volta's launcher).
- Inbox 2026-12-23-oh1a and 2026-12-07-m9rb: two installs that left the machine without a braid.
- `src/commands/skills.ts` (0100): the skills install to call. `src/commands/service.ts`: `stop`, `start`, `status` with the running version.
- `.github/workflows/first-run.yml` (0100): a packed braid installed on three systems.

## Change

- `braid update [--check] [--to <version>] [--package <file.tgz>]` (new command). `--check` changes nothing and prints the versions: installed CLI, each skills folder, the running board, the newest release.
- Steps, each named as it runs: find the version; download and unpack it beside the old one and run it once (`--version`, and its Node check); stop the board task; swap; install the skills with the new braid; start the board; read all versions again and print them. Exit 0 only when they match.
- **The swap survives running braid commands.** Windows won't delete a native module that is loaded, but lets it be moved: move the old package aside, put the new one in place, delete the old one now or at the next update.
- **Any failure puts the old one back**, starts the board again and says what happened and whether braid works.
- A board started by hand is not stopped: it is named, with how to start it again on the new version (leftover 2026-12-23-icb2).
- It never installs something older by itself: when npm's newest is older than the installed one, it says so and changes nothing.
- `braid skills update` is not a second path: `braid update` does it, and `braid skills install` stays for the skills alone.

## Already decided

- Start with a short trial, logged before the rest is built: on CI's Windows, with a process that has the keyring module loaded, today's `npm install -g` fails, and the chosen swap works. If npm's own global install can't be made safe that way, unpack the package and switch, but keep the `braid` launcher where npm or Volta put it.
- It uses the npm that installed braid (npm's global folder or Volta's), and adds no dependency.
- npm holds only 0.1.0 until 0102 publishes, so `--package` is how CI and the PM test this.
- `braid update` runs only when a person or an agent types it.
- The board's task is Windows-only today; elsewhere the board steps are skipped and said so.

## Out of scope

- A Git ref and the install script (0101/C); telling anyone that a new version exists (0101/D); updating Node, T3 or `gh`; publishing.

## Failure modes

- No network, npm answers slowly or not at all, a broken download, a full disk: nothing was stopped or replaced yet.
- The new version needs a newer Node: refused before the board is stopped.
- The global folder needs root (Linux with the system's Node): refused with what to do, before anything changes; it never calls sudo.
- The updater is itself the package being replaced: it must not load a file from the old folder after the swap.
- Killed between the swap and the end: the next `braid` command or `braid update` can finish or go back; the board's task isn't left disabled in silence.
- Two updates at once: the second one waits or refuses.
- The skills fail for one agent after the CLI was swapped: say which; running again repairs it.

## Completion

- [ ] From an installed older package, `braid update` ends with the CLI, the skills and the board on the new version, and prints them
  Proof: a CI job on Windows, Ubuntu and macOS installs one packed braid and updates to a second one with a higher version; on Windows with a stand-in for `schtasks`.
- [ ] It works while another braid command runs with the keyring module loaded
  Proof: the same job on Windows holds such a process; `npm install -g` alone fails there, shown in the log.
- [ ] A failure at any step leaves the old braid and the board working
  Proof: a test forces a failure at each step and a kill after the swap; `braid --version` and the board's state are checked after each.
- [ ] `--check` changes nothing, and an older release on npm is never installed by itself
  Proof: tests with a stand-in registry; no file, task or process changed.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
