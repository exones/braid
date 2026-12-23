# 0097/L: Queue, release and hold look up only the PRs they need

## What changed

- A merged PR that braid keeps on disk is used by every command, not only read-only runs (part 1, also in PR #723 into `main`).
- A command that decides about some braids looks up PRs only for their items and for those of the braids they depend on: `queue <n>`, `queue --take`, `release`, a hold, `clean <id>`, `launch` and `accept`. A read of the whole project that commits alarms, and the project-wide `clean`, are not narrowed.
- Bound per read: up to 8 lookups are one `gh` call each; more go into at most 4 `gh api graphql` queries of 50, newest items first. What is left or unanswered is named on standard error and reads as stored. A command that reads statuses more than once (a programme's release) repeats at most this per read.
- After 2 s of lookups a line on standard error says how many are left.
- `braid accept` tries a timed-out GitHub read once more; a merge or a comment is never repeated.
- From the review of #723: a kept PR is checked against the item's branch and against the repository of the PRs in the list; `accepted-prs.json` holds 20 000 entries; new entries are written after each batch, and on the board in one write that waits for no lock; an older found PR doesn't replace a newer one in the file.

## Joined with 0097/B and 0097/D

The braid branch (at 60aa303d5) is merged into the item branch in 69380cba3. The PR into the braid branch also brings the reviewed early code (0097/A, 0097/I, 0097/J, PR #715). Four conflicts:

| File | Decided |
| --- | --- |
| `src/commands/clean.ts` | An unanswered thread's line reads "so the record is kept", with ", with its checkout" only where the folder exists: main's wording, which its test `clean-records` expects, and 0097/B's rule. |
| `src/board/programme.ts` | The stall clock keeps main's rule for a PM's retried turn and takes 0097/D's rule for a thread not asked about yet. |
| `src/commands/board.ts` | Both sides' imports; a `--demo` board answers Metrics with its sample first, else 0097/D's kept view. |
| `docs/board.md` | 0097/D's Metrics paragraph with main's `--demo` sentence. |

Functions both sides changed and Git merged by itself were read: `reviewThreads` (clean), `readItem`, `repoSources`, `startBoardWith`, `programmeOf`, the `T3` interface and the hold path of `steerer.ts`.

## Why

In a large project `queue`, `queue --take` and `release --programme` took 5 to 15 minutes (leftover 2026-12-23-r7x5). From the code, not measured: every writing command asked GitHub one call after another about PRs of the whole project's record.

## Validation

No local test, gate or measurement ran (stopped by the user on this PC). `npm run typecheck` and `braid check` pass on the merged code. CI has not run it.

## Docs

- Updated: `docs/board.md`, `docs/cli.md` (accept), `docs/development.md`, `docs/decisions.md` (D0187.1) and `docs/decisions-history.md`.
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI's help text, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- The board writes what it found synchronously: one write, with no wait for a lock, only when a lookup found something new.
- A newer merged PR of the same branch, with no new `started` record, that has left the newest 500, stays hidden behind the kept older one. For a braid with strands whose kept PR is an early one, the braid can then read not Done (from the review of #723).
- A project whose PR list holds no braid PR at all has nothing to check a kept PR's repository against, and believes the file.
- Items past the bound of 200 lookups read as stored until later commands have kept the merged ones.

For later items:

- `braid launch` and T3's limit, checked by reading only: a `t3 thread show` running at the limit doesn't keep `launch` from exiting. The limit's signal is passed to `execFile`, which kills the child and destroys braid's ends of its pipes, and to the sign-in's requests (inferred from Node's `execFile`). On Windows the kill reaches `cmd.exe` only, so the `t3` process under it can live on until it ends by itself; whether that can hold a caller of braid was not checked.
- Move the board's cache write (`accepted-prs.json`, `head-lookups.json`) off the event loop. Not a small change: `src/braids/offthread.ts` only starts processes, so it needs a worker entry of its own, as the snooze record has (`snooze-worker.ts`).

Needs the user: `architecture`: a merged PR kept in `.braid/` is now used by commands that act, which changes D0187.1; the PM's order passed on by the coordinator, and merging PR #723 accepts it.

## Impact

- components: the `braid` CLI's queue, release, hold, clean by id, launch, accept, list, view and status; the board's PR read.
- data: `.braid/accepted-prs.json` and `.braid/head-lookups.json` are written by every command, with new limits for the first; same format, older files still load.
- docs: the files listed above.
- client communication: none for skills.

## Verified

- Types: `npm run typecheck` exits 0 on the merged code (run in the worker's checkout on the tree committed as 69380cba3).
- Records: `braid check` on 69380cba3: 182 braids, 365 strands, OK.
- The batched query's shape: one read-only `gh api graphql` on this repository answered with the open PR, an empty `nodes` list and `null` with a `NOT_FOUND` error for a number that doesn't exist, in one response.

## Assumed or not checked

- assumed: the new tests (`test/kept-merged-prs.test.ts`, `test/lookup-bound.test.ts`) pass and fail on the code before; none has run.
- assumed: no existing test breaks, and the four conflict resolutions and the files Git merged by itself hold together; no test has run on this code.
- inferred: the board's cache files find the main checkout from Git's files, so no synchronous `git` comes onto the refresh path except in an unusual repository layout (`mainCheckoutOf`).
- inferred: the call counts (at most 8 single lookups or 4 queries per read), from the code and the new tests.
- assumed: the 12 and 15 minutes are mostly these lookups; not measured.
- inferred: `clean` and `accept` are no weaker: they look up the same items they decide about, and a kept merged PR says only what GitHub said before.
