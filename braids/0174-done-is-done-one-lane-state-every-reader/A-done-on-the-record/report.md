# 0174/A: Done on the record

## What changed

- **A `done` event** in `lifecycle/<item>.json` on `braid-requests` (`pr`, `merge` (the merge commit when it was read, else null), `thread`). `statusOf` reads Done from it first, unless a later `backlog`, `planned` or `dropped` follows (`doneOn`). An item merged before this change has no `done` and still reads Done from its merged PR. An older CLI skips the new kind (`eventOf`) and reads the PR, as before.
- **`countedMerge`**: the merged PR that makes an item Done (a strand's or story's own; a braid's only under `goalMerged`, so an early PR from the braid branch doesn't count). Every writer checks it.
- **`recordDone` / `recordDoneAsync`**: one call that checks and writes under the record's lock. It writes nothing when the record already carries Done, or when a move stands against it (`doneBlocked`). That guard reads the last move as `statusOf` does (`started` counts):
  - a `dropped` or `backlog` that is still the last move blocks it. A drop wins even over a merged PR (D0162.1), so a writer never undoes it. A later `braid start` lifts it;
  - for an item Done before and moved back (`planned`, maybe `started` again), a merge no later than that move blocks it. The old merged PR, or one whose merge time wasn't read, doesn't make the reopened item Done; its next merge does. Each writer passes the PR's `mergedAt` (accept reads it with the merge commit). The board and clean check it before writing, and `recordDone` again under the lock.
- **Writers:**
  - `braid accept` records `done` after a merge it makes (a strand, `--merge` of a story or final PR), and when it finds the PR already merged.
  - `braid clean <id> --yes` records it for its merged items. The dry run writes nothing.
  - `braid clean --yes` over every braid, and the acting board's new step after each read (`src/board/record-done.ts`, the first of the wake steps), record it only for merges of the last 14 days, the board at most 5 a refresh. The derivation still writes nothing (D106).
  - `braid edit <id> --status Done` needs the counted merge, else it refuses and names `braid drop <id> --why`. While a drop or backlog is the last move it refuses and names the undo, as before (D0162.1); after a later start it records Done. It may lift a Done item moved back to Planned. It reads `braid-requests` from origin before deciding, on the brief's branch too.
- A `done` reads Done over everything that comes later except a move: an open follow-up PR, a later `started`, or a strand added to a Done braid don't lift it. Only `braid edit <id> --status Planned` (or a drop or backlog) does. This is said in D0174.1 and the format doc.
- **`braid edit --status` away from the branch the brief lives on.** That branch is:
  - the item's own branch: its braid or strand branch, local or on origin, or the one its `started` event names, also once the branch was deleted after the merge;
  - else, for a strand not started, its braid's branch.

  When HEAD isn't on it, the move is only recorded (Backlog, Planned, Done) and the working tree is left alone. Dropped names `braid drop --why`, Working names the branch, and other fields given with it are refused. A `plan/` checkout still writes an unstarted strand, as planning does. On the brief's branch, and for a braid with no branch yet, it writes the brief as before.
- **`braid check --plan`** reads each braid from the record and its stored status, wherever it lives (`recordStatuses` over `loadKnownBraids`). It reads no GitHub: `braid check` stays offline, as CI runs it on every braids-only PR, and the process budget and cache guard pin that. A row that says done for a braid the record doesn't carry as Done isn't judged (it may be Done by a merged PR). It notes a row that says `dropped` while its braid isn't Dropped (or is Done).
- **`braid check`** warns about a brief stored Done of an item the record saw start that has no `done` on the record. It names `braid edit <id> --status Done` (if its PR merged) and `braid drop <id> --why`. It is offline too.

## Why

Braids stayed Working after their merge. Done existed only where a reader also found the merged PR: the 500 newest, or the accepted event's PR. `braid check --plan` read stored statuses only, and `braid edit --status Done` left an uncommitted brief in the main checkout (inbox eybz, 1gdq, o0s0, r2v7). The user chose the record, not a commit on a code branch (0174's log, little-tomato-rknw, A).

## Validation

- New `test/done-record.test.ts` (19 tests, scratch repositories with a bare origin, GitHub faked). It covers:
  - `statusOf` for a `done` event, a later move after it, and an old merged PR;
  - `countedMerge` for an early braid PR;
  - `recordDone` writing once;
  - `braid clean --yes` against its dry run, and no Done over a later drop or backlog;
  - the board's step (an early PR, a 30-day-old merge, GitHub not read, a second read, a drop after the merge, a backlog before it);
  - `doneBlocked`, and both round-3 sequences through `braid clean --yes`, the board's step and `braid edit`: a backlog then a later start (Done recorded), and Done, Planned, started again (the old merge records nothing, a later one records Done);
  - `braid edit --status Done` in a main checkout (clean `git status --porcelain`), also for a merged story whose branch is deleted, and its refusals (no merged PR, over a drop or backlog);
  - off-branch Backlog, Planned, Working, Dropped and other fields; an unstarted strand from main (recorded) and from a `plan/` checkout (written); the same on the item's own branch;
  - `braid check --plan` against the stored-status bad case;
  - the `braid check` warning.
