---
id: '0110'
title: "braid usage reads T3 for all providers (temporary)"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: main
---

## Goal

A fast-lane fix for the PM (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), building on 0107 (braid usage shows heavy sessions, merged). **Cause:** `braid usage` reads only Claude Code's transcripts, so Codex and Cursor agents are invisible to it. T3, the desktop orchestrator every agent runs in, records usage per thread and per turn for every provider in one format. On 2026-12-03 the user decided to read it as a **temporary solution, clearly marked as such**, until T3 exposes it officially (the user supports the public idea https://github.com/pingdotgg/t3code/discussions/13073).

What T3 holds, in one shape for every provider:

- per provider thread: `contextUsage: {usedTokens, maxTokens}`;
- per provider turn: `tokenUsage: {usedTokens, maxTokens, inputTokens, cachedInputTokens, outputTokens, reasoningOutputTokens, promptCacheTtlMs, promptCacheExpiresAt, updatedAt}`, plus `model` and status.

The PM found these read-only in T3's local database, `~/.t3/userdata/statev2.sqlite` (SQLite, about 3 GB, WAL mode), in the `payload_json` column of the tables `orchestration_v2_projection_provider_turns` and `orchestration_v2_projection_provider_threads`. The link to the app (T3) thread is in the payload: `runAttemptId` and `providerThreadId` contain the app thread id. The thread title is also in T3's state.

Expected size: about 400 lines in 6-8 files, tests included.

## Start here

- `src/commands/usage.ts` and `src/usage/transcripts.ts`: today's command (0107), its options and output.
- `src/t3mcp/client.ts` and `docs/board.md`: the board's direct T3 client from 0080 (the board talks to T3 directly), and `src/t3/` (sign-in, settings).
- `src/cli.ts`: the command's usage line and help.
- `docs/cli.md`, `docs/decisions.md` (the Numbering paragraph's form for a decision entry).

## Change

1. **Official source first.** Check whether T3's API as the board uses it (its MCP tools), the T3 MCP tools available to agents, or the `t3` CLI already return per-thread `contextUsage` or per-run `tokenUsage` (T3's UI shows "Context 282k / 1m" per thread). Check by reading the tool list and schemas and braid's client code; don't call tools that change anything, and don't read real thread data beyond one schema or a tool listing. **If one does, use it, skip step 2, and say so prominently at the top of report.md.**
2. **Otherwise, read the database read-only**, all in one new module (for example `src/usage/t3db.ts`), so removing it later is one deletion plus the call site:
   - The path is `BRAID_T3_DB` when set (tests use it), else `<os.homedir()>/.t3/userdata/statev2.sqlite`.
   - Use `node:sqlite` (Node 26 ships it; no new dependency). Open read-only (`readOnly: true`, or a `file:...?mode=ro` URI), never write, never take a write lock, never VACUUM or checkpoint. A short busy timeout (about 2 s).
   - Query only turns updated since `--since`, newest first, with a row cap (for example 5000). Parse only the fields above from `payload_json`; first check what columns the tables have (an `updated_at`-like column to filter on in SQL is better than parsing every payload).
   - If the file, the tables or the fields are missing or changed, or the database is locked or busy, print `T3 usage unavailable: <reason>` on stderr and fall back to the Claude transcripts. Never crash.
   - A code comment at the module's top: temporary, why, what replaces it, when to remove, the discussion link.
3. **What `braid usage` shows from T3**, one line per T3 thread, labelled by its title: provider and model; turns in the window; tokens by kind (input, cached input, output, reasoning); context now (`contextUsage.usedTokens` / `maxTokens`); its share of the window; the prompt-cache TTL and whether the cache is warm now (`promptCacheExpiresAt` after now); a flag on context over 300k (as 0107 does). A total line at the end. `--top`, `--since` and `--json` work as today.
   - `--source auto|t3|claude`, default `auto` (t3 when available, else claude). `--source t3` when T3 is unavailable prints the reason and exits non-zero. `--source claude` is today's output, unchanged.
   - The **first output line** states the source, for T3: `source: T3 local database (temporary until T3 exposes usage; may break with a T3 update)`; for Claude: `source: Claude Code transcripts`. In `--json`, a `source` field.
4. **Temporary, marked in every place a reader meets it:** the first output line; `--help` and the usage line; `docs/cli.md`; the module's top comment; a new `docs/decisions.md` entry in the Numbering paragraph's form: it is temporary, why, what replaces it, and when to remove it (when T3 exposes per-thread usage through its API, MCP or CLI), with the discussion link.

## Already decided

- Read-only, always. Nothing written, nothing sent.
- Nothing personal in code, fixtures, docs or commits: no user names, machine or tailnet names, local paths, emails or private project names. Made-up ids.
- Tests **never** open the real `~/.t3`, `~/.claude`, `~/.braid`, port 7800, real T3 threads or drive F:. Nobody but the PM's own live check reads the real T3 database: the worker doesn't run `braid usage` against it either.
- Run only the targeted tests for what you changed, plus the gate before the PR; CI runs the full suite. Long commands in the foreground with a long tool timeout, output to a file, read only the summary and failures.

## Out of scope

- Writing anything to T3; asking T3 for a new API; Codex or Cursor transcripts on disk; the board.

## Completion

- [x] `braid usage` reads T3's per-thread usage for all providers (the official source if one exists, else the database read-only) and shows per thread: title, provider and model, turns, tokens by kind, context now and max, share, cache TTL and warm, the >300k flag; `--source auto|t3|claude` works and the first line names the source; a missing, changed or locked database falls back to the transcripts with `T3 usage unavailable: <reason>` and never crashes
  Proof: a test file (for example `test/usage-t3.test.ts`) with a fixture SQLite database built in a temp folder with the same tables and payload shape: the normal case, a changed or missing field, a missing table or file, and a locked or busy database (another connection holding a write lock); one run against the fixture, its output in report.md's Verified section.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, with the temporary marking in `--help`, `docs/cli.md`, the module comment and a `docs/decisions.md` entry, or report.md says why one is not affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written with the Impact, Verified and Assumed or not checked sections, and step 1's finding (official source or not) prominent; a surprises-only log in the same PR
  Proof: report.md and the log in the PR.

## Plan

1. Official source: checked the T3 MCP tool list and schemas (thread list and read, environment read), braid's own T3 client and docs, and the `t3` CLI (not installed here). None exposes contextUsage or tokenUsage, so the database route.
2. `src/usage/t3db.ts` (temporary, marked): read-only `node:sqlite`, 2 s busy timeout, row cap 5000, finds the time column with `PRAGMA table_info`, parses only the named payload fields, returns threads or an unavailable reason.
3. `src/commands/usage.ts`: `--source auto|t3|claude`, the first line names the source, T3 rendering and `--json` (`source` field), fallback to transcripts with `T3 usage unavailable: <reason>` on stderr.
4. Tests in `test/usage-t3.test.ts` on a temp fixture database; the existing usage tests point at a missing database. Docs: `docs/cli.md`, the help in `src/cli.ts`, `docs/decisions.md` (D0110.1) and its history line.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane: one worker, one reviewer, at most 2 fix rounds. Never merge; merging into main is the user's call.
