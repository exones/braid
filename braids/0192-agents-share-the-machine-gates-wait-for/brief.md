---
id: '0192'
title: "Agents share the machine: gates wait for a slot, no stray kills"
status: Planned
labels: ["kind:story", "tier:L", "ask:process"]
dependencies: []
related: ['0093', '0135', '0099']
delivery: epic
---

## Goal

Several agents work on one computer, in several projects. Twice an agent stopped processes that weren't its own (on 2026-11-25 about 70 of them, across projects), and gates started at the same time have held the CPU at 100% (last on 2026-12-22, when the board's page took 13 s). After this story, every worker's gate takes one of the machine's two gate slots or waits and says for whom, and the skills hold one rule: stop only a process you started, by its id.

Programme pm/autonomous-dev-machine, row P90. From the ideas 2026-11-25-ocb7 (with 2026-12-06-80g8) and 2026-11-25-e80b (with part 1 of 2026-12-22-h85f).

Expected size: about 60 lines of code in 2 files, 150 lines of tests, one or two changed lines in each of 5 skill files, 5 docs.

## Start here

- `src/commands/gate.ts`: the slots, the takeover, the wait, `terminate`.
- `test/gate.test.ts`: the fake gate and the temporary home every run uses.
- `.agents/skills/braid-worker/SKILL.md`, "Work": "Wait once for a long command" and the line that starts "Run focused tests while you work".
- The pointers to that section: `.agents/skills/braid/SKILL.md` ("Launch a subagent", step 4), `.agents/skills/braid-reviewer/SKILL.md` ("Command output, waiting and command sequences follow"), `.agents/skills/braid-researcher/SKILL.md` (item 11), `.agents/skills/braid-pm/SKILL.md` ("Wait").
- `docs/decisions.md`, D-gate-slots, and the `braid gate` row in `docs/cli.md`.

## Change

**Order (the PM's Go, 2026-12-23):** first the `braid gate` code, its tests and the docs that describe the code; open the PR with those and end the run. The skill files come last and only when the coordinator says so, after 0093/A is in `main` and `main` is merged in. If it isn't by the time the code is reviewed, the coordinator splits: this PR goes into `main` with the code alone, and the skill lines become a second, small PR. Until then, leave the skill files and their Completion boxes alone, and let no doc say the skills already call `braid gate`.

- `src/commands/gate.ts`:
  - **A slot is held until the gate's command has ended too.** The slot file also records the process id of the command `braid gate` started; a slot is taken over only when both are gone. Today a `braid gate` killed outright frees its slot while its tests run on, so three can run.
  - **`braid gate -- <command>`** runs that command under a slot instead of the one in `BRAID.md`. For a gate that needs its own arguments (this repository's `npm run verify -- -Tests <files>`), a path-scoped gate, or another full test suite or build.
  - **The wait ends.** After 10 minutes without a slot it exits 75, naming the holders again and saying to run it once more. `--no-wait` stays as it is.
- `src/cli.ts`: the help line.
- `.agents/skills/braid-worker/SKILL.md`: the worker runs the gate, and any other full test suite or build, through `braid gate`; exit 75 means no slot yet, not a hung gate: run it again. And the kill rule, in about these words: "Stop only a process you started, by its id, never by name, pattern or path."
- The four pointers above also name stopping processes, so coordinators, reviewers, researchers and the PM follow the same rule without a copy of it.
- Docs: `docs/cli.md` (the row, the examples, exit code 75), `docs/development.md` ("`braid gate` passes no arguments on"), `docs/getting-started.md` ("run by hand"), `docs/roadmap.md` ("Not built: the skills running the gate"), `docs/decisions.md` with its history (D0192.1 changes D-gate-slots), the README's line if it becomes untrue.
- Shared: the slot files `~/.braid/gate-1.lock` and `gate-2.lock`, read by every project's `braid gate` on the machine; `takeOverStale` in `src/braids/state.ts`, used by the state locks too (use it, don't change it).

## Already decided

- The user, on the ten proposed ideas (silly-river-5s8y): "Silver river A but don't take #7". These are numbers 5 and 8, so the "not yet" of 2026-11-25 on the skills calling `braid gate` is lifted, and these skill edits are asked for. For the whole programme: "don't overblow skills, try to see how to make easier".
- Checked at planning, on `fac07e8ce` (Windows):
  - Measured, with a scratch project and a temporary home: when Claude Code's shell tool stopped a running gate, `braid gate` and its command both ended. When only the `braid gate` process was killed, its command went on running. By the code, that slot then counts as free (`abandoned` looks only at `braid gate`'s own process).
  - Read in code: the wait has no end and `braid gate` takes no other arguments. A command in `BRAID.md` may be anything a shell runs, so a gate that isn't an npm script, or that scopes itself by path, already works; one that needs arguments per run doesn't.
  - Measured: Claude Code's shell tool, past its time limit, moved the command to the background instead of stopping it. The skill forbids background work, so the wait has to end well inside the 30-minute ceiling.
  - Read in code: an agent waiting inside a command is in a running turn, and the board calls an item stalled only when nobody works on it. So a waiting worker reads Working. After 60 minutes on one turn it is marked Long turn, as any long run is; `braid long` covers that already.
