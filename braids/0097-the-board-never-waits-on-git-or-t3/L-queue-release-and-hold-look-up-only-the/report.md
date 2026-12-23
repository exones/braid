# 0097/L: Queue, release and hold look up only the PRs they need

## What changed

- A merged PR that braid keeps on disk is used by every command, not only read-only runs (part 1, also in PR #723 into `main`).
- A command that decides about some braids looks up PRs only for their items and for those of the braids they depend on: `queue <n>`, `queue --take`, `release`, a hold, `clean <id>`, `launch` and `accept`. A read of the whole project that commits alarms, and the project-wide `clean`, are not narrowed.
- Bound: up to 8 lookups are one `gh` call each, more go into `gh api graphql` queries of 50. A read of the whole project that only prints stops after 4 queries and names what it left; a read a command decides from leaves nothing out, so it makes one query per 50 of the items it decides about.
- A line on standard error says how many lookups are left once they have taken 2 s, also while one call or query runs.
- `braid edit <id> --status Done` looks up only that braid and what it depends on.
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

## Who is cut at the bound

Every caller of the sync lookup (`withAcceptedPrs`); the board's own path makes one call each and isn't cut.

| Never cut: the command decides from it | Cut after 4 queries: it only prints |
| --- | --- |
| `queue <n>`, `queue --take`, a Go's place in the line, `launch`'s line check, `backlog` and `drop` | `list`, `list --dropped`, the open-braid count |
| hold and release (one braid, a programme, `resume --all-holds`), the sprinter cap | `list --open`, the "Linked from" of `view --links` |
| `next`, `start`, `launch`, `drop`, `accept`, `clean` (by id and whole project), `facts`, `pr wait`, `edit --status Done` | `braid status <n>` |

The table test (`test/lookup-bound.test.ts`) compares the decisions of `queue <n>`, `queue --take`, `start`, `launch`, a programme's hold and release, `edit --status Done`, `clean <id>` and `accept` over: merged and kept, merged and not kept, open, closed, lookup unanswered, GitHub down, and more lookups than a printing read makes. The subjects' branches don't exist, so each merged row is also a deleted branch. A hold or release of one braid decides nothing from a PR (the lookup only words its go line), so it has no row; `accept` has rows for open, closed and GitHub down only, as it reads its own PR directly.

"Unknown" reads as the stored status, as before this strand: it never satisfies a dependency, takes a braid out of a hold or makes `clean` remove something.

## Why

In a large project `queue`, `queue --take` and `release --programme` took 5 to 15 minutes (leftover 2026-12-23-r7x5). From the code, not measured: every writing command asked GitHub one call after another about PRs of the whole project's record.

## Validation

No local test, gate or measurement ran (stopped by the user on this PC). `npm run typecheck` and `braid check` pass. CI at b29911a2 failed on Ubuntu in one test only (a new test file didn't import the git pin first); this round's code and tests have not run.

## Docs

- Updated: `docs/board.md`, `docs/cli.md` (accept), `docs/development.md`, `docs/decisions.md` (D0187.1) and `docs/decisions-history.md`.
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI's help text, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- The board writes what it found synchronously: one write, with no wait for a lock, only when a lookup found something new.
- A newer merged PR of the same branch, with no new `started` record, that has left the newest 500, stays hidden behind the kept older one. For a braid with strands whose kept PR is an early one, the braid can then read not Done (from the review of #723).
- A project whose PR list holds no braid PR at all has nothing to check a kept PR's repository against, and believes the file.
- `braid status <n>` isn't narrowed (it reads, and commits alarms for, the whole project), so with an empty `.braid/` an old braid can show stored statuses for a while, until other commands or the board have kept the merged PRs. Whether an alarm can come from such an item wasn't checked.
- Differs from the brief's "a fixed upper bound": a deciding command's calls grow with the items it decides about (never with the rest of the record). The first whole-project `clean` of a large project makes one query per 50 of its unkept accepted items; merged ones are then kept.

For later items:

- **A `t3` process can outlive braid on Windows.** When braid stops a `t3` call (its timeout, or the command's T3 limit), it kills `cmd.exe` only (`t3RunnerWith`, `src/board/t3.ts`); the `t3` process under it can run on until it ends by itself. braid itself exits, and a caller isn't held (inferred: Node closes braid's ends of the pipes and doesn't pass its own standard handles on). Fix: run the `t3` script with `node` directly, or end the process tree as `mergegate.ts` does (`taskkill /T`). Rare: it needs a T3 that doesn't answer.

Needs the user: `architecture`: a merged PR kept in `.braid/` is now used by commands that act, which changes D0187.1; the PM's order passed on by the coordinator, and merging PR #723 accepts it.

## Launch still running after its JSON (read only, `main` at 0adfec9e5)

A field report: `braid launch --role review --pr` printed its JSON and ran on for over 240 s; `--child` ended normally.

1. **Only the T3 reads can run on; the GitHub lookups can't.** `gh` is `spawnSync` here (`runGh`, `src/board/github.ts:60-62`), so every lookup has ended before `launchCommand` returns and `cli.ts:693` writes. The review path reads the whole project: `launch.ts:157` → `itemBranch` → `read` (`pr-ref.ts:36`). That read waits for T3 before the lookups (`board/inputs.ts:58`), for at most 130 s (`T3_SLOW_LIMIT_MS`, `coordinate.ts:57`). The limit only stops the waiting (`withinLimit`, `coordinate.ts:69-77`): nothing is cancelled, and calls go on being started. `--child` (`launch.ts:78-86` → `recordChild`) asks T3 about that thread and its parent only, one after the other, and has no project-wide read.
2. **No bound short of the number of threads.** One `t3 thread list`, then three pools of `thread show`, 6 at a time, one pool after another (`board/t3.ts:581, 612, 665`), each call up to 120 s (`SLOW_CALL_TIMEOUT_MS`). Two rounds of calls that hang are 240 s. inferred: an unreachable linked T3 machine makes calls hang to their timeout, and a run that stays on after printing had hit the 130 s limit, so it printed after 130 s or more.
3. **0097/A (#715) ends it, except for the orphan on Windows.** Its limit aborts: no further `t3` or MCP call starts and the running ones are stopped (`withinLimit` in `coordinate.ts`, the call gate in `readFresh`, `src/t3/read.ts`). Left: the `t3` process under `cmd.exe` (For later items), and the wait *before* printing, up to the limit, because the review path still reads the whole project in #715. This strand passes `braidOf` there, so T3 is asked about that braid only. #723 changes neither. Not checked: a sign-in token read that hangs.

## Impact

- components: the `braid` CLI's queue, release, hold, clean, launch, accept, edit (`--status Done`), facts, pr wait, list, view and status; the board's PR read.
- data: `.braid/accepted-prs.json` and `.braid/head-lookups.json` are written by every command, with new limits for the first; same format, older files still load.
- docs: the files listed above.
- client communication: none for skills.

## Verified

- Types: `npm run typecheck` exits 0 on this round's code (run in the worker's checkout).
- Records: `braid check`: 182 braids, 365 strands, OK.
- CI at b29911a2 (run 51425973647, job 158906275056): one Ubuntu test failed, the git pin check, and everything else there passed (reported by the coordinator; the rest of the run was not read here).
- The batched query's shape: one read-only `gh api graphql` on this repository answered with the open PR, an empty `nodes` list and `null` with a `NOT_FOUND` error for a number that doesn't exist, in one response.

## Assumed or not checked

- assumed: the table test, the slow-call test and the new bound test pass, and fail on the code before; they have not run.
- inferred: a worker thread's timer writes its line while the main thread is blocked in `gh`.
- assumed: no existing test breaks, and the four conflict resolutions and the files Git merged by itself hold together; no test has run on this code.
- inferred: the board's cache files find the main checkout from Git's files, so no synchronous `git` comes onto the refresh path except in an unusual repository layout (`mainCheckoutOf`).
- inferred: the call counts (8 single lookups, then one query per 50; 4 queries for a printing read of the whole project), from the code and the tests.
- assumed: the 12 and 15 minutes are mostly these lookups; not measured.
- inferred: `clean` and `accept` are no weaker: they look up the same items they decide about, and a kept merged PR says only what GitHub said before.