- Changed tests:
  - `done.test.ts` and `done-merge.test.ts` now pin the `done` event after an accept merge. A new `done.test.ts` test runs both round-3 sequences through `braid accept --merge`.
  - `accepted-prs.test.ts`: two tests build the older shape (an `accepted` event alone). A new test pins a merged strand reading Done with GitHub down.
  - `clean-request.test.ts` leaves out the new "recorded … Done" line from its count.
- Known bad cases, each re-run against a broken build:
  - with the `done` rule taken out of `statusOf`, 5 of the first 12 new tests fail;
  - with `doneBlocked` always false, 3 fail;
  - with the old branch rule in `braid edit`, 2 fail (log, `Measured:` and `Fixed:`);
  - with round 2's `doneBlocked` (the last of `done`/`backlog`/`planned`/`dropped`, blind to `started`), 4 of the 19 done-record tests and the new accept test fail.
- Gate: `npm run verify -- -Tests <31 files>`, exit 0, 366 tests passed, 0 failed, 19 min. After the last change (the 14-day window for the bulk writers), it ran again on the 15 files that change reaches (done-record, lifecycle, the clean tests, the board tests, accepted-prs, done, done-merge): exit 0, 202 passed, 0 failed, 11 min.
  - Picker: the suggestion was every test (`src/cli.ts`, a shared file, changed), so I picked the set myself.
  - Picked: the lifecycle and status tests (lifecycle, stored-statuses, coordinate, unreadable-other-items, accepted-prs), accept (done, done-merge), edit, trace-events, the clean tests reaching the merged loop (clean-item, clean-sweep, clean-request, clean-guards, start-clean), the plan check (plan-queue, programmes, programme-close, line, check-changed), cli and evidence (help and `braid check`), holds, and the board tests whose acting board runs the new step (board, board-steer, board-wake, board-wake-delivery, board-merge, board-async, board-snapshot, queue-take-wake).
  - Left out: the rest, which reach none of the changed functions; CI runs the full suite.
- Round 2 (CI red, review blocking at 6d59b0a7): the gate on the touched tests plus the two guards CI failed. That set was github-cache, process-budget, done-record, done, done-merge, accepted-prs, clean-item, clean-request, edit, plan-queue, programmes, programme-close, line, check-changed, cli, evidence, board, board-steer, board-wake, lifecycle and stored-statuses: exit 0, 296 passed, 0 failed, 6 min.
  - An earlier run of a smaller set failed once on process-budget's "a second `braid requests` within 30 s asks origin for nothing". That test took 83 s under the parallel gate, so its 30 s window ran out; it passed in the run above. I count it as a timing flake, not this change.

- Round 3 (re-check at c534f006): the gate on the files this round touches or reaches (done-record, done, done-merge, accepted-prs, clean-item, clean-request, clean-sweep, edit, board, board-steer, board-wake, lifecycle, stored-statuses, github-cache, process-budget): exit 0, 229 passed, 0 failed, 4 min.

## Docs

