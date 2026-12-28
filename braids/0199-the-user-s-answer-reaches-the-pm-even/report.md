# 0199 report

## What changed

- A hold or pause no longer keeps an answer or a dismissal from the PM's thread: one rule (`isPm` in `src/board/wake.ts`), used by the page's send and by the refresh. The PM is the asker of its own request and the follower of one it forwarded or whose answer the user changed; a coordinator's request whose asking thread is the PM's also counts.
- The coordinator, workers and reviewers of a held braid hear it when the hold ends, as before. Condition wakes and nudges are unchanged.
- The follower's line says `the asker <thread> does not have it yet (its braid is held or paused)` instead of `has it too` while the asker's wake is held.
- The record's "answer not delivered" text on the page says, for a held braid, that the PM was told and who hears it when the braid resumes.
- Why: a PM asked whether to go on with a held braid, and the answer that would have ended the hold waited for the hold to end.

## Validation

- Tests alone first ([red run](https://github.com/exones/braid/actions/runs/51796155990/job/160128584181), head `4e4165f7`): Ubuntu ran 3115 tests, 4 failed, the four tests new at that head. Three failed for the right reason (the PM was not told): the forwarded request, the held programme and the older board's record. The fourth, the PM's own request from the page, failed because of the test's invalid hold, so this run does not show it red without the change.
- The [run at `ab98b1f1`](https://github.com/exones/braid/actions/runs/51799330135/job/160138609024) was red on Ubuntu: 3116 tests, 3 failed. All three were faults of the tests: two new ones made a hold with `by: "user"`, which the hold reader drops, so the braid was never held; `test/board-notices.test.ts` still demanded silence towards the PM. The product code did not change for them.
- At `cfa8e5a3`, with those test fixes, Windows and Ubuntu (Node 26 and 24) are green ([run](https://github.com/exones/braid/actions/runs/51804539041)).
- [Proof run](https://github.com/exones/braid/actions/runs/51807440097/job/160164442315) (head `54ab1b02` on a temporary branch, since deleted: `cfa8e5a3` with `src/board/wake.ts` and `src/braids/requests.ts` as on `main`): Ubuntu ran 3116 tests, 3104 passed, 6 failed, 6 skipped. The six are all of this item's tests (five in `test/board-wake-delivery.test.ts`, the changed one in `test/board-notices.test.ts`), each because the PM was not told (`actual: []`), the PM's own request from the page among them. The rest of that run was cancelled.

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

- Without the change, the six tests of this item fail because the PM is not told: the proof run above, which covers the page and the refresh.
- With the change the full suite is green on Windows and Ubuntu: [run 51804539041](https://github.com/exones/braid/actions/runs/51804539041) at `cfa8e5a3`, the last head with product or test changes; only files under `braids/` changed after it. Nothing was run locally.
- #809 is in the branch: merge commit `3203f9ce`.

## Assumed or not checked

- from reading only: after a resume, while the asking thread's send still waits in the notice gate, a follower's line sent only then would still say "its braid is held or paused".
- from reading only: with an unreadable hold file the line says so too, though the braid is only counted as held. Both cases are narrow.
- not seen: the Windows job of the test-only run; it was still running when the fix was pushed.
- assumed: the page shows the new text as written; no board was run.
