# 0097/N: A write to the record makes fewer trips to GitHub

PR: https://github.com/exones/braid/pull/760

## What changed

- **A write pushes first** (`writeBranchG`, `src/braids/gitbranch.ts`). It builds on the tip this clone last saw and pushes without force. With nobody else writing that is one push and no fetch.
- **After a push that didn't succeed** it always fetches and looks for its commit on origin. Found there: saved (the answer was lost). Origin moved: the change is made again, five pushes at most. Origin away: the commit stays local with a warning, and after a cut-off push the warning says it may have arrived.
- **Time limit:** 60 s for each fetch, `ls-remote` and push of a write, `braid new`'s reservation included.
- **One write after a strand's merge:** `accepted`, `done` and the requests the accept closes. If it can't be made, the message says the PR is merged and the acceptance isn't recorded; `braid accept <id>` again records it. A merge into `main` keeps its order.
- **`ask`** prints the name and `saved on origin` (or that the request is only on this machine) before it reads GitHub.
- **`launch --child` and `review`** read the child thread over the T3 sign-in first; the `t3` command line when that gives no answer. "T3 has no such thread" is an answer and starts no `t3` process. The printed line for both is unchanged.
- **Stale copies:** `forward`, a changed answer and `wait --lift` fetch before they refuse or say there is nothing to do.

## Where a fetch is kept

- Before the first push, when the clone has no copy of the remote branch.
- Before writing a branch a worktree has checked out (`pm/<slug>`): a push would create a deleted branch again.
- After every push that didn't succeed.
- Before any refusal or "nothing to write".
- Where a command picks a request by item id, short name or words (`answer`, `withdraw`, `forward`): which request is meant is a read of origin. A full handle or code needs none.
- `accept`'s fetch before it looks for requests waiting on the user, and before a merge for changed answers.

## Behaviour that differs, to know

- With origin away a write now tries the push, then the fetch, then `ls-remote` (three connections, before two).
- A declined push from a clone that was also behind is made again on the new tip and pushed once more.
- A write that hangs can hold the record's lock for up to three limits (180 s). Another writer on the same machine gives up after 60 s with the lock's error and writes nothing. Before there was no limit at all.

## Decisions

- D0097.4 in `docs/decisions.md`.
- `braid wait --lift` retries after a fetch: `src/commands/queue.ts` is a file the brief lists as out of scope (0097/M's, merged before this work), but without the change a write that pushes first would let it say "no open wait" from a stale copy.

## Validation

- `npm run typecheck` (source, web and tests) passed; `npm run build` passed; `braid check` OK.
- No test, gate or Pester run was made on this computer (the user's rule). CI's full suite is the test run.
- Probe PRs, throwaway, to be closed unmerged:
  - #761 `probe/0097-n-tests-on-old-source`: the new tests on the old `src/` and `web/`. Expected to fail: in `test/record-trips.test.ts` the three "one push and no fetch" tests, the lost answer, the four limit tests (fetch, `ls-remote`, push, cut-off push) and the cut-off reservation, the changed-answer, lifted-wait and forward-by-code tests, and both `ask` tests; in `test/record-trips-commands.test.ts` the one-write and stopped-run tests, and the "signed in" and "doesn't know" tests of `review` and `launch --child`; and the updated process counts in `requests-record`, `ask-handover-processes`, `process-budget`, `reserve` and the `saved on origin` lines in `requests-answer`, `requests-unblocks`, `board-no-false-stalls`.
  - #762 `probe/0097-n-no-refetch`: a refused push is redone without a fetch. Expected to fail: the two-writer tests where one clone is behind, and the race tests of `reserve.test.ts`.
  - #763 `probe/0097-n-no-look`: no look at origin after a push that failed without being refused. Expected to fail: the lost answer, the cut-off push and the cut-off reservation.
- Docs updated: `docs/braids-format.md`, `docs/cli.md`, `docs/decisions.md`. Unchanged, checked for what this changes: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, `docs/agents-md.md`, `docs/ci-plan-only.md`.

## Open

- CI's results on #760 and on the three probes are not in this report yet.
- The process counts in `test/process-budget.test.ts` were lowered by the one fetch by reading the code, not by running it.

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

- Source, web and tests type-check: `npm run typecheck`, exit 0 on the final source and tests, after merging the braid branch with 0097/O.
- The build works: `npm run build`, exit 0.
- Briefs are valid: `braid check`, "braids OK: 186 braids, 391 strands".
- GitHub documents the refusal `! [rejected] main -> main (non-fast-forward)`: its page "Dealing with non-fast-forward errors", read 2026-12-24.

## Assumed or not checked

- assumed: every new and changed test passes; none has been run yet, CI will.
- assumed: the probes fail where listed; inferred from the old code.
- inferred: two writers lose nothing, because the push is unforced and a commit is moved to only after origin took it or has it; the tests for it await CI.
- not checked: GitHub's refusal wording under a real race; the time limit against a real network stall.
