---
id: '0100/D'
title: "braid doctor and the checks before a start name what is missing"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0100/B']
order: 40
---

## Goal

One command, `braid doctor`, says whether this computer and this repository are ready for braid, and what to do about each thing that isn't. The commands that need those things check the same list first, so a stranger reads "T3 Code isn't installed" and not an error from deep inside.

Expected size: about 500 lines in 9 files, tests included.

## Start here

- `src/commands/doctor.ts` and `docs/cli.md` "braid doctor", from 0088/H: leftovers and disk space. The setup checks go above them.
- `src/braids/readiness.ts` and `src/braids/claude-settings.ts`: checks that already exist.
- `src/board/t3.ts` where "T3 is not running" is made; `src/t3/signin.ts` (the sign-in's state).
- 0188/A's report on `main`, rows 1, 6, 8 to 11, 17 and 22.

## Change

- A new module with the setup checks, each giving fine, missing or can't tell, and one line on what to do: git; `gh` and its sign-in; the remote is on GitHub (naming the host when it isn't); T3 installed; T3 0.1.2 or newer; T3 running; braid's T3 sign-in; at least one provider that can run; the skills of the agents present, and that they match this braid; the Claude Code wait settings when a Claude provider is used; a running board; BRAID.md complete.
- `braid doctor`: these checks first, then the leftovers and the disk as today; `--json` has both; exit 1 when something needed is missing. The board and the wait settings are advice, not needed.
- Before a start: `braid launch` refuses, changing nothing, when T3 is missing or too old or BRAID.md has a placeholder; `braid board` prints the lines and starts anyway; `braid init` ends with them.
- "T3 is not running" becomes "T3 Code isn't installed, or `t3` isn't on PATH" with the install address when that is the cause.
- From 0100/A: `braid doctor` names, as advice, a Claude provider in use with the `## braid` section only in AGENTS.md and no CLAUDE.md that includes it.
- `braid doctor` shows the other projects when one project's BRAID.md can't be opened (leftover 2026-12-23-f9vi).
- Shared: the T3 "down" line (the board, `braid status`), `braid launch`, `braid doctor`.

## Already decided

- 0088's `braid doctor` (leftovers, artifacts, disk space) is in `main` with #706 and on the braid branch. No second doctor.
- #778 (0097/R, the faster commands) changes `src/commands/launch.ts` and `src/commands/board.ts` too and may land in `main` while this strand runs. The PM, 2026-12-24: this strand doesn't wait for it; keep the added check in each file small, and the coordinator merges `main` in when it lands.
- One command for both: a person who asks "what is wrong here" doesn't know which kind it is.
- Read-only: it installs and changes nothing.
- A check that can't tell never blocks a start. `braid launch` stays fast: it runs only the checks it needs, with a time limit.

## Out of scope

- Version mismatch between machines and updating (0101); installing missing tools; the board at login.

## Completion

- [ ] `braid doctor` names each missing thing with what to do, and exits 0 only when nothing needed is missing
  Proof: a test per check with it present, missing and unreadable, on a scratch home with stand-ins; the `first run` jobs show the real output on a clean machine, where T3 and the `gh` sign-in are truly missing.
- [ ] `braid launch` stops before it changes anything when T3 is missing or too old, or a placeholder is left
  Proof: tests that no branch, record or folder was made; a slow T3 doesn't hold it past the limit.
- [ ] Doctor, `braid status`, `braid check` and the board agree on whether BRAID.md is ready
  Proof: one test runs the four on the same broken and good projects.
- [ ] Leftovers and disk space read as before
  Proof: 0088/H's tests pass unchanged, except where they compare the whole output.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `src/braids/setup.ts`: the one list of setup checks (machine and project), each fine, missing or can't tell with one line; `beforeStart` runs only T3 installed, T3 version and BRAID.md placeholders, with a time limit. Git, gh and t3 are run through an injected runner; store, fetch, providers and boards are injected too.
2. `braid doctor` prints the checks first, then leftovers and disk as before; `--json` has both; exit 1 when something needed is missing; a project whose BRAID.md can't be opened no longer ends the run.
3. Before a start: `launch` refuses before it changes anything, `board` prints the lines, `init` ends with them. The CLI passes the checks in, so existing tests run none.
4. "T3 Code isn't installed, or `t3` isn't on PATH" with the install address where the T3 read finds no command, also on Windows.
5. A `braid doctor` step in `first-run.yml` shows the real output on a clean machine. Tests in `test/setup.test.ts`; docs.
