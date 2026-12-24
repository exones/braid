---
id: '0197'
title: "The private-details check covers every public write and lets ordinary text pass"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The check that keeps private details out of the public record branches (0093) also covers a strand's title, a changed title and a `--thread` value, and no longer refuses ordinary web routes and code.

## Start here

- `src/braids/private-text.ts`: `privateIn` (the patterns) and `checkPublicText` (the refusal); `pathsIn` in `src/braids/cleanup-request.ts`.
- Its callers: `src/commands/edit.ts` (`new` is checked, `strand new` and `edit --title` aren't), `requests.ts`, `moves.ts`, `queue.ts`, `done.ts`, and `src/cli.ts` (the exit codes).
- `test/private-text.test.ts`.

## Change

1. `braid strand new` and `braid edit --title` refuse a title that names a private detail, as `braid new` does, before anything is written. Today `braid start` then publishes the title as a branch name and on the record.
2. A `--thread` value that goes to a record is checked in every command that stores one (`ask`, `hold`, `start`, `backlog`, `drop`, `accept`, and any other the worker finds). A real T3 thread id always passes.
3. False refusals: `/home/<word>`, `/media/<word>` and `/private/<word>` with nothing after them pass, unless the word is this machine's user or host name; with a further folder, and for the known macOS folders under `/private` (`var`, `tmp`, `etc`), they are refused as today. A shortened IPv6 address needs a digit, so `db::add` and `a::b` pass and `fe80::1` doesn't.
4. A home path split by a line break directly before or after its first folder is refused, if one small change to the pattern does it; else leave it and say so in the report.
5. `braid handover` and `braid accept` exit with 1 on this refusal, as the other commands do, not 5.

`Section 1.2.3.4` stays refused: it can't be told from an address.

Expected size: about 80 lines of code and 120 of tests.

## Already decided

- The PM, 2026-12-24: one small fix after 0093 instead of a new round in its final PR, because none of the gaps makes `main` worse. When in doubt between a leak and a false refusal, refuse.

## Completion

- [x] Points 1, 2, 3 and 5 of "Change" hold, and nothing is written on a refusal
  Proof: one test per command and per pattern, red without the change; the tests of 0093 pass unchanged.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [ ] CI's full suite is green on Windows and Ubuntu at the final head; it stands in for the local gate
  Proof: the run's link.
- [x] report.md written, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

The project default. No local tests, builds or gates: CI stands in (the user, 2026-12-23: "Ci rule yes"). Temporary rules for this computer: stop no process, no scripts that list or watch all processes, no bursts of commands.

## Plan

1. Titles: `strand new` and `edit --title` use `braid new`'s title check (title, `--slug`, folder name) before anything is written.
2. `--thread`: one check in `src/cli.ts`, beside the T3 thread check, over every command in `THREAD_FLAGS`; an id of T3's shape passes unread.
3. `privateIn`: a bare `/home|media|private/<word>` passes; a `::` address needs a digit; a home path split at its first folder is joined before the check.
4. `handover`, `accept`: catch `LockError`, exit 1.
5. Tests in `test/private-text.test.ts`; `docs/braids-format.md`, `docs/cli.md`, help text.
