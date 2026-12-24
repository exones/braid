---
id: '0088/Q'
title: "clean keeps a repository inside an ignored folder"
status: Planned
labels: ["kind:task", "tier:L"]
dependencies: ['0088/P']
order: 35
---

## Goal

`braid clean` never deletes a git worktree or a clone with work in it because it lies in an ignored folder of a finished worktree. And CI is green on the early PR #706. Both hold #706 back: its review found the first, its CI the second.

Expected size: about 200 lines in 6 files, most of it tests.

## Start here

- `src/braids/remove-worktree.ts`: `worktreeUnsafe`, `submoduleUnsafe`, `worktreeRecords`, `newLink`.
- `src/braids/leftovers.ts`: the reason an orphan folder stays; its comment says ignored files are not work.
- `test/git-pin.test.ts`, "every test file imports the pin first".
- The review: https://github.com/exones/braid/pull/706#issuecomment-8012464047, blocking finding 2.

## What the review found

A finished worktree `W` ignores `nested/`; `W/nested/inner` is another worktree, or a clone, with an uncommitted file. `git status` in `W` is empty, so `W` counts as clean, and `git worktree remove --force W` deletes `inner` with it (measured by the reviewer with git alone in a scratch repository; that braid does the same is `inferred:` from the code). Agent tools do put worktrees in ignored folders, `.claude/worktrees/` for one.

## Change

1. **A worktree of this repository inside the folder keeps it.** Any other worktree git lists whose folder exists and lies inside the one to be removed keeps it, whatever its state: its own rules decide about it, and once it is gone the outer one goes at a later run. The reason names it in the terminal, and nothing of it in the public request.
2. **Any other repository inside an ignored folder keeps it when it holds work.** Look for a `.git` (folder or file) in the ignored folders, and judge each repository as a submodule is judged (`submoduleUnsafe`). A repository with no remote holds work. One that can't be read keeps the folder. One with everything on its remote doesn't: caches such as fetched modules must not keep folders for ever.
   - Don't walk into `node_modules`, never follow a link, and look only when nothing else keeps the folder.
3. **The same for a leftover folder git no longer lists** (`leftovers.ts`) and a half-deleted one, as far as they go through other checks.
4. **CI:** `test/clean-abandoned.test.ts` imports the pin (`./support/git-pin.ts`) first, as the pin test requires.
5. **Docs:** `docs/cli.md` says what an ignored folder can still lose and what now keeps it; `docs/decisions.md` if a decision there becomes untrue.

## Failure modes

- A linked `node_modules` or another ignored link: never walked, its target never touched.
- The walk costs time on checkouts with large build output. Say in the report what it does per folder, and by how much it grows, measured on one folder made in the scratch area, not on a real project.
- An initialised submodule must not be judged twice, nor count as a repository inside an ignored folder.
- The outer folder's own `.git` is not a repository inside it.

Regression tests: 1 and 2 red on the code before this strand, shown by a draft PR with only the test files, closed afterwards.

## Already decided

- The coordinator, 2026-12-24: fixed in code, not only said in #706's text, since the hourly clean runs with nobody watching.
- The limits on this PC until the PM says otherwise: no local test run, gate or build beyond one `npm run typecheck`, not one test file; CI runs the tests; stop no process, list or watch no processes, no command loops or bursts, no clean over a real project, dry run included. Never touch drive F:.

## Out of scope

- The text of #706 (the coordinator's) and the review's four suggestions.
- Which finished threads let go of a folder (0088/L).

## Plan

1. `notLinkedWorktree` already lists the worktrees: one inside the folder keeps it there, with no extra git process.
2. The two `git status` calls clean already makes (worktree, submodule) and the half-deleted folder's also list the ignored folders (`--ignored=matching`). `ignoredRepository` walks those last, finds each `.git`, checks that git there answers for that folder, and judges it with `submoduleUnsafe`; the ignored folders of submodules and of repositories found are walked too.
3. An orphan folder: one `git ls-files --ignored`, then the same walk. `orphanCandidates` already leaves out a folder with a listed worktree in it.
4. `test/clean-inside.test.ts`, red on the code before in a draft PR; the pin import; the docs.

## Completion

- [x] A finished worktree with another worktree of the repository inside an ignored folder stays, by id and over the whole project, and goes once the inner one is gone
  Proof: tests that CI ran, named in report.md, red on the code before.
- [x] One with a clone inside an ignored folder stays when the clone has an uncommitted file, a commit on no remote, or can't be read, and goes when everything in it is on its remote
  Proof: tests that CI ran, named in report.md; the first two red on the code before.
- [x] An ignored junction or link and a `node_modules` are not walked
  Proof: a test that CI ran, named in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the link to that run in report.md, which also says that the local gate didn't run.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
