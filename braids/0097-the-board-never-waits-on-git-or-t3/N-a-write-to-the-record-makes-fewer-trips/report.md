# 0097/N: A write to the record makes fewer trips to GitHub

PR: https://github.com/exones/braid/pull/760

## What changed

- **A write pushes first** (`writeBranchG`, `src/braids/gitbranch.ts`). It builds on the tip this clone last saw and pushes without force. With nobody else writing that is one push and no fetch.
- **After a push that didn't succeed** it always fetches and looks for its commit on origin. Found there: saved (the answer was lost). Origin moved: the change is made again, five pushes at most. After a push that was cut off or lost its answer, and whose commit isn't seen on origin, every message says it may have arrived or may still arrive: the warning, `ask`'s line, the error of a write that must reach origin, and `braid new`'s line ("may not be reserved"). After the last try, when origin has moved past the cut-off commit, the message says it was given up.
- **Every commit of a record write is its own** (found by CI on `d7f945abf`, confirmed by reading): two clones making the same change on the same tip, in the same second and under one identity, built one commit id, so the second push was "up to date" and counted as saved while its change was never applied. The old code had the hole too; its fetch usually moved the second writer into another second. Each commit's body now ends with a random `Braid-Write:` line, so finding an id on origin proves this write. Subject lines are unchanged.
- **Time limit:** 60 s for each fetch, `ls-remote` and push of a write, `braid new`'s reservation included.
- **One write after a strand's merge:** `accepted`, `done` and the requests the accept closes. If it can't be made, the message says the PR is merged and the acceptance isn't recorded; `braid accept <id>` again records it. A merge into `main` keeps its order.
- **`ask`** prints the name and `saved on origin` (or that the request is only on this machine) before it reads GitHub.
- **`launch --child` and `review`** read the child thread over the T3 sign-in first; the `t3` command line when that gives no answer, asked once. "T3 has no such thread" is an answer and starts no `t3` process. The printed line for both is unchanged.
- **Stale copies:** `forward`, a changed answer and `wait --lift` fetch before they refuse or say there is nothing to do. When that fetch fails, the answer can only come from the old copy and says so, with why ("as of the last fetch"). `wait --lift`'s stale "no open wait" existed before this change: it returned from the local refs before any write.
- **`accept --merge`** reads the record once before the merge gate, where it read it twice in a row; the read after the gate stays.

## Where a fetch is kept

- Before the first push, when the clone has no copy of the remote branch.
- Before writing a branch a worktree has checked out (`pm/<slug>`): a push would create a deleted branch again.
- After every push that didn't succeed.
- Before any refusal or "nothing to write".
- Where a command picks a request by item id, short name or words (`answer`, `withdraw`): which request is meant is a read of origin. A full handle or code needs none.
- `forward <id>` fetches only when this copy has nothing to forward. With one to forward it needs no fetch: the push can't land on a tip it hasn't seen, so any change on origin (that request closed, a second one opened, another forward) refuses it, and the write then checks the request again on the fetched tip and, finding it changed, the command starts over.
- `accept`'s fetch before it looks for requests waiting on the user, and before a merge for changed answers.

## Behaviour that differs, to know

- With origin away a write now tries the push, then the fetch, then `ls-remote` (three connections, before two).
- A declined push from a clone that was also behind is made again on the new tip and pushed once more.
- A write that hangs can hold the record's lock for up to three limits (180 s). Another writer on the same machine gives up after 60 s with the lock's error and writes nothing. Before there was no limit at all.
- The push's 60 s limit covers the project's `pre-push` hook. The command line had no limit before; a hook slower than that leaves every record write local.
- A `git` killed at its limit is only the process braid started: a transport helper or a hook it started can live on, which is why a cut-off push "may still arrive". It removes no lock file: Git removes its lock files on exit and on a signal (`lockfile.h`), and a killed process on Windows runs neither. The writes use no index. A `refs/remotes/origin/<branch>.lock` left that way makes later fetches of the branch fail with Git's reason until someone removes it; nothing is lost (writes stay local, or stop with a message that names the `.lock`), and braid doesn't remove it itself, since it can't tell it from a running git's.

## Decisions

