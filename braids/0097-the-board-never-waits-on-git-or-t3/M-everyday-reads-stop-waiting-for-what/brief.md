---
id: '0097/M'
title: "Everyday reads stop waiting for what they don't need"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0097/L']
order: 48
---

## Goal

For the user, who said on 2026-12-23 "braid speed bothers me a lot": `braid new`, `braid list --open`, a reviewer's `braid launch` and `braid queue` no longer wait for something they don't use.

Expected size: about 300 lines in 14 files.

## Start here

- `src/commands/edit.ts`, `newBraid`: calls `openBraidsLine` (`src/commands/braids.ts`), which reads every braid and GitHub only to print "Open braids: N".
- `src/braids/numbers.ts`, `fetchRemotes`: `git fetch --all` with no time limit, also from remotes that hold no braids.
- `src/commands/coordinate.ts`, `readThreads`: the T3 read of `list --open`, through the `t3` command line only, for the word "stale". The user's PM saw it wait 60 s and give up. `readSnapshot` and `defaultSignIn` (`src/t3/read.ts`) are how `status` reads over the sign-in.
- `src/commands/pr-ref.ts`, `itemBranch`: reads the whole project, GitHub and T3 to learn a branch name; used by a reviewer's `launch`, `pr wait` and `facts`.
- `src/commands/queue.ts`, `liftInLine`: reads the requests again for every braid in the line; also used by `src/board/switch.ts`.

- GitHub's refusal, read in the code on 2026-12-23, when it answered "GraphQL: API rate limit already exceeded" to `gh pr view` and `gh pr merge` (every agent of every project shares one account's 5000 points an hour):
  - The PR list refused: `accept`, `clean`, `handover`, `facts` and `edit --status Done` refuse with `gh`'s words, but name no reset time.
  - `liveRead` (`src/commands/braids.ts`) falls back to the stored statuses without a word; find which deciding commands go through it (`queue`, `release`, `hold` and others).
  - `withAcceptedPrs` (`src/board/accepted-prs.ts`): up to 8 single lookups that get no answer say nothing, and the item reads as having no PR; a batch only prints a note, and the command goes on.
  - `withOpen` (`src/board/github.ts`): when the second list (open PRs older than the 500 newest) is refused, those PRs are missing without a word.

## Change

First, as its own commits (the PM, 2026-12-23: this part comes first):

- A command that decides something refuses when GitHub didn't answer for an item it decides about, and changes nothing; it never reads that as "no PR" or as the stored status. A command that only prints says what it couldn't read.
- When the reason is the rate limit, the message says so and names when it resets (`gh api rate_limit`, which costs nothing), for both the list and the single lookups.

Then:

- `braid new` prints no "Open braids" line any more; `openBraidsLine` goes, with its test and its mentions in the docs.
- `fetchRemotes` fetches `origin` only, with a time limit; without a remote named `origin` it fetches all, as today. When the fetch fails or runs out of time, `strand new` refuses as today and names `--no-fetch`; so does `new`, until 0191/A is in: then `new` does what 0191/A says.
- `list --open` reads T3 over the sign-in first, the command line as fallback, within the same total limit. An unread T3 keeps today's note.
- `itemBranch` takes the name from the braid's files and branches, without GitHub or T3.
- `liftInLine` reads the requests once for the whole line and writes only for a braid that has an open wait.
- Shared: `withAcceptedPrs`, `readPrStates` and `readGithub`, used by the board and nearly every command: the board keeps its last good read, as today.
- Shared: `fetchRemotes` (`new`, `strand new`), `itemBranch` (`launch`, `pr wait`, `facts`), `liftInLine` (`queue`, the board's switch), `readThreads` (`list --open`).

## Already decided

- The PM, 2026-12-23 (windy-basket-sg8b): this strand; `new` drops the count, with no copy on disk.
- The coordinator, 2026-12-23: `launch --child` and `review` go to 0097/N (A write to the record makes fewer trips to GitHub), so the two strands share no source file and can run side by side.
- 0191/A (braid new reserves its number on origin, #724) changes `src/commands/edit.ts` and `src/braids/numbers.ts` too. Whichever merges second takes the other in and keeps both behaviours; #724 is expected first. From its coordinator, 2026-12-23, read in the code at 77096a86:
  - There `braid new` calls `fetchProblem` instead of `fetchRemotes`, which stays for `strand new` and others; both share `fetchAll`. "Origin only" and the time limit go into both, and a limit on `fetchProblem`'s `git ls-remote` too.
  - A fetch that passes its limit while origin answers is not offline: the reservation is still tried.
  - A number used only on another remote's branch is no longer seen, on purpose. The test "a second remote that can't be reached doesn't stop the reservation, and is named" and the warning about a branch that wasn't fetched change with it.
- Start from the braid branch once 0097/L (Queue, release and hold look up only the PRs they need) is merged.

## Out of scope

- How a record write talks to GitHub: 0097/N.
- `git log` over the whole history in `takenIds`: it keeps a deleted number from coming back.
- `status` reading only its own braid.

## Completion

- [x] With GitHub refusing a call for its rate limit, no deciding command reads an item as "no PR" or by its stored status: it refuses, changes nothing and names the reset time; except a hold, which always goes on, counts an unanswered braid as open and names it (the PM, soft-donkey-cske); at most ten names and "and <n> more" count as naming them (the PM, windy-chair-z7qm)
  Proof: report.md lists every command that decides from a PR, with its path; tests refuse the list, the second list, a single lookup and a batch in turn, for `accept`, `queue`, `release`, `clean` and `edit --status Done`, red before the change where the command goes on today.
- [x] `braid new` calls neither GitHub nor T3 and prints no "Open braids" line
  Proof: a test whose `gh` and `t3` runners fail when called; it fails before the change.
- [x] `new` and `strand new` fetch `origin` only, and no fetch or `ls-remote` of their lookup of taken numbers runs past its limit (the reservation's own write is 0097/N's); `strand new` then creates nothing and names `--no-fetch`, and `new` does the same or, with 0191/A in, still tries its reservation
  Proof: tests with a second remote that fails when it is asked, with no `origin`, and with a fetch that never answers.
- [x] A hold waits at most a few seconds for GitHub, and a release of a held braid that turns out to be finished clears its hold, says so and sends no go text and gives no place in the line, on every release path
  Proof: tests for each hold path with the list, the second list, a single lookup and a batch refused and with a `gh` that never answers in time, and for a release of a held braid whose PR has merged on each release path.
- [x] Signed in, `list --open` starts no `t3` process and marks the same braids stale as over the command line; with T3 unread it marks none and says so
  Proof: a test that compares both ways on the same stubbed threads, and one with T3 unread.
- [x] A reviewer's `launch`, `pr wait` and `facts` learn the item's branch without GitHub or T3, and the name equals today's
  Proof: tests for a strand, a lone story, a braid with strands, and a braid that lives only on its branch; the check that the PR belongs to the item keeps its tests unchanged.
- [x] A line of 20 braids costs one read of the requests, and an open old wait in it is still lifted
  Proof: a test that counts the reads and one with an open wait.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI runs of the PR's head, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. One guard, `requireAnswered` (src/board/ghfailure.ts), for every command that decides from a PR; `withAcceptedPrs` names the items GitHub didn't answer for, the list readers treat a refused second list as unanswered and name a rate limit's reset.
2. Then the reads: no open-braid count in `braid new`, `origin` alone with a limit, T3 over the sign-in for `list --open`, `itemBranch` from the braid's files, one read of the requests per line write.