- **Two slots stay the default, with no setting.** On the 24-thread, 64 GB machine, two full gates held the CPU at 80% with braid's own suite capped at half the cores (0077/M), and on 2026-12-22 three suites plus a gate took it to 100% with 3.7 GB free. One slot would queue every worker behind a gate that takes 2 to 25 minutes. assumed: two also suit a smaller computer; none was measured.
- **Who gets the next free slot:** whichever waiting run asks first after it frees; each asks once a second. There is no line, so a worker that starts over after exit 75 loses no place: it has the same chance as the others, and misses only a slot that frees and is taken in the seconds between its two runs. Keeping places would need a file per waiter and their cleanup, more than a few lines, so it is left out (the PM's condition); report.md says so.
- The board shows no "waits for a gate slot" on the card: the reason in the command's output is enough (the PM, silly-panda-qgfa). A card line needs a mockup first and belongs with the machine's load on the board (part 2 of 2026-12-22-h85f).
- A project whose gate command takes a machine-wide lock of its own keeps working, but holds a gate slot while it waits for that lock. everix4 is one. Such a project can drop its lock from `BRAID.md`; that is its own change, which the PM passes on after the install, so report.md names it under `For later items:`.
- **Load (the PM, 2026-12-23: the PC has been at 97 to 100% CPU for an hour):** one test run at a time in this braid, about 15 test files at most; CI runs the rest.
- Words: a **gate slot** is this story's; 0135's are **agent slots** per provider. Never write a bare "slot" in a skill or a doc where both could be meant.
- Related to 0093 (Nothing personal in what agents publish, on `braid/0093-nothing-personal-in-what-agents-publish`): both edit the braid, braid-worker and braid-reviewer skills. the code doesn't wait for it; the skill lines wait until 0093/A (Skills, tree and test keep personal data out) is in `main`.
- Related to 0135 (Work at the pace of the usage, on `braid/0135-work-at-the-pace-of-the-usage`): it decides how many agents may start, by usage; this story decides how many gates run, by machine. They share no file or state.
- Related to 0099 (The machine stays healthy, on `main`): it keeps the memory cap, the cleanup and the disk; this story takes only these two ideas.
- 0088 (braid tidies up after itself in T3) changes one line of `src/commands/gate.ts`, the environment of the started command; whichever merges second keeps both.

## Out of scope

- A setting for the number of gate slots, a memory cap, machine load on the board, a call that starts and stops a demo board.
- `BRAID.md`, `AGENTS.md`, `CLAUDE.md`, and other projects' files.
- Focused runs of a few test files: they take no slot.

## Failure modes

- `braid gate` dies and its command goes on: the slot stays held until the command ends. Regression test.
- Both die: the slot is taken over, as today. The existing test stays.
- `braid gate` dies between taking the slot and starting the command: the slot is taken over.
- A slot file without the new field, written by the installed version before the update: read as today, never an error.
- The wait ends: exit 75, no slot file changed, the command not started.
- The gate's own exit code is 75: the output tells the two apart, since the waiting text is printed only when no slot was got.
- `braid gate --` with no command after it: a usage error that takes no slot.

## Completion

- [x] Several workers in two projects run their gates at once: at most two run, the others wait, name who holds the slots, and all finish
  Proof: a new test starts six gates across two projects on one temporary home, each fake gate a light stand-in that only sleeps (never a real suite) and records its start and end; at no time do more than two overlap, every waiting run named the holders, all six exit 0. Known bad case: with the slot check bypassed in a scratch build, the same test fails.
- [x] A slot whose `braid gate` was killed while its command still runs stays held, and frees when the command ends
  Proof: a new test kills only the `braid gate` process on Windows and Ubuntu; it fails before the change and passes after.
- [x] `braid gate -- <command>` runs that command under a slot and passes its exit code through, arguments with spaces included; without a slot after the wait's limit it exits 75 with the holders named and nothing started
  Proof: new tests, with the limit shortened for the test; they fail before the change and pass after.
- [ ] The braid-worker skill sends the gate through `braid gate` and says what exit 75 means, and holds the kill rule in one line; the braid, braid-reviewer, braid-researcher and braid-pm skills point to it
  Proof: the diff; the search `rg -n "by its id" .agents/skills` finds the rule once, in braid-worker.
- [ ] No skill file gets longer
  Proof: `wc -w` of each changed skill file on the base and on the PR's head, in report.md; no count is higher.
- [ ] A worker following the new text in this repository runs its gate under a slot
  Proof: this story's own gate is run as the new text says, with the built CLI (`node dist/cli.js gate -- npm run verify -- -Tests <files>`) and a temporary home; its command, exit code and test counts are in report.md. (Found at planning: Node.js started through a version manager's shim fails under a temporary home; call it by its real path.)
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Plan

This run: the code, its tests and the docs that describe the code. The skill lines come later, on the coordinator's word.

1. `src/commands/gate.ts`: write the command's process id into the slot file right after it starts; a slot is abandoned only when `braid gate` and the command are both gone. On Windows a killed `braid gate` takes its direct child, the shell, with it while the shell's child runs on (measured), so there the live children of the recorded shell count as the command. A slot file without the field reads as today.
2. `braid gate [--braid | -- <command>] [--no-wait]`: the words after `--` run as they are (no shell on POSIX; through cmd.exe with every word escaped on Windows, where `npm` is a batch file).
3. The wait ends after 10 minutes with exit 75; the limit is a parameter of `gateCommand`, for the tests, and no setting.
4. Tests in `test/gate.test.ts`: six gates in two projects, the killed `braid gate`, arguments with spaces and the exit code, the end of the wait, `--` without a command.
5. Docs: `docs/cli.md`, `docs/development.md`, `docs/getting-started.md`, `docs/roadmap.md`, `docs/decisions.md` and its history, the README, the help line in `src/cli.ts`.
6. This story's own gate through the built CLI, then the PR into `main`.
