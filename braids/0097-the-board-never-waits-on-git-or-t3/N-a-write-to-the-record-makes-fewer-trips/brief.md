---
id: '0097/N'
title: "A write to the record makes fewer trips to GitHub"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0097/L', '0097/H']
order: 50
---

## Goal

Every command that writes a record (`ask`, `answer`, `forward`, `launch`, `accept` and others) goes to GitHub less often, for the user and the agents who wait on them, and no write is ever lost.

Expected size: about 350 lines in 9 files.

## Start here

- `src/braids/gitbranch.ts`, `writeBranchG`: each write fetches, commits and pushes; a refused push (the tip moved) fetches and runs `change` again. The push isn't forced, so it can't overwrite another writer's commit. `docs/decisions.md` D96, D0078.3 (the lock), D0164.1 (a push that failed) and D0097.1.
- `src/commands/done.ts`: `recordAccepted` and `recordMerged` are two writes one after the other; `fetchBranch(root, REQUESTS)` before `awaitedOn` guards against closing a request the user can see.
- `src/commands/requests.ts`: `forwardTarget` (an extra fetch in the id form), `askCommand` (the "blocks …" line reads GitHub before anything is printed), `recordChild` (two `t3 thread show` calls through the command line).

## Change

- A write first builds on the tip this clone knows and pushes; only a refused push fetches and runs `change` again on the new tip. A `change` that would write nothing, or that refuses ("already answered", "already withdrawn", "no such request"), says so only after a fetch.
- A strand's `accept --merge` records "accepted" and "done" in one write after the merge, with the requests it closes. If that write can't be made after the merge, the message says so and running `accept` again repairs it, as today. A merge into `main` keeps today's order: "accepted" first, then the merge, then "done".
- `forward <id>` drops its own fetch where the write's rules above cover it.
- `ask` prints the request's name and that it is saved as soon as it is on origin, before the "blocks …" line; when it couldn't be pushed, it says plainly that the request is only on this machine yet.
- `launch --child` and `review` ask T3 over the sign-in first (`signedShowRunner`), the command line as fallback; "T3 couldn't be read" stays different from "T3 doesn't know the thread".
- Every fetch, `ls-remote` and push of a write has a time limit (0097/M uses 60 s for the fetch and `ls-remote` in `src/braids/numbers.ts`). A push cut off by its limit may still have reached GitHub: the write looks at origin before it tries again or says it failed.
- Shared: `writeBranchG`, used by every record branch (`braid-requests`, `braid-inbox`, `pm/<slug>`) from the CLI and the board.

## Already decided