- Updated:
  - `docs/braids-format.md` (Lifecycle: the `done` event, its writers, `statusOf`'s first rule, `braid edit --status` away from the branch, the `braid check` warning);
  - `docs/cli.md` (edit, check, check --plan, accept, clean);
  - `docs/board.md` (the Done rule, the step after a read);
  - `docs/decisions.md` (new D0174.1; D105's "Done is no event" narrowed);
  - `docs/decisions-history.md` (D105's former row, the decision log line);
  - the CLI help in `src/cli.ts` (edit, check, accept, clean).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md` and `docs/npm-distribution.md` don't describe where Done is read. The rest of the docs check is 0174/B's.

## Open

- CI on the braid branch runs the full suite on this PR.
- Review at 6d59b0a7 (https://github.com/exones/braid/pull/619#issuecomment-7816518905):
  - blocking 1 (done over a drop or backlog): fixed, see What changed;
  - blocking 2 (edit still writing main for a deleted branch or an unstarted strand): fixed;
  - blocking 3 (CI's process-budget and github-cache guards): fixed. `braid check` and `check --plan` read the record only, and check's warning judges only started items stored Done with no `done`.
- Re-check at c534f006 (https://github.com/exones/braid/pull/619#issuecomment-7817545505):
  - blocking (`doneBlocked` ignored a later `braid start`, so a real new merge was never recorded Done): fixed. The guard follows the last move, and a reopened Done item takes only a merge after its move; see What changed.
  - Taken from its suggestions: the detached doc comments above `doneBlocked` (lifecycle) and `recordFor` (edit) are back on their functions; a log line marks the earlier `Decided:` (check --plan reading `live()`) as superseded; `braid edit --status Done` on the brief's branch fetches `braid-requests` first, as the off-branch path does.
  - Not taken: `homeOf` for a braid with started strands whose branches are all deleted (deriving `braid/<number>-<slug>` from the folder). It changes where a braid's status is written, past this round's fix, and the case needs every branch of the braid gone. Also not taken: judging "row says done" offline for braids never started; that needs a read of GitHub, which `braid check` must not do.
- The review's suggestions:
  - "done wins over everything": said in D0174.1 and the format doc; only a move lifts it.
  - "an older CLI's rewrite drops `done`": noted under Impact (upgrade).
  - "`countedMerge` in `doneNotCarried`": moot now that check is offline.
- For later items:
  - Skill sentences stay true: they already say "Done (its PR merged)" and "a status changes only through a command".
  - The braid skill's planning step says `braid edit <number> --status Working` "in the commit that starts it" on the braid branch, which still works (its own branch).
  - Proposal for 0174/B or the PM: the workflow reference's line "a move made away from the brief's branch is recorded at once" could name `braid edit --status` among those moves.
- Needs the user: none.

## Impact

- components:
  - the `braid` CLI: `statusOf` (read by the board, `braid list`, `braid status`, `braid requests`, `braid edit`, `braid check`), `braid accept`, `braid clean --yes`, `braid edit --status`, `braid check`, `braid check --plan`;
  - the board: a new step after each read in an acting board;
  - the record branch `braid-requests`: a new event kind. Search: `rg "statusOf\(|withStatuses\(|braidStatuses\(|recordEvent"` in `src/`; the hits are the board model, inputs and wake, the list/requests/edit/check/moves commands, accept and start.
- data:
  - `lifecycle/<item>.json` on `braid-requests` gains `done` events, written by accept, clean --yes, the board and edit;
  - `events` grows and merges as before (`mergeLifecycle`). An older CLI that appends an event to an item rewrites its file without the `done` it can't parse. Readers then fall back to the merged PR, so the item still reads Done while its PR is in the listing.
- upgrade:
  - Older CLIs in other projects skip `done` (`eventOf`) and read Done from the merged PR as before.
  - Items merged before this change have no `done` and still read Done from their PR.
  - The bulk writers (the board, `braid clean --yes` over every braid) backfill only merges of the last 14 days, the board at most 5 commits a refresh, so an upgrade doesn't write one commit per item ever merged.
- docs: `braids-format.md`, `cli.md`, `board.md`, `decisions.md`, `decisions-history.md`, and the CLI help, as listed above.

## Verified

- A `done` event reads Done without a PR, a later move wins, and an old merged PR still reads Done: the `statusOf` tests in `test/done-record.test.ts`, green in the gate.
- Each writer records Done:
  - accept: `done.test.ts` "a story accepted before but not merged…" (events `accepted`, `done`), and `done-merge.test.ts` (record log `done` then `accepted`);
  - clean `--yes`, the board step, and `edit --status Done`: `test/done-record.test.ts`.
- `braid edit --status` in a main checkout leaves `git status --porcelain` empty: `test/done-record.test.ts`, also for a merged story whose branch is deleted and an unstarted strand of a braid on its braid branch.
- No writer records `done` over a drop or backlog that is still the last move, and each records it once a later start lifts it: `test/done-record.test.ts` (clean, the board step, `recordDone` itself, edit) and `done.test.ts` (accept). A Done item reopened takes only a merge after its move: the same tests.
- `check --plan` reads the record offline and notes a dropped row: `test/done-record.test.ts`, with the stored-status bad case. No gh process or cache read in `braid check`: `test/process-budget.test.ts` and `test/github-cache.test.ts` in the gate.
- The `braid check` warning: `test/done-record.test.ts`. On this repository it names one item, 0084/F, whose PR #388 merged and whose brief says Done with no `done` on the record: log `Measured:` (2026-12-17).
- The tests fail on the old rules: log `Measured:` and `Fixed:` (2026-12-17): 5 fail without the `done` rule, 3 without `doneBlocked`, 2 with the old branch rule in edit.
- Gate: `npm run verify -- -Tests <31 files>`, exit 0, `ℹ tests 366`, `ℹ pass 366`, `ℹ fail 0`, duration 1071 s. After the last change, on its 15 files: exit 0, `ℹ tests 202`, `ℹ pass 202`, `ℹ fail 0`, duration 656 s. Round 2, 21 files with both guards: exit 0, `ℹ tests 296`, `ℹ pass 296`, `ℹ fail 0`, duration 330 s. Round 3, 15 files: exit 0, `ℹ tests 229`, `ℹ pass 229`, `ℹ fail 0`, duration 247 s.

## Assumed or not checked

- inferred: the board's step writes in a running board as the tests show. It was run through its function with a built `good` read, not in a live `braid board` against GitHub.
- assumed: GitHub's `mergeCommit.oid` from `gh pr view --json mergeCommit,mergedAt` is the merge commit. The fake `gh` in the tests answers `mergedAt` but not `mergeCommit`, so `merge` is null there.
