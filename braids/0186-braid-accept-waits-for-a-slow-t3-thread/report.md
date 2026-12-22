# Report: braid accept waits for a slow T3 thread list

## What changed

- The T3 read of `braid accept`, `braid next`, `braid start` and `braid launch` now allows each `t3` call 120 s (was 30 s) and a try about 130 s (was 60 s); still two tries, and still a refusal when T3 doesn't answer. `src/board/timeout.ts` (`SLOW_CALL_TIMEOUT_MS`), `src/board/t3.ts` (`runT3Slow`, `t3RunnerWith`), `src/commands/coordinate.ts` (`t3Reach`, `T3_SLOW_LIMIT_MS`). The board's refresh and every other command keep their limits.
- Why this and not a per-item list: T3's `thread list` takes only `--project`, no filter (`t3 thread list --help`), and the signed-in MCP list is not used by this read; so the smallest fix is the longer limit (the brief's second option).
- A killed call's reason now names the timeout it had (120 s, not "30 s").
- Docs: `docs/cli.md` (`braid next`) and `docs/braids-format.md` (`braid next`) state the new limits.

## Verified

- The four commands get 120 s calls and a 130 s try; `status`, `list`, `clean` keep 30/60 s; a test's runner and limit win: new test in `test/done-accept-t3.test.ts` ("accept, next, start and launch give a slow thread list up to 2 minutes a call…").
- T3 that never answers still refuses, a running worker still blocks accept, a slow list with other items' threads still passes: the existing tests in `test/done-accept-t3.test.ts` pass unchanged (6 of 6 after the build).
- Gate `npm run verify` (quick, 132 suggested files plus the rest the picker chose): 1607 tests, 1607 pass, 0 fail, 20 min 49 s; output in `~/.braid/artifacts/agento/0186/gate.log`.

## Assumed or not checked

- The 52 s list time is the brief's hand timing in the other project; I couldn't repeat it here (the T3 CLI refuses a worktree shared by two projects, and this project's own list took 1 s). inferred: a call of 52 s fits the 120 s limit.
- The slow-list case is covered by the limits' values in a unit test, not by a 90 s fake list (a test of that length would be slow; the earlier tests exercise the limit mechanism with `t3Limit`).

## Impact

- docs: `braid next`'s T3 limits in `docs/cli.md` and `docs/braids-format.md`.
- components: `braid start` and `braid launch` read T3 with the longer limits too (a slow T3 makes it wait up to about 130 s per try before refusing); `braid status` and the board are unchanged (searched `runT3`, `T3_LIMIT_MS`, `t3Limit`: other uses keep the 30/60 s defaults).

For later items: none.
Needs the user: none.
