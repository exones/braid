# 0097/L: Queue, release and hold look up only the PRs they need

## What changed

- A merged PR that braid keeps on disk is used by every command, not only read-only runs (part 1, also in PR #723 into `main`).
- A command that decides about some braids looks up PRs only for their items and for those of the braids they depend on: `queue <n>`, `queue --take`, `release`, a hold, `clean <id>`, `launch` and `accept`. `status` and the project-wide `clean` are not narrowed. Only a read that isn't narrowed saves alarms (`.braid/broke.json`): `facts` and `pr wait` look up one braid's PRs and save none; `next`, `start`, `launch`, `drop` and `accept` saved none before.
- Bound: up to 8 items are looked up by single `gh` calls, more by one `gh api graphql` query per 50. A command that decides leaves none out. A command that prints the list of all braids (`list`, `list --dropped`, `list --open`, the open-braid count, "Linked from") stops at 8 single calls or 4 queries and gives the number and the first five of what it left out. `view <id>` isn't limited (one braid's items only), nor is `status <id>` (it saves alarms, which a cut read would get wrong).
- A line on standard error says how many lookups are left once they have taken 2 s, also while one call or query runs.
- `braid edit <id> --status Done` looks up only that braid and what it depends on.
- `braid accept` tries a timed-out GitHub read once more; a merge or a comment is never repeated.
- From the review of #723: a kept PR is checked against the item's own branch and the repository of the PRs in the list (`src/board/accepted-prs.ts:120` for a head-branch hit, `:284` and, on the board, `:348` for a PR kept by number); `accepted-prs.json` holds 20 000 entries; new entries are collected (`set`, `src/braids/kept.ts:85`) and written together after each batch (`accepted-prs.ts:100`, `:327`, `:334`), on the board's refresh in one write that waits for no lock (`:372`); an older found PR doesn't replace a newer one in the file.
- From the live check of #723: a kept early PR of a braid with strands no longer hides its final PR. A PR kept by head branch that doesn't make such a braid Done, or whose strands' PRs are still to be read, is asked again and the newest merged PR counts; an unanswered ask leaves the kept one. Cost: one lookup more for such a braid in each command that decides about it, and at most one per 10 minutes for read commands and the board, as for a started braid with no PR; it ends when the final PR is found or Done is recorded. A kept PR that makes the braid Done isn't asked again once its strands' PRs are kept too; before that, a command that isn't the board asks it once more, in the same batch as the strand. `accept`'s refusal no longer ends in "()" when no strand is open.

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
| `queue <n>`, `queue --take`, a Go's place in the line, `launch`'s line check, `backlog` and `drop`, the go text of a release (`idleBraids`) | `list`, `list --dropped`, the open-braid count |
| hold and release (one braid, a programme, `resume --all-holds`), the sprinter cap | `list --open`, the "Linked from" of `view --links` |
| `next`, `start`, `launch`, `drop`, `accept`, `clean` (by id and whole project), `facts`, `pr wait`, `edit --status Done` | |
| `status <n>` (it saves alarms), `view <id>` (one braid only) | |

The table test (`test/lookup-bound.test.ts`) compares the decisions of `queue <n>`, `queue --take`, `start`, `launch`, a programme's hold and release, `edit --status Done`, `clean <id>` and `accept` over: merged and kept, merged and not kept, open, closed, lookup unanswered, GitHub down, and (for `queue --take`, `start` and `launch`) more lookups than a printing read makes. For a dependency it tells "started", "blocked by 0003" and any other refusal apart. The subjects' branches don't exist, so each merged row is also a deleted branch. A hold or release of one braid decides nothing from a PR (the lookup only words its go line), so it has no row. `accept` reads its own PR from the list when it is open or closed; a merged one that has left the list comes from this lookup, so it has rows for merged and kept, merged and not kept, and unanswered too.

"Unknown" reads as the stored status, as before this strand: it never satisfies a dependency, takes a braid out of a hold or makes `clean` remove something.

## Decisions

- The user, 2026-12-23 (little-chair-6unu): "A. Reword the box." The first Completion box and its proof now ask that calls don't grow with the rest of the project, instead of a fixed number of calls; the brief's Change line says the same.
- muddy-tiger-6c35, the PM, 2026-12-23: the sentence "The first fails on the code before this strand." is taken out of the first Completion box's proof, because the user's stop on local tests still stands. The box is ticked.

## Why

In a large project `queue`, `queue --take` and `release --programme` took 5 to 15 minutes (leftover 2026-12-23-r7x5). From the code, not measured: every writing command asked GitHub one call after another about PRs of the whole project's record.

## Validation

No local test, gate or measurement ran (stopped by the user on this PC). `npm run typecheck` and `braid check` pass. CI at 6399d29f failed on Ubuntu in four table tests only: they ran `braid start 0012 --branch-only`, a flag that doesn't exist, and counted the usage refusal as a start. The flag is `--no-worktree`; with it `start` checks dependencies, here and on `main` (`… is not ready: blocked by …`). CI at 05b94220, the final code, passed on Windows and Ubuntu; the local gate didn't run.

## Docs

