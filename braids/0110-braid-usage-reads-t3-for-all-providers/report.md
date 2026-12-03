**Step 1 finding: there is no official T3 source for per-thread usage.** T3's MCP tools (thread list and read, environment read, the full tool list), braid's own T3 client and docs, and the `t3` CLI (not installed here) carry no `contextUsage` or `tokenUsage`; a one-item thread list shows only status, title, model, pull requests and times. So step 2, the read-only database route, is built. Only the tool list and one listing row were read, no thread data.

What changed: `braid usage` gains `--source auto|t3|claude` (default `auto`). `t3` reads T3's local state database read-only through `node:sqlite` (`src/usage/t3db.ts`, the only module that knows T3's layout) and shows one line per T3 thread for every provider: title, provider and model, turns, tokens by kind, context now / max, share, cache TTL and warm or cold, the `!` flag over 300k, a total line. The first line names the source; `--json` has `source`. An unreadable database prints `T3 usage unavailable: <reason>` on stderr and falls back to the transcripts; `--source t3` then exits 1. `--source claude` is today's output plus the source line.

Why: the transcripts show only Claude Code; Codex and Cursor agents were invisible. Temporary by the user's decision (D0110.1), marked on the first output line, in `--help`, in `docs/cli.md`, in the module's top comment and in `docs/decisions.md`.

Docs checked: `docs/cli.md` updated, the help in `src/cli.ts` updated, `docs/decisions.md` (D0110.1) and its history line added, `README.md` updated (its line said Codex and Cursor aren't covered). Unchanged: `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md` (no `braid usage` mention), `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

Open: CI on `main` is the full suite; I ran the gate once. No review bot comments yet.

For later items: none. Remove `src/usage/t3db.ts`, `test/usage-t3.test.ts`, the call in `src/commands/usage.ts`, the help and doc lines and D0110.1 once T3 exposes usage.

Needs the user: none.

## Impact

- `src/commands/usage.ts` and `braid usage` output: users are agents and the PM reading `braid usage`. The default `auto` now shows T3 threads when the database is readable, so the output format changes; `--source claude` keeps the old lines and adds a first `source:` line (and a `source` key in `--json`). `test/usage.test.ts` is updated for that line and passes a missing database path so it never reads a real one. No other code imports `usageCommand` except `src/cli.ts`, which only passes `process.stderr` through.
- `.agents/skills/braid-pm/SKILL.md` (line 93): the PM runs `braid usage --since 12h` about every 12 hours; with the new default `auto` it now sees T3 threads of every provider, with a `source:` first line. The skill is not edited (skills change only on the user's request); its wording still holds.

## Verified

- Targeted tests: `node --test test/usage-t3.test.ts test/usage.test.ts` gave 19 tests, 19 pass, 0 fail at the first head; after fix round 1 it gives 24 tests, 24 pass, 0 fail (the reviewer's run at bb6c859c). The T3 file builds a temp SQLite fixture with the table names and payload shape and covers the normal case, `--json`, `--top`, `--since`, the source options, a changed field, a thread without context or title, a missing file, a missing table, a non-database file, a database held under `BEGIN EXCLUSIVE` by another connection, and `BRAID_T3_DB`.
- One run on a fixture (made-up ids, Windows; never the real database), `BRAID_T3_DB=<fixture> braid usage`:
  ```
  source: T3 local database (temporary until T3 exposes usage; may break with a T3 update)
  T3 usage since 2026-12-02T12:26:13.145Z (weights: cached 0.1, in 1, out and reasoning 5; "!" = context now over 300k)
  !  85.0%     1 turns  context now 405k / 1000k  in 5.0k cached 400k out 1.0k reasoning 800  cache ttl 5m cold  codex-test model-b  pt-b
     15.0%     1 turns  context now 0 / 0  in 2.0k cached 60k out 300 reasoning 0  cache ttl 5m warm  claude-test model-a  pt-a
  total: 2 threads, 2 turns, in 7.0k cached 460k out 1.3k reasoning 800
  ```
  With a missing database, `auto` printed `T3 usage unavailable: database file not found` on stderr and the transcript output (first line `source: Claude Code transcripts`); `--source t3` printed the same and exited 1.
- The gate after fix round 1: `npm run verify` exit 0, `ℹ tests 1041, pass 1040, fail 0, skipped 1` (first run after the round failed typecheck on an untyped parameter in the new test; fixed, rerun green).

## Assumed or not checked

- assumed: the real database's column names. The code reads the columns by `PRAGMA table_info`, needs `payload_json`, and filters on a column named `updated_at` (or `updatedAt`) when present; without one it takes the newest 5000 rows by storage order and filters in code on `tokenUsage.updatedAt`. Nobody opened the real database, so the fixture's `updated_at` column is a guess.
- assumed: the payload field names beyond those in the brief: `providerThreadId` groups turns and joins `contextUsage` (a thread row); `providerInstanceId` or `provider` is the provider; `model` is on the turn; titles come from an optional `orchestration_v2_projection_threads` table whose payload has `threadId` or `id` plus `title` and whose id is contained in a turn's `runAttemptId` or `providerThreadId`. If any is wrong the line shows the provider thread id instead of a title, or a context of 0 / 0; the PM's live check will show which.
- assumed: each turn's `tokenUsage` counts that turn only (summed over turns in the window) and `inputTokens` does not include `cachedInputTokens`; if it does, input and the share are overcounted. Reasoning tokens are weighted like output.
- not checked: a WAL database read by T3 itself at the same time (the fixture lock test uses a rollback-journal file held `EXCLUSIVE`; WAL readers don't block on a writer). Behaviour on Linux and macOS is covered only by CI on Ubuntu running the same fixture tests.