- D0097.4 in `docs/decisions.md`.
- `src/commands/edit.ts` (one line, a file the brief lists as out of scope): `braid new` says "may not be reserved" after a cut-off push.
- `braid wait --lift` retries after a fetch: `src/commands/queue.ts` is a file the brief lists as out of scope (0097/M's, merged before this work), but without the change a write that pushes first would let it say "no open wait" from a stale copy.

## Validation

- `npm run typecheck` (source, web and tests) passed; `npm run build` passed; `braid check` OK.
- No test, gate or Pester run was made on this computer (the user's rule). CI's full suite is the test run.
- Probe PRs #761, #762 and #763: results under "Verified"; closed unmerged.
- Docs updated: `docs/braids-format.md`, `docs/cli.md`, `docs/decisions.md` (D0097.4, and D0097.1's "the write fetches"), `docs/board.md` (`review` reads over the sign-in). Unchanged, checked for what this changes: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, `docs/agents-md.md`, `docs/ci-plan-only.md`.

## Open

- CI failures on the way, Ubuntu, both fixed:
  - `d7f945abf`, 3 of 2504 failed ([run](https://github.com/exones/braid/actions/runs/51478058212)): the same-commit write (a real lost write, fixed by `Braid-Write:`), `done-merge.test.ts` still expecting two record commits, and a test file without the `git-pin` import.
  - `a0222807c`, 1 of 2521 failed ([run](https://github.com/exones/braid/actions/runs/51479717334)): `record-trips-commands.test.ts` still expected the old words for an acceptance that couldn't be recorded.
- The review on 6eed316fa is not blocking ([comment](https://github.com/exones/braid/pull/760#issuecomment-8016106853)); its small points go to a later strand.

For the live check: GitHub's own wording when two writers race (`lostRace`) is only known from documented and recorded texts. Whatever the wording, a fetch that shows origin moved redoes the write, so a miss in the wording costs nothing but is worth seeing once.

For later items:

- 0191/B: the write's only fetch is `fetchForWriteG` (`src/braids/gitbranch.ts`); add the old branch there. A write without a fetch doesn't see commits on the old `braid-requests`.

Needs the user: none

## Impact

- components: the `braid` CLI and the board write every record branch (`braid-requests`, `braid-inbox`, `pm/<slug>`) through the changed writer.
- data: no format change. A strand's accept now makes one commit, `docs(record): <id> accepted, done`, where it made up to three.
- upgrade: data already written loads as before; an older clone and this one can write the same branch, since neither forces a push.
- docs: `ask`'s `saved on origin` line, the strand accept's one write, the sign-in read of `launch --child`, the writer's description, D0097.4.
- client communication: none for skills; `ask` prints one more line.

## Verified

The code's final commit is 6eed316fa. The commit that adds this section touches only this item's folder.

- CI's full suite is green on 6eed316fa, 2523 tests on each:
  - [Ubuntu](https://github.com/exones/braid/actions/runs/51481548679/job/159095078822): 2519 pass, 0 fail, 4 skipped; Pester 193 passed, 0 failed, 2 skipped.
  - [Windows](https://github.com/exones/braid/actions/runs/51481548679/job/159095079156): 2522 pass, 0 fail, 1 skipped; Pester 195 passed, 0 failed.
- Old source with the branch's tests (#761): 43 of 2523 fail ([job](https://github.com/exones/braid/actions/runs/51481693282/job/159095574865), Ubuntu).
  - `ask`, `answer` and `withdraw` fetched and pushed; now one push.
  - A strand's `accept --merge` made 3 record writes; now 1.
  - `review` and `launch --child`, signed in, started a `t3` process each.
  - `ask`'s saved or not saved line, the time limits, and the answers from a stale copy (a changed answer, `wait --lift`, `forward`) are red there.
- No fetch after a refused push (#762): 31 of 2523 fail ([job](https://github.com/exones/braid/actions/runs/51481702544/job/159095605859), Ubuntu).
  - Red: two clones writing different requests, the same request, one many commits behind, a push refused more often than it is tried again, the five reservation races.
  - Also four tests of `braid new`'s reservation, which follow from the change.
  - Also "a T3 question that names a private detail ...", unrelated: a random request name held "zebra" (leftover 2026-12-24-rng4).
- No look at origin after a push that wasn't refused, and no `Braid-Write:` value (#763): 10 of 2523 fail ([job](https://github.com/exones/braid/actions/runs/51481710700/job/159095632892), Ubuntu).
  - Red: a push cut off at its limit that had arrived (command line and board writer), a reservation whose push was cut off after it arrived (one number, not two), origin away.
  - Red from the same-second fault: "two clones reserving a number in the same instant ...", "two clones making the same change in the same second ..." and "a refused push re-runs the change on the fetched tip".
- Two writers at once: the two-clone tests above are green on 6eed316fa and red on #762. The tests for origin away, a lost answer and a missing or never fetched branch are green on 6eed316fa; in them one clone writes.
- GitHub documents the refusal `! [rejected] main -> main (non-fast-forward)`: its page "Dealing with non-fast-forward errors", read 2026-12-24. The test with it and the texts braid's records quote is green on 6eed316fa.
- Source, web and tests type-check (`npm run typecheck`), the build works (`npm run build`), and `braid check` is OK.

## Assumed or not checked

- not checked: the board writer's limit on a push that never answers has no run on the old code. Its test fails on #761 only because `setRemoteLimit` doesn't exist there, and it passes on #763.
- inferred: "a push that reached origin and lost its answer ..." and "a lost answer with another writer's commit on top ..." pass on #763 because git had already moved the tracking ref itself. Both are red on #761.
- inferred: "a push the remote refused because the PM pushed meanwhile ..." passes on #762 because both writers share one clone, so the ref is already moved.
- not checked: "two clones writing at once lose no request" and "two clones opening requests at once never get the same words" passed on #762; whether they race depends on timing.
- not checked: the "given up" wording has no test of its own.
- not checked: GitHub's refusal wording under a real race; the time limit against a real network stall.
