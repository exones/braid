# 0097/P: braid status reads GitHub and T3 side by side

## What changed

- **Side by side.** The commands' read (`status`, `next`, `start`, `launch`, `accept`, `drop`, and `clean` over all braids) runs `gh` without blocking the process, so the T3 read runs meanwhile. In a project with a remote naming GitHub, the first read's two lists (open PRs, all PRs) are asked together. One list read now serves both ways: `readGithub` (blocking, as before) and `readGithubBeside`, with the same cache, notes and rate-limit words. `accept` keeps its one retry of a timed-out read; the list of all PRs is retried only if that of the open ones answered.
- **No burst of `t3` processes.** After a signed-in read that was tried and failed, these commands, `clean` and `list --open` start at most 20 `t3` processes, `accept`'s two tries together. Order: the command's own item, then the running threads, then the newest records. A listed thread the list shows not working is answered by its row. T3 answering without listing the project is no failed read, so no limit then. A thread left unasked is unread: `accept` and `drop` refuse (`drop` says how many weren't asked, and to try again once the sign-in answers), `clean` treats T3 as not read and, while any thread is unasked, keeps every worktree and branch it would otherwise remove unless that thread's records name another folder and branch (so under the limit `clean --yes` removes little), the others say how many weren't asked, `status` shows `?` for a braid with an unasked thread (an unasked running thread nothing places counts for the command's own braid), `list --open` marks it not stale, and `status` then records no alarms.
- Docs: `docs/cli.md`, `docs/decisions.md` (D0097.2).

## Which commands gained

- Gained: `status`, `next`, `start`, `launch`, `accept`, `drop`, `clean` over all braids.
- Left, `clean <id>`: it asks T3 before GitHub already, so `t3` processes run while `gh` does. A signed-in T3 read still pauses during its blocking `gh` call; changing that means a second non-blocking reader (`readPrStates`).
- Left, `list --open`: it asks T3 only when GitHub's answer says a braid could be stale. `list` and `view` don't read T3.
- Left, `hold`, `release`, `resume`: they read T3 in `src/commands/pauses.ts`, which 0097/R is changing.

## Validation

