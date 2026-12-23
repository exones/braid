---
id: '0135/I'
title: "Pause step fix: a project missing at the start stops nobody"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 28
---

## Goal

A listed project whose folder is already missing when the board starts no longer stops the limits pause, or any other step, for the other projects; and three more broken forms of `limits:` no longer save a guessed threshold. Found by the PM's second live check of the early PR (#690) at 16fe450c, 2026-12-23.

Expected size: about 90 lines in 5 files, tests included.

## Start here

- `src/board/steerer.ts`, `tick`: the `readable` filter swallows an error of `loadPauses` and keeps the project; `clearDone` then calls `loadPauses` again, which throws "can't read the repository" and ends the whole `try`: the pause, the reply counting, the resumes and the holds of every project. The warning doesn't name the project. A missing folder reads as a project with 0 braids, so it does reach this step.
- `src/braids/machine-limits.ts`: `misplacedKeys` and `setsKey`.
- `test/board-steer.test.ts` (the missing-folder test never hands that project to the step) and `test/machine-limits.test.ts`.

## Change

- `tick`: a project whose `loadPauses` throws is left out of `readable`, with one warning that names the project and the reason (once per project and reason; no local path beyond what the other warnings print). The steps go on for the others. Check that the steps that take `seen` instead of `readable` (`blind`, `leases`, the retry) can't throw on it either.
- `misplacedKeys`: one simple rule instead of single cases: a `session:` or `weekly:` line stands in the front matter, at any indent and not as a comment, but `limits:` didn't give that key, so the project counts as unreadable: nothing is saved, and the note says so. It covers a `limits:` that is itself indented, a lost `limits:` line with its keys left under `models:`, and `limits:` misspelt as `limit:`. The empty `limits:` block stays unreadable, as today.
- `docs/cli.md`, "Seeded once", and D0135.1 in `docs/decisions.md`: the list of reasons; and one clause that until the repair the seed of the readable projects, or 10% left, is in force, so agents may pause earlier than the unreadable project says.
- Shared: the pause step (every project of the board) and the thresholds' seed (every reader).

## Already decided

- The filter is the place of the fix (the PM, 2026-12-23). `readLimits` stays as it is.
- The user's rules for this PC, until the PM lifts them: no local tests, no process stopped, no script that lists or watches processes, no command loops or parallel bursts. CI on GitHub runs the tests.

## Out of scope

- A wider isolation of each project inside each step, the leftover 2026-12-23-z32b (Small rest from the re-check of 0135/H), and anything else.

## Plan

1. Tests only (the step with a missing project first and last; three broken `limits:` forms through `paceTick`), pushed for a red CI run.
2. `tick` leaves a project whose `loadPauses` throws out of `readable` with one warning; `leases` reads records project by project; `misplacedKeys` takes the one rule.
3. Docs, report, a second CI run.

## Completion

- [x] With a listed project's folder missing from the start, a healthy project at 99% used is paused, in both list orders, and the reply counting, the resumes and the holds go on
  Proof: tests through the pause step that hand it the missing project first and last; one warning naming the project over several refreshes. CI is red on the commit that has only the tests, and green with the fix.
- [x] The three broken forms save nothing, say so, and 2% is saved after the repair
  Proof: a test per form through `paceTick`, red and green in the same two CI runs; a well-formed `BRAID.md` that sets no key still sets nothing.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md is replaced by CI for this strand (the user's stop of local tests)
  Proof: the two CI runs named in report.md; nothing is reported as run locally.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
