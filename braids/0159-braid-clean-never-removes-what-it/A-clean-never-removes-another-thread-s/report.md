# 0159/A: clean never removes another thread's folder

## What changed

- `braid clean` judges a recorded child's folder with one more keep rule (`othersOf` in `src/commands/clean.ts`), after `holder` (main checkout, this checkout, a running thread's checkout) and before any removal: it keeps a folder that is another record's folder (its own or the one it keeps), or that T3's thread list gives another thread, running or idle. The rule needs no answer about the record's own child, so an old record whose child T3 has forgotten no longer leads to the removal of the parent's checkout. When T3 can't be read every recorded folder is still kept, as before.
- T3's snapshot (`snapshotOf`, `src/board/t3.ts`) carries `checkouts`: one folder per thread, sorted by id, from the `worktreePath` of every thread of the project the list names, overridden by each running thread read; the CLI read and the signed-in read give the same list.
- `braid review` and `braid launch --child` (`recordChild` / `notOwn` in `src/commands/requests.ts`) refuse a worker or reviewer whose folder is the main checkout, the caller's own checkout, another recorded thread's folder or its parent's checkout, and record nothing. The error names what to do instead: `braid launch <id> --role research --child <thread>` for a shared researcher ("a shared researcher is no review") and `isolation: worktree` for a worker or reviewer. A child whose branch only is another's is still recorded with `kept`, as before. Researchers, sprinters and PM checkers are unchanged.
- Existing records are not rewritten; clean only refuses to act on them.

## Why

Leftovers 2026-11-26-wap4, -9ufl and -kw5d: an old record holding the parent's checkout could be removed once T3 had forgotten the child (the parent was found only through the child) or the parent was idle (`holder` only knew running threads), and `braid review` run for a shared researcher recorded the coordinator's checkout. The goal's rule: when in doubt, keep the folder and say why.

## Leftovers: re-checked on main, and the tests

All three were still open on main (log, `Measured:` 2026-12-12): five of the six new tests failed on main's build; the sixth pins the unchanged branch-only `kept` record.

| Leftover | Test (test/reviews.test.ts) | On main |
|---|---|---|
| 2026-11-26-wap4 | "wap4: an old record whose folder is another record's is never removed, though T3 has forgotten its child" | `would remove 0001/B: review thread …: checkout …t3-aaa and branch t3/aaa` |
| 2026-11-26-9ufl | "9ufl: an old record whose folder is an idle thread's checkout in T3's list is never removed, though T3 has forgotten its child" | `would remove 0001/B: review thread …: checkout …t3-par and branch t3/par` |
| 2026-11-26-kw5d | "kw5d: braid review run for a shared researcher from the coordinator's checkout is refused and names braid launch --role research" | recorded, no refusal |

The main checkout held by an old record was already kept on main ("clean never removes the main checkout, even when it is a recorded reviewer's folder"), as was a T3-unreadable run ("clean keeps the recorded reviewers' checkouts when T3 can't be read").

Write-time refusals: "braid review and braid launch --child refuse a child in the caller's, the main or its parent's checkout, and record nothing (0159/A)" and "braid review refuses a folder that is already another recorded thread's"; the same tests show a normal child's `t3-` checkout is still recorded (`recorded (checkout …t3-shared, branch t3/one)`).

The tests sit in `test/reviews.test.ts`, not `clean-leftovers` / `clean-sweep`: its fixtures (`mergedWithChildren`, the fake `t3`) already make merged items with T3-style child checkouts; the fake `t3` now also takes the rows `thread list` gives.

## Docs