No test ran on this computer (the PM's rule). Type check and build passed there; CI is the proof. The coordinator read the Windows job logs and the runs of the final code and passed the results on; the Ubuntu log of the first red run I read myself.

**Green on the final code, `d11b12e3`** (the later commit changes only `braids/`): [run 51539442850](https://github.com/exones/braid/actions/runs/51539442850).

| Job | Node tests | Pester |
|---|---|---|
| Windows (48 min 29 s) | 2657: 2656 passed, 1 skipped, none failed | 195 passed |
| Ubuntu (9 min 29 s) | 2657: 2653 passed, 4 skipped, none failed | 193 passed, 2 skipped |

**The final tests on the old source, `e203ae95`**: [run 51539406154](https://github.com/exones/braid/actions/runs/51539406154), throwaway draft #795.

- "the gh calls of each command are those of before, with a cold and a warm cache, on GitHub or not" passes on both systems, with `launch` (2 calls cold, 2 warm): this is the count on the old source.
- "a failing GitHub costs at most one gh call more than the lists in turn" fails on both: it expects `accept` to make one call more than the old source does (refused: 1, expected 2).
- Ubuntu: 2657 tests, 2635 passed, 18 failed, 4 skipped. Windows: 2657, 2637 passed, 19 failed, 1 skipped. The same 18 fail on both, all in `test/beside-reads.test.ts`; the 19th on Windows is the known chance failure "a T3 question that names a private detail …" (a random request name).
- `accept`'s process count is now red by itself (`31 t3 processes`, read in the Ubuntu log), as are `status` (221), `launch` (31) and both forms of `clean` (251).
- The test of the unasked running thread nothing places fails there on its process count, which says nothing about its own fix (below).

The runs under here are the earlier rounds'.

**Red on the old source** (read): [run 51524595937](https://github.com/exones/braid/actions/runs/51524595937), job `verify (ubuntu-latest)`, throwaway draft PR #790 with the first version of `test/beside-reads.test.ts` on `e203ae95`: 2645 tests, 2632 pass, 9 fail, 4 skipped. All 9 failures are in the new file, and they are the ones expected to be red; the two expected to pass (the `gh` call counts, and the single call without a GitHub remote) passed. Windows: 2645 tests, the same 9 failed.

| Failed test | Message |
|---|---|
| status, next, launch and accept ask T3 before GitHub has answered | `braid status 0001: gh pr list` waited in vain: `GitHub can't be read (gh failed: fake: the other program was not asked)` |
| GitHub or T3 failing while the other still runs | `Github.readGithubBeside is not a function` |
| after a failed signed-in read status asks its braid's threads first | `221 t3 processes` |
| a working thread status didn't ask about shows as ? | `221 t3 processes` |
| accept doesn't merge past a working thread it didn't ask about | it refused for another reason: `a review thread for 0001/A is still running (working)` |
| launch starts at most 20 t3 processes | `31 t3 processes` |
| clean 0001 --yes starts at most 20 t3 processes | `251 t3 processes` |
| clean --yes starts at most 20 t3 processes | `251 t3 processes` |
| a listed thread that doesn't work needs no show under the limit | it asked `show own-…` for the idle listed threads |

**Red on the code of `75b87f3`** (before the review fixes): [run 51526555428](https://github.com/exones/braid/actions/runs/51526555428), #790 again with the test file of the first fix round. For the run only, `readGithubBeside` there asks the lists in turn for the one call of the test of side-by-side lists (by the name of its runner). Ubuntu: 2655 tests, 8 failed, nothing else. Windows: 9 failed, the same 8 and the "zebra" test by chance.

| Failed test | Message |
|---|---|
| a failing GitHub costs at most one gh call more than the lists in turn | cut off, `accept`: 4 calls, 2 in turn |
| on GitHub the list of open PRs and the list of all PRs are asked at the same time | 1, expected 2 |
| a sign-in that answers without listing the project is no failed read | 20 processes, expected 221 |
| `clean` keeps a merged item's worktree (both forms) | the folder is gone |
| `clean` keeps the checkout of a parent thread it didn't ask about (both forms) | the folder is gone |
| drop says how many threads it didn't ask about | proves nothing: see below |

**Red on the code of `314175b5`** (before the cleanup request fix): [run 51527415809](https://github.com/exones/braid/actions/runs/51527415809). 2657 tests, 2 failed on each system, nothing else: "clean --yes leaves the open cleanup request as it is", as planned, and the `drop` test.

**The `drop` test's setup was wrong.** Its item had an open PR, so `drop` took the "work under way" refusal and never reached the text the test looked for: it failed with the fix too, and its red in run 51526555428 proves nothing. It now drops the item with the PR closed, and checks the count in the "work under way" refusal as well. **Its real red:** [run 51529399440](https://github.com/exones/braid/actions/runs/51529399440), the code of that run with only this test changed: 2655 tests, 8 failed on Ubuntu and on Windows, the `drop` test among them; on Ubuntu its message is that the refusal lacks "try again once the T3 sign-in answers again".

**Earlier heads:** `75b87f3` (before the fix rounds) was green on Ubuntu ([run 51524693699](https://github.com/exones/braid/actions/runs/51524693699)). At `ff66f0c4` ([run 51527466548](https://github.com/exones/braid/actions/runs/51527466548)) Ubuntu passed 2652 of 2657, skipped 4 and failed the `drop` test.

No test that was on the braid branch changed; all are in the new `test/beside-reads.test.ts`.

## Review of 75b87f3

[The review](https://github.com/exones/braid/pull/791#issuecomment-8023301398) found no blocking code defect; its points and the coordinator's:

- `clean` ignored unasked threads (the three `held` places and the parent's checkout): fixed in `holder`, which now keeps under an unasked thread; a parent asked late is in the same set.
- A cut-off GitHub cost 4 list calls under `accept`: now 3.
- `drop` didn't say how many weren't asked: it does.
- The limit was armed when T3 didn't list the project: no longer.
- No test failed for lists asked in turn: one does.
- An unasked running thread with no title or folder left `status` at `-`: it shows `?` for the command's own braid.

## Re-check of 314175b5

[The re-check](https://github.com/exones/braid/pull/791#issuecomment-8023564741):

- `clean --yes` over all braids could close or shorten the open cleanup request while the folders were still there: while any thread is unasked it now leaves the request as it is and says so, the dry run too.
- The `?` for an unasked running thread nothing places had no test: it has one.
- The signed-out and expired sign-in burst, and a record's word on where a thread is: under "For later items".

## Decisions

- "No call more than today" (the PM, 2026-12-24, bumpy-robot-irdx): a command, `accept` too, may make at most one `gh` call more, and only when GitHub fails (refused, cut off or signed out). On GitHub the two lists go together, so the list of all PRs has been asked when that of the open ones fails.
- `clean` keeps by the limit's unasked threads only; a thread T3 gave no answer for without a limit is handled as before.

## Deviations

- The limit's code is about 170 added lines without comments outside the GitHub part, over the brief's "about 120".

## For later items

- `status`'s Git part (the brief's 1.6 s; not measured here): the reads of the braids, the record and the branches start only after GitHub and T3 have answered, and could run beside them.
- `hold`, `release` and `resume` have no limit on `t3` processes after a failed signed-in read (`pauses.ts`, once 0097/R is in).
- Signed out or with `access: cli`, a command still starts one `t3 thread show` per recorded thread: the same burst. A limit there would make `accept` and `clean` refuse more often, so it needs its own decision.
- `clean <id>` could read GitHub without blocking too.
- A stored sign-in past its expiry counts as signed out (`src/t3/live.ts`), so no read fails and nothing limits the `t3` processes: the same burst as signed out.
- `clean` takes an unasked thread as elsewhere on the folder and branch in its record, and recording a thread again renews only the time (`src/braids/reviews.ts`). Not shown to happen: a subagent's checkout normally doesn't move.
- `list --open` reads T3 with no item of its own, so a braid whose only running thread is unasked and unplaced can still be marked stale under the limit.

Needs the user: none

## Impact

- components: `braid status`, `next`, `start`, `launch`, `accept`, `drop`, `clean`, `list --open`. The board: `readInputs` and its readers are unchanged (`rg "readInputs|readGithubAsync" src`); `runGhAsync` now also writes the `end gh` trace line; `snapshotOf`, shared with the board's signed-in read, behaves as before without a limit, which only a command sets.
- the cleanup request: a whole-project `clean` run with any unasked thread neither opens, changes nor closes it.
- data: `.braid/github-cache.json` keeps its format; an answer is now stored into the file as re-read after its call, so two calls made together both stay (`cachedGh` callers: `rg cachedGh src` → `github.ts`, `ghcache.ts`).
- docs: `docs/cli.md` (a new part "T3 after a failed signed-in read", and the `status` row), D0097.2.
- upgrade: no impact; no stored format changed.

## Docs checked

- Updated: `docs/cli.md`, `docs/decisions.md`.
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Verified

- The type check passes: `npm run typecheck`, exit 0, on this code.
- The build passes: `npm run build`, exit 0, on this code.
- CI is green on Windows and Ubuntu on the final code, `d11b12e3`: run 51539442850, under Validation. It includes the side-by-side test, the `gh` call counts, `test/lookup-bound.test.ts` (unchanged), the process counts for `status`, `accept`, `launch` and both forms of `clean`, and the tests of the review fixes.
- The `gh` calls on success are those of the old source, `launch` included, and the process counts are red there, `accept`'s too: run 51539406154.
- The first tests fail on the old source as expected, on Windows and Ubuntu: run 51524595937.
- The review fixes' tests fail without them, on Windows and Ubuntu: runs 51526555428, 51527415809 and, for the `drop` test, 51529399440. The exception is the test of the unasked running thread nothing places (under "Assumed or not checked").

## Assumed or not checked

- read from the code, never run: the test of the unasked running thread nothing places fails without its fix. No run had that test on code without the fix.
- assumed: `status` is 2 to 3 s faster (the brief's estimate); nothing was timed.
