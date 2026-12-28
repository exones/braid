# 0097: The board never waits on git or t3

The board answers at once after a start and on a refused action, and an accepted answer replies as soon as it is recorded. The commands read T3 over the sign-in first and stop at their limits; `braid clean` says each step and stops stuck ones.

## Read this first

- **The accepted-answer box was reworded after its result was known,** by the user (smooth-basket-t8rp, 2026-12-25). Old wording: "an accepted `answer` takes at most half of the time it takes without 0097/E on the same load". Its verdict: **can't decide**; halving was not shown: 2877 ms against 5199 ms (medians of 8 answers a side), ratio 0.55, limit 0.5. New wording: it replies once it is recorded, without waiting for the send to the agent, which is met.
- **Two more boxes were reworded after their results were known,** by the user (curly-ladder-r7bb, 2026-12-25), because they promised more than was measured:
  - Old: "`braid clean <n> --yes` ends in seconds in a large project". Only the dry run was timed there: 11 s, and 8.1 s against 68. `--yes` was not. New: the dry run ends in seconds; with `--yes` it says each step and stops a stuck one, except the three delete steps below.
  - Old: "`braid ask` starts at most half of today's 36 git processes". The kind the 36 were counted on (fyi) starts 17, so it holds for that one. An ask of a decision starts 25 in the PM's live check, where 19 were expected, so it doesn't hold for that one. New: says exactly that.
