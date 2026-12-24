# 0097/R: the faster commands go into `main` without the board's part

PR: https://github.com/exones/braid/pull/778

## What changed

- The finished strands 0097/L, H, M and N, with 0097/Q, go into `main` as they are on the braid branch, without 0097/D (The board's event loop never blocks).
- Nothing of 0097/D goes into `main` before its load box is met: besides its code, its log, `report.md` and `run/` are taken out of 0097's folder on this branch. Its `brief.md` stays, as it was on this branch (an older copy is in `main` already). E0 has neither, so the braid branch keeps its own files.
- Those removed files are still in the history of the PR's first commit, `799e8ddca`, so a merge commit brings them into `main`'s history. 0097/D's code is in no commit of the PR.
- **E0 is `8c34ba2735dc6a703bb3694afd6e5cffadc75b8b`**: the braid branch at `326a163ce` as one commit on `428c2fc4c`, with 0097/D (`32b2a5c12`) taken out. Its only parent is `428c2fc4c`. It must stay unchanged: no amend, no squash, and the PR goes in with a merge commit.
- `4388807c2` merges E0 into this branch, which holds `main` with 0193/A (#773).
- `release` (and `resume <n>`, `--programme`, `--all-holds`) fetches `origin` before it says there is nothing to lift, or refuses for that, as D0097.4 says; before, a clone that hadn't seen a new hold said `was not paused` and the hold stayed. `main` does the same today (found by the live check). When the fetch fails, the command line says the answer is as of the last fetch (`src/commands/pauses.ts`; a test with two clones in `record-trips`).
- `docs/braids-format.md`: the list of commands that refuse names `wait <n> --for pm`; `braid list --open` says nothing when GitHub can't be read, and the text says so now (the code is as it was).
- `d32137743` moves the random `Braid-Write:` line into one function (`ownMessage`, `src/braids/gitbranch.ts`), so 0191/B's merge commit can use it. No behaviour changes.
- `0791312b7` merges `main` with 0191 (`ac17b37c2`, #785) and combines 0191/B's move with 0097/N's push-first writer (see below).
- From the review at `24975787`: when `origin` answers but `braid new`'s `git fetch origin` keeps failing, it now fetches the record itself (`fetchForCertain`, the same steps a write takes) and stops with nothing created if that fails too. Before, a push-first write went past a stuck `braid-requests` tracking ref, and a number an older braid had reserved went unseen. When only something else is stuck, the number is reserved with a warning, as before.
- Also from that review: `braid new` passes on its write's warning (late commits taken in from `braid-requests`), which was dropped; and the docs no longer name a read or the board as such among what brings late commits.

## Why

The users of `braid` get the finished speed work now; 0097/D waits for its load measurement (humble-tiger-7wib).

## What the user will feel

Counts are from tests, on small generated projects; none is a time.

| Command | What is different | Test |
| --- | --- | --- |
| `ask` | pushes without fetching first; prints the request's name and `saved on origin` before it reads GitHub | `ask-handover-processes`: 9 `git` processes started by braid in a used clone |
| `answer`, other record writes | push first, fetch only when the push didn't succeed or before a refusal; a clone that doesn't know `braid-records` on `origin` yet fetches first. One that has the branch checked out in a worktree can't write it (the write is refused and nothing changes), except `braid new`, which fetches first. | `requests-record`: one write starts 7 `git` processes, no fetch |
| `handover` | the same write; the recap takes the record the write saw | `ask-handover-processes`: 19 `git` processes started by braid |
| `queue`, `release` | ask GitHub only about the braid's own items and what it depends on | `lookup-bound`: the same `gh` calls with 20 and with 2000 accepted items |
| `hold` | never refuses because of GitHub; `hold <n>` asks GitHub nothing, other holds wait at most 5 s for `gh` | `lookup-bound`: `hold <n> asks GitHub nothing` |
| `new` | asks neither GitHub nor T3, fetches `origin` only, prints no "Open braids" line | `new-offline`: no `gh`, no `t3` |
| `list --open` | reads T3 over the sign-in; prints at most 8 single lookups or 4 queries and names what it left out | `everyday-reads`, `lookup-bound` |
| `launch --child`, `review` | read the child thread over the sign-in | `record-trips-commands`: signed in, no `t3` process |
| `accept --merge` | narrowed lookups; a strand's accepted, done and closed requests are one record write; a timed-out PR read is tried once more | `record-trips-commands`, `lookup-bound` |
| the board's Hold | asks GitHub only for a braid shown Done (5 s at most) | `board-hold-toasts`, `lookup-bound` |

### Refusals when GitHub doesn't answer

A command that decides from a PR refuses and changes nothing (`docs/braids-format.md`, lifecycle). Checked in the code against `main`:

- New with this PR: `queue <n>` and `queue --take`; `wait <n> --for pm` (the same check as `queue`); `release <n>`, with `--only`, `--programme` and `--all`, and `braid resume <n>`, `resume --programme` and `resume --all-holds`, which run the same code (not `resume --limit`); `start` without `--force` (`start.ts`); `launch --role worker` (`launch.ts`, and the line refusal in `queue.ts`); `launch --role sprinter` when the PR list or an earlier fix's PR can't be read (`fastLaneCheck`); `backlog` and a held card's To backlog (`findItem`, `moves.ts`); a card's move to Queue; the board's Go (`holding.ts`) and Start (`startAction`, `board.ts`).
- On `main` already: `launch --role review` (its `gh pr view`), `handover`, `facts`, `recap`.
- On `main` when the PR list fails, and with this PR also when a single lookup goes unanswered: `accept`, `clean`, `edit --status Done`, `drop` without `--force`.
- `handover` and `facts` now name a rate limit's reset.
- A project with no GitHub to ask goes on with stored statuses, except `drop` without `--force`.
- A hold never refuses because of GitHub; it can still refuse for other reasons (the board refuses a braid already held or Done).

The PM's live check of this PR at `894b06a1`, with GitHub unreachable, saw these refuse and change nothing: `queue <n>`, `queue --take`, `release <n>`, `release <n> --only`, `release --programme`, `release --all`, `accept`, `start`, `launch --role worker`, `launch --role review`, `handover`, `edit --status Done`, `drop` without `--force`, `backlog`, `clean`, `wait <n> --for pm`; `facts` and `recap` fail too. `hold` in all forms, `ask`, `new`, `unqueue`, `queue --order` and `programme close` went through.

Not measured: any time, and anything against a real GitHub remote. The board is not faster here: 0097/D's work is not in this PR.

## E0 against 0097/D turned around

The list of files in `git diff T E0` is exactly the list of files in 0097/D's own diff (T = `326a163ce`). The changed lines differ in four files, each because a later strand had changed the same line:

| File | Difference from 0097/D turned around |
| --- | --- |
| `docs/board.md` | the Metrics paragraph keeps the `--demo` sentence added after 0097/D |
| `src/board/holding.ts` | the import of `switch.ts` keeps the type `Idle`; the two `knowsHeads` calls stand at their later places |
| `src/board/programme.ts` | the stall line keeps the retried PM turn (`retrying`); only the unasked-thread condition and its words are gone |
| `src/braids/gitio.ts` | the old runner keeps 0097/N's time limit and `timedOut` |

No file 0097/D added is left in `src`, `test`, `web` or `docs`, and `rg` over `src`, `test`, `web/src` and `docs` finds none of `offthread`, `snooze-worker`, `loop-delay`, `sureOf`, `unasked`, `knowsHeads`, `askAgain(` or `firstShows`.

## Tests that differ from the braid branch

- From taking out 0097/D (tests of its behaviour only): `board-loop` and `board-offthread` (its own files), `t3-memory-clean` (its own file), and its added cases in `board-hold-all`, `board-line` (Queue and To backlog behind a remembered "no such thread"), `board-no-false-stalls`, `board-steer`, `board-valve`, `metrics-speed`, `programme-switch`, `programmes`; `reviews` has its earlier stub again.
- From `main` (0193/A): `handoffs` (new), `board-valve`, `board-hold-go`, `board-t3-requests`, `trace-events`.
- No test of 0097/L, H, M, N or Q is removed or changed here.
- Added here: two cases in `record-trips` for `release`'s fetch (a hold only `origin` has is lifted; with `origin` gone the answer carries the note).
- From joining 0191: in `record-trips`, `record-trips-commands`, `lookup-bound` and one line of `reserve`, the strands' tests name `braid-records`. In `requests-record`, the one-write count is 0097/N's seven processes, also with the old branch still there (0191/B had eight with its fetch). `accept-says` and `done-merge` take 0097/N's one commit under the new name.
- Added for the join, at the end of `record-move`: the same change in the same second (three setups, one of them both clones' first, moving write), a number an older braid reserves after the move, a late answer to a request answered again (both orders in time), and a later write talking to `origin` once while a refused one loses nothing. The older-braid one now also asserts `braid new`'s warning about the commit it took in.
- One case that was in `record-move` is changed, `going back is one push: …` (rainy-lion-aztx): it relied on 0191/B's fetch before every write. After the way back the earlier braid writes `braid-requests`, and a push-first write doesn't see that until the record is fetched. The case now fetches before the move forward and keeps its assertions (8 events, no warning, nothing left on the old branch). A case beside it, `forward again without a fetch loses nothing: …`, shows the other way: 6 events at first, all 8 after the next fetch, and the write that takes them in gives the late-commit warning.
- Added from the review at `24975787`, in `record-move`: `braid new` stops, with nothing created, while only the `braid-requests` tracking ref can't be updated.

## Where 0193 and 0097 met

`src/braids/gitbranch.ts` (0193's `onDemand` with 0097/H's kept reads), `src/braids/lifecycle.ts` (hand-offs aren't loaded; 0097/H's `viewLifecycle`), `docs/decisions-history.md` (both rows). `valve.ts` and `handoff.ts` merged by themselves here, without 0097/D.

## Taking `main` back into the braid branch

Tried on objects (`git commit-tree`, `git merge-tree`), with a stand-in for the PR's merge on `main` `ac17b37c2`, against the braid branch at `e7e6dfe99`:

- `git merge -s ours E0` on the braid branch keeps the braid branch's tree.
- Then `git merge origin/main` conflicts in two files only, both 0097/D against 0193/A: `src/board/valve.ts` and `src/commands/handoff.ts`. Everything of 0191 comes in by itself. In 0097's folder only this strand's own folder differs from the braid branch's tip.

How to join them: take `main`'s `handoff.ts` (0193/A's command; 0097/D's `newestHandoff` there goes). In `src/braids/handoffs.ts` add an asynchronous `newestHandoff` (the record through `currentFilesAsync`, the braid through `loadLiveBraidsAsync`), since 0097/D allows no synchronous `git` in a refresh, and use it in `repoHandoffs.coordinator` of `valve.ts`, returning the name. Keep 0097/D's `t3.unasked` line in `valve.ts` (it merges by itself).

## How 0191/B's move and 0097/N's writer are combined

`src/braids/gitbranch.ts`, in the merge of `main`:

- A push-first write runs 0191/B's `baseG` on the refs this clone already has; only the fetch goes.
- **A change to 0191/B's rule, decided by the PM (rainy-lion-aztx, option A; the user merges both PRs):** 0191/B fetched before every write. Now what decides is whether the clone already knows `braid-records` on `origin`. A clone that doesn't fetches before its write, even when another clone has moved the record already (it has nothing under the new name to build on). One that has fetched the branch doesn't: it pushes first and fetches when refused. One that has the branch checked out in a worktree can't write it (the write is refused and nothing changes), except `braid new`, which fetches first. A late commit on `braid-requests` comes in at the next fetch of the record that happens anyway (every one brings it, for example `braid requests` or a refused write; `list` without `--open`, `view` and `status` don't fetch it), with 0191/B's one-time warning from the write that takes it in; nothing is lost. What the user feels: `ask`, `answer` and `handover` keep 0097/N's saving; a write right after another machine's old-branch commit doesn't see it yet, so it can answer a request that was answered there. Both events then stay, and the later one by time is the request's state.
- Every record commit has its `Braid-Write:` line: the writes, the commit that moves the record, and the merge commit that takes in the old branch (`takeInG`). Replayed commits keep their message, line and all.
- `takenIn` is added to every warning of a write, the ones after a failed or cut-off push too.
- `loadLifecycle`'s and `loadRecord`'s cache keys are 0191's `tipsKey`.
- `braid new` keeps 0097/M's one `git fetch origin`, which brings `braid-requests` too (a single-branch clone brings only what its refspec names); it no longer reads the record for an "Open braids" line, so 0191/B's clash line reads it itself (`loadLifecycle`, `src/commands/edit.ts`). The unused `lastLifecycle` is gone.
- `docs/getting-started.md`: going back now fetches before the write, updating again fetches before the first write (without it the earlier version's commits come in with a later fetch, and the write that takes them in warns), and an updated clone gets late commits with its next fetch of the record. `docs/braids-format.md` and `docs/decisions.md` (D0097.4, D0191.2) say the same; `docs/decisions-history.md` has the change.

Why the `Braid-Write:` line is needed, by reading (no run of this code without it): two clones making the same change on the same tip in the same second, under one identity, make one commit without it, and the second clone's push is then "up to date": it takes the first's write for its own, and one write is gone (for `braid new`, two braids with one number). The new test `two clones make the same change in the same second` compares the two commit ids, so it fails then. Taking the line off the merge commit alone loses nothing, because the write's own commit stands on top with its own line.

## Docs

- Updated: `docs/board.md`, `docs/braids-format.md`, `docs/cli.md`, `docs/decisions.md`, `docs/decisions-history.md`, `docs/development.md`, `docs/getting-started.md`, the help text (`src/cli.ts`).
- Unchanged: `README.md`, `docs/autonomy.md`, `docs/roadmap.md`, `docs/npm-distribution.md`. None of them, nor the updated ones, describes 0097/D's work as present.

## For later items

- The strands' own lists stand (their reports).
- The comment on `baseG` (`src/braids/gitbranch.ts`) says a step back and forward again warns of nothing. That holds when the clone has fetched the record first; this round changes no product code.
- The comment in `test/record-move.test.ts` above the 0097/R cases says that only a clone's first write under the new name fetches first; what decides is whether the clone knows `braid-records` on `origin`.
- In a `--single-branch` clone that already has `braid-records`, `git fetch origin` doesn't bring `braid-requests`; only a braid from before 0191 writes there.
- Not covered by the new fetch: a refusal that asks which hold to lift, when a programme hold or Hold all covers the braid, still comes from the clone's copy. A `release --programme` run next reads the same copy, so a braid's own hold that is only on `origin` could be missed there (by reading; the review found no check of it; the same on `main`).
- The fetch before "not held" in `--programme` and `--all-holds` has no test; the two new cases cover `release <n>`.

Needs the user: none

## Impact

- components: the `braid` CLI (`ask`, `answer`, `handover`, `queue`, `release`, `hold`, `new`, `list`, `launch`, `review`, `accept`, `clean`) and the board (Hold, Go, Start). Every record branch is written through 0097/N's writer.
- data: no format change. A strand's accept makes one record commit; every record commit has a `Braid-Write:` line. After the first write, a commit on `braid-requests` is taken in by the first write after the next fetch, not by the next write.
- upgrade: nothing to migrate beyond 0191/B's own move to `braid-records`, which the first record write makes.
- docs: listed above.
- client communication: while GitHub doesn't answer, `queue`, `wait <n> --for pm`, `release`, `resume` (not `resume --limit`), `start`, `launch`, `backlog`, `drop`, `accept`, `clean`, `edit --status Done` and the board's Go and Start refuse (see "Refusals"); a hold goes on. `release` with nothing to lift now fetches first. A machine still writing `braid-requests` is noticed at the next fetch rather than at the next write. Updating again after going back: `git fetch origin` first (getting started). `braid new` prints no "Open braids" line.

## Verified

- CI's full suite on `42bfe32a0a74825c6caaa47e53b3096014648829`, the final code (the commit after it changes only files under `braids/`), [run 51534293066](https://github.com/exones/braid/actions/runs/51534293066), as the coordinator read it from the job logs. Windows (38 min): 2654 Node tests, 2653 passed, 1 skipped, none failed; Pester 195 passed. Ubuntu (8 min): 2654 Node tests, 2650 passed, 4 skipped, none failed; Pester 193 passed, 2 skipped.
- Every new case of the join ran and passed on both systems (same run): the three "same second" cases (nothing left on the old branch, commits left there, both clones make the move), "going back …" with the fetch and "forward again without a fetch …", both "a late answer …" cases, "an older braid reserves a number after the move …", "braid new stops, with nothing created …" and "a later write talks to origin once …". The counts in "What the user will feel" are asserted by tests of that run.
- The PM's live check of this PR at `01ed269b` passed (the PM's report). Trips to `origin`: `ask`, `hold`, `release` and `queue` 1, `new` 2, a strand's `accept --merge` 4. Not run: `start`, `handover`, an ordinary online `answer` and `new` on their own, a full `list --open`, `new` with `origin` unreachable, a real lock file.
- E0's parent is `428c2fc4c`, and 0097/D is in no pushed commit's code: `git cat-file -p 8c34ba27` and `git log --graph`, before the first push.
- `npm run typecheck` and `npm run build`: exit 0 on E0, on the first merge and with the `release` change; again on the merge of `main` with 0191 and on the review's three points.
- `git grep braid-requests` outside `braids/` and the decisions history finds the constant `OLD_REQUESTS_BRANCH`, the docs about the move, and tests of it.
- 0097/D's names (`offthread`, `snooze-worker`, `loop-delay`, `sureOf`, `knowsHeads`, `askAgain(`, `firstShows`) are in no file of `src`, `test`, `web/src` or `docs`; `unasked` is in one comment of `src/board/t3.ts` that `main` has.
- The diff comparison, the name search and the take-back trial: the sections above.

## Assumed or not checked

- not checked: any time, and anything against a real GitHub remote beyond what the PM's live check names.
- not checked: the PM's live check was at `01ed269b` and did not run `start`, `handover`, an ordinary online `answer` and `new` on their own, a full `list --open`, `new` with `origin` unreachable, or a real lock file.
- inferred: the merge of `gitbranch.ts` keeps 0193/A's "a write loads no hand-off text" (read, type-checked); 0097/H's process counts are asserted by tests that passed.