- `docs/braids-format.md`: `braid review` (refusal, branch-only `kept`) and `braid clean` (the new keep cases): updated.
- `docs/cli.md`: the `braid review` row: updated. The `braid launch --child` row refers to `braid review`: unchanged.
- `docs/decisions.md`: D0159.1 added (amends 0081's rule that recorded such a child with `kept`).
- `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI help text: unchanged (they don't describe what a review record holds or clean's keep reasons).

## Open

- Gate duration: this machine was heavily loaded (about 80 node/git processes); single clean tests took 1–5 minutes. `test/reviews.test.ts` alone ran 44 minutes, the gate 58. One start-clean test failed locally from the load (see Assumed); CI decides.

For later items:
- `rest()`'s sweep of unrecorded `t3-*` checkouts checks the live list (running threads) but not idle threads in T3's list: an idle coordinator's own `t3-` checkout whose HEAD is pushed and merged could be swept. `checkouts` now makes that check cheap; 0159/B (guards) could add it.

Needs the user: none

## Impact

- components: the `braid` CLI: `braid clean` keeps more recorded folders (with a named reason); `braid review` and `braid launch --child` now exit with an error, recording nothing, for a worker or reviewer in another thread's folder (coordinators that ran `braid review` for a shared researcher get told to use `braid launch --role research --child`). Searched `rg "recordReview\(|recordChild\(|notOwn\(|occupied"`: `recordReview` has one caller (`recordChild`), `recordChild` is called by `reviewCommand` and `launch.ts`; `occupied` only by clean. The board writes no records.
- data: `.braid/reviews.json`: fewer bad records are written; existing ones are left as they are.
- docs: `docs/braids-format.md`, `docs/cli.md`, `docs/decisions.md` (D0159.1).
- client communication: none of the skills tell a coordinator to run `braid review` for a researcher; the error text itself names the right command.

## Verified

- Merged on CI evidence (the PM's decision, funny-cookie-4ny3, A): the local gate passed except start-clean's "still in use" test, which fails under load (leftover 2026-11-28-fvfr, which 0157 fixes); both CI verify jobs ran the full suite green on 4324a101.

- The three leftovers fail on main and pass here: log `Measured:` 2026-12-12 (main), and `node --test test/reviews.test.ts` on this branch: `ℹ tests 31, ℹ pass 31, ℹ fail 0` (duration 2622 s).
- Worker gate, `npm run verify -- -Tests` with test/clean-leftovers, clean-sweep, clean-request, clean-unreadable, clean-submodules, clean-large-index, launch, t3, sprinters, thread-check, start-clean, unreadable-other-items, writing-reads: docs-gate passed; `ℹ tests 127, pass 125, fail 2` (58 min). `launch.test.ts`'s `--child` test gave a worker and a reviewer one folder, now refused: fixture fixed (a folder per child). Re-run of launch + start-clean: `ℹ tests 32, pass 31, fail 1` (53 min); the one failure is below (log `Measured:` 2026-12-12).
- `test/board-t3-mcp.test.ts` (the signed-in snapshot equals the CLI one, after CI found `checkouts` differed): `ℹ tests 10, pass 10`.
- Re-run of the local failure, `npm run verify -- -Tests test/start-clean.test.ts` (2026-12-13, CPU load about 76%): docs-gate passed; `ℹ tests 14, pass 13, fail 1` (49 min). The one failure is again "clean says a worktree is still in use and keeps it": clean took 238 s to reach the folder, and the test's holder process lives 20 s. A first attempt was killed from outside after two passing tests (exit -1, no error in its output). Every other test the gate ran had already finished.
- CI on 4324a101: `verify (ubuntu-latest)` pass (3m42s) and `verify (windows-latest)` pass (16m3s), run 49045350828. CI runs the full suite, start-clean's "still in use" test included, and it passes on Windows there.- Test set: the picker suggested 108 of 143 files, nearly all by import alone. Kept: every `clean-*` test, launch, start-clean (spawn the clean and launch paths), t3 (the snapshot's new field), sprinters and thread-check (record children), unreadable-other-items and writing-reads (call clean); reviews.test.ts ran on its own (above). Dropped: the request, board, trace and stats tests that import requests.ts, t3.ts or clean.ts but never record a child or run clean.

## Assumed or not checked

- inferred: start-clean's "clean says a worktree is still in use and keeps it" fails here from machine load, not this change: its helper process holds the folder for 20 s, but clean took 196 s and 285 s to reach it on this machine, and the item-worktree path it tests is unchanged. CI on Windows is the check.

- inferred: the sign-in (MCP) read's `named` and `known` rows carry `worktreePath` as `t3_thread_list` gives it (src/t3/live.ts reads the same field); only the CLI read is covered by the new tests.