- **An ask of a decision starts 25 git processes, not the 19 expected** (the PM's live check, the second ask in one throwaway clone; 33 for the first). That is over half of the old 36. 17 of the 25 are braid's own, 8 are git's children or on the local remote's side. Why is leftover 2026-12-25-lpbg.
- **Times in the PM's live check,** one run each on the user's computer against the real T3. This project: `status` 9.3 s, `next` 9.9 s, `list --open` 5.2 s, `clean 0097` as a dry run 7.1 s. A large project: `status` 4.1 s, `clean <n>` as a dry run 6.7 s, and **`list --open` 17.1 s, slower than the 11.1 s of an earlier single run**; only 2.1 s of it is T3 and the cause is unknown. `clean <strand> --yes` took 17.6 s, named each step and removed only what it should.
- **braid now deletes finished worktree folders itself,** in a process of its own, instead of leaving it to `git worktree remove` (0097/G). What may be deleted is unchanged. Three delete steps can still hang (leftover 2026-12-25-srmx): a worktree left to `git worktree remove` (with submodules, a lock, or reached through a link), an orphan folder, and old artifacts.
- **Slower than before:** a queue move on the board, 5.2 s against 3.6 s in the first load run and 4.7 s against 3.5 s in the second.
- **Not faster:** the first read of the projects after a start still takes about 40 s on a loaded machine (leftover 2026-12-25-rb8f). The page now opens at once and names the projects still being read.
- **An answer can arrive twice at the agent in three rare cases,** and is never lost (the PM accepted it, brave-lemon-7d5y): a send whose reply was lost or unclear is tried again; a board stopped between T3 taking the send and the "sent" mark sends it again at its next start; a second board of the project that reads the record in that moment sends it too.
- **The board was measured on a GitHub runner with made-up data and a stand-in for T3, not on the user's computer,** where a process start costs about 8 times as much, and not with the real `t3` command. That check stays an open point for the user.

## What changed

Already in `main` through early PRs: 0097/A, B, C, H, I, J, L, M, N, O and R. New with the final PR:

- The board: 0097/D's kept half (0097/T), 0097/E.
- `braid status`, `next`, `start`, `launch`, `accept`, `drop` and a whole-project `clean` ask GitHub and T3 at the same time, and start at most 20 `t3` processes after a failed signed-in read (0097/P).
- `braid clean`: steps, limits, its own folder delete (0097/G); a clean by id asks T3 only about its own threads and the running ones, and T3's database decides whether another thread has a folder (0097/K).
- `status` and `accept` ask by id about their own threads while the `t3` thread list hangs (0097/K).
- The docs as a whole (0097/F).

## The boxes

| Box | Holds | Numbers and proof |
| --- | --- | --- |
| Pages within 1 s at p99, first minute included, data under 60 s old | yes, on the runner | p99 241, 243 and 287 ms in the first minute, 60, 72 and 87 ms after; oldest data 32.6 s (0097/E, second load run) |
| The board with 0097/D not worse than without | yes, on the runner | the loop's delay p99 32 and 30 ms against 40 and 40; the four answer times can't be decided (0097/T). Two runs a side: an indication, not a proof; an effect of the loop-delay timer, which only one side runs, isn't excluded |
| Refused action within 1 s; an accepted answer replies once recorded | yes, reworded | refusals at most 114 ms of 16; 2877 ms against 5199 ms for an accepted answer (0097/E) |
| Commands read T3 in seconds, none after the limit | yes | the T3 read of `next` and `status` 1.1 to 5.9 s against 50 and 131 s (0097/A); whole `status` in a large project 13.6 s against 83 (0097/O, the PM's live check). `accept`, `start`, `launch` and `drop` use the same read and were not timed |
| `braid clean` in seconds in a large project | yes, reworded | the dry run: 11 s (0097/B), 8.1 s against 68 (0097/O's live check), both before the later changes to clean; 6.7 s in the PM's live check of the final PR. `--yes` was never timed there |
| `braid ask` at most half of 36 git processes | yes, reworded | `--kind fyi`, which the 36 were counted on: 17 (0097/C). A decision: 25 counted in a used clone of this repository in the PM's live check, 19 expected, 16 in CI's small project |
| `new`, `list --open`, a reviewer's `launch` and `queue` wait for nothing they don't use; a write talks to GitHub once | yes | tests of 0097/M and N, their reviews; the PM's live check of 0097/R counted 1 trip for `ask`, `hold`, `release`, `queue`; `new` makes 2, its read of the numbers and its write |
| Docs | yes | 0097/F's report, one row per doc |

## Tests deleted

`test/board-offthread.test.ts` (0097/T): four of its five tests were of the worker thread that 0097/T took out; the fifth moved to `test/board-loop.test.ts`.

Decisions: D0097.1 to D0097.7 in `docs/decisions.md`; the user's and the PM's answers are listed by `braid decisions 0097`.
For later items: none new here; each strand's gaps are leftovers in the inbox.
Needs the user:
- `process`: a test file was deleted, see "Tests deleted"; the merge covers it.
- The merge of the final PR into `main`.

## Open

- The check on the user's computer: with three gates running and a copy of the real data, the loop's delay under 200 ms and `/`, `/api/projects`, `/api/all` and `/api/metrics` within 1 s, each at p99 over 15 minutes, the first minute after a start and the action times included. It holds nothing back and runs when the user allows heavy runs there again.
- While an action's thread holds the pause records' lock, a write of the board's own that needs it can stand the board still for up to 10 s (45 s for owed gos), then fail (0097/E, read from the code).
- Leftovers: 2026-12-25-srmx, 2026-12-25-rb8f, 2026-12-25-b12b (0.7 to 1.1 s left between the record and the reply), 2026-12-25-hbfz, 2026-12-25-bq8w, 2026-12-24-cbf8 (a retry key against double sends), 2026-12-25-s9jl, 2026-12-25-ukbd, 2026-12-25-zk9h, 2026-12-25-q3fr, 2026-12-25-qfmb, 2026-12-25-lpbg, 2026-12-25-s2h3, 2026-12-25-p0yj, 2026-12-25-b6ic.

## Impact

- components: the `braid` CLI (`status`, `next`, `start`, `launch`, `accept`, `drop`, `clean`, `backlog`) and the board (the first read, refusals, the reply of an answer, the writing actions in a thread each, its hourly clean). Handled in 0097/D, E, G, K, P, T and U.
- data: marks in `.braid/pauses.json` may carry a `tid`; one without it reads as before (0097/E). braid deletes worktree folders and git's record of them itself (0097/G). No other format changed since the early PRs.
- install: new files in `dist/board/` and `dist/braids/`, inside the package.
- upgrade: none beyond that; a folder an older clean left half deleted is finished as before.
- docs: handled in 0097/F and the strands. No skill, `AGENTS.md` or `BRAID.md` changed.
- client communication: the README needs nothing; a page of the board left open over the update shows "isn't woken yet: unknown" on an answer until it is reloaded.

## Verified

- Each strand's proof: its `report.md` and its PR's checks.
- The load runs: [51673096000](https://github.com/exones/braid/actions/runs/51673096000) and [51638775790](https://github.com/exones/braid/actions/runs/51638775790) (0097/E), [51559159008](https://github.com/exones/braid/actions/runs/51559159008) (0097/T), rules fixed before the runs.
- The git processes of an ask in CI: [job 160054931406](https://github.com/exones/braid/actions/runs/51773091491/job/160054931406), the "ask, used clone" line.
- The whole braid with `main` in it: the final PR's checks, the full suite at 78cf60d6; later commits change only `braids/`.
- The PM's live check at 78cf60d6 passed: no wrong delete, no lost data, no crash or hang; a throwaway board answered `/` in 44 ms and `/api/projects` in 21 ms, 0.5 s after its start, before its first read.

## Assumed or not checked

- not checked: the board under load on the user's computer, its actions with real data, and the sends over the real `t3` command.
- not checked: that 0097/K's new tests fail without the change (read from the code), and how much time 0097/K, P and N save.
- not checked: `clean`'s reads that `main` added, measured together with 0097/P's limit (0097/U).
- inferred: why a queue move is slower (each runs in a new thread that loads its modules).
- read from the code, not tested: the three cases in which an answer arrives twice.
