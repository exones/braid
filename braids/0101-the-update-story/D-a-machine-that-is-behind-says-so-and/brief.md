---
id: '0101/D'
title: "A machine that is behind says so, and running agents hear of new skills"
status: Planned
labels: ["kind:story", "tier:M", "ask:outward"]
dependencies: ['0101/A', '0101/B']
order: 40
---

## Goal

Nobody has to remember which machine still runs an old braid: the machine says so itself, and after an update the agents that are working hear that their skills changed.

Expected size: about 350 lines in 9 files, half of them tests.

## Start here

- 0101/A's `newest` in the record's `braid.json`; 0101/B's `braid update --check`.
- `src/commands/doctor.ts` and the setup checks of 0100/D; `src/commands/service.ts` `status`.
- The board's notes (`docs/board.md`) and its sends to threads (`src/board/notices.ts`, `src/board/worklist.ts`, 0196).
- The skills' stamp, `.braid-install.json`.

## Change

- **Behind** means: another machine wrote this project with a newer braid (`newest`), npm has a newer release, the running board is older than the installed braid, or an agent's skills are from another version than the CLI. One function says which; the board, `braid doctor` and `braid update --check` all use it.
- The board shows one line, "This machine runs braid X; Y is out. Run braid update", and `braid doctor` the same as advice.
- **npm is asked once a day at most**, by the board only, in the background, with a time limit: the package's newest version and nothing else. It sends nothing about the user or the project. `~/.braid/` has a switch that turns it off, named in the docs next to what is sent.
- **After an update that changed skill files**, the board tells each running coordinator, PM and worker thread once: reread the skill you work under, then go on. Held and idle threads aren't woken; they reread at their Go. Which skills changed comes from comparing the files, not the versions.
- Shared: the board's notes and its message gate.

## Already decided

- A machine that is only behind may do everything; it just says so. Only newer data stops its writes (0101/A).
- Nothing is installed by the board.
- The message goes through the board's existing gate and the worklist of 0196, so a busy thread gets one message, not several.
- Moved here from 0094 (Repeated agent steps done by code), item 3.

## Out of scope

- Updating by itself; T3's or Node's version (0100/D); a list of all machines.

## Failure modes

- No network, or npm refuses: no line and no error on the board; `--check` says it couldn't ask.
- `newest` is a development build of another machine: it is named, and `braid update` says it isn't on npm.
- The board restarts in the middle of telling the threads: none is told twice, none is left out.
- Two boards on one machine, or two machines: only the acting board tells.

## Completion

- [ ] Each of the four ways to be behind shows on the board, in `braid doctor` and in `--check`, with the same words, and none shows when all is up to date
  Proof: a test per way on a scratch home, and one with everything equal.
- [ ] The npm question is asked at most once a day, never with the switch off, and never holds up the board
  Proof: tests with a clock and a registry that never answers; the test records the request and shows it holds only the package's name.
- [ ] Each running thread gets one message after skill files changed, and none when only the CLI did
  Proof: tests with running, held and idle threads, and with a board restart half way.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
