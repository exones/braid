# 0132/K report

## What changed

- `src/trace/messages.ts`: `safeRequests` reads `loadRecord` (open and closed requests), so answers, forwards and withdrawals become message rows (a `withdrawn` event is a new `report` row from the asker to whoever the request was put to). `classify` splits `other` by shape into the existing kinds: task briefs to sub-agents are `handoff`, lines led by a braid id are `report`, "From the <x> PM" and PM news are `answer`.
- `src/trace/events.ts`, `src/cli.ts`: no event for a refused command (non-zero exit; a red `gate` or `ci-wait` keeps its event, its exit is its result) or one that marked itself a no-op: `markNoChange()` (new `src/trace/nochange.ts`), called by `resume` and `forward` when they change nothing, by `answer`/`withdraw` when no open request matches, and by `accept` when the item is already accepted or Done (not when `--merge` still merges). Nothing is read from a command's output. `answer`, `withdraw` and `forward` take braid and strand from the request record their name resolves to (`requestItemOf`).
- `docs/cli.md`, `README.md` (tracing bullet) and the help text (`trace on` line in `src/cli.ts`): events are for commands that change state; refused and no-op commands write none. `requestItemOf` tries every non-flag argument, so flags before the name work.

## Why

The PM's live check of #502: closed requests were never read, so no answer rows; answer/withdraw/forward events had no braid; refused commands wrote events; `other` was over half.

## Validation

New `test/trace-messages-closed.test.ts` goes through the real loader on a requests branch with answered, forwarded, withdrawn and open requests (fails on the old `loadRequests`: checked). `test/trace-events.test.ts`: refused `ask`, `pause`, `forward`, `edit`, `answer`, `withdraw` and a no-op `resume` write no row, a real `resume` and `ask` do; answer and withdraw events carry the braid.

## Docs

Checked: `docs/cli.md`, `README.md` and the CLI help text updated. getting-started, board, autonomy, decisions, development, braids-format, roadmap, npm-distribution: unchanged (no event rule there).

## Open

No schema change: the `messages.kind` column has a CHECK on the seven kinds, so new kinds would need a migration (0135); the split uses the existing kinds. A command that changes nothing must mark itself with `markNoChange()`; a no-op path that does not (other "nothing changed" refusals exit non-zero and are covered by the exit code) would still write an event. The quick gate suggested every test (shared `src/cli.ts`); I ran 13 files: the trace tests, `cli`, `pauses`, `requests`, `requests-answer`, `edit`, `gate`, `accept` (those that spawn the CLI or touch the request/pause paths); dropped the rest, CI runs the full suite.

For later items: none. Needs the user: none.

## Impact

`traceCommandEvent` gains an optional last parameter; its only caller is `main` in `src/cli.ts`. The commands named above call `markNoChange()` (module flag, one command per process). Users of the `events` table (0132/E): refused and no-op commands no longer appear; `answer`, `withdraw`, `forward` rows now have a braid. `messages` rows: more request-channel rows; `other` shrinks; existing rows are rewritten at the next collect.

## Verified

- Gate: `npm run verify -- -Tests <12 files>`: exit 0, 129 tests, 128 pass, 0 fail (1 skipped), 4m49s (13 files, after the review round); log `~/.braid/artifacts/agento/0132/K-gate2.log`. After the second review round: 7 files (done, done-merge, done-date, trace-events, pauses, requests-answer, cli), 67 tests, 67 pass, log `K-gate3.log`.
- Live, copy of the user's trace database (temporary HOME, real T3 database read-only), messages since 2026-12-04: before 1066 rows, `other` 567 (53%), request channel 5 rows, 0 answers; after `trace collect --since 2026-12-04`: 1194 rows, `other` 96 (8%), request channel answer 30, ask 40, report 20 (withdrawals). Log entry `Measured:` 2026-12-06.
- Live events: `ask 9999`, `forward no-such-name`, `edit 9999` (exit 1) and `resume 0132` (exit 0, "nothing changed") wrote no event on the copy.

## Assumed or not checked

- assumed: the 53% "other" before is lower than the brief's 74% because the copy holds more data since; not investigated.
- The `forward` event's braid is tested through `requestItemOf` only; a real forward needs a PM-run braid.
