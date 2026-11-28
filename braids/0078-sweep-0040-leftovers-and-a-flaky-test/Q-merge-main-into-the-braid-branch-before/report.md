# Report: 0078/Q

## What changed

`origin/main` at 86c6dc5 (with #398) is merged into the braid branch with a merge commit.

Conflicts, each resolved with both sides kept:

1. `docs/braids-format.md`: the `decisions`, `recap`, Pauses and Requests rows. 0078/D's `decisions`/`recap` wording together with main's Pauses `stop` part (0080/E) and several open requests (0084).
2. `docs/cli.md`: 0078/C and D's `autonomy`, `pause`, `wait` and `decisions` wording together with main's additions in the same rows.
3. `docs/decisions.md`: split by row, see below.
4. `src/cli.ts` (help text): 0078's `autonomy <id>`, `pause --until` and `notify send` lines together with main's `t3` commands and the stop on `pause --hold`.
5. `src/braids/requests.ts`: the requests.json carry-over stays removed (0078/F); `newCode` as main and 0078/P both have it, one copy.
6. `test/cli.test.ts`: 0078/E's temporary-repository help test, with main's command-name pattern (digits, for `t3`). Main's `skip` list isn't needed: the test asks the built CLI for commands `main` handles. The `braid done` alias test stays removed (0078/F).
7. `test/requests.test.ts`: the import without `legacyFile` (0078/F) and without `handleOf` (main).

Merged cleanly by git but broken together: main's `src/board/t3-mcp.ts`, `readFresh`'s input type in `src/board/t3.ts` and `test/board-t3-mcp.test.ts` still used `agentsDirs`, which 0078/F replaced with the single `agentsDir`. They use `agentsDir` now.

Git also kept both copies of the paragraph "The page keeps itself live" in `docs/board.md` (the braid's and main's #395) without a conflict; one is removed (review finding).

## Decisions record

- `docs/decisions.md`: main's new rows D121, D122, D123 and D-t3-stop (ids kept), its D108 note, and its D101 change.
- D101 is written as the rule of today (a question replaces nothing, D121) instead of the old sentence with a note appended. D89 said "one open question per asker (D101)", which D121 ends, so that clause is rewritten too. Both former rows are under "Former wording" in `docs/decisions-history.md`.
- Main's six new decision log lines are in the history's log.

## Validation

- Focused: `cli`, `requests`, `requests-record`, `requests-several`, `request-gaps`, `board-t3-mcp` tests: 66 passed. Web typecheck and the docs gate (links, tracked text) passed. `braid check` OK.
- Gate `npm run verify`: passed, 953 tests, 952 passed, 1 skipped, 0 failed (tests 1054 s).
- A first gate run was cut off by my own 590 s command limit, which killed `requests.test.ts` and `start-clean.test.ts` (writers exited 143). Both passed in the full run.
- The quick gate doesn't run the Pester suites; CI's full gate does.
- After the `docs/board.md` fix (two lines removed) only the docs gate ran again: passed.

## Docs

No docs change beyond the merge, the two decision rows and the doubled `docs/board.md` paragraph above.

## Open

- `main` moved after the merge: #399 (55ae6cfc, `braid ask` and `handover` take the asking thread from T3) is not in this PR.

For later items: the final PR into `main` (or another merge before it) has to take #399.
Needs the user: none
