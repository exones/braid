# 0097/N: A write to the record makes fewer trips to GitHub

PR: https://github.com/exones/braid/pull/760

## What changed

- **A write pushes first** (`writeBranchG`, `src/braids/gitbranch.ts`). It builds on the tip this clone last saw and pushes without force. With nobody else writing that is one push and no fetch.
- **After a push that didn't succeed** it always fetches and looks for its commit on origin. Found there: saved (the answer was lost). Origin moved: the change is made again, five pushes at most. After a push that was cut off or lost its answer, and whose commit isn't seen on origin, every message says it may have arrived or may still arrive: the warning, `ask`'s line, the error of a write that must reach origin, and `braid new`'s line ("may not be reserved").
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
- Probe PRs, throwaway, to be closed unmerged:
  - #761 `probe/0097-n-tests-on-old-source`: the new tests on the old `src/` and `web/`. Expected to fail: in `test/record-trips.test.ts` the three "one push and no fetch" tests, the lost answer, the four limit tests (fetch, `ls-remote`, push, cut-off push) and the cut-off reservation, the changed-answer, lifted-wait and forward-by-code tests, and both `ask` tests; in `test/record-trips-commands.test.ts` the one-write and stopped-run tests, and the "signed in" and "doesn't know" tests of `review` and `launch --child`; and the updated process counts in `requests-record`, `ask-handover-processes`, `process-budget`, `reserve` and the `saved on origin` lines in `requests-answer`, `requests-unblocks`, `board-no-false-stalls`.
  - #762 `probe/0097-n-no-refetch`: a refused push is redone without a fetch. Expected to fail: the two-writer tests where one clone is behind, and the race tests of `reserve.test.ts`.
  - #763 `probe/0097-n-no-look`: no look at origin after a push that failed without being refused. Expected to fail: the lost answer, the cut-off push and the cut-off reservation.
- Docs updated: `docs/braids-format.md`, `docs/cli.md`, `docs/decisions.md` (D0097.4, and D0097.1's "the write fetches"), `docs/board.md` (`review` reads over the sign-in). Unchanged, checked for what this changes: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, `docs/agents-md.md`, `docs/ci-plan-only.md`.

## Open

- CI on `d7f945abf`, Ubuntu: 3 of 2504 failed ([run](https://github.com/exones/braid/actions/runs/51478058212)): the same-commit write above, the old two-commit expectation in `done-merge.test.ts` and a missing `git-pin` import, all fixed since. CI on the new head, Windows, and the three probes are not in this report yet. The probes are still on the old code.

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

- Source, web and tests type-check: `npm run typecheck`, exit 0 on the final source and tests.
- The build works: `npm run build`, exit 0.
- Briefs are valid: `braid check`, "braids OK: 186 braids, 391 strands".
- GitHub documents the refusal `! [rejected] main -> main (non-fast-forward)`: its page "Dealing with non-fast-forward errors", read 2026-12-24.

## Assumed or not checked

- assumed: the tests new or changed in this round pass; none has been run yet, CI will.
- assumed: the probes fail where listed; inferred from the old code.
- inferred: two writers lose nothing, because the push is unforced and a commit is moved to only after origin took it or has it; the tests for it await CI.
- not checked: GitHub's refusal wording under a real race; the time limit against a real network stall.
