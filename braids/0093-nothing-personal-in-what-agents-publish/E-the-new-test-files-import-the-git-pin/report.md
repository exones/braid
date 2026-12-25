`test/board-answer-refused.test.ts` and `test/private-text.test.ts` now import `./support/git-pin.ts` first, one line each, because `main` requires it of every test file and CI on the final PR #736 was red on that rule.

Both files already loaded the pin through `./support/done-fixtures.ts`, whose first line imports it. So the scratch home folder and the pinned git settings applied to them before: reading both files showed nothing the pin would break, and nothing else changed.

PR: https://github.com/exones/braid/pull/746, into the braid branch. Code commit: `9bb14d1d279961314607176defc6dadfd7c7e8df`; the commit that adds this report changes only `braids/`.

Docs: none affected. Only the import order in two tests changed; no doc in `BRAID.md`'s `docs` describes it.

Open: nothing.

Decisions: none
For later items: none
Needs the user: none

## Impact

no impact outside its own code

## Verified

- Both files import the pin first and assert what they did: the diff of `9bb14d1d` adds one import line to each and nothing else under `test/`.
- The worker gate passes: `braid gate` (`npm run typecheck`) on the committed change, exit 0.
- CI is green on `9bb14d1d`, run https://github.com/exones/braid/actions/runs/51456289429: `verify (windows-latest)` 2321 tests, 2320 pass, 0 fail, 1 skipped, Pester 175 passed; `verify (ubuntu-latest)` 2321 tests, 2317 pass, 0 fail, 4 skipped, Pester 173 passed, 2 skipped.
- "every test file imports the pin first" and the two files' tests pass on both: their lines in the two job logs of that run.

## Assumed or not checked

none
