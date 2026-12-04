# 0104/C report: size valve

## What changed

- **`limits:` keys** (`src/braids/limits.ts`): `thread-items` (whole number, 100 or more, default 3000), `handoff-context` (whole tokens, 1000 or more, default 300000) and `handoff-idle` (minutes 1 to 59, default 45: below the 60-minute cache life). The rules moved into one table keyed by the spelling in `BRAID.md`; a bad value names its key as before.
- **Item count** (`src/board/t3.ts`): `snapshotOf` keeps each listed thread's `itemCount` as `sizes`, for the CLI and the MCP read alike.
- **Usage source** (`src/usage/t3db.ts`): each thread also carries `appIds` (the app thread ids its turns name, percent-decoded) and `lastAt` (its newest turn). `braid usage --json` leaves `appIds` out, so its output only gains `lastAt`.
- **The valve** (`src/board/valve.ts`, new; reworked from #438's): both triggers, the mark, the safe moment, the ask, the restart and the memory, as `docs/board.md` "Long threads" describes. It runs as a board step after the nudger (`src/commands/board.ts`), so only with the limits pause on. The ask goes through the notice gate as the nudge's does, and its text names the limits instead of the live numbers, so the gate can tell the same notice apart at the next refresh. The restart goes over MCP: `t3_thread_send` with `freshContext: true`, `mode: "queue"`, and the hand-off reference's resume text.
- **Hand-off lookup** (`src/commands/handoff.ts`): `newestHandoff(root, n)` returns the file name `braid handoff` prints, for the valve. A PM's newest hand-off comes from `git ls-tree <plan ref>:pm/<slug>/handoffs`.
- **The mark** on the card and the programme card (`long`, `web/src/App.tsx`): a violet status line.

## Why

Bounded coordinator and PM threads, and no large context re-read uncached after its cache expires. The user's figures are in the brief. #438's review is avoided: the valve waits for nothing within the refresh; the restart needs a hand-off newer than the ask, never a grown count alone (pinned by a test).

## Path taken

- The restart is on: the board's MCP client sees `freshContext` on `t3_thread_send` (log, Found:). Signed out, nothing restarts. The ask then tells the thread to open the fresh-session request, and the mark says to start it by hand.
- **Ask and restart.** The ask tells a coordinator to open **no** fresh-session request when the board will restart it, and to tell the PM only that the hand-off was written. Without that, the PM could start the same fresh session a second time. As a backstop, a thread whose context fell to under half after the ask counts as already restarted ("seen fresh"), and the board doesn't restart it. The usage read is cached for a minute, so right before the restart the valve reads it again past the cache: a thread the PM started fresh within that minute is recorded as restarted and not started a second time.
- **Missing hand-off.** No newer hand-off means no restart. Two minutes after the ask, with the thread idle, the mark says `hand-off missing`.
- **Memory.** `.braid/broke.json` holds the valve's state, one key `valve <thread>` with a JSON value, as the brief asks (the nudge's memory). The signals' commit leaves keys it doesn't own alone.

## Validation

`npm run verify -- -Tests <20 files>` passed: 241 tests, 0 failing, in 248 s. The picker suggested every test because `web/src/App.tsx` is unclassified. Following `BRAID.md`, I ran an explicit set instead of the full suite:

- **New:** `board-valve`.
- **Changed modules and their users:** `limits` and `board-limits` (limits parsing), `board-steer` (`resumeGap` through the new rule table), `board-t3-mcp`, `board-cheaper-reads`, `board-stop`, `board-acting` and `board` (`snapshotOf`), `usage-t3` and `usage` (t3db and `braid usage`), `board-projects`, `board-async`, `board-snapshot`, `board-tree`, `board-answer`, `coordinate` and `readiness` (`repoSources` and `runBoard`), `board-nudge` (the shared `broke.json`), and `branch-only` (`handoff.ts`).
- **Dropped:** everything else, which these changes don't reach.

The test suite was checked against a known bad case: with the restart's safety condition removed from the built `valve.js`, the restart test fails (1 of 18).

Follow-up (CI): `test/git-pin.test.ts` (from `main`) requires every test file that makes temp folders or runs git to import `./support/git-pin.ts`. Three lacked it: `board-valve` (this strand), and `board-fix-coordinator` and `pr-wait` (from 0104/A and 0104/B, already on the braid branch). The coordinator had this PR take all three; each now imports the pin first. Gate for `git-pin`, `board-fix-coordinator`, `pr-wait` and `board-valve`: 44 pass, 0 fail, 60 s.

Follow-up (review at 9879c875, nothing blocking): four suggestions taken in one round.

- `docs/board.md` "The read over MCP" now names the restart as the one send over MCP. The quoted `--no-pause` start line and the board help in `src/cli.ts` now name the hand-off asks.
- New tests: no restart while the braid is paused or the PM is held (or running).
- Before the restart, the usage is read again past its 60-second cache (`UsageSource(true)`), with a test. With the re-read removed from the built file, that test fails (19 pass, 1 fail).
- The restart test now also checks `mode: "queue"`.

Suggestion 3 (`usageIndex` keyed by every `appThreadIds` level) is not a bug, as far as I can tell. The extra keys are provider-thread and run-attempt strings that never equal a board thread id. The app id slice is the thread's own id, compared after decoding, so two threads can't share it. Left for the inbox as the coordinator said.

