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

Expected size: about 200 lines in 10 files.

## Start here

- `src/commands/edit.ts`, `newBraid`: calls `openBraidsLine` (`src/commands/braids.ts`), which reads every braid and GitHub only to print "Open braids: N".
- `src/braids/numbers.ts`, `fetchRemotes`: `git fetch --all` with no time limit, also from remotes that hold no braids.
- `src/commands/coordinate.ts`, `readThreads`: the T3 read of `list --open`, through the `t3` command line only, for the word "stale". The user's PM saw it wait 60 s and give up. `readSnapshot` and `defaultSignIn` (`src/t3/read.ts`) are how `status` reads over the sign-in.
- `src/commands/pr-ref.ts`, `itemBranch`: reads the whole project, GitHub and T3 to learn a branch name; used by a reviewer's `launch`, `pr wait` and `facts`.
- `src/commands/queue.ts`, `liftInLine`: reads the requests again for every braid in the line; also used by `src/board/switch.ts`.

## Change

- `braid new` prints no "Open braids" line any more; `openBraidsLine` goes, with its test and its mentions in the docs.
- `fetchRemotes` fetches `origin` only, with a time limit; without a remote named `origin` it fetches all, as today. When the fetch fails or runs out of time, `new` and `strand new` refuse as today and name `--no-fetch`.
- `list --open` reads T3 over the sign-in first, the command line as fallback, within the same total limit. An unread T3 keeps today's note.
- `itemBranch` takes the name from the braid's files and branches, without GitHub or T3.
- `liftInLine` reads the requests once for the whole line and writes only for a braid that has an open wait.
- Shared: `fetchRemotes` (`new`, `strand new`), `itemBranch` (`launch`, `pr wait`, `facts`), `liftInLine` (`queue`, the board's switch), `readThreads` (`list --open`).

## Already decided

- The PM, 2026-12-23 (windy-basket-sg8b): this strand; `new` drops the count, with no copy on disk.
- The coordinator, 2026-12-23: `launch --child` and `review` go to 0097/N (A write to the record makes fewer trips to GitHub), so the two strands share no source file and can run side by side.
- 0191/A (braid new reserves its number on origin) changes `src/commands/edit.ts` and `src/braids/numbers.ts` too. Whichever merges second takes the other in and keeps both behaviours.
- Start from the braid branch once 0097/L (Queue, release and hold look up only the PRs they need) is merged.

## Out of scope

- How a record write talks to GitHub: 0097/N.
- `git log` over the whole history in `takenIds`: it keeps a deleted number from coming back.
- `status` reading only its own braid.

## Completion

- [ ] `braid new` calls neither GitHub nor T3 and prints no "Open braids" line
  Proof: a test whose `gh` and `t3` runners fail when called; it fails before the change.
- [ ] `new` and `strand new` fetch `origin` only, and end with a message naming `--no-fetch` when the fetch passes its limit, creating nothing
  Proof: tests with a second remote that fails when it is asked, with no `origin`, and with a fetch that never answers.
- [ ] Signed in, `list --open` starts no `t3` process and marks the same braids stale as over the command line; with T3 unread it marks none and says so
  Proof: a test that compares both ways on the same stubbed threads, and one with T3 unread.
- [ ] A reviewer's `launch`, `pr wait` and `facts` learn the item's branch without GitHub or T3, and the name equals today's
  Proof: tests for a strand, a lone story, a braid with strands, and a braid that lives only on its branch; the check that the PR belongs to the item keeps its tests unchanged.
- [ ] A line of 20 braids costs one read of the requests, and an open old wait in it is still lifted
  Proof: a test that counts the reads and one with an open wait.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI runs of the PR's head, linked in report.md.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
