# 0097/J report

Signed in to T3, `next`, `start`, `launch`, `drop`, `accept` and `clean` now find every agent `main` finds, and what T3 doesn't answer is said as unread instead of being taken for "nothing runs".

## What changed

- **One whole list (faults 1 and 2).** The signed-in read lists the project once: any status, settled or not, subagents included (`listProject`). A finished recorded child is answered from its row, with no read, so `accept` no longer refuses. A child that is `completed` with a background task or blocked on a thread wait, and a settled worker, are in the list and judged by the same `working` rule as before. A recorded thread that is in no list is read by its id.
- **Thread titled for another braid (fault 3).** `next`, `start`, `launch` and `drop` find a running thread that works in the item's checkout whatever its title, signed in and by the command line.
- **A list cut off after 100 pages (fault 4)** is an error in `pages`, so no reader takes a part for the whole.
- **Unread is said.** A thread T3 refuses to show is unread; "no such thread" is an answer. `accept` refuses, `next`, `start` and `launch` go on as `main` does and name the thread, `drop` refuses too since the merge with `main` in #715, and `clean` treats the whole read as "T3 could not be read". `start` was silent before.
- **Running sprinter.** `braid drop <n>` had stopped seeing a running sprinter since 0097/A (the CLI reads T3 over the sign-in); it finds it again.
- **Why clean has no thread list** (asked for while I worked). `braid clean <id>` said only "no thread list over the sign-in". It now adds the reason: access is `cli`, not signed in, expired, sign-in unreadable, refused, no answer in time, unreachable, an error (its code only), an empty list, or a cut-off one. T3's own text is never shown, as it can name a path or address.

## Differences from `main`, on purpose

In every other cell of the state × command table the answer is `main`'s (`run/table-main.md`), both ways.

