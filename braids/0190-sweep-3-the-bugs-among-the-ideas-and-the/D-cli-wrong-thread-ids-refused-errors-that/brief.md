---
id: '0190/D'
title: "CLI: wrong thread ids refused, errors that say why, an empty test list"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 40
---

## Goal

Every command that records a thread checks it, an unexpected failure shows its message, an empty test list stops the quick gate instead of running everything, and two source lines in 0188's reports are right.

Expected size: 5 entries, about 3.5 h of work by triage.md's estimates.

## Start here

- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/triage.md`: the rows with verdict `fix -> 0190/D`, each with what is wrong, where, and the shape of the fix.
- `braid inbox show <id>` for each entry's full text (once taken, `braid inbox --all` finds them). For an id with a part number, only that part is this strand's.

## Change

- 2026-12-22-deos, Some commands accept a wrong thread id unchecked (1.5h): `src/commands/thread-flags.ts`, `docs/cli.md`
- 2026-11-24-l7dw(1), Show the error text instead of "unexpected failure" (0.5h): `src/cli.ts`
- 2026-12-06-cs7q, An empty test list fails instead of running everything (1h): `scripts/Verify.ps1`, `test/pester/Select-Tests.Tests.ps1`
- 2026-12-22-t7k8, Research report's Jira limit claim lacks its source line (0.25h): `braids/0188-release-readiness-what-users-will-hit/C-external-tasks-github-issues-and-jira/sources.md`
- 2026-12-22-zs5e, Two line references in a research report are off (0.25h): `braids/0188-release-readiness-what-users-will-hit/B-teams-on-one-project/report.md`
- One commit per entry or per group of related ones, its message naming the ids.
- Shared: `THREAD_FLAGS` (src/commands/thread-flags.ts), read by src/cli.ts and src/commands/thread-check.ts.

## Plan

- deos: add the other commands that take `--thread` to `THREAD_FLAGS`; `log` warns instead of refusing.
- l7dw(1): the CLI's last catch prints the error's message; the stack with `BRAID_STACK`; exit 5 stays.
- cs7q: `Verify.ps1` fails when `-Tests` names no file.
- t7k8, zs5e: fix 0188's sources.md and report.md.
- Tests red on the old code first, then the docs.

## Already decided

- Starts: At once.
- See the parent brief: the triage is settled. An entry that turns out bigger than about half a day, already fixed, or a change to decided behaviour is not fixed here: the report says so with why.
- deos: `log` uses the id only to name its file, so a wrong id there may be a warning; for the others it is the refusal the checked commands already give.
- l7dw(1): print the error's message, with the stack only when an environment variable asks for it; exit code 5 stays. The one settings reader and the one command table stay with 0098 (Board and CLI polish).
- t7k8 and zs5e change only 0188's sources.md and report.md, as this braid's one allowed edit of a finished braid's records.
- src/cli.ts is shared by several running braids: keep the hunk to the last catch and the thread check.

## Out of scope

- Entries not listed above. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Completion

- [x] Each listed entry is fixed, or the report says why not and where it goes
  Proof: report.md maps all 5 ids to a commit, or to a reason and a new verdict.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
