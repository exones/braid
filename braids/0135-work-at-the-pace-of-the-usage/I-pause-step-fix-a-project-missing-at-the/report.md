# 0135/I report

## What changed

- `src/board/steerer.ts`, `tick`: a project whose pauses can't be loaded (its folder is missing) is left out of the step, with one warning that names the project and the reason, once per project and reason. Before, `clearDone` threw on it and ended the pause, the reply counting, the resumes and the holds of every project. It is also left out of the pace and the wake, which only see readable projects.
- `src/board/steerer.ts`, `leases`: the board's records are read project by project. Before, one project that threw dropped every project's records, so a provider known only from a record was not taken.
- `src/braids/machine-limits.ts`: one rule replaces the top-level-key case: a `session:` or `weekly:` line in the front matter, at any indent and not a comment, that the top-level `limits:` doesn't give makes the project unreadable. The empty `limits:` block stays unreadable.
- `test/board-wake.test.ts`: "the steerer runs the wake for each project" used a folder that doesn't exist (`/nowhere/a`); it now uses a real scratch repository, with the same assertion, since a missing project is no longer woken.

## Why

The PM's second live check of #690 found that one listed project with a missing folder stopped the limits pause for all, and that three broken forms of `limits:` saved a guessed threshold.

## Validation

No test, build or gate ran locally (the user's stop on this PC); CI on PR #722 is the only test run. Tests-only commit e026924: `verify (ubuntu-latest)` red with 2128 passing and 5 failing, all five new ([run 51421978235](https://github.com/exones/braid/actions/runs/51421978235)):

- a missing project handed to the pause step first stops nobody
- a missing project handed to the pause step last stops nobody
- the acting board saves no seed … has an indented limits:
- the acting board saves no seed … has a lost limits: line
- the acting board saves no seed … has limits: misspelt as limit:

With the fix: the checks of PR #722 on the head that holds this report.

## Docs

- Updated: `docs/cli.md` ("Seeded once"), `docs/decisions.md` (D0135.1), `docs/board.md` ("An unreadable hold file": a project braid can't read at all is left alone too).
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

## Open

- A per-project isolation inside each step is out of scope.
- A top-level `session:` or `weekly:` line beside a `limits:` that gives the same key now reads as readable (the value under `limits:` counts), per the brief's one rule; before it was unreadable.

For later items: none

Needs the user: none

## Impact

- components: the board's pause step (every served project) and the thresholds' seed (every reader).
- upgrade: a `BRAID.md` with an indented or misspelt `limits:`, or threshold lines without it, now blocks the saving of an unwritten seed and is named; an existing `limits.json` is not affected.
- docs: the list of reasons a project is unreadable.

## Verified

- A missing project stopped the step before the fix: CI run 51421978235 on e026924, `can't read the repository` in "the limits pause failed this refresh".
- The five new tests fail without the fix and the other 2128 pass: the same run's Ubuntu job.
- Who else reads the changed code: `rg -n "setsKey|misplacedKeys|boardRecords" src` finds only the two changed files; `rg -n "steerer\(" test src` finds `src/commands/board.ts` and the board tests.

## Assumed or not checked

- assumed: the fix is green; read it from the checks of PR #722 (this report is committed before that run).
- assumed: the Windows result of both runs; not waited for.
- inferred: the typecheck is clean, from reading the change; CI compiles it.
- not checked: a live board with a missing listed project (the PM's live check).
