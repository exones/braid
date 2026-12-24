# 0088/R: clean keeps a folder when T3's answers disagree

The four cases in which the live check of #750 saw `braid clean --yes` remove a folder an agent may work in each have a test, by id and over the whole project. In all four, a folder that T3's database shows a thread in was already kept on this braid's code. What needed a change is the thread itself: one that T3 lists as live but calls unknown by its id is no longer taken as gone, by `braid clean` or `braid drop`. PR: https://github.com/exones/braid/pull/764

## What changed

1. **T3's list and T3's read disagree.** When a list row says a thread is live (queued, preparing, starting, running, waiting, or with work pending) and T3's own read says it has no such thread, the thread counts as one T3 gave no answer for (`readFresh` in `src/board/t3.ts`, `readSignedIn` in `src/t3/read.ts`; `T3.disputed`).
   - `braid drop` refuses without `--force`: `T3 could not read thread <id>`.
   - `braid clean` takes T3 as not read. Such a recorded child keeps its record and checkout, and the item's worktree and branch stay too, even when the database shows it stopped.
   - Over the sign-in, a recorded thread that is queued or starting is now read by its id; before, only its row was used.
   - A thread neither the list nor the read knows is gone, as before.
2. **The random red of 0093/D:** the forbidden word is now one no request name can hold. The same fix goes to `main` on its own as #766, at the PM's request.
3. **A test's fake T3** (`test/clean-abandoned.test.ts`) listed a running thread and then said it had none. It now shows the thread; no assertion changed.

## The four cases

All in `test/clean-other-users.test.ts`. Each makes the dry run and the `--yes` run, then its control: the same scene without the thread.

| Case | Test | Code change needed |
| --- | --- | --- |
| 1. T3 answers neither way | `R1: …` | no, green on the old code: the database keeps the folder, and when it can't be read either, everything stays |
| 2. The sign-in is refused, the command line works | `R2: …` | no, green on the old code: the database keeps it, and a refusal is never read as "no such thread" |
| 3. Listed as running, "not found" by id: the item's worktree | `R3: T3 lists a thread …` | no: the old code kept it, by the database |
| 3. The same: a recorded child's checkout with another thread in it | the same test | no: the old code kept it too, by the database. The test is red there only on the reason: it expects `T3 could not be read`, the old line says `T3's database has it as the checkout of thread agent` |
| 3. The same for the item's own recorded child, which the database shows stopped | `R3: a recorded child …` | **yes**: the old code would drop its record and remove the item's worktree and branch |
| 4. A running subagent no record names | `R4: …` | no, green on the old code: the database keeps it, listed or not |

In cases 1 and 2 a recorded child's checkout has no control that goes: T3 gives no answer for the child itself, so it always stays.

`braid drop`: `drop refuses over a thread that T3's list names as running or queued …` in `test/t3-cli-signed-read.test.ts`, by both ways, with its control. It needed the change: the old code dropped the item.

## Validation

Local tests are stopped on this computer: **no test, build or gate ran here**, only `npm run typecheck`. CI ran the tests, on the final code and, with only the test files, on the old code (Verified, below).

## Docs

- Updated: `docs/cli.md` (`braid drop`, what clean never removes, an unreadable T3), `docs/braids-format.md` (`braid drop`), `docs/decisions.md` (D0097.2).
- Unchanged, searched for `braid drop`, "no answer" and "no such thread": `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the help text in `src/cli.ts`.

## Review

https://github.com/exones/braid/pull/764#issuecomment-8015529665, nothing blocking. Its suggestion 1 is corrected in the table above; 2, 3 and 4 are leftover 2026-12-24-alrc.

## Open

- One disputed thread anywhere in the project makes clean take T3 as not read, as one unanswered thread already does: more stays until T3 agrees with itself again (leftover 2026-12-24-alrc). Merged items' own worktrees still go.
- The diff is about twice the expected 150 lines; most of it is tests.

For later items:

- Leftover 2026-12-24-alrc: hold only the disputed thread's record, checkout and item branch instead of the whole read; `braid accept` still goes on over a thread that is listed as live and then "not found", an untitled one or a recorded child; the header comment of `src/t3/read.ts` doesn't name queued and starting threads. `next`, `start` and `launch` now name such a thread in their note.
- While the sign-in is refused, clean asks single threads over it and gets no answer, so it keeps every recorded child's checkout though the command line could tell. Safe, but it could ask the command line then.

Needs the user: none

## Impact

- components: `braid clean` and the board's hourly clean keep more when T3 contradicts itself; `braid drop` refuses then; `braid next`, `start` and `launch` add a note. Readers of `T3.unanswered`, by search in `src`: `src/commands/moves.ts`, `src/commands/clean.ts` and `t3Note`. `LIVE_STATUSES` moved to `src/board/t3.ts`; `src/board/t3-mcp.ts` still exports it for its readers.
- docs: `docs/cli.md`, `docs/braids-format.md`, `docs/decisions.md`, as above.

## Verified

- The code, tests included, type-checks: `npm run typecheck`, exit 0, on the final code.
- CI's full suite is green on the final code, 88a1d34e: https://github.com/exones/braid/actions/runs/51478806298. Windows 2597 tests, 2594 passed, 0 failed, 3 skipped; Ubuntu 2597 tests, 2593 passed, 0 failed, 4 skipped. The commit after it changes only `braids/`.
- `main`'s new test in `test/clean-item.test.ts` ("signed in, both forms of clean keep this braid's item worktree …") is green there, unchanged.
- Only the test files on the old code (28cf3ceb, proof PR #765, closed, branch deleted) are red: https://github.com/exones/braid/actions/runs/51478819691. The same 3 tests failed on both systems and no other: both R3 tests and the `drop` test. Windows 2591 passed, 3 skipped; Ubuntu 2590 passed, 4 skipped. What each failed on, from the log:
  - `R3: T3 lists a thread …`: the item's worktree had passed; then, for the child's checkout, the reason in its `skip` line.
  - `R3: a recorded child …`: `would drop the record … T3 doesn't know the thread` and `would remove 0001/A: worktree …`.
  - `drop refuses …`: `Missing expected rejection`.

## Assumed or not checked

- not run here: every test, the worker gate, and `braid clean` on any real project.
- not shown on the old code: what the three red tests check after their first failure. Each stopped in the run by id or, for `drop`, at the running thread by the command line; the first R3 test and `drop` hadn't reached the sign-in, and neither R3 test the whole project.
- inferred: that the old code keeps the child's checkout in those forms of case 3 too, since the same check of the database decides there.
