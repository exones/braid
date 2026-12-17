# 0174/B: Gone branches and stale braids

## What changed

- **A local branch gone on origin overrides nothing** (`BranchRef.gone`, `loadLiveBraids`): a local braid or strand branch with no remote branch of its name, though origin has been fetched, only adds an item no other source has; a branch that isn't gone beats a gone one of the same item, whatever their commit times. So the braid reads from `main` (and its status from the record), in every command and the board. No fetch is added; `braid clean` still sees the branch.
- **Stale marker** (`src/braids/stale.ts`): a `Working` braid with no running thread of any role, no open or planning PR and no log entry, branch commit or record event for 24 hours reads `stale` on `braid status`, `braid list --open` and the board card. Derived, not stored; with GitHub or T3 unread nothing is marked. `list --open` asks T3 only when a braid would be marked.
- **Reopened items:** `statusOf` counts a merged PR by the rule the writers use (`doneBlocked`). After a `done` event, a later `planned` or `started` move keeps the old merge from counting. So does a `planned` move after the merge of an item Done by its PR alone. A last `planned` move then reads `Planned`. A brief still stored `Done` doesn't make a reopened item Done either: it reads `Planned`, or `Working` once started again.
- **Relaunch:** `braid start` (both paths, so `braid launch` too) records `started` unless it is already the item's last move, so a drop, backlog or planned move is followed by a new start.
- **No nudge for a Done braid:** a regression test; no code change was needed.

## Why

A stale local branch read a finished braid `Working` and the board nudged it (inbox 1gdq); braids nothing was moving looked like any other (r2v7); and the two review suggestions on 0174/A would have let readers disagree with the record.

## Validation

- Try-out, `run/try-out.mjs` (stand-ins for `gh` and T3, real Git). Before the reads it runs the board's `doneRecorder`, as a running board does after its read: `check --plan` is offline, so it reads Done only once something has recorded it. `run/try-out-after.txt` reads Done in `braid status`, `braid list`, `braid check --plan` and the card. `run/try-out-before.txt` (the same script on `origin/main` 9abf3d82) shows `check --plan` saying braid 0002 is not Done, and, with GitHub unreadable, `Working` from the stale branch.
- New `test/stale-gone.test.ts` (8 tests) and one test in `test/board-nudge.test.ts`.

## Docs

Checked, for 0174/A and this strand as a whole:

| Doc | Result |
|---|---|
| `README.md` | updated: the stale mark |
| `docs/getting-started.md` | unchanged |
| `docs/cli.md` | updated: `list --open`, `status`; 0174/A's edit, check, accept and clean lines hold |
| `docs/board.md` | updated: Stale; 0174/A's Done rule holds |
| `docs/autonomy.md` | unchanged |
| CLI help (`src/cli.ts`) | updated: `list`, `status` |
| `docs/development.md` | unchanged |
| `docs/decisions.md` | updated: D0174.1 (the reopening rule and relaunch), new D0174.2 (gone branches), D0174.3 (stale); D105 as 0174/A left it |
| `docs/braids-format.md` | updated: gone branches, the merged-PR rule, `started` on relaunch |
| `docs/roadmap.md` | unchanged |
| `docs/npm-distribution.md` | unchanged |
| `docs/decisions-history.md` | unchanged by this strand (0174/A's rows stand) |

No skill sentence is made untrue by this strand.

## Open

- Review at b702da79 (https://github.com/exones/braid/pull/622#issuecomment-7819495278):
  - blocking (`winners` let a gone branch beat a live one of another name): fixed, with a test;
  - all four suggestions taken: the reopened item with a stored `Done`, the `doneBlocked` comment, the try-out's note above and the `list` help.
- CI at b702da79 (ubuntu) had 6 failures, both from this strand:
  - `board-requests.test.ts` (5): the stale reader iterates `item.logs`, which the test's hand-made strands lacked. Every real loader sets `logs` (`loadItem`, the unreadable stand-in, the demo data, and the type requires it), so the fixture is fixed, not the reader.
  - `board-tree.test.ts`: the rule, not `statusOf`, changed its result. Its new strand branch was never pushed, so it now reads as gone and `main`'s copy shows. The brief's rule says so, and `braid start` pushes every item branch, so the test now pushes it.

- A branch never pushed looks the same as a deleted one: once its item is on `main`, a local-only copy is no longer read from another checkout. The brief chose this; `braid start` and planning push their branches.
- A braid waiting on your answer or its turn in a line for a day also reads stale: nothing is moving it, and the mark sends nothing.
- A braid with no logs, commits or record events at all reads stale at once.

For later items:

- r2v7, planned rows reading `Working` without ever starting: not found in this code. A braid reads status `Working` only from a stored `Working` or a `started` event. The likely writer is an older braid skill that set `Working` at the planning merge (before 0b4a8274). Check one such braid's brief and record in the project that reported it.
- From 0174/A, still a proposal: the workflow reference's line on moves made away from the brief's branch could name `braid edit --status`.

Needs the user: none.

## Impact

- components: the `braid` CLI (every reader of `loadLiveBraids`: list, view, status, next, start, clean, inbox, pauses, edit; `statusOf`'s readers; `braid start`/`launch`), the board (card mark; the same readers).
- data: `braid-requests` gets a new `started` event on a relaunch after a move; no format change.
- upgrade: older records and briefs read as before; an item with no `planned` move after its merge is unaffected.
- docs: README, cli, board, braids-format, decisions, CLI help.
- client communication: a `stale` word on `braid status` and `list --open` lines, after the status or lane.

## Verified

- A gone local branch held by a worktree reads Done from `main`, and the card raises no stall: `test/stale-gone.test.ts`, first test (and, for a live branch of another name, third test); the bad case on the old code is `run/try-out-before.txt`.
- A gone branch still supplies what nothing else has, and nothing is gone with no origin: `test/stale-gone.test.ts`, second test.
- Each condition clears the stale mark; `list --open`, `status` and the card show it: `test/stale-gone.test.ts`, fourth and fifth tests.
- The board nudges no Done braid (record, with and without strands; merged PR): `test/board-nudge.test.ts`.
- Reopened items in `statusOf` and `braid status`, and `started` on relaunch for both start paths: `test/stale-gone.test.ts`, last three tests (the stored `Done` case in the `statusOf` one).
- Try-out: `run/try-out-after.txt` and `run/try-out-before.txt`; log `Measured:` 2026-12-17.
- Gate: `npm run verify -- -Tests <49 files>`, exit 0, `ℹ tests 616`, `ℹ pass 616`, `ℹ fail 0`, 380 s. The picker asked for every test (`src/cli.ts` is shared, `web/src/App.tsx` unclassified), so I picked the set: the status, lifecycle, branch, start, clean, board, nudge, programme, queue, list, help and process-budget/cache guard tests. The rest is left to CI.
- Gate after the review and CI fixes: `npm run verify -- -Tests <113 files>` (every `test/board*.test.ts`, every test importing the board model, lifecycle, branches or stale readers, and the first set), exit 0, `ℹ tests 1318`, `ℹ pass 1318`, `ℹ fail 0`, 567 s.

## Assumed or not checked

- assumed: the card's `💤 stale` line looks right; it was built but not viewed in a browser.
- inferred: the cause of r2v7's planned rows (see For later items).
