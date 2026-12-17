# 0170/E Tests and flaky tests leftovers (with 0170/F, Docs)

## What changed

The strand's 13 test rows and the 16 docs and stale-comment rows of 0170/F (folded in by the PM), plus the braid-wide docs pass. Product code changes only two test seams (the clean check pool and `cleanCommand` take the worker module) and comments; `scripts/Test-Node.ps1` prints one line instead of a list for a failed run's leftovers.

### 0170/E rows (13)

| Leftover | Result | Commit |
| --- | --- | --- |
| 2026-11-25-7s0b | Fixed. Each list assertion states its exact line. The optional `blocks` group was timing: a list shares a GitHub read for 3 s, so the tests now read afresh. | b3c78019 |
| 2026-11-25-ggsk | Fixed: the async lock test bounds its elapsed time (the sync one already pins the test clock at 20 s), the comment on `BRANCH_LOCK_WAIT_MS` says the wait is for a lock that doesn't change hands. The `mtimeNs` note was already met: the lock's identity is inode, birth time in ns and token (`src/braids/state.ts`, `lockIdentity`). | b3c78019 |
| 2026-11-25-ny2x | Fixed: `launch --child --role research` is tested. `start --no-worktree` was already covered (`test/requests-awaited.test.ts:97`). | 21a2c3bf |
| 2026-11-26-ao0y | Fixed: `test/pester/Publish-Npm.Tests.ps1`, run against a stand-in infisical, toolchain and npm. | 91c8e360 |
| 2026-11-26-x4s2 | Half fixed: the test pins the handle. **Not built: the push for an escalation on a Done item** (see For later items). | b3c78019 |
| 2026-11-28-j9au | Fixed: a bare number a request's own item has means the item. | b3c78019 |
| 2026-12-03-47bh | Fixed: `test/pester/Test-PlanDocs.Tests.ps1`. | 91c8e360 |
| 2026-12-03-822w | Fixed: a test pins that every test temp folder is `braid-*` (the prefix the leak check counts); a failed run's leftovers are one line. | 443188a1, 8433695b |
| 2026-12-03-cmec | Fixed: the exit cleanup and its bypass under the runner are tested; the pin must be the first import of a file that makes temp folders or runs git (`spawn`, `exec`, `execFile` too). `test/board-nudge.test.ts` imported it late. | 443188a1 |
| 2026-12-03-f8aj | Fixed by the same test as cmec. | 443188a1 |
| 2026-12-13-mpu0 | Fixed: no 1 s limit; the test holds the read's git call and `/api/session` must answer while it is held. | ab0370b9 |
| 2026-12-13-uja7 | Fixed: tests for a worker's error answer, a dead worker (and the plain run's output when the pool answers nothing) and the second pass's re-ask with the PR head. The entry's note that the pool has no timeout of its own stays true and unchanged. | 5d106fa3 |
| 2026-12-15-56x9 | Fixed: `test/braids.test.ts` reads a copy of the fixture in the temp folder, outside any repository. **2026-12-17-0khj (the PM's) is the same issue** and can be closed with it. | b809cccf, a112b616 |

### 0170/F rows (16)

| Leftover | Result | Commit |
| --- | --- | --- |
| 2026-11-24-lqkl | Fixed: `mergegate.ts` says D102. | d302b827 |
| 2026-11-24-mtht | Already fixed: the comment at the braid-branch keep rule (`src/commands/clean.ts`, "A braid branch is live until its braid is Done") matches the code. | none |
| 2026-11-24-ob08 | Wording already fixed (`src/commands/requests.ts`, "timed wait"); `docs/board.md`'s braid stall rule now names a timed wait. | d302b827 |
| 2026-11-25-52wx | Fixed: the roadmap names 0075/G, D106 says `ReadSignals.commit(alarms)`. D77 no longer describes a watch after accept: nothing to change. | d302b827 |
| 2026-11-25-as5q | Already fixed: `docs/board.md`'s remaining `.braid/` line lists review threads and the broke clock too, and `docs/braids-format.md` puts requests on `braid-requests`. No change. | none |
| 2026-11-27-d0x4 | Fixed: the `braid clean` clause in `docs/board.md`; recording a thread again moves its time (`docs/braids-format.md`). | d302b827 |
| 2026-11-29-b28n | Fixed: `gh` in the README's and getting started's needs. | d302b827 |
| 2026-12-06-drbj | Fixed: threshold wording in `steerer.ts` and `pauses.ts`, the `braid limits` help line, the Held lane in getting started. | d302b827 |
| 2026-12-11-fy0w | Fixed: one or two capital letters; any other folder name is ignored. | d302b827 |
| 2026-12-12-4utp | Fixed: D0152.4 and development.md name build A's three runs (A2: 114 s; the figure is from the entry, not re-measured). | d302b827 |
| 2026-12-15-1uno | Fixed: a programme chip click replaces the other filters; what a link without `?qgroup=` opens. The two unreferenced screenshots are deleted. | d302b827, a3387e9e |
| 2026-12-15-ghpz | Fixed. | d302b827 |
| 2026-12-15-npyn | Fixed: the roadmap line says a merged item's and a recorded child's checkout are held only by a running thread. | d302b827 |
| 2026-12-16-4nfa | Fixed: the demo comment. | d302b827 |
| 2026-12-16-cpgv | Fixed: "unless the PM ran since". | d302b827 |
| 2026-12-16-jv72 | Fixed: the stale comment in `web/src/App.tsx`. Other comments that say "To Do" name the lane's key in the code and stay. | d302b827 |

## Docs

- Updated: `README.md` (gh), `docs/getting-started.md` (needs, Held lane), `docs/board.md` (stall rules, clean's T3 read, the chip and the address), `docs/braids-format.md` (strand folders, re-recording), `docs/decisions.md` (D106, D0152.4; D0170.1 and D0170.2 came from 0170/D), `docs/roadmap.md` (0075, the clean keep line, a line for 0170), `docs/development.md` (leak check, the 125 s), the CLI help (`braid limits`).
- Checked against the braid's diff and unchanged here: `docs/cli.md` (0170/B and C updated it), `docs/autonomy.md`, `docs/npm-distribution.md`. For B, C and D's own changes their reports list the docs; I read their lists and the braid's doc diff, not every paragraph of every doc again.

## For later items

- Push for an escalated request on a Done item (the rest of 2026-11-26-x4s2): a question to the PM on a Done braid or strand that escalates shows on the board and sends no push. `docs/board.md` says nothing new is pushed for a Done item, so it changes decided behaviour. About an hour in `src/notify/message.ts` (`pushesOf` skips Done cards' and strands' asks) with its test.

Needs the user: none

## Impact

- components: `braid clean`'s check pool takes the worker module from its caller (only tests pass one); `scripts/Test-Node.ps1`'s failed-run output.
- docs: the files listed above; two screenshots removed.
- Shared code: `CheckPool`'s constructor and `cleanCommand`'s sources gained an optional last parameter (`rg -n "new CheckPool|poolWorker" src test`: `clean.ts` and `test/clean-pool.test.ts`).

## Verified

- Gate, `npm run verify` on 5e3d4982 (braid branch merged in): exit 0, 1803 tests, 1802 pass, 0 fail, 1 skipped (SIGTERM, not on Windows), about 36 minutes. After it, only the two screenshots were removed (a3387e9e); `scripts/Test-DocsGate.ps1` passed and `braid check` says OK.
- Pester, the two new suites (the quick gate doesn't run Pester): `scripts/Test-Pester.ps1 -Path test/pester/Test-PlanDocs.Tests.ps1` 5 passed; `... Publish-Npm.Tests.ps1` 7 passed. With `--ignore-scripts` removed from the script, 2 of the 7 failed.
- Red runs of the new or tightened tests against a broken build or source: digit lookup without the item-id condition (j9au), exit cleanup removed and a `other-` temp folder added (cmec, 822w), a `/api/session` that awaits git (mpu0: times out), the second pass without its re-ask (uja7).
- Leak report, both branches, with a throwaway test that leaves a `braid-x-` folder: a passing run lists it and exits 1; a failing run prints "the failed run also left 1 braid-* item(s)".

## Assumed or not checked

- assumed: CI's Ubuntu run passes the new tests and Pester suites; they ran on Windows only.
- inferred: the copied fixture fixes 56x9. The failure did not reproduce in this worktree; 0170/D measured it on another clean worktree.
