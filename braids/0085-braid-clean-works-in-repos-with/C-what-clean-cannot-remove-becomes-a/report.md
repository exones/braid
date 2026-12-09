# 0085/C report: what clean cannot remove becomes a request for the user

## What changed

- **One `cleanup` request per project** (`src/braids/cleanup-request.ts`, `src/commands/clean.ts`): when `braid clean --yes` keeps a finished item's worktree for a reason only the user can settle, one open `action` request to the user (key `cleanup`) lists each folder with its size (computed only for these folders) and reason. The board shows it under Needs you, on a Done braid too. The reasons that ask:
  - uncommitted, untracked or unpushed work in the worktree or a submodule (`worktreeKept`, `removeWorktree`);
  - a folder git won't remove (`worktree not removed (…)`);
  - a recorded checkout that isn't a worktree of this repository;
  - an unrecorded `t3-*` checkout whose HEAD is on no remote.

  A running thread, `still in use, retry later`, an unfinished item, T3 not read (including no `braid t3 login`) and "this checkout" or "the main checkout" ask nothing. Unrecorded `t3-*` checkouts kept only because braid isn't signed in to T3 pass by themselves once `braid t3 login` is done; the request doesn't say they need the user.
- **Kept up to date by each `--yes` run without a number:** none open, it opens one; the list of folders and reasons changed (sizes aside), a new request opens and the old one is withdrawn (`replaced by <handle>`); the same list, nothing is written; an empty list, it is withdrawn with `nothing left to clean`. A run with a number sees only part of the list and leaves the request alone. A dry run writes nothing and says `would open|update|keep|close the cleanup request`, and `(would ask you)` ends each such line. With `--yes` the lines end with `(asked you: <handle>)` and a last line says what happened to the request.
- **No local path in the record:** the request's context names each folder by its own name and item id (`0001-A (0001/A) [2.5 KB]: …`); absolute paths in a reason are cut to their last name. The record branch is public. The full paths stay in clean's terminal lines, which carry the handle.
- **Empty list:** every open cleanup request is withdrawn (one a crashed run left on another item too), also when no braid is left.
- **Which item it sits on:** an open request stays where it is (its handle doesn't move between runs); a new one opens on the newest braid number among the folders' items, else on the project's newest braid. Reason: the board shows a request on a braid card, and the newest braid is the one the user most likely looks at; carrying the id over keeps one handle for the project.
- **The replace rule:** 0084 (several open requests per item) has landed on this branch. `openRequest` withdraws only a wait to the same braid, a timed wait or a review of the same asker; a question, decision or `action` replaces nothing. So the cleanup request (an `action`, asker coordinator) never replaces a coordinator's question, decision or handover, and a later one of theirs doesn't withdraw the cleanup request. No change to the record's rules was needed.
- **Output gap fixed:** after `removed 0085/B: worker thread …: checkout <folder>`, clean printed a second line for the same, already removed folder. The recorded folder reached the worktree through a link (a junction, or a folder written differently from git's path); after removal a gone folder no longer resolves to the listed path, so it was never marked removed. The removed worktree is now marked by the listed path found before the removal.

## Why

The user: "if it's not good I will see it and at least asked to take action to clean up". The PM: everix4 has about 70 worktrees, so one request per folder would flood the Questions panel; one per project lists them all.

## Validation

- `test/clean-request.test.ts` (7 tests, temp repository and its own bare origin as the request record, never the real `braid-requests`): dry run opens nothing and says what it would ask; `--yes` opens one `action` request to the user with the folder, its size and its reason, and the line carries the handle; a second run opens none and a size change alone changes nothing; a changed list opens a new request and withdraws the old one (`replaced by …`); an empty list withdraws it (`nothing left to clean`); a coordinator's question, decision and review stay open before and after, and a new question or handover later doesn't withdraw the cleanup request; a running thread asks nothing; a run with a number leaves the request alone; size and human-readable output; a worker child recorded through a link gets one line (fails with the fix reverted, checked on the built file).
- Gate: see Verified.

## Docs

- `docs/cli.md` (the `braid clean` row), `docs/braids-format.md` (the clean paragraph), `docs/board.md` (the cleanup request in Needs you), `docs/decisions.md` (D0085.3). The CLI help line is unchanged (no new flag).

## Open

- The request's size sum and per-folder sizes walk each kept folder once (no links followed); a very large folder slows the run in proportion.
- Sizes are not part of "the list changed": a folder that grows or shrinks doesn't reopen the request.

For later items: none.
Needs the user: none.

## Impact

- components: `braid clean` (a request per project, lines ending with its handle, a last summary line); new `src/braids/cleanup-request.ts`; the board shows a new `action` request under Needs you.
- data: the `braid-requests` record gains `cleanup` requests (existing kinds and events; no new file or field). Nothing is removed that the user hasn't acted on.
- docs: `docs/cli.md`, `docs/braids-format.md`, `docs/board.md`, `docs/decisions.md`.
- client communication: the output of `braid clean` has new lines; coordinators that read it see them.

## Verified

- One `action` request per project, opened, kept, updated, withdrawn; coordinator requests stay open: `test/clean-request.test.ts`, 7 of 7 pass.
- Gate: `npm run verify -- -Tests <11 files>`: `ℹ tests 135 ℹ pass 135 ℹ fail 0`, exit 0, about 280 s; after the review round (no local paths in the context, every open request withdrawn on an empty list): the six clean-related files, 75 of 75, exit 0. The picker suggested 20 files; I dropped metrics, stats and trace tests (they import only the shared fixtures) and added `test/decisions.test.ts` for the docs row.
- Output gap: the link test in `clean-request.test.ts` fails with the marking reverted (checked on `dist`) and passes with it.

## Assumed or not checked

- assumed: Linux CI passes the link test (a plain symlink there, a junction on Windows); it ran on Windows only here.
- assumed: the board shows the request under Needs you as `docs/board.md` says for an `action` request; not run against a live board here.
