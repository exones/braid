---
id: '0196/E'
title: "Docs: No PM or coordinator thread is swamped with messages"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0196/A', '0196/B', '0196/C', '0196/D']
order: 50
---

## Goal

The docs say as a whole what the board does about waiting messages.

Expected size: about 80 lines in 4 files.

## Start here

- Everything the braid changed since its first strand, each strand's report, and the `docs` list in `BRAID.md`.

## Change

- Bring the docs in `docs` up to date as a whole: docs/board.md (one section: what is counted, one message of the board, the user first, the sweep and its cases, the alarm, news), docs/cli.md and the help text, docs/braids-format.md (the worklist file and its setting), README and getting started where they name the board's messages.
- `docs/decisions.md`: one entry: why the board sweeps by code and not the agent, why a message is on disk before it is cancelled, why T3's database is read.

## Already decided

- Until the PM lifts them, on this PC: stop no process, no script that lists or watches all processes, no loops or bursts of commands, no local test suites or heavy builds, no demo board, no browser run. Suites run in CI.
- braid is public: no local paths, user names, client names or text of real messages in code, tests, docs or the PR. Tests use made-up messages.

## Out of scope

- Skills, `AGENTS.md`, `BRAID.md`.

## Completion

- [ ] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: report.md lists each doc in `docs` as updated or unchanged, with why.
- [ ] The worker gate from BRAID.md passes, as the PC's rules of the day allow
  Proof: the gate's output in report.md's Verified section; while suites run only in CI, the type check here and the PR's CI run with its test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
