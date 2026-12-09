# 0132/I report: braid stats reads nothing while tracing is off

## What changed

- `src/commands/stats.ts`: `braid stats` and `braid stats sql` now check `traceOn` (the check every writer uses). With no `trace.json` or with `enabled: false` (what `braid trace off` leaves), they print the existing "Tracing is off" message and exit 1 without opening the database.
- `test/stats.test.ts`: a case after `braid trace off` with the database present: three invocations exit 1 with the message, and the database file's size and mtime and the folder listing (no `-wal`/`-shm`) are unchanged.

## Why

Review of PR #495 found that `braid stats` opened the database after `braid trace off`, against 0132/A's promise and `docs/cli.md` ("off, no command opens or creates the database").

## Validation

See Verified. No schema change: the trace schema stays at version 1 (migration 2 belongs to 0135).

## Docs

- Checked and unchanged: `docs/cli.md` (already says stats with tracing off says so and exits 1, which is now true), `README.md`, `docs/board.md`, `docs/decisions.md` (D0132.1 already states it), the CLI help text.

## Open

Nothing. Gate: the picker suggested `test/cli.test.ts`, `test/request-gaps.test.ts` and `test/stats.test.ts`; I ran exactly those, none added or dropped.

For later items: none
Needs the user: none

## Impact

- `databasePath` in `src/commands/stats.ts` is private to `braid stats`. Its only users are the two stats paths; the board's Metrics page already used the stricter check. Users who ran `braid trace off` and then `braid stats` now get the "Tracing is off" message instead of old data.

## Verified

- New test fails before the change: with `src/commands/stats.ts` stashed and rebuilt, `node --test test/stats.test.ts` gave pass 9, fail 1 (the new test); after the change pass 10, fail 0.
- Gate: `npm run verify -- -Tests test/stats.test.ts,test/cli.test.ts,test/request-gaps.test.ts` exit 0; docs-gate passed; tests 25, pass 25, fail 0.

## Assumed or not checked

- none
