# 0084/J report

## What changed

`origin/main` (a5a4e296: braid 0078, PRs #403 to #405) is merged into the braid with a merge commit, no rebase.

## Conflicts and how each was resolved

| File | Conflict | Resolution |
| --- | --- | --- |
| `docs/decisions.md` | 0078/H rewrote the record: shorter current rules, a history file, a new numbering scheme | `main`'s file, with the braid's changes to D45, D46 and D96 applied to its current rows (old text kept under "Former wording" in `docs/decisions-history.md`), the braid's rows D124 to D127 after D121, and its seven dated lines moved to the history's decision log |
| `src/board/model.ts` | both added card fields (`asks`; `waitingOn` from 0078/N) and changed the returns | both fields, in the braid's returns |
| `web/src/App.tsx` | a strand row: the braid's request box against `main`'s parked line | `main`'s `ParkedLine` above the braid's `ItemNeeds`, which already lists the PM's own request |
| `test/branches.test.ts` | the expected strand card | both fields |
| `docs/cli.md`, `src/cli.ts`, `docs/braids-format.md`, `docs/board.md` | long rows both sides edited | merged word by word: the braid's accept, start and several-requests wording with 0078's `wait --once`, preset base, `braid done` removal, `decisions <id>`, Done-lane and push wording. One help line of `accept` was joined by hand |

The other files both sides changed merged by themselves. A check of the files both sides changed found nothing `main` added missing and nothing it removed brought back (only D45's superseded sentence, and a full stop in the `accept` help).

## Decision numbers

No renumbering: `main` has nothing at D124 or above, so the braid's D124 to D127 stay (no old→new mapping). `main` now asks that a new decision be numbered `D<braid>.<n>` and says given numbers stay; the braid's four were given before that reached this branch. The table's older out-of-sequence rows are as `main` has them.

## Validation

`npm run verify` (the log entry has the result), after `npm ci`. It runs the tests of 0084/A, C and G. One new test from 0078/G failed on the first full run because its sample programme lacked the braid's `asks`; the fixture now has it. The merged board was not looked at in a browser.

## Open

For later items: none.

Needs the user: none