| State | Command | `main` | Now | Why |
| --- | --- | --- | --- | --- |
| Recorded child, its read refused | `accept` | goes on | refuses, unread | unread is never "nothing runs" |
| Recorded child, its read refused | `clean` | removes its checkout | keeps it, unread | the same |
| Recorded child, its read refused | `next`, `start`, `launch` | go on silently | go on and name the thread | the same |
| Recorded child, its read refused | `drop` | goes on silently | refuses and names the thread, unless `--force` (since #715) | the same |
| Top-level thread running, its read refused | `clean` | removes | removes, with a note | known gap, below |

Signed in, a child the list shows finished needs no read, so there a refusal changes nothing for the first five commands.

**Known gap, owned by 0088/K (braid clean never removes a folder an idle T3 thread still has):** when T3 can't be read, `clean` still removes a merged item's own worktree, as on `main`. `holder` is unchanged, as the PM decided (clever-lantern-9nte).

## Cost

Against a stub with 800 threads, 10 of them running (`run/calls.md`):

| Command, signed in | List pages (rows), 0097/A → now | Thread reads, 0097/A → now |
| --- | --- | --- |
| `next`, `start`, `launch`, `drop` | 2 (97) → 8 (800) | 3 → 9 |
| `accept` | 2 (97) → 8 (800) | 2 → 3 |
| `status` | 4 (297) → 8 (800) | 8 → 9 |

By the command line, `next` and the others make 19 `thread show` calls (0097/A 14, `main` 79); `accept` 13, as on `main`.

## `listEvery` in a large project (read in the code only, nothing run)

These can each explain the field report's "no thread list"; which one it was isn't known, and the new reason will say.

- It pages through every thread of every project, 100 a page, one page after the other, each with 30 s and no retry. One failed page loses the whole list.
- The caller starts it and then blocks the process in git and file reads. The 30 s keeps counting meanwhile, and an idle connection the server closed fails the next page (I saw that ECONNRESET in the signed-in table runs).
- Above 10,000 threads in all projects together it is now "cut off". Before, the part it had was used and only the missing records were asked for, so such a project now asks about every old record.
- The list and the one-by-one shows after it share the read's 60 s limit. About 224 shows at about 1 s, 6 at a time, take most of that.

## Docs

- Updated: `docs/cli.md` (`next`, `accept`, `braid clean`), `docs/board.md` (T3 source, falling back), `docs/decisions.md` (D0097.2).
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

## Decisions

- One list of the whole project instead of the live and unsettled lists: a live-only list is what lost the agents, and reading a finished child marks its result delivered in T3.
- A refused thread read signed in sends the whole read to the command line; refused there too, it is unread.
- One refused thread makes `clean` keep every recorded child folder and unrecorded `t3-*`, `plan-*` and `pm-*` checkout, not only that thread's. A thread T3 refuses for good keeps them in every run.
- Three tests of 0097/A in `test/t3-cli-signed-read.test.ts` were changed: they pinned "only the braid's own threads are read", which is fault 3.

For later items:
- A signed-in read that meets a connection the server closed while braid was blocked in git falls back to the slow command line; one retry would avoid it. The answer is right either way.
- `listEvery` could ask only for the recorded threads' projects, or keep the pages it has and ask about the rest.
- `clean`'s live list (`liveThreads`) asks for live statuses only, so an unrecorded subagent that is `completed` with a background task isn't in it, as on `main`.
- After a board restart, the board's signed-in read can take a recorded child that is `completed` with a background task for idle.
- `next`, `start` and `launch` still don't stop for a running, untitled thread whose own read fails; they now name it.
- The two state tables take several minutes each on a busy machine.

Needs the user: none

## Impact

- components: the CLI's T3 read (`next`, `start`, `launch`, `drop`, `accept`, `status`, the pause commands) and `braid clean`. Shared code, by a search of `src` for each name: `pages` through `listLive` (`board/stop.ts`), `listUnsettled` (`board/tidy.ts`), `listEvery` (`t3/live.ts`), `listProject` (`t3/read.ts`) and the board's hub in `board/t3-mcp.ts`, which falls back to the command line on a cut-off list; `snapshotOf` (`board/t3.ts`, `t3/read.ts`); `signedInThreads` (`clean.ts`, read in `coordinate.ts`). `working` is unchanged.
- docs: `docs/cli.md`, `docs/board.md`, `docs/decisions.md`.

## Verified

- Each state gives `main`'s answer apart from the cells above: `test/t3-agent-states-cli.test.ts` and `test/t3-agent-states-signed.test.ts`, 28 states × 6 commands. The expected column is from `main` at 8326de5f5: `run/table-main.md`, log `Measured:` 2026-12-23.
- The four faults fail on 0097/A's code (bbcec3c43): log `Measured:` 2026-12-23, `run/table-0097A-signed.md`; the same tests pass in the gate below.
- A thread titled for another braid stops the commands with a real folder, and one elsewhere doesn't: the two "titled for another braid" rows, both ways.
- A cut-off list, per reader (the CLI read, `listLive`, `listUnsettled`, `listEvery`, `listProject`, the board, stop, clean's live list), exactly 100 pages read whole, and a passed limit: `test/t3-cli-signed-read.test.ts`.
- One refused thread makes `clean` keep the other folders, and with its answer they go: the last test of `test/clean-guards.test.ts`. With `clean.ts` as it was at e134a00ec it fails (0 pass, 1 fail).
- Each reason for a missing thread list, with no token, address or path in it: `test/clean-item.test.ts`.
- The number of T3 calls: `run/calls.md`, made by `run/calls.mjs`, and a test that pins it.
- Gate: `braid gate -- npm run verify -- -Tests <15 files>`, exit 0: `tests 264, pass 264, fail 0, skipped 0`, 12.5 min. The files: t3-agent-states-cli, t3-agent-states-signed, t3-cli-signed-read, done-accept-t3, board-t3-mcp, board-t3-requests, board-tidy, coordinate, start, launch, reviews, clean-guards, clean-sweep, clean-request, clean-item. The picker suggested every test, because shared fixtures changed; I kept those that run the changed reads and commands, and CI runs the rest.

## Assumed or not checked

- assumed: real T3 rows look like the mock's (`pendingBackgroundTasks` on each row), and a list without a `settled` filter holds settled threads too. Tests never touched real T3.
- not checked: the time on real T3. inferred: about 0.5 s more than 0097/A for 800 threads, from 0083's 85 ms a page.
- inferred: the causes under "`listEvery` in a large project", from the code.
- assumed: the full suite on Windows and Ubuntu passes; only CI runs it.
