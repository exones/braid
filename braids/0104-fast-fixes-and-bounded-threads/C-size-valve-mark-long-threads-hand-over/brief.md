---
id: '0104/C'
title: "Size valve: mark long threads, hand over at a safe moment"
status: To Do
labels: ["kind:story", "tier:L"]
dependencies: []
order: 30
---

## Goal

Long coordinator and PM threads are bounded, not reset at every step, and a large context never re-reads its whole history uncached. The board has two triggers for a coordinator or PM thread:

- **Size:** the thread is past `limits.thread-items` (T3 item count, default 3000): its card shows a mark with the count and the limit.
- **Cache:** the thread's context is large (`limits.handoff-context`, default 300k tokens) and it has been idle for `limits.handoff-idle` (default 45 minutes) while its prompt cache is still warm.

Either trigger, at a safe moment, sends the thread one message: write your hand-off now, then continue in a fresh context. Once the hand-off is written, the board starts the thread again in a fresh context (`t3_thread_send` with `freshContext: true`) with the resume message, where T3's API allows it; otherwise it only marks and messages.

Why the cache trigger (the user's decision, 2026-12-04): another programme spent 4% of the weekly usage in 2 hours because coordinators with 400-840k-token contexts woke after their prompt cache expired and re-read everything uncached. Checked by the PM: the cache expiry slides (every turn refreshes it) and lasts 1 hour after the last activity; a cached read costs 1/20 of an uncached one on Opus 5.5; the 1-hour TTL can't be lengthened. So a large idle thread hands off before the hour runs out.

Expected size: about 700 lines in 10 files.

## Start here

- **#438 (one-shot experiment, closed) as a reference, not a merge:** branch `experiment/one-shot-fast-fixes` at 1abd9349 (`git show origin/experiment/one-shot-fast-fixes:<path>`). Start from `src/board/valve.ts` and its 7 tests in `test/board-valve.test.ts`, and the T3 item-count read in `src/board/t3.ts`; take its board and web bits (`src/board/model.ts`, `programme.ts`, `feed.ts`, `web/src/App.tsx`, `src/braids/limits.ts`) only where they fit this brief. Avoid what its review found (see "Already decided").
- `src/usage/t3db.ts` (on `main`, from #448; the braid branch has it once `main` is merged in): reads T3's local state database read-only and gives per thread `contextNow`, `cacheTtlMs` and `cacheWarm` (the newest turn's `promptCacheExpiresAt` against now). It is the context-size and cache source; reuse it, don't read T3's database a second way.
- `src/board/nudge.ts`: the stall nudge: its conditions (idle, nothing asked, no agent running, no hold), its alarm-clock memory in `.braid/broke.json`, and send first, record after. The safe moment has the same shape.
- `src/board/t3-mcp.ts` and `src/board/t3.ts`: how the board reads threads (`t3_thread_list`, `t3_thread_read`) and which fields it keeps.
- `src/braids/limits.ts`: the `limits:` keys of `BRAID.md` and their parsing; `thread-items`, `handoff-context` and `handoff-idle` join them.
- `src/commands/handoff.ts` (`braid handoff <n>`, #460): finds the newest hand-off of a braid wherever it lives; the evidence that a hand-off was written.
- `src/board/model.ts`, `src/board/programme.ts`: coordinator and PM threads per card and their stall state.
- `docs/board.md` ("Nudges", "Broke", "Provider limits", "The read over MCP").

## Change

- **Find out first** what T3 gives: where a thread's item count comes from (#438 read `itemCount`; confirm it), that the board's MCP client sees `freshContext` on `t3_thread_send` (the tool schemas over MCP `tools/list`), and that `src/usage/t3db.ts` maps a coordinator's or PM's T3 thread to its provider turns (context size, cache expiry). A read-only `t3_thread_read` of the worker's own thread is allowed, to see the response shape; never read, send to or change any other real thread. Log the finding (`Found:`) with what was read, before building.
- `limits.thread-items` (default 3000), `limits.handoff-context` (tokens, default 300000) and `limits.handoff-idle` (minutes, default 45, below the 60-minute cache life) in the `limits:` block of `BRAID.md`, parsed and validated like the other keys.
- **Size trigger:** the board reads the item count of each coordinator and PM thread it shows (from data it already fetches where T3 gives it there, else one cheap read per thread), and a card whose thread is past the limit shows a mark with the count and the limit.
- **Cache trigger:** the board reads each coordinator's and PM's context size and cache state from the `t3db` source; a thread at or over `handoff-context` whose last activity is at least `handoff-idle` ago and whose cache is still warm (expiry after now) triggers. A cold cache (or no expiry known) doesn't trigger: the message itself would then re-read the context uncached. The card shows the context size when the trigger is on.
- **The safe moment:** the thread is idle, none of its children runs, and it isn't held or paused. For the size trigger it also has no open request; for the cache trigger an open request it asked (waiting on the user or the PM) doesn't block: that is the case to hand off, and the fresh session finds the request in its hand-off. When a trigger is on and the moment comes, the board sends one message (write your hand-off as the hand-off reference says, then continue in a fresh context) and records it in the alarm-clock memory, so it is sent once per crossing; again only after a fresh session (the count or context dropped) and a new crossing.
- **The restart, on evidence:** the board starts the thread fresh (`freshContext: true`, first message: the resume text of the hand-off reference, naming `braid handoff <n>`) only when a hand-off newer than the board's message exists (for a coordinator `braid handoff <n>`'s newest file; for a PM its plan branch's `pm/<slug>/handoffs/`) and the thread is idle again. No newer hand-off: no restart, the mark stays, and the card says the hand-off is missing. Without `freshContext` in the MCP client: no restart; the report says what T3 allows.
- Tests with a fake T3 runner and a fake usage source only: the mark (below, at and past the limit; defaults and `BRAID.md` values; a bad value refused with the key named); the cache trigger (under and over the context size, under and over the idle time, warm, cold, expiry unknown); the safe-moment rule (each condition alone withholds the send; an open request blocks the size trigger but not the cache trigger); once per crossing; a failed send records nothing; a second board skips what the first recorded; no restart without a newer hand-off; the restart with one.
- `docs/board.md`: a section for the valve, both triggers; the place where `limits:` keys are documented.
- Shared: the board's stall conditions and alarm-clock memory (src/board/nudge.ts), used by the stall nudges, wakes and reminders of every braid; the `limits:` parsing of `BRAID.md`, used by the provider pause; `src/usage/t3db.ts`, used by `braid usage`.

## Already decided

- **The cache trigger is in scope** (the user, 2026-12-04, through the PM): the figures and checks are in the Goal. Its keys and defaults are `limits.handoff-context` (about 300k tokens) and `limits.handoff-idle` (about 45 minutes, before the 1-hour expiry).
- **#438's review (2026-12-02, 0 blocking, 3 should-fix) is avoided:** (1) no blocking wait in a coordinator or the board: the board's valve acts per refresh, never waits in the foreground (a hold must not queue behind it); (2) no agent instruction that depends on a long tool wait without a timeout (skill text is 0104/E's); (3) no fresh-session restart on "item count grew" alone: the restart needs a newer hand-off on record (above), and a test pins that a failed or missing hand-off turn causes no restart. Its nits too: docs/board.md updated for the restart.
- `t3_thread_send` takes `freshContext` ("Start a new provider session without the thread's earlier context, like /clear. Never steers."), seen in the agent's tool schema 2026-12-02; check that the board's MCP client sees the same parameter before relying on it.
- Default 3000 items; the key is `limits.thread-items`. `BRAID.md` itself is not edited (the final report proposes the lines).
- The safe moment reuses the nudge's stall conditions and memory; one message per crossing.
- Known long waits (a hold, a long run, an overnight wait) are the agent's own rule in the skills: hand off before the wait (0104/E). This strand's message says what to do in one or two lines.
- Tests use a fake T3 runner, a fake usage source and a temporary `.braid/`; never port 7800, the real `~/.braid`, T3's real database, real threads or the secret store.
- Tier L: the board sends messages into agent threads on its own and restarts sessions (recovery behaviour). Failure modes to test: a send that fails (nothing recorded, retried next refresh), two boards of one project (the file is read again right before the send, as the nudge does), a thread that never writes its hand-off (no restart, the mark stays), a count or usage T3 doesn't report (no trigger, no message, the report says so).

## Out of scope

- Fresh sessions at every step; resets of worker or reviewer threads.
- Skill text (0104/E).
- Lengthening the cache TTL (not possible).

## Plan

1. `src/braids/limits.ts`: `thread-items` (whole number, 100 or more, default 3000), `handoff-context` (whole tokens, 1000 or more, default 300000) and `handoff-idle` (minutes, 1 to 59, default 45: below the cache life) join the `limits:` keys; a bad value names its key.
2. `src/board/t3.ts`: keep `itemCount` of every listed thread as `sizes` (CLI and MCP read share `snapshotOf`).
3. `src/usage/t3db.ts`: each thread also gives `appIds` (the T3 app thread ids its turns name, stabilised) and `lastAt` (its newest turn); `usage` stays as it is for `braid usage`.
4. `src/board/valve.ts` (from #438's, reworked): both triggers; the safe moment (the nudge's conditions: not running, no child running, not held or paused, no usage-limit failure; an open request of its own blocks the size trigger only); the memory is `.braid/broke.json` (key `valve <thread>`, one JSON value: when asked, by which trigger, the item count and context then, the newest hand-off then, and when restarted), re-read right before each send; send first, record after. Restart only when a hand-off newer than the ask is on record (coordinator: `braid handoff`'s lookup, exported from `src/commands/handoff.ts`; PM: `pm/<slug>/handoffs/` on its plan ref), the thread is idle, none of its children runs, it isn't held, and the board is signed in to T3 (MCP `t3_thread_send` with `freshContext: true`, `mode: queue`). A thread restarted elsewhere (its context dropped to under half) counts as restarted, so the board never restarts it twice.
5. The mark on the card (`long` on a braid card and a programme) for either trigger and for a pending hand-off (asked at, missing, waiting for a sign-in); `web/src/App.tsx` shows it.
6. `src/commands/board.ts`: the valve after the nudger; the usage read cached for a minute; the mark through `Sources`.
7. Tests in `test/board-valve.test.ts` and `test/limits.test.ts` with a fake runner, a fake MCP client, a fake usage source and a temporary `.braid/`.
8. `docs/board.md` (a "Long threads" section; the `limits:` keys), `docs/cli.md` if it lists the board's steps, the decisions record.

## Completion

- [x] The report says what T3's API allows: where a thread's item count and its context size and cache expiry come from, and whether the board can start a session fresh, with the tool names and the schema or response read
  Proof: a `Found:` log entry with what was read, quoted in report.md's Verified section; `assumed:` for anything not seen.
- [x] A card whose coordinator or PM thread is past `limits.thread-items` (default 3000) shows the mark with count and limit
  Proof: board tests at and past the limit, with the default and a `BRAID.md` value; a bad value is refused with the key named.
- [x] A coordinator or PM thread at or over `limits.handoff-context` (default 300k), idle for `limits.handoff-idle` (default 45 min) with a warm cache, gets the hand-off message; a cold or unknown cache, a smaller context or a shorter idle doesn't
  Proof: one test per case with a fake usage source; a bad value of either key is refused with the key named.
- [x] At a safe moment the board sends the hand-off message once per crossing, and never while the thread runs, has a running child, or is held or paused; an open request withholds it for the size trigger only
  Proof: one test per blocking condition (send withheld), one for the open request under each trigger, one for the send, one for no second send, one for a failed send recording nothing, one for a second board skipping what the first recorded; all with a fake T3 runner.
- [x] The board starts the thread fresh only after a hand-off newer than its message exists, where T3 allows it; otherwise it only marks and messages
  Proof: a test with no newer hand-off (no restart, the mark stays), one with it (`t3_thread_send` with `freshContext: true` and the resume text, through the fake runner); the report names the path taken and why.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Verified and Assumed or not checked sections
  Proof: report.md in the PR.
