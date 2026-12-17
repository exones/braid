# 0174/A: Done on the record

## What changed

- **A `done` event** in `lifecycle/<item>.json` on `braid-requests` (`pr`, `merge` (the merge commit when it was read, else null), `thread`). `statusOf` reads Done from it first, unless a later `backlog`, `planned` or `dropped` follows (`doneOn`). An item merged before this change has no `done` and still reads Done from its merged PR. An older CLI skips the new kind (`eventOf`) and reads the PR, as before.
- **`countedMerge`**: the merged PR that makes an item Done (a strand's or story's own; a braid's only under `goalMerged`, so an early PR from the braid branch doesn't count). Every writer checks it.
- **`recordDone` / `recordDoneAsync`**: one call that checks and writes under the record's lock. It writes nothing when the record already carries Done.
- **Writers:**
  - `braid accept` records `done` after a merge it makes (a strand, `--merge` of a story or final PR), and when it finds the PR already merged.
  - `braid clean <id> --yes` records it for its merged items. The dry run writes nothing.
  - `braid clean --yes` over every braid, and the acting board's new step after each read (`src/board/record-done.ts`, the first of the wake steps), record it only for merges of the last 14 days, the board at most 5 a refresh. The derivation still writes nothing (D106).
  - `braid edit <id> --status Done` needs the counted merge, else it refuses and names `braid drop <id> --why`.
- **`braid edit --status` away from the item's own branch.** This applies when the item has a braid or strand branch, local or on origin, and HEAD isn't on it. The move is only recorded (Backlog, Planned, Done) and the working tree is left alone. Dropped names `braid drop --why`, Working names the branch, and other fields given with it are refused. On its own branch, and for an item with no branch yet, it writes the brief as before.
- **`braid check --plan`** reads each braid as `braid status` does (`live()` over `loadKnownBraids`, new `liveStatuses`). It notes a row that says `dropped` while its braid isn't Dropped (or is Done).
- **`braid check`** warns about a brief stored Done that has no `done` on the record when its PR is open, was closed without merging, or wasn't found for an item the record saw start. GitHub is read only when such a brief exists (`livePrs`, the read commands' short cache).

## Why

Braids stayed Working after their merge. Done existed only where a reader also found the merged PR: the 500 newest, or the accepted event's PR. `braid check --plan` read stored statuses only, and `braid edit --status Done` left an uncommitted brief in the main checkout (inbox eybz, 1gdq, o0s0, r2v7). The user chose the record, not a commit on a code branch (0174's log, little-tomato-rknw, A).

## Validation

- New `test/done-record.test.ts` (12 tests, scratch repositories with a bare origin, GitHub faked). It covers:
  - `statusOf` for a `done` event, a later move after it, and an old merged PR;
  - `countedMerge` for an early braid PR;
  - `recordDone` writing once;
  - `braid clean --yes` against its dry run;
  - the board's step (an early PR, a 30-day-old merge, GitHub not read, a second read);
  - `braid edit --status Done` in a main checkout (clean `git status --porcelain`) and its refusals;
  - off-branch Backlog, Planned, Working, Dropped and other fields, then the same on the item's own branch;
  - `braid check --plan` against the stored-status bad case;
  - the `braid check` warning.
- Changed tests:
  - `done.test.ts` and `done-merge.test.ts` now pin the `done` event after an accept merge.
  - `accepted-prs.test.ts`: two tests build the older shape (an `accepted` event alone). A new test pins a merged strand reading Done with GitHub down.
  - `clean-request.test.ts` leaves out the new "recorded … Done" line from its count.
- Known bad case: with the `done` rule taken out of `statusOf`, 5 of the 12 new tests fail (log, `Measured:`).
- Gate: `npm run verify -- -Tests <31 files>`, exit 0, 366 tests passed, 0 failed, 19 min. After the last change (the 14-day window for the bulk writers), it ran again on the 15 files that change reaches (done-record, lifecycle, the clean tests, the board tests, accepted-prs, done, done-merge): exit 0, 202 passed, 0 failed, 11 min.
  - Picker: the suggestion was every test (`src/cli.ts`, a shared file, changed), so I picked the set myself.
  - Picked: the lifecycle and status tests (lifecycle, stored-statuses, coordinate, unreadable-other-items, accepted-prs), accept (done, done-merge), edit, trace-events, the clean tests reaching the merged loop (clean-item, clean-sweep, clean-request, clean-guards, start-clean), the plan check (plan-queue, programmes, programme-close, line, check-changed), cli and evidence (help and `braid check`), holds, and the board tests whose acting board runs the new step (board, board-steer, board-wake, board-wake-delivery, board-merge, board-async, board-snapshot, queue-take-wake).
  - Left out: the rest, which reach none of the changed functions; CI runs the full suite.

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
  - `events` still only grows and merges as before (`mergeLifecycle`).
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
- `braid edit --status` in a main checkout leaves `git status --porcelain` empty: `test/done-record.test.ts`.
- `check --plan` reads the live status and notes a dropped row: `test/done-record.test.ts`, with the stored-status bad case.
- The `braid check` warning: `test/done-record.test.ts`. No false warning on this repository: log `Decided:` (2026-12-17), `node dist/cli.js check`.
- The tests fail on the old rule: log `Measured:` (2026-12-17), 5 of 12 fail with the rule removed.
- Gate: `npm run verify -- -Tests <31 files>`, exit 0, `ℹ tests 366`, `ℹ pass 366`, `ℹ fail 0`, duration 1071 s. After the last change, on its 15 files: exit 0, `ℹ tests 202`, `ℹ pass 202`, `ℹ fail 0`, duration 656 s.

## Assumed or not checked

- inferred: the board's step writes in a running board as the tests show. It was run through its function with a built `good` read, not in a live `braid board` against GitHub.
- assumed: GitHub's `mergeCommit.oid` from `gh pr view --json mergeCommit` is the merge commit. The fake `gh` in the tests doesn't answer it, so `merge` is null there.
