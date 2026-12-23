Everyday reads no longer wait for what they don't use, and a command that decides from a PR refuses when GitHub didn't answer. No test ran on this PC; CI's full suite on the PR stands in, and its result was not in when this was written.

## What changed and why

**Refused GitHub calls** (first, as the PM ordered). `requireAnswered` (`src/board/ghfailure.ts`) refuses, changing nothing, when the PR list, the second list of open PRs, a single lookup or a batch got no answer. A rate limit is named with its reset from `gh api rate_limit`. Where there is no GitHub to ask (no `gh`, no login, no GitHub remote), commands go on as before.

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
| `release <n> --only` | `switch.ts` `letOnly`, now read before its writes | stored status |
| `release --programme` | `switch.ts` `releaseProgramme` | stored status |
| `release --all` (Go all) | `pauses.ts` `resumeAllHoldsCommand` | stored status |
| board Go (braid, Go all) | `holding.ts` `decidable`, before the hold is lifted | stored status |
| `hold --programme` | `switch.ts` `startedOf`, `pauses.ts` `doneOf` (sprinters) | stored status |
| `hold --all` | `pauses.ts` `pauseAllCommand` | stored status |
| `backlog`, `drop` and their undo | `moves.ts` `findItem`, `underWay` | stored status; a lookup unnoticed |
| `start`, without `--force` | `start.ts` | stored status |
| `launch` (worker, fast-lane cap, line refusal) | `launch.ts`, `queue.ts` `lineRefusal` | stored status |

Commands that only print (`list`, `view`, `status`, `next`, `requests`) say on stderr what they couldn't read. The go text's "done or never started" read (`idleBraids`) runs after the release is written, so it can't refuse: it then calls no braid done or unstarted.

**Everyday reads.**
- `braid new` prints no "Open braids" line; `openBraidsLine` and `loadOpenBraids` are gone.
- The fetch of `braid new`, `strand new` and `list --open` asks `origin` alone (all remotes only without one), and it and `braid new`'s `ls-remote` stop at 60 s. A fetch that ran out of time isn't run again; with `origin` answering, `new` still reserves (0191/A's behaviour).
- `list --open` reads T3 over the sign-in first, the command line as fallback, within the same limit.
- `itemBranch` reads the braid's files and branches only.
- `liftInLine` reads the requests once for the line; `liftQueue` takes them.

**Merged in:** the braid branch with `main` (0191/A, 0097/H, 0097/D's `readPrStatesAsync`). The board's `readPrStatesAsync` also treats a refused second list as unanswered, so it keeps its last good read.

**Tests changed with the behaviour:** `lookup-bound` tables (unanswered states now refuse); `holds`, `board-hold-all`, `board-steer`, `pm-requests` used a failing `gh` only to mean "nothing on GitHub" and now answer an empty list; `reserve` (a second remote is no longer asked); `open` and `edit` (no count line); `launch` (`itemBranch` is synchronous). New: `test/everyday-reads.test.ts`, and the refusal tests at the end of `test/lookup-bound.test.ts`.

**Docs:** updated `docs/braids-format.md` (no count line, the fetch, the rule for deciding commands) and `docs/cli.md` (`release`). Unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/decisions.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

**Files 0097/N changes too:** `src/commands/done.ts` (the GitHub check moved before the preset checks, `requireAnswered`, the reset time in `gh()`), `src/commands/requests.ts` (one note in `prsOf`), `src/braids/requests.ts` (`liftQueue`'s optional `known`). `src/braids/gitbranch.ts` is untouched.

Decisions: a project with no GitHub to ask goes on with stored statuses (log, `Decided:`).
For later items:
- 0097/N: the record's own fetch, `ls-remote` and push in `src/braids/gitbranch.ts`, which `braid new`'s reservation uses, have no time limit; this strand limits only the fetch and `ls-remote` in `src/braids/numbers.ts`.
- While GitHub refuses, a release, a programme's hold and Hold all now refuse too. That is this brief's rule; if holding should still work in an outage, it needs its own decision.
Needs the user: none

## Impact

- components: the `braid` CLI and the board's Go. Shared pieces and their users, found with `rg` over `src` and `test`: `readPrStates`, `readGithub`, `withAcceptedPrs` (board, `list`, `view`, `status`, `accept`, `clean`, `edit`, `handover`, `facts`, `requests`); `live` / new `liveDeciding` (`braids.ts`, `queue.ts`, `pauses.ts`, `moves.ts`, `launch.ts`, `switch.ts`, `holding.ts`); `fetchRemotes` (`strand new`, `list --open`); `fetchProblem` (`new`); `itemBranch` (`launch`, `pr wait`, `facts`); `liftInLine` (`queue`, `switch.ts`); `liftQueue` (`queue.ts`); `readThreads` (`list --open`).
- docs: `docs/braids-format.md`, `docs/cli.md`.
- client communication: `braid new` no longer prints "Open braids"; no skill reads that line (`rg "Open braids" .agents`, no hit).

## Verified

- Type check passes on the final code: `npm run typecheck`, exit 0.

## Assumed or not checked

- assumed: every test, the new and changed ones included, passes: none was run here (local tests stopped); CI on the PR decides.
- assumed: the new refusal tests fail on the code before this change: not run.
- assumed: `gh`'s words for a rate limit, a missing login and a missing GitHub remote, and GraphQL's `NOT_FOUND` for a PR number that isn't there, are as matched: read from known messages, not provoked.
- not measured: how much faster `new`, `list --open`, `launch` and `queue` are.
