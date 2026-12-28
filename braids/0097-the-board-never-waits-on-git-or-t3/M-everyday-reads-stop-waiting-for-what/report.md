Everyday reads no longer wait for what they don't use, a command that decides from a PR refuses when GitHub didn't answer, and a hold always goes on. No test ran on this PC; CI's full suite on the PR stands in and is green on the final code, a67825771 ([Verified](#verified)).

## What changed and why

**Refused GitHub calls** (first, as the PM ordered). `requireAnswered` (`src/board/ghfailure.ts`) refuses, changing nothing, when the PR list, the second list of open PRs, a single lookup or a batch got no answer. A rate limit is named with its reset from `gh api rate_limit`. Where there is no GitHub to ask (no `gh`, no login, no GitHub remote), commands go on as before; a project on GitHub with no login says so on stderr.

Every command that decides from a PR, and its path:

| Command | Path | Before, when GitHub didn't answer |
| --- | --- | --- |
| `accept` | `done.ts` `acceptCommand`, `read` | list refused; a single lookup read as "no PR" |
| `clean` | `clean.ts`, `read` / `readItem` | list refused; a single lookup read as not merged |
| `edit --status Done` | `edit.ts` `mergedFor` | same as `accept` |
| `handover`, `facts` | `requests.ts`, `facts.ts`: the list only | refused already; the reset time is new |
| `queue <n>`, held card to Queue | `queue.ts` `queueableCheck` | stored status |
| `queue --take` | `queue.ts` `startableCheck` | stored status |
| `release <n>`, `resume <n>` | `pauses.ts` `releaseBraid`, before the hold is lifted; `queue.ts` `placeForGo` | stored status |
| `release <n> --only` | `switch.ts` `letOnly`, read before its writes | stored status |
| `release --programme` | `switch.ts` `releaseProgramme` | stored status |
| `release --all` (Go all) | `pauses.ts` `resumeAllHoldsCommand` | stored status |
| board Go (braid, Go all) | `holding.ts` `decidable`, before the hold is lifted | stored status |
| board Start | `board.ts` `startAction`: `requireAnswered` over the whole read and the lookups of the braid and its dependencies | stored status |
| `backlog` and its undo | `moves.ts` `findItem` | stored status |
| `drop` | `moves.ts` `underWay`: names what runs and what wasn't read; `--force` goes on | a lookup unnoticed |
| `start`, without `--force` | `start.ts`; a drop or a dropped dependency is given first | stored status |
| `launch` (worker, fast-lane cap, line refusal) | `launch.ts`, `queue.ts` `lineRefusal` | stored status |
| `braid answer` on a wait's condition | `requests.ts` `waitEnding`: changes nothing, now names GitHub | "doesn't hold", GitHub not named |

**Holds** (the PM, soft-donkey-cske): they never refuse. `liveHolding` (`src/commands/braids.ts`) counts a braid GitHub didn't answer for as open (only the record or a confirmed merge in `accepted-prs.json` / `head-lookups.json` makes it done) and the reply names it (the first ten, then `and <n> more`; all are held); the board shows it as a toast. All `gh` calls of one hold share 5 s (`holdGh`).

| Hold | How | Longest wait on GitHub |
| --- | --- | --- |
| `hold <n>`, `pause <n> --hold` | the record is written; GitHub isn't asked | none |
| board Hold of a braid | asks only when the card shows Done, before the write | 5 s |
| `hold --programme` | lookup before the write (it places started braids in the line in the same commit); sprinters and placement share the limit | 5 s |
| board programme Hold | the same | 5 s |
| `hold --all`, `pause --all` | lookup before the write (which braids are open) | 5 s |
| board Hold all | the board's open list, plus braids its cards show Done that GitHub didn't answer for, asked before the write | 5 s |