- Updated: `docs/board.md`, `docs/cli.md` (accept), `docs/development.md`, `docs/decisions.md` (D0187.1) and `docs/decisions-history.md`.
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI's help text, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- The board writes what it found synchronously: one write, with no wait for a lock, only when a lookup found something new.
- A newer merged PR of the same branch, with no new `started` record, that has left the newest 500, stays hidden behind the kept older one (from the review of #723). A braid with strands whose kept PR doesn't make it Done is no longer such a case.
- A project whose PR list holds no braid PR at all has nothing to check a kept PR's repository against, and believes the file.
- An early PR still counts where a strand reads finished with no PR to compare: a strand with `done` on the record, or stored Done. `main` decides the same while the final PR isn't merged; once it is, such a braid reads Done either way, but `accept` names the early PR, where `main` finds the final one.
- The board's Hold and Go write what they find with up to 1 s of waiting for the file's lock, like other commands.
- `braid status <n>` isn't narrowed and isn't cut: it saves alarms for the whole project, so it looks up every item it needs. With an empty `.braid/` in a large project its first run makes one query per 50 of them.
- The board's Hold and Go (`src/commands/board.ts` → `src/board/holding.ts`) reach these synchronous lookups with no limit, and the board waits while they run. The calls were synchronous and one by one before this strand. A note for 0097/E (The board answers at once after a start and on a refused action).

For later items:

- **A `t3` process can outlive braid on Windows.** When braid stops a `t3` call (its timeout, or the command's T3 limit), it kills `cmd.exe` only (`t3RunnerWith`, `src/board/t3.ts`); the `t3` process under it can run on until it ends by itself. braid itself exits, and a caller isn't held (inferred: Node closes braid's ends of the pipes and doesn't pass its own standard handles on). Fix: run the `t3` script with `node` directly, or end the process tree as `mergegate.ts` does (`taskkill /T`). Rare: it needs a T3 that doesn't answer.

Needs the user: `architecture`: a merged PR kept in `.braid/` is now used by commands that act, which changes D0187.1; the PM's order passed on by the coordinator, and merging PR #723 accepts it.

## Launch still running after its JSON (read only, `main` at 0adfec9e5)

A field report: `braid launch --role review --pr` printed its JSON and ran on for over 240 s; `--child` ended normally.

1. **Only the T3 reads can run on; the GitHub lookups can't.** `gh` is `spawnSync` here (`runGh`, `src/board/github.ts:60-62`), so every lookup has ended before `launchCommand` returns and `cli.ts:693` writes. The review path reads the whole project: `launch.ts:157` → `itemBranch` → `read` (`pr-ref.ts:36`). That read waits for T3 before the lookups (`board/inputs.ts:58`), for at most 130 s (`T3_SLOW_LIMIT_MS`, `coordinate.ts:57`). The limit only stops the waiting (`withinLimit`, `coordinate.ts:69-77`): nothing is cancelled, and calls go on being started. `--child` (`launch.ts:78-86` → `recordChild`) asks T3 about that thread and its parent only, one after the other, and has no project-wide read.
2. **No bound short of the number of threads.** One `t3 thread list`, then three pools of `thread show`, 6 at a time, one pool after another (`board/t3.ts:581, 612, 665`), each call up to 120 s (`SLOW_CALL_TIMEOUT_MS`). Two rounds of calls that hang are 240 s. inferred: an unreachable linked T3 machine makes calls hang to their timeout, and a run that stays on after printing had hit the 130 s limit, so it printed after 130 s or more.
3. **0097/A (#715) ends it, except for the orphan on Windows.** Its limit aborts: no further `t3` or MCP call starts and the running ones are stopped (`withinLimit` in `coordinate.ts`, the call gate in `readFresh`, `src/t3/read.ts`). Left: the `t3` process under `cmd.exe` (For later items), and the wait *before* printing, up to the limit, because the review path still reads the whole project in #715. This strand passes `braidOf` there, so T3 is asked about that braid only. #723 changes neither. Not checked: a sign-in token read that hangs.

## Impact

- components: the `braid` CLI's queue, release, hold, clean, launch, accept, edit (`--status Done`), facts, pr wait, list, view and status; the board's PR read, which now takes the braids read.
- data: `.braid/accepted-prs.json` and `.braid/head-lookups.json` are written by every command, with new limits for the first; same format, older files still load.
- docs: the files listed above.
- client communication: none for skills.

## Verified

- Types: `npm run typecheck` exits 0 on this round's code (run in the worker's checkout).
- Records: `braid check`: 182 braids, 365 strands, OK.
- CI at 6399d29f (run 51428909745, Ubuntu job 158916360882, its log): 2242 tests, 2234 pass, 4 fail, the four dependency table tests above; the other new tests passed there, the slow-call and bound tests among them.
- CI at 05b94220, the final code (https://github.com/exones/braid/actions/runs/51433800723): `verify` passed on Ubuntu and Windows (`gh pr checks 725`). Ubuntu job log: 2252 tests, 2248 pass, 0 fail, 4 skipped; the tests of this item ran and passed there, those for the call counts, the table, the kept early and final PR, the narrowed read, the timed-out read and the progress line among them.
- Review at 05b94220, nothing blocking: https://github.com/exones/braid/pull/725#issuecomment-8008317300
- The first Completion box was made exact to the code (read, not run), with the meaning the user agreed to.
- The batched query's shape: one read-only `gh api graphql` on this repository answered with the open PR, an empty `nodes` list and `null` with a `NOT_FOUND` error for a number that doesn't exist, in one response.

## Assumed or not checked

- inferred: the first Completion box's test (equal calls with 20 and 2000 items) was never shown to fail on the code before this strand; reading the old code says it would, because it asked about every accepted item outside the list.
- assumed: the board's path asks a braid with a kept early PR again, and not at the next refresh; no test covers it (review suggestion).
- `list --fresh` is tested as `listBraids` with a fake `gh` and no cache age.
- inferred: the board's cache files find the main checkout from Git's files, so no synchronous `git` comes onto the refresh path except in an unusual repository layout (`mainCheckoutOf`).
- inferred: the call counts (8 single lookups, then one query per 50; 4 queries for a printing read of the whole project), from the code and the tests.
- assumed: the 12 and 15 minutes are mostly these lookups; not measured.
- inferred: `clean` and `accept` are no weaker: they look up the same items they decide about, and a kept merged PR says only what GitHub said before.
