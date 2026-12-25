# 0199 report

## What changed

- A hold or pause no longer keeps an answer or a dismissal from the PM's thread: one rule (`isPm` in `src/board/wake.ts`), used by the page's send and by the refresh. The PM is the asker of its own request and the follower of one it forwarded or whose answer the user changed; a coordinator's request whose asking thread is the PM's also counts.
- The coordinator, workers and reviewers of a held braid hear it when the hold ends, as before. Condition wakes and nudges are unchanged.
- The follower's line says `the asker <thread> does not have it yet (its braid is held or paused)` instead of `has it too` while the asker's wake is held.
- The record's "answer not delivered" text on the page says, for a held braid, that the PM was told and who hears it when the braid resumes.
- Why: a PM asked whether to go on with a held braid, and the answer that would have ended the hold waited for the hold to end.

## Validation

- Tests alone first ([red run](https://github.com/exones/braid/actions/runs/51796155990/job/160128584181), head `4e4165f7`): Ubuntu ran 3115 tests, 4 failed, and they are the four new ones in `test/board-wake-delivery.test.ts`.
- The [run at `ab98b1f1`](https://github.com/exones/braid/actions/runs/51799330135/job/160138609024) was red on Ubuntu: 3116 tests, 3 failed. All three were faults of the tests: two new ones made a hold with `by: "user"`, which the hold reader drops, so the braid was never held; `test/board-notices.test.ts` still demanded silence towards the PM. The product code did not change for them.
- The CI run of those test fixes was not finished when this report was written.

## Docs

- Updated: `docs/board.md` ("Wakes"), `docs/decisions.md` (D0199.1) and its log, the comment at the top of `wake.ts`.
- Checked, nothing untrue: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text (searched for held, paused and resumes).

## Open

- The `First run` workflow's macOS job was cancelled on this PR's test-only head, and on `main` at the merge of #809: GitHub says no hosted runner picked it up. It is not from this change.

For later items:

- A condition wake the PM asked for (`time:`, `pr:`, `braid:`) still waits while the braid is held. The same rule would fit it (leftover lwd1 covers the idle nudge).
- The PM's own thread is not spared by a limit pause of its own provider in any special way: an answer is now sent to it during a limit pause too, and a send that fails is retried as any failed send.

Needs the user: none

## Impact

- components: the board's answer wake (`tellOwed`, `waker`, `followerMessage` in `src/board/wake.ts`) and `undelivered` in `src/braids/requests.ts`, read by `src/board/record.ts` and `src/board/questions.ts` (searched with `rg "undelivered\("`).
- upgrade: no format change. An answer already recorded as `braid held` for the PM goes at the first refresh of the new board.
- docs: `docs/board.md` and the decisions record.
- client communication: none needed beyond the docs; no skill changed.

## Verified

- Without the fix, the four new tests fail: the red run above.
- #809 is in the branch: merge commit `3203f9ce`.

## Assumed or not checked

- assumed: the full suite passes on Windows and Ubuntu at the final head; nothing was run locally, and that run was not finished.
- not seen: the Windows job of the test-only run; it was still running when the fix was pushed.
- assumed: the page shows the new text as written; no board was run.
