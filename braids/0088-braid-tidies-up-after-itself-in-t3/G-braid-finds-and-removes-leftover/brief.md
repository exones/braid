---
id: '0088/G'
title: "braid finds and removes leftover checkouts"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: []
order: 15
---

## Goal

On 2026-12-22 drive C: filled to 0.4 GB free: worker checkouts piled up, 149 folders under everix4's worktree folder and 50 under agento's, some of them orphans git no longer lists. The user asked: "Why can't braid clean do / see if some should have been removed but were not?" `braid clean` today removes only one item's checkouts when someone runs it, keeps a checkout when T3 is slow ("T3 didn't answer"), and never looks for the checkouts of Dropped items, closed PRs or folders git no longer lists. After this strand, braid finds every checkout left behind in a project and removes the safe ones by itself.

## Start here

- `docs/cli.md`, "braid clean" (what it removes, what it never removes, the cleanup request), and `src/commands/clean.ts`, `src/braids/remove-worktree.ts`, `src/braids/worktree-checks.ts`.
- `src/board/tidy.ts` (0184's tidier, run by the acting board at each full read) and `docs/board.md`, "Signed in, the acting board tidies".

## Change

- The whole-project `braid clean` (no number; dry run unless `--yes`) also finds:
  - the checkouts and local branches of Dropped braids and strands, and of items whose PR was closed without a merge: removed only when the branch tip is on `origin` and the checkout holds no work (the same work checks as today);
  - orphan folders under the project's worktree folders (the braid worktree folder and the folders T3 makes `t3-*` checkouts in) that `git worktree list` doesn't list: removed only when braid can show they hold no work (state the rule, e.g. the folder's `.git` link names this repository's gone admin folder and every file matches a commit on `origin`); otherwise named in the cleanup request with its size;
  - checkouts kept earlier because T3 didn't answer: tried again on the next run, with the T3 read retried once before keeping.
- The acting board runs this sweep by itself, signed in, for each project it watches, at most once an hour and only while nothing else of the board waits on it (state the interval); standard error says `<project>: cleaned: removed <n>, kept <m>`. Signed out it removes nothing T3 must rule out, as today.
- Nothing is removed that is dirty, holds unpushed commits (also in a submodule), is locked, or that a running thread uses; when in doubt, keep and name it.
- Shared: `src/commands/clean.ts` (every `braid clean` run, and `accept --merge`'s clean step) and `src/board/tidy.ts` (the board's tidier). 0097/B changes clean's scope and timeout: merge `main` first and stay within its rules.

## Already decided

- The PM, 2026-12-22, from the user: a scope addition to 0088; a data case under steady, so it goes to the user before it merges.
- Keep over remove: a false keep costs a later run, a false removal costs work.
- No older braid versions run anywhere; existing records and `.braid/` state still load.

## Out of scope

- Showing leftovers and disk space in `braid doctor` and on the board (0088/H).
- T3 threads (0184, 0088/E) and T3 checkpoint refs (0088/D).
- Removing anything on a real machine during this strand beyond a dry run: it happens once the merged code runs.

## Plan

1. `src/braids/leftovers.ts` (new): the orphan folders of a repository. Candidates are the folders in the braid worktree folder, and the `t3-*` folders in the folders T3 makes checkouts in, that `git worktree list` doesn't list. Each one gets one of these verdicts:
   - empty: may go;
   - its `.git` file links to this repository's `worktrees/<name>` admin folder, and that folder is gone or links elsewhere: may go only when the folder's tree (every file that isn't ignored, hashed through a temporary index and object folder, so the repository gets no write) equals the tree of a commit on `origin`; otherwise kept;
   - a `.git` folder, or no `.git` link: kept and named with its size;
   - a link to another repository: not this project's, so no line.
2. `src/commands/clean.ts`:
   - Abandoned items: a Dropped item (or a strand of a Dropped braid), and an item whose PR closed without a merge. Their branches and worktrees go only when the branch tip is on `origin` and the worktree holds no work. A closed PR of an item that isn't finished also needs T3 read, with no thread (in any state) listing the folder. A Dropped item's recorded children go as a merged item's do, with no PR head counted as safe.
   - The whole-project run reads T3 once more when the first read failed, and asks a `thread show` that got no answer once more, before keeping.
   - Orphan folders: lines, removal with `--yes` (T3 read, no live or listed thread there, folder free), and kept ones in the cleanup request with their size.
3. `src/board/sweep.ts` (new waker, after the tidier): for each project it acts for, signed in, at most once an hour (the last start is kept in `.braid/clean-sweep.json`, so a restart doesn't sweep again), it starts `braid clean --yes` as a child process the board doesn't wait for, one at a time, killed after 30 minutes. When the child ends it logs `<project>: cleaned: removed <n>, kept <m>`. Signed out it starts nothing and says so once.
4. Tests: one scratch repository per kind and per keep case (`test/clean-leftovers-sweep.test.ts`), and a fake clock and fake MCP client for the sweeper (`test/board-sweep.test.ts`). Then docs (`docs/cli.md`, `docs/board.md`), the gate, a read-only dry run on agento and everix4, and report.md.

## Completion

- [x] The whole-project `braid clean` finds and, with `--yes`, removes the checkouts of Dropped items and closed PRs, orphan folders proved empty of work, and checkouts kept earlier for a slow T3; and keeps every dirty, unpushed, locked or in-use one
  Proof: new tests on scratch repositories, one per kind and one per "keep" case; each keep test fails when its guard is removed.
- [x] The acting board runs the sweep by itself at the stated interval, signed in, and does nothing T3 must rule out when signed out
  Proof: tests with a fake clock and a fake T3 client.
- [x] Dry run on this machine's real projects (agento and everix4, read-only): what it would remove and keep, with sizes, in report.md; nothing applied
  Proof: the dry run's counts and a sample of its lines under report.md's Verified.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (`docs/cli.md`, `docs/board.md`), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
