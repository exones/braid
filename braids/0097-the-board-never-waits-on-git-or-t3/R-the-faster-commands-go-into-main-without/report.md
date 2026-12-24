# 0097/R: the faster commands go into `main` without the board's part

PR: https://github.com/exones/braid/pull/778

## What changed

- The finished strands 0097/L, H, M and N, with 0097/Q, go into `main` as they are on the braid branch, without 0097/D (The board's event loop never blocks).
- **E0 is `8c34ba2735dc6a703bb3694afd6e5cffadc75b8b`**: the braid branch at `326a163ce` as one commit on `428c2fc4c`, with 0097/D (`32b2a5c12`) taken out. Its only parent is `428c2fc4c`. It must stay unchanged: no amend, no squash, and the PR goes in with a merge commit.
- `4388807c2` merges E0 into this branch, which holds `main` with 0193/A (#773).
- `d32137743` moves the random `Braid-Write:` line into one function (`ownMessage`, `src/braids/gitbranch.ts`), so 0191/B's merge commit can use it. No behaviour changes.

## Why

The users of `braid` get the finished speed work now; 0097/D waits for its load measurement (humble-tiger-7wib).

## What the user will feel

Counts are from tests, on small generated projects; none is a time.

| Command | What is different | Test |
| --- | --- | --- |
| `ask` | pushes without fetching first; prints the request's name and `saved on origin` before it reads GitHub | `ask-handover-processes`: 9 `git` processes started by braid in a used clone |
| `answer`, other record writes | push first, fetch only when the push didn't succeed or before a refusal | `requests-record`: one write starts 7 `git` processes, no fetch |
| `handover` | the same write; the recap takes the record the write saw | `ask-handover-processes`: 19 `git` processes started by braid |
| `queue`, `release` | ask GitHub only about the braid's own items and what it depends on; refuse, changing nothing, when GitHub doesn't answer | `lookup-bound`: the same `gh` calls with 20 and with 2000 accepted items |
| `hold` | never refuses; `hold <n>` asks GitHub nothing, other holds wait at most 5 s for `gh` | `lookup-bound`: `hold <n> asks GitHub nothing` |
| `new` | asks neither GitHub nor T3, fetches `origin` only, prints no "Open braids" line | `new-offline`: no `gh`, no `t3` |
| `list --open` | reads T3 over the sign-in; prints at most 8 single lookups or 4 queries and names what it left out | `everyday-reads`, `lookup-bound` |
| `launch --child`, `review` | read the child thread over the sign-in | `record-trips-commands`: signed in, no `t3` process |
| `accept --merge` | narrowed lookups; a strand's accepted, done and closed requests are one record write; a timed-out PR read is tried once more | `record-trips-commands`, `lookup-bound` |
| the board's Hold and Go | Hold asks GitHub only for a braid shown Done (5 s at most); Go refuses when GitHub didn't answer | `board-hold-toasts`, `lookup-bound` |

Not measured: any time, and anything against a real GitHub remote. The board is not faster here: 0097/D's work is not in this PR.

## E0 against 0097/D turned around

The list of files in `git diff T E0` is exactly the list of files in 0097/D's own diff (T = `326a163ce`). The changed lines differ in four files, each because a later strand had changed the same line:

| File | Difference from 0097/D turned around |
| --- | --- |
| `docs/board.md` | the Metrics paragraph keeps the `--demo` sentence added after 0097/D |
| `src/board/holding.ts` | the import of `switch.ts` keeps the type `Idle`; the two `knowsHeads` calls stand at their later places |
| `src/board/programme.ts` | the stall line keeps the retried PM turn (`retrying`); only the unasked-thread condition and its words are gone |
| `src/braids/gitio.ts` | the old runner keeps 0097/N's time limit and `timedOut` |

No file 0097/D added is left, and `rg` over `src`, `test`, `web/src` and `docs` finds none of `offthread`, `snooze-worker`, `loop-delay`, `sureOf`, `unasked`, `knowsHeads`, `askAgain(` or `firstShows`.

## Tests that differ from the braid branch

- From taking out 0097/D (tests of its behaviour only): `board-loop` and `board-offthread` (its own files), `t3-memory-clean` (its own file), and its added cases in `board-hold-all`, `board-line` (Queue and To backlog behind a remembered "no such thread"), `board-no-false-stalls`, `board-steer`, `board-valve`, `metrics-speed`, `programme-switch`, `programmes`; `reviews` has its earlier stub again.
- From `main` (0193/A): `handoffs` (new), `board-valve`, `board-hold-go`, `board-t3-requests`, `trace-events`.
- No test of 0097/L, H, M, N or Q is removed or changed here.

## Where 0193 and 0097 met

`src/braids/gitbranch.ts` (0193's `onDemand` with 0097/H's kept reads), `src/braids/lifecycle.ts` (hand-offs aren't loaded; 0097/H's `viewLifecycle`), `docs/decisions-history.md` (both rows). `valve.ts` and `handoff.ts` merged by themselves here, without 0097/D.

## Taking `main` back into the braid branch

Tried on objects (`git commit-tree`, `git merge-tree`), with a stand-in for the PR's merge on `main` `0ddb92cc1`:

- `git merge -s ours E0` on the braid branch keeps the braid branch's tree.
- Then `git merge origin/main` conflicts in two files only, both 0097/D against 0193/A: `src/board/valve.ts` and `src/commands/handoff.ts`. 0097/D's files stay.

How to join them: take `main`'s `handoff.ts` (0193/A's command; 0097/D's `newestHandoff` there goes). In `src/braids/handoffs.ts` add an asynchronous `newestHandoff` (the record through `currentFilesAsync`, the braid through `loadLiveBraidsAsync`), since 0097/D allows no synchronous `git` in a refresh, and use it in `repoHandoffs.coordinator` of `valve.ts`, returning the name. Keep 0097/D's `t3.unasked` line in `valve.ts` (it merges by itself).

## Left to combine with 0191/B (not in `main` yet)

All in `src/braids/gitbranch.ts`, after merging `main` into this branch:

1. `writeBranchG` calls 0191's `baseG` (with the `old` tips of `writeTipsG`) instead of `rebaseG`, and adds its `takenIn` warning to every result, the ones after a failed push too.
2. `takeInG` gives its merge commit `ownMessage(…)`. Replayed commits keep their message, line and all.
3. A write must see commits on `braid-requests`, and a push to `braid-records` alone doesn't show them. The plain answer: fetch first whenever this clone has the old branch (`at.old`). **That takes back 0097/N's saving on every project that had `braid-requests`, until the old branch is deleted and its tracking ref is gone**; `ask`'s "no fetch" above then holds only for new projects. A check without a fetch in the same push would name the old branch in a push, which 0191/B's rule and its test forbid.
4. `loadLifecycle`'s cache key becomes 0191's `tipsKey`.
5. Tests: two clones make the same change in one second, with and without commits left on the old branch; the process counts of `requests-record` and `ask-handover-processes`.

## Docs

- Updated (by the strands, against `main`): `docs/board.md`, `docs/braids-format.md`, `docs/cli.md`, `docs/decisions.md`, `docs/decisions-history.md`, `docs/development.md`, the help text (`src/cli.ts`).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/roadmap.md`, `docs/npm-distribution.md`. None of them, nor the updated ones, describes 0097/D's work as present.

## For later items

- Everyday reads with the old branch present: see "Left to combine", point 3; if the fetch is too dear, 0191's rule or 0097/N's needs a decision.
- The strands' own lists stand (their reports).

Needs the user: none

## Impact

- components: the `braid` CLI (`ask`, `answer`, `handover`, `queue`, `release`, `hold`, `new`, `list`, `launch`, `review`, `accept`, `clean`) and the board (Hold, Go, Start). Every record branch is written through 0097/N's writer.
- data: no format change. A strand's accept makes one record commit; every record commit has a `Braid-Write:` line.
- upgrade: nothing to migrate.
- docs: listed above.
- client communication: `release`, `queue` and `accept` refuse while GitHub doesn't answer; `braid new` prints no "Open braids" line.

## Verified

- E0's parent is `428c2fc4c`, and 0097/D is in no pushed commit's code: `git cat-file -p 8c34ba27` and `git log --graph`, before the first push.
- `npm run typecheck`: exit 0 on E0, on the merge and on `d32137743`. `npm run build`: exit 0 on `d32137743`.
- The diff comparison, the name search and the take-back trial: the sections above.

## Assumed or not checked

- not checked: any test. None ran on this PC; CI on the PR is the proof, and it had not finished when this report was written.
- not checked: every number in "What the user will feel" comes from reading the tests' assertions, not from a run here.
- inferred: the merge of `gitbranch.ts` keeps 0193/A's "a write loads no hand-off text" and 0097/H's process counts (read, type-checked).