A release of a finished braid (`release <n>`, `--only`, `--programme`, `--all`, the board's Go) clears the hold, says `<n> is done: its hold is cleared, nothing to start`, sends it no go and gives it no place. `release --programme --first <n>` of a finished `<n>` still refuses, as before: the flag asks for a place it can't have.

The go text's "done or never started" read (`idleBraids`) runs after the release is written and doesn't refuse: what the record and briefs know stands.

**Everyday reads.**
- `braid new` prints no "Open braids" line; `openBraidsLine` and `loadOpenBraids` are gone.
- The fetch of `braid new`, `strand new` and `list --open` asks `origin` alone (all remotes only without one), and it and `braid new`'s `ls-remote` stop at 60 s. A fetch that ran out of time isn't run again; with `origin` answering, `new` still reserves (0191/A's behaviour).
- `list --open` reads T3 over the sign-in first, the command line as fallback, within the same limit.
- `itemBranch` reads the braid's files and branches only.
- `liftInLine` reads the requests once for the line; `liftQueue` takes them.

**Review of 6393d582** (blocking 1-4 and suggestions 5-8): the stubs are fixed; `loadRequests` runs before the count; `test/new-offline.test.ts` watches every process start of `braid new`; `test/ghfailure.test.ts` covers `noGithub`; `idleBraids` uses the read that doesn't refuse; a missing login on a GitHub project is said; board Start and `answer` as in the table; the "second list" rig refuses the second list whichever order a command reads in; `list --open` is compared with a running thread. Its Completion box 3 note is 0097/N's.

**Re-check of 7e9f0445b:** Start let a refused list through (it looked at single lookups only); it now uses the guard of the other commands, tested for the list, the second list, one lookup and a batch. The board's Go all dropped the server's text; every hold and release button now sends through `postHold` or `postGo` (`web/src/Hold.tsx`), which shows it, and `test/board-hold-toasts.test.ts` reads the page's toasts after those calls and after Go all's. The buttons themselves aren't clicked: the tests have no DOM. The limit-pause "Resume now" lifts no hold and is unchanged.

**CI of 7e9f0445b, 9 failures. In none was a hold at fault:**
- Board Hold all with a batch refused: the test. Hold all asks only about braids the board shows Done; there was one, so one single lookup was made and GitHub answered it (open PR, brief stamped Done: the braid is Done). The case now has enough Done braids for a batch. Hold all with only unanswered braids is the list, second-list and single-lookup cases.
- The six "a hold always goes on" table rows: the test. It read the local `pm/demo`; a hold writes `origin/pm/demo` and leaves the PM's branch alone. The same stale ref made "queue/release changed nothing" pass without proving it; fixed too.
- "A Go never queues a finished braid": expected behaviour. No go text now; the reply says `is done` or `is dropped`.
- "A miss is remembered across CLI runs": the test's script ran as `--input-type=module`, which the eval worker of the progress line inherits, so its `require` fails when the worker gets to run before the process ends. Both such scripts now run as CommonJS.

**Re-check of 362af46f6:** the board's lookup of a single PR now names a rate limit's reset (`withAcceptedPrsAsync`, without blocking); Start names a hold before GitHub's silence; the test once called "a batch of lookups" is "many single lookups", as the board never batches. The PM accepts ten names and `and <n> more` (windy-chair-z7qm). The braid branch with `main` is merged in.

**Tests changed, by what changed.**
- A stub's meaning: `board-hold-all`, `board-hold-go`, `programme-switch`, `stored-statuses` (`S`), `holds`, `board-steer`, `pm-requests` used a failing `gh` to mean "nothing on GitHub" and now answer an empty list.
- Expected behaviour: `lookup-bound` tables (unanswered states refuse; a hold goes on and names the braid); `github` (`absent: true`); `reserve` (a second remote isn't asked); `open`, `edit` (no count line); `launch` (`itemBranch` is synchronous); `stored-statuses` "dropped dependency" now runs `start` with GitHub unread.
- Test setup that was wrong: in `lookup-bound`, `queue` with "a single lookup" refused printed nothing because the queue read more than eight items and asked a batch, which answered; that case now has no other accepted items. Its fake `gh` also answered "merged" for a PR the test had set to open.
- `everyday-reads` "a line of 20 braids" (review point 2).
- New: `test/everyday-reads.test.ts`, `test/ghfailure.test.ts`, `test/new-offline.test.ts`, the refusal, hold and release tests at the end of `test/lookup-bound.test.ts`, one in `board-start` and in `requests-wait-answer`.

**Docs:** updated `docs/braids-format.md` (no count line, the fetch, the deciding commands, holds, releases of finished braids), `docs/cli.md` (`hold`, `release`) and `docs/board.md` (Hold and Go). Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/decisions.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

**Files 0097/N changes too:** `src/commands/done.ts` (the GitHub check moved before the preset checks, `requireAnswered`, the reset time in `gh()`), `src/commands/requests.ts` (a note in `prsOf`, the unread reason in `waitEnding`), `src/braids/requests.ts` (`liftQueue`'s optional `known`). `src/braids/gitbranch.ts` is untouched.

Decisions: a project with no GitHub to ask goes on with stored statuses; a hold never refuses (log, `Decided:`).
For later items:
- 0097/E: a board hold runs `gh` synchronously for up to 5 s, so the board answers nothing meanwhile: `holdAction` → `silentOf` (`src/board/holding.ts`) and `holdProgramme` (`src/board/switch.ts`), both through `liveHolding` and `holdGh` (`src/commands/braids.ts`). Hold all asked GitHub nothing before.
- 0097/N: the record's own fetch, `ls-remote` and push in `src/braids/gitbranch.ts`, which `braid new`'s reservation and every hold's write use, have no time limit; this strand limits only the lookup of taken numbers and the wait for GitHub.
Needs the user: none

## Impact

- components: the `braid` CLI, the board (Hold, Go, Start and two toasts). Shared pieces and their users, found with `rg` over `src` and `test`: `readPrStates`, `readGithub`, `withAcceptedPrs`, `withAcceptedPrsAsync` (board, `list`, `view`, `status`, `accept`, `clean`, `edit`, `handover`, `facts`, `requests`); `live` / `liveDeciding` / `liveHolding` (`braids.ts`, `queue.ts`, `pauses.ts`, `moves.ts`, `launch.ts`, `switch.ts`, `holding.ts`); `GhRunner`'s new optional `timeoutMs` (`runGh`, `holdGh`); `idleOf` now says `dropped` apart from `done` (`sendGo`; `steerer.ts` reads only `unstarted`); `fetchRemotes` (`strand new`, `list --open`); `fetchProblem` (`new`); `itemBranch` (`launch`, `pr wait`, `facts`); `liftInLine` (`queue`, `switch.ts`); `liftQueue` (`queue.ts`); `readThreads` (`list --open`).
- docs: `docs/braids-format.md`, `docs/cli.md`, `docs/board.md`.
- client communication: `braid new` no longer prints "Open braids" (no skill reads that line: `rg "Open braids" .agents`, no hit); a hold works during a GitHub outage and names what it held as open.

## Verified

- Type check passes on the final code: `npm run typecheck`, exit 0.
- CI's full suite is green on the final code, a67825771 (run 51457487042), the new and changed tests included:
  - [Ubuntu](https://github.com/exones/braid/actions/runs/51457487042/job/159014103423): 2438 tests, 2434 passed, 0 failed, 4 skipped; Pester 173 passed, 0 failed, 2 skipped.
  - [Windows](https://github.com/exones/braid/actions/runs/51457487042/job/159014103812): 2438 tests, 2437 passed, 0 failed, 1 skipped; Pester 175 passed, 0 failed.
- Boxes 1 and 2, the new tests on the old code: draft PR #752 (never merged, closed; head e9a011f468c4a7da1f1eb3b56576f3fee761bf87) had `src/` and `web/` as at the merge base and `test/` as here. [Its Ubuntu run](https://github.com/exones/braid/actions/runs/51464046734/job/159036396090): 101 of 2456 failed. Its `test/` differed: `ghfailure.test.ts` removed (its module didn't exist), and 20 probe tests added at the end of `lookup-bound.test.ts`, one per command and refusal with the same assertions, asking `release` as `release --programme --first`; no existing assertion changed.
  - Box 2: `braid new starts no gh and no t3 process` failed with "braid new called gh", from `readPrStates`.
  - Box 1: all 20 probe tests and the 4 original ones failed. No refusal at all: `queue` (list, second list, single lookup), `release --first` (all four), `clean` (second list, single lookup, batch). `queue` with a batch went past GitHub to "already in the line". A wrong answer instead of naming GitHub: `accept` "it has no PR" (single lookup, batch), `edit --status Done` "has no merged PR" (second list, single lookup, batch). Refused already, lacking only the reset time: `accept` (list, second list), `clean` (list), `edit --status Done` (list).
- CI at 6393d582 failed on Ubuntu with 66 tests (job 158986992247) and at 7e9f0445b with 9 (job 158999080592); the causes are fixed as listed above.

## Assumed or not checked

- assumed: the new hold tests fail on the code before this change: their reasons in the probe's log weren't gone through.
- assumed: `gh`'s words for a rate limit, a missing login and a missing GitHub remote, and GraphQL's `NOT_FOUND` for a PR number that isn't there, are as matched: read from known messages, not provoked.
- not measured: how much faster `new`, `list --open`, `launch` and `queue` are.
