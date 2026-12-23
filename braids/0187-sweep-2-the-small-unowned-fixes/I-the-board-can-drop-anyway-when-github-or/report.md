# 0187/I: The board can drop anyway when GitHub or T3 can't be read

## What changed

- The board's drop dialog now offers **Drop anyway** after all three refusals `--force` passes: work under way, GitHub not read, T3 not read. Before, it knew only the first, so with GitHub or T3 unreadable every retry was refused.
- The rule is `canForceDrop` in `web/src/dropForce.ts`: it matches the words the three refusals share, `drop it anyway with --force`.
- `test/stored-statuses.test.ts` takes the messages `braid drop` really throws, so a reworded refusal fails it. The usage line, which names `[--force]`, is the other error it checks.

## Why

Blocking finding 1 of the review of the braid's final PR: https://github.com/exones/braid/pull/678#issuecomment-7973569414

## Validation

The test picker suggested every test (`web/src/` is unclassified). I ran only `test/stored-statuses.test.ts`, the one test that reaches the change; typecheck and build run in the same gate. No server or `braid drop` code changed. CI runs the full suite.

Docs updated: `docs/board.md` (the Drop row), `docs/braids-format.md` (`braid drop`).

Open: nothing.

For later items: none.

Needs the user: none

## Impact

- components: the board's drop dialog.
- docs: the Drop row and `braid drop` now name the refusal when GitHub or T3 can't be read.

## Verified

- The gate passes: `npm run verify -- -Tests test/stored-statuses.test.ts`, exit 0, typecheck and build included, 11 tests, 11 pass.
- The new test fails with the old rule: `canForceDrop` set to `/has work under way/`, `node --test test/stored-statuses.test.ts` gave 10 pass, 1 fail, on `GitHub could not be read … drop it anyway with --force` (`actual: false`).

## Assumed or not checked

- inferred: the dialog's button changes as before; it was not clicked in a browser. Only the rule passed to `setForce` changed, and the action hands the command's message on unchanged (`guarded` in `src/board/lane-moves.ts` rethrows a `UsageError`).
