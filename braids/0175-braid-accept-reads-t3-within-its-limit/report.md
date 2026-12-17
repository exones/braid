# 0175: braid accept reads T3 within its limit in big projects

## What changed

- `braid accept` reads T3 only for the item: the thread list, `thread show` for the item's own recorded threads, and for the running threads whose title doesn't place them elsewhere (`src/board/t3.ts`, `only`).
- A read that doesn't finish within 60 s, or a `thread show` that gets no answer, is tried once more. Then `accept` refuses and names the time both tries took and the part: `the thread list`, or `1 of 3 thread shows` (`src/commands/coordinate.ts`, `readAgents`).
- `accept` commits no alarms from that partial read.

## Why

In a project with many threads the project-wide read passed its 60 s limit on every try, so nothing could be accepted.

## Choices

- A thread list row names no worktree or branch, so only its title can rule a running thread out. A running thread with no braid title (a user's own thread, a runner) is still shown, because it may work in the item's worktree. Threads titled for another item, and steering threads, are not.
- So a thread titled for another item that works in this item's worktree is no longer counted. braid titles each worker for its own item, so this takes a hand-made setup.
- An unanswered `thread show` now refuses. Before, `accept` went on without that thread.
- `status`, `clean` and the board use the full read, as before.

## Validation

See Verified. No existing test was changed.

## Docs

- Updated: `docs/cli.md` (the `braid accept` row), `docs/decisions.md` (D0175.1).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/board.md` (which threads count is the same), `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text (no new command or option).

## Open

Nothing.

For later items:
- Read T3 over the board service or the MCP path instead of the CLI (out of scope here), if the thread list alone ever passes the limit.
- `launch`, `start`, `next` and `drop` still make the project-wide read and can hit the same limit in such a project.

Needs the user: none

## Impact

- components: the `braid` CLI, `braid accept` only: its T3 read, its retry and its refusal text.
- docs: `docs/cli.md`, `docs/decisions.md`.

## Verified

- accept asks only about the item's threads in a project full of other records and running threads, within the limit; a running worker of the item is still found; the time and part are named; one timeout then an answer accepts: `node --test test/done-accept-t3.test.ts`, 5 passed, 0 failed.
- Those 5 tests fail without the change: the same command with `src/` reverted and rebuilt, 0 passed, 5 failed.
- Gate: `npm run verify`, exit 0, 1440 tests, 1440 passed, 0 failed, 0 skipped (the picker's suggestion, 124 of 161 files, run unchanged).
- `status`, `clean` and the board behave as before: their tests are in that run, unchanged.
- On this repository's real T3 (build of this change on 2e4727bf, read only): the read for 0175 made 3 T3 calls (2 shows) in 3.3 s and found its running worker; the full read made 25 calls (24 shows) in 9.4 s.

## Assumed or not checked

- assumed: the fix is enough in the larger project that reported it; it wasn't run there. Its list took 17.8 s, well within the limit, and the shows left are the item's and the untitled running threads.