Gate for `board-valve`, `git-pin`, `board-projects`, `board-async`, `board-address` and `cli` (the board's runners and its help): 59 pass, 0 fail, 59 s.

## Docs

- Updated: `docs/board.md` (new "Long threads" section; the exceptions line; "The read over MCP"; the quoted `--no-pause` start line), `src/cli.ts` (the board help names the hand-off asks), `docs/cli.md` (the `limits:` block; `--no-pause` turns off the hand-off asks too), `docs/getting-started.md` and `docs/braids-format.md` (the `limits` keys), `README.md` (a feature line), `docs/decisions.md` (D0104.3).
- Unchanged: `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`. The CLI help text doesn't list the board's steps, apart from the `--no-pause` start line in `src/commands/board.ts`, which I updated.

## Open

- The decision is numbered D0104.3 so it doesn't collide with sibling strands. Renumber it at merge if the braid already uses that number.
- `BRAID.md` isn't edited. The lines to add, if the user wants the keys written out (they are the defaults anyway):

  ```yaml
  limits:
    thread-items: 3000
    handoff-context: 300000
    handoff-idle: 45
  ```

For later items: 0104/E (skill text). The hand-off reference says the PM starts the fresh session. With a signed-in board doing it, the reference should say: when the board asked for the hand-off, open no fresh-session request and don't start the session; the board does. The board's message already says so, but the skill should agree.
Needs the user: none

## Verified

- T3's API: `t3_thread_send` takes `freshContext`; `itemCount` is in the output of `t3_thread_list` and `t3_thread_read`; t3db maps an app thread to its turns with `contextNow`, `cacheTtlMs` and `cacheWarm`. Proof: the log entry `Found:` of 2026-12-04 (tools/list over the board's sign-in, a read of this worker's own thread, a t3db read printing only this thread's row: contextNow 112051, cacheTtlMs 3600000, cacheWarm true).
- The mark below, at and past the limit, the defaults, a `BRAID.md` value and bad values refused by key: `test/board-valve.test.ts` "the mark: …" and "a PM thread past the limit …", `test/limits.test.ts` "the size valve's limits …".
- The cache trigger's cases (under and over the context, under and over the idle time, warm, cold, unknown expiry, no usage): `test/board-valve.test.ts` "the cache trigger: …" (two tests).
- The safe moment (each condition alone withholds; an open request blocks the size trigger only; the PM's conditions), once per crossing, a failed send recording nothing, a second board skipping: `test/board-valve.test.ts`, the five tests from "the safe moment: …" to "a second board …".
- No restart without a newer hand-off (mark says missing); the restart with one (`freshContext: true`, the resume text, once; a new crossing counts from it); the PM's restart; a failed restart; signed out; started fresh elsewhere; no restart while paused, held or running; the uncached re-read before the restart; `mode: "queue"`: `test/board-valve.test.ts`, the seven restart tests.
- The suite catches a broken restart rule: the safety condition removed from the built `dist/board/valve.js` makes "the restart with a newer hand-off …" fail (17 pass, 1 fail); the build was then restored.
- The git-pin rule: `npm run verify -- -Tests test/git-pin.test.ts,test/board-fix-coordinator.test.ts,test/pr-wait.test.ts,test/board-valve.test.ts` exit 0: `ℹ tests 44`, `ℹ pass 44`, `ℹ fail 0`.
- The re-read before the restart is pinned: with it removed from the built `dist/board/valve.js`, "right before the restart the usage is read past its cache …" fails (19 pass, 1 fail); rebuilt after.
- The review round: `npm run verify -- -Tests test/board-valve.test.ts,test/git-pin.test.ts,test/board-projects.test.ts,test/board-async.test.ts,test/board-address.test.ts,test/cli.test.ts` exit 0: `ℹ tests 59`, `ℹ pass 59`, `ℹ fail 0`.
- The gate: `npm run verify -- -Tests …` (20 files) exit 0 in 248 s: `ℹ tests 241`, `ℹ pass 241`, `ℹ fail 0`, leak check clean.

## Assumed or not checked

- assumed: the signed-out read (`t3 thread list --json`) carries `itemCount` as the MCP list does. Not read, because it would list other threads. Without it, the size mark and trigger stay off while signed out, and nothing breaks.
- inferred: over MCP, an idle thread's item count can be up to 5 minutes old (the full list is read every 5 minutes). Fine for a 3000-item limit.
- assumed: a real live run of the restart against a real coordinator. Not tried: the brief forbids sending to real threads. The fake MCP client checks the call's shape.
- inferred: CI runs the full suite on the PR, including `web/` typecheck and build. Both passed locally within the gate.

## Impact

- `src/braids/limits.ts` `readLimits` and `DEFAULT_LIMITS`: used by the provider pause (`src/board/limits.ts`), the steerer (`resumeGap`) and `braid limits`. They get three more fields. The existing keys parse as before, including `resumeGap` (pinned by `limits.test.ts` and `board-steer.test.ts`), and the error for an unknown key lists the new keys.
- `src/board/t3.ts` `snapshotOf`: used by the CLI and MCP reads. It adds `sizes`; nothing else changes.
- `src/usage/t3db.ts` `T3Thread`: used by `braid usage`. It adds `appIds` (dropped from `--json`) and `lastAt` (shown in `--json`).
- `.braid/broke.json` (the alarm clock of the nudge, the wakes and the broke alarms): gains `valve <thread>` keys. The signals' commit writes the keys it read back unchanged, and the nudge reads only its own keys.
- `src/commands/board.ts`: `repoSources` takes an optional usage source (default: none, so tests never read T3's database). `Runners.usage` is new: a real run reads T3's database, and a run with an injected `t3` reads nothing. `limitsLine` names the hand-off asks.
- `src/commands/handoff.ts`: `braid handoff` behaves the same; `newestHandoff` is a new export.
- `test/board-fix-coordinator.test.ts`, `test/pr-wait.test.ts` (0104/A and 0104/B): import the git pin. Their tests are unchanged.