- The PM, 2026-12-23 (windy-basket-sg8b): writing records stays safe. Two writers at once, on two machines, lose nothing. `ask` says "saved" only once the request is on origin, or says plainly that it isn't yet. One reviewer looks only at that, beside the ordinary review.
- The fetch before `accept`'s check for requests waiting on the user stays: a stale copy could close or pass over a question the user has open.
- Start from the braid branch once 0097/L (Queue, release and hold look up only the PRs they need) and 0097/H (An ordinary braid ask and handover start fewer git processes) are merged; 0097/H changes `src/commands/requests.ts` too.
- If a safe write can't do without a fetch somewhere, keep the fetch and say where: safety wins over speed.
- The PM, 2026-12-23 (yellow-table-rq3d): the time limit for the record write, `braid new`'s reservation included, is built here and not in 0097/M, because the shared code should change once.
- 0191/A (braid new reserves its number on origin, #724) writes through `writeBranchG`; `reserveNumber` (`src/braids/lifecycle.ts`) picks the number inside `change`, again on every refused push. From its coordinator, 2026-12-23, read in the code at 77096a86; keep once it is in:
  - `mustPush: true`: a push that didn't arrive throws `NotPushedError`, and `new` says the number isn't reserved.
  - Origin answers but this clone's fetch keeps failing: stop with Git's reason and create nothing (`fetchStuck`), never "offline". With push first this can only happen in the fetch after a refused push.
  - `lostRace`, which reads GitHub's wording of a refused push too. Push first makes a refused push the normal case for a clone that is behind, and a real one against GitHub isn't proved yet.
  - `test/reserve.test.ts` forces a race between the fetch and the push; with push first its hook may miss it. Check that the test still loses a race.
- 0191/B (The record branch moves to braid-records by itself) will change the same writer. It hasn't started; whichever merges second takes the other in.
- The coordinator, during the work: 0191/B (The record branch moves to braid-records by itself) has started and changes `writeBranchG` at the same time; whichever merges second takes the other in. After it a write also takes in commits a not yet updated machine made on the old `braid-requests`, seen through the write's fetch; a write without a fetch doesn't see them. Nothing is built for that here: the write's fetch stays in one function, named in report.md under "For later items".

## Out of scope

- The files 0097/M (Everyday reads stop waiting for what they don't need) changes: `edit.ts`, `numbers.ts`, `braids.ts`, `coordinate.ts`, `pr-ref.ts`, `queue.ts`.
- The lock between writers on one machine, and the format of the records.

## Failure modes the tests cover

- Two clones write at the same moment: different requests, the same request, and one clone many commits behind.
- The same request answered in both clones: one answer stands and the other command says "already answered".
- The push is refused more often than it is tried again; the remote can't be reached; the push reached origin but its answer was lost.
- The record branch is missing on origin, or was never fetched in this clone.
- `accept` is stopped between the merge and its write.

## Plan

- `writeBranchG`: build on the last seen tip and push; fetch first only with no tracking ref or a branch checked out in a worktree; a `change` that refuses or writes nothing on an unfetched tip runs again after a fetch; after a failed push always fetch and look for the commit on origin; a time limit on fetch, `ls-remote` and push; the fetch stays in `fetchForWriteG`.
- Commands: `ask` says saved or not before the "blocks …" read; a strand's accept writes accepted, done and closed requests once; `forward` and the other stale-copy refusals fetch before refusing; `launch --child` and `review` read T3 over the sign-in first.
- Tests on local bare remotes: `test/record-trips.test.ts` (the write), `test/record-trips-commands.test.ts` (accept, launch, review); counts in existing tests updated. CI runs them; probe PRs show them red on the old source and with each safety step taken out.
- Docs: `docs/braids-format.md`, `docs/decisions.md`, `docs/cli.md` and whatever else in `docs/` or the README the change makes untrue.

## Completion

- [ ] With nobody else writing, a write that changes something talks to origin once: one push and no fetch
  Proof: a test with a local bare remote that counts the fetches and pushes of `ask`, `answer` and `withdraw`, red before the change.
- [ ] Two writers at once on two clones lose nothing
  Proof: tests with two clones of one bare remote for each failure mode above; after both commands, origin holds both writes, or one write and a plain refusal. The tests are shown to fail when the refetch after a refused push is taken out.
- [ ] A push GitHub refuses because the clone is behind is read as a moved tip, in GitHub's own wording
  Proof: a test with the refusal texts GitHub documents or that braid's records quote, each source named; what only a real race can show is named in report.md for the PM's live check.
- [ ] No fetch, `ls-remote` or push of a record write runs past its limit, and a push cut off by the limit is looked up on origin before it is tried again or called failed
  Proof: tests with a remote that never answers each of the three, and one where the push reached origin but was cut off: origin holds the write once, and the command says it is saved. It fails when the look at origin is taken out. For `mustPush` (`braid new`'s reservation) one number is reserved, not two.
- [ ] Nothing is called "already answered", "nothing to do" or "no such request" from a stale copy
  Proof: a test where the clone's copy is behind origin for each of these answers.
- [ ] `ask` says "saved" only after origin has the request, and before it asks GitHub; not pushed, it says so plainly
  Proof: a test on the order of the output against a `gh` that answers late, and one with an unreachable remote.
- [ ] A strand's `accept --merge` makes one record write, and a run stopped after the merge is repaired by running it again
  Proof: a test that counts the writes and one that fails the write once after the merge.
- [ ] Signed in, `launch --child` and `review` start no `t3` process, and record the same as over the command line
  Proof: tests of both ways, and of T3 unread against a thread T3 doesn't know.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI runs of the PR's head, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
