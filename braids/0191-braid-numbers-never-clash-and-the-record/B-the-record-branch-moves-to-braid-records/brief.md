---
id: '0191/B'
title: "The record branch moves to braid-records by itself"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: ['0191/A']
order: 20
---

## Goal

The record branch is called `braid-records`. A project that has `braid-requests` moves to it with its first record write after the update: no command to run, no moment at which anyone must stop, and nothing lost. The old branch stays where it is.

Expected size: about 350 lines in 6 files (200 of them tests), plus the name in about 25 source files and 35 tests, most of them comments and help text.

## Start here

- `src/braids/gitbranch.ts`: `fetchBranchG`, `fetchForWriteG`, `writeTipsG`, `readingG`, `currentFilesG`, `rebaseG`, `writeBranchG`. The replay of local commits and the per-file merge of two versions exist already; the move reuses them.
- `src/braids/requests.ts`: `REQUESTS_BRANCH`, the `REQUESTS` spec and its `merge`. Every reader and writer goes through this spec, so the move belongs in the spec and `gitbranch.ts`, not in the commands.
- `test/requests-record.test.ts`: a bare origin with several clones; `test/read-caches.test.ts` and the process count test of 0097/C.

## Change

- **Start from the old branch.** The first write creates `braid-records` from the tip of `braid-requests`, with the write's own commit on top. Both branches share their history, so no file is copied or rewritten.
- **Take in late writes.** A commit on the old branch (origin's, or this clone's own unpushed ones) that `braid-records` doesn't contain is taken in by the next write, as a merge with the old tip as second parent. A file changed on both sides goes through the record's existing merge, which keeps every event. What was taken in is then an ancestor: Git's history is the only state, and there is no marker, setting or switch-over date.
- **Read both until then.** Reads show the new branch with such late commits on top, so a hold or an answer written by a machine not yet updated counts at once. Before the first write, reads show the old branch.
- **Say it once.** A write that takes in commits made on the old branch after the move prints one warning: another machine still writes `braid-requests`; update braid there.
- **Never write the old branch**, and never delete it.
- `src/braids/requests.ts` and every message, help text and comment in `src/` and `scripts/`: the new name, from the constant where text is built.
- **`braid new` names a clash it can see** (the PM, from 0191/A's live check, 2026-12-23): a braid planned offline keeps a number that isn't reserved; when another clone has reserved that number since, today only `braid check` says so. The next `braid new` in that checkout prints the same warning, one line per such folder, from the record it has just read: `reservedElsewhere` in `src/braids/check.ts`, shared, not copied. It changes nothing else about the run, and starts no more git processes.
- `docs/cli.md`, `docs/board.md`, `docs/braids-format.md`, `docs/getting-started.md`, `docs/development.md`: the name; getting-started also gets the go-back steps.
- Shared: the `REQUESTS` spec and `gitbranch.ts`, used by every request, hold, snooze and lifecycle reader and writer, the board included. `braid-inbox` uses the same code and has no old name: its behaviour stays the same.

## Already decided

- The design above is decided (golden-wagon-eaxf, A, by the PM in the user's free mode, 2026-12-23): nothing is copied or deleted, and one push goes back. `braid-inbox` doesn't move in, and nothing is mirrored to the old branch.
- What happens to a write in flight:
  - two updated machines create `braid-records` at once: the second push is refused, fetched and redone on top (0191/A);
  - a process of the old version on the same machine: it takes the same lock file (`.braid/requests.lock`, name kept), so writes take turns, and its commit is taken in as a late write;
  - the board, an agent or a second machine still on the old version: it keeps writing `braid-requests` and its writes are taken in, but it doesn't see what is written on `braid-records` until it is updated.
- Going back: fast-forward the old branch, `git push origin braid-records:braid-requests`, and install the earlier version. It works because the new branch contains the old one; if the push is refused, a late write isn't taken in yet: run any braid write and push again. The way forward again is the same move.
- When the old branch is deleted, on the user's word and after every machine is updated, nothing needs changing: a missing old branch is the normal state of a new project.
- Checked with plain Git on 2026-12-23 in scratch clones (Git 2.55): the second of two creating pushes gets `[remote rejected] (reference already exists)`; after merging the old tip, `git rev-list old ^new` is empty; the go-back push is a fast-forward; one `git fetch` that names a missing branch fails as a whole, while a pattern (`refs/heads/<prefix>*`) doesn't.
- **The real record branch of this repository stays where it is** (the PM, 2026-12-24) until the PM has checked the move live and the merge into `main` is agreed. A build of this branch run in any checkout of this repository would move it with its first record write. So the worker's and reviewer's own braid commands use only the installed `braid`; `dist/cli.js` of this branch runs only in scratch clones whose `origin` is a local bare repository.
- No local tests, gates or builds (the PM, 2026-12-24): CI's full suite is the proof. A proof that asks for a red run before the change, or with taking in switched off, comes from CI on the draft PR (the tests pushed first), or from a test that itself runs the bad case.
- Related to 0097/N (A write to the record makes fewer trips to GitHub, Planned): it changes `writeBranchG` too, so that a write pushes first and fetches only after a refusal. It isn't in `main`; whichever merges second takes the other in. Keep the look at the old branch in one place, so that 0097/N can find it, and name it in report.md under "For later items".
- `braid new` already uses `checkPublicText` (0093/D, in `main` since #736): nothing to swap.

## Out of scope

- A migration framework or format versions (0101); mirroring writes to the old branch; renaming `REQUESTS`, `requests/` or the lock file; the skills and `AGENTS.md` (0191/C).

## Failure modes

- A write offline during the move: `braid-records` exists only locally, perhaps with a merge in it. `rebaseG` replays commits with `diff-tree`, which shows nothing for a merge commit, so what the merge took in must be taken in again on the new base.
- Another clone's own unpushed commits on its local `braid-requests`: taken in by that clone's next write.
- A worktree has the old branch checked out: the move goes on, and that worktree isn't touched. One that has the new branch checked out is refused as today.
- An older version finds `braid-requests` deleted on origin and pushes it again from its local copy: its commits are taken in like any late write.
- The caches keyed by the branch tips (`loadRecord`, the read-only run's memo, `.braid/` caches) keep an old reading after only the old branch moved.
- A project whose hooks or branch rules allow only the old name: the push is declined; the write stays local with today's warning and nothing is lost.

## Completion

- [ ] A project with `braid-requests` moves with its first write, and every request, hold, snooze and lifecycle event reads the same before and after
  Proof: a test on a record with every file kind compares the parsed record before and after; the old branch's commit on origin is unchanged.
- [ ] Nothing is lost when others write to the old branch before, during and after the move
  Proof: a test with one origin and three clones: two updated ones (one writing through the board's asynchronous writer, one running several CLI writes at once) and one writing `braid-requests` as `main` does today, with a write forced between fetch and push, one to a file both sides change, and one made offline. Afterwards every event written is read in both updated clones. The known bad case: with taking in switched off, the test fails.
- [ ] A hold written on the old branch after the move is honoured by `braid start` after a fetch, before any write has taken it in
  Proof: a test that is refused, naming the hold.
- [ ] Going back works: after the documented push, code that reads only `braid-requests` sees everything written on `braid-records`, and a second move forward loses nothing
  Proof: a test that runs the documented command, writes on the old branch, then writes with the new code.
- [ ] braid never writes or deletes `braid-requests`, and a new project never gets it
  Proof: a test records every `git` call of a write, an offline write and `braid clean --yes`; none names the old branch as a push or `update-ref` target.
- [ ] With nothing to take in, a request write and a read start no more git processes than on `main`
  Proof: 0097/C's process count test passes with its numbers unchanged, on a moved project with the old branch still there.
- [ ] After an offline plan whose number another clone then reserved, the next `braid new` still succeeds and prints one line naming both folders; without a clash it prints nothing more
  Proof: a test with two clones and a bare origin, which fails before the change; and one without a clash.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; a search for `braid-requests` outside `braids/`, `epics/` and the history finds only the old-name constant, its tests and the text about the move.
- [ ] CI's full suite is green on Windows and Ubuntu on the final code (no local gate: the PM, 2026-12-24)
  Proof: the CI runs of the PR's head, linked in report.md, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `BranchSpec.old`: the earlier name, set only on `REQUESTS`. One fetch asks for both names by the pattern `braid-re*s`; the one `for-each-ref` that names the tips also counts the old tips against the new ones (`%(ahead-behind:<sha>)`, the shas from the ref files), so "nothing to take in" costs no process.
2. Reads (`currentFilesG`) lay late commits on top, with the record's own merge; `tipsKey` puts them in every cache key.
3. Writes: `baseG` is the one place that looks at the old branch. The base is the old tip when there is no new branch, else `rebaseG`'s with each late tip merged in (`takeInG`). `rebaseG` replays only the new branch's own commits (`--first-parent`) and takes in again what a local merge had taken in.
4. The name in `src/`, `scripts/`, tests and docs; `braid new` prints `reservedElsewhere` from the record it read for its last line.
5. Proof: `test/record-move.test.ts` (the move, writes around it with the bad case, going back, no write to the old branch), the process counts of 0097/C repeated on a moved project, the fixture of `process-budget.test.ts` moved too. CI on the draft PR.
