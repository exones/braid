**What `tokenUsage` covers (fix round 2, from T3's public source, pingdotgg/t3code, `packages/contracts`, `apps/server/src/provider/*TurnTokenUsage.ts`; no real database):** a provider turn holds two usage objects. `tokenUsage` is the live snapshot of the context window after the turn's newest model call: `usedTokens` is the context size and `inputTokens` is about that one call's context, not a sum over the turn's calls, so on its own it undercounts a turn. `turnTokenUsage` (`usageStatus` complete, partial or unavailable) is the turn's total over the main agent's calls (Codex accumulates the deltas of the thread totals, Claude and the others fill it too); its `inputTokens` includes cache reads and writes and its `outputTokens` includes the `reasoningTokens` subset (the contract comment says so). So `braid usage` now sums `turnTokenUsage` where T3 has it, falls back to `tokenUsage` (the last call) otherwise and marks that thread `[last call only]`; it calls the share an estimate in the output, `--help` and `docs/cli.md`, and says `--source claude` is the exact view for Claude. Subagent work is outside `turnTokenUsage` (`hasSubagents`).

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

- Targeted tests: `node --test test/usage-t3.test.ts test/usage.test.ts` gives 27 tests, 27 pass, 0 fail. The T3 fixtures now have the shapes the live check showed: input includes the cached part, a per-turn total larger than the last call, a context window on the turn, delegated-task thread ids percent-encoded once and twice inside the provider thread id. Fix round 2 cases: context from the turn then from the provider thread, titles through once- and twice-encoded ids and the decoded id as a label, uncached input arithmetic, per-turn totals against `[last call only]`, 6000 rows outside the window with 10 inside and a recent table `updated_at` on every row (no cap message), exactly 5000 rows in the window (not capped) and 5001 (capped, stderr and total line). The window test fails when the SQL time filter is replaced by an unfiltered scan, and passes with it.
- One run on a fixture (made-up ids, never the real database), `BRAID_T3_DB=<fixture> braid usage`:
  ```
  source: T3 local database (temporary until T3 exposes usage; may break with a T3 update)
  T3 usage since 2026-12-02T13:54:48.353Z (the share is an estimate: tokens are T3's per-turn totals where T3 has them, else the turn's last call, which undercounts; weights cached 0.1, uncached in 1, out 5, reasoning is part of out; "!" = context now over 300k; --source claude is the exact view for Claude)
     ~86.4%     1 turns  context now 292k / 1000k  in 20k cached 880k out 2.5k (reasoning 0)  cache ttl 1h warm  claude-test model-a  Made-up delegated worker
     ~13.6%     1 turns  context now 51k / 1000k  in 10k cached 40k out 1.0k (reasoning 800)  cache ttl 5m warm  codex-test model-b  pt-b  [last call only]  [short cache: waits over 5m re-cache the whole context]
  total: 2 threads, 2 turns, in 30k cached 920k out 3.5k (reasoning 800)
  ```
  With a missing database, `auto` prints `T3 usage unavailable: database file not found` on stderr and the transcript output; `--source t3` prints the same and exits 1 (tests).
- The gate after fix round 2: `npm run verify` exit 0, `ℹ tests 1071, pass 1070, fail 0, skipped 1` (the count includes the tests merged from `main`).

## Assumed or not checked

- assumed: the real payload keys named in T3's public contracts (`turnTokenUsage`, `tokenUsage`, `startedAt`, `completedAt`, `providerThreadId`, `runAttemptId`, `model`, `providerInstanceId`); the PM's live check confirmed `tokenUsage` fields, `providerThreadId` and the id encoding. `providerInstanceId` and `turnTokenUsage` on the real rows were not seen by me; without `turnTokenUsage` a thread is marked `[last call only]`, so the output stays honest.
- assumed: the thread title table `orchestration_v2_projection_threads` carries the app thread id as `threadId`, `id` or an id-like column (`thread_id`, `id`) and the title as `title` in its payload; the PM's live check saw titles for some rows. Titles and ids are compared after percent-decoding to a stable form, so one thread matches however often it was encoded.
- assumed: the turn's time is `tokenUsage.updatedAt`, else `completedAt`, else `startedAt` (ISO text, compared as text in SQL); a turn with none of them is not read. The table's own `updated_at`, if any, is no longer used (a projection rebuild can set it on every row).
- not checked: the unit of `promptCacheTtlMs` beyond the contract (positive int, ms) and Cursor and OpenCode turns' `turnTokenUsage` contents; WAL reads while T3 itself writes (the fixture lock test holds `BEGIN IMMEDIATE` on a WAL file, not T3's own load). Behaviour on Linux and macOS is covered only by CI.
