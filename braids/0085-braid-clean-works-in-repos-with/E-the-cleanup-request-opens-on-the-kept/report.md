# 0085/E report

## What changed

- `ask()` in `src/commands/clean.ts` opens the cleanup request on the newest braid among the kept folders' items. With no kept folder of a braid (for example only unrecorded `t3-*` checkouts), it opens on the project's newest Done braid, never a running one. With no Done braid nothing opens and clean's last line says why. An open request stays on its item.
- `worktreeUnsafe()` in `src/braids/remove-worktree.ts` names a changed submodule pointer: `the submodule pointer of <path> changed and is not committed`.
- Tests: two in `test/clean-request.test.ts` (unrelated newer braid; t3-only with an In Progress and a Done braid, then no Done braid) and a pointer case in `test/clean-submodules.test.ts`.

## Why

The PM's live check: the request opened on the project's newest braid, an unrelated running one, and showed it Needs You and Waiting.

## Docs checked

- docs/cli.md (`braid clean`): updated.
- docs/decisions.md (D0085.3): updated.
- README.md: unchanged, it doesn't describe this.

## Verified

- Gate `npm run verify -- -Tests test/clean-request.test.ts,test/clean-submodules.test.ts`: exit 0, docs-gate passed, 27 tests, 27 pass, 0 fail.

## Assumed or not checked

- inferred: the new request tests fail on the old code, since it sorted every braid number in the project and so picked 0003 or 0002's newer neighbour; I didn't run them against the old code.
- The full suite runs in CI only (BRAID.md).

## Impact

- components: `braid clean`'s request item and one kept-reason line.
- docs: docs/cli.md, D0085.3.

For later items: none.
Needs the user: none.
