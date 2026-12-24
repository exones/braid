# 0097/O report

Signed in, a command now asks T3 for the threads it needs instead of every thread the project ever had. For the large project that is about 15 list calls instead of about 90.

PR #750, into `main`, an early part of 0097. The PM merges it.

## What changed

- **The read** (`listAsked`): the project's threads that are no subagent and, side by side, every project's unsettled ones, then every project's live ones; the last two with subagents. A recorded agent may run in another T3 project (review, fix round 1).
- **Recorded threads no list names** are read by id when they belong to the command's own item or braid, or are a sprinter's (idle it is its braid's coordinator, archived or unknown it is none, as on `main`). Any other is taken as idle, with no read.
- **Pages** (`pages`, the board's lists too): they follow `nextCursor`; rows must add up to `total`; after several pages the first is read again; a list that doesn't add up is read once more, then is no answer. This check holds for the command's three lists, the board's live and unsettled lists, the tidy step's list and `clean`'s list for old records. The board's list of settled threads is not checked against `total`, as on `main`: in the large project it changes while its about 90 pages are read, and a check would send the board to the slow command line. Its rows do count: they give the board idle coordinators, to which it sends holds, go and queue messages and answers, and which waits and the size valve use. The price: a thread that leaves the list between two pages can hide one idle coordinator until the settled list is read again or an event names that thread.
- **A read that runs out of time** says how many pages and rows it got.
- **`braid list --open`** reads over the sign-in first (`readThreads` as in 0097/M).
- **`braid clean`'s list for old records** (used only when the project's signed read fails or there is none) is the unsettled and live threads of every project. `listEvery` and `listProject` are gone.

## Whether the three lists can miss a working thread

T3's published source, `pingdotgg/t3code` at `c81ca3970`:

- `thread.settle` is refused while a run is preparing, starting, running or waiting, a request is pending, a user message is queued, or awaited background work is pending (`apps/server/src/orchestration-v2/Orchestrator.ts`, the `thread.settle` checks).
- Settling detaches the provider session, ending its other commands and monitors (same file, `detachSessionIds`), and ends PR watches (the `thread.settle` case in `Orchestrator.ts`).
- A new message or wake clears the settled mark (`Orchestrator.ts`, `settledOverride: null`).
- Awaited, subagent and `background_task` work makes a thread's listed status `waiting` (`OrchestratorMcpService.ts`, `threadStatus`), so it is in the live list.
- A page is cut at 30,000 bytes (`THREAD_RESULT_MAX_BYTES`), and the answer has `total`.

The coordinator's comparison with T3's own data agrees (the brief's Additions): every thread at work was unsettled. The unsettled and live lists cover every project, and the command's own recorded threads are read by id.

What no list names, whatever it does: an archived thread, a side chat and a workflow step thread. braid records threads it launched as delegated tasks or new threads, so none of its agents is one of the last two (inferred).

The PM's three cases, each with its test in `test/t3-cli-signed-read.test.ts`:

- **A settled thread that starts again:** the live list has it ("finds what the command line finds").
- **A working subagent of a settled or idle parent:** the live list has it (same test).
- **A thread that moves to the front, or leaves, while a list is paged:** the first page is read again, and a changed `total` makes the list be read once more ("moves to the front of a list, or leaves it").

## Calls per command, large project (2000 threads)

Estimated from the code and the brief's measured counts (82 no subagent, 57 unsettled, 20 live, about 22 rows a page), not run against T3. The unsettled and live counts of all projects together weren't measured; with about twice the large project's, a command makes about 15 list calls. Every row also has 1 project list call. Thread reads are one per working thread, plus those named.

| Command | List calls before | Now | Thread reads that changed |
| --- | --- | --- | --- |
| `status` | about 91 | about 12 to 16 | plus the braid's recorded threads no list names (finished, settled subagents), and sprinters' |
| `launch` | about 91 | about 12 to 16 | the same |
| `accept` | about 91 | about 12 to 16 | the same, the item's |
| `clean <id>` | about 91 | about 12 to 16 | the same; no other record of another braid's |
| `list --open` | 1 `t3 thread list` and 1 `t3 thread show` per running and recorded thread (processes) | about 12 to 16 | working threads and sprinters' only |

The 2000-thread test counts at most 15 list calls, with all its threads in one project.

What the user will notice (estimate, until the PM's live check): the read takes about 3 to 4 s plus the thread reads, where it ran out of 20 s and then of the command line's 60 s with every thread shown as `?`.

## Docs

- Updated: `docs/cli.md` (`next`, `clean`), `docs/board.md` (T3 source, falling back), `docs/decisions.md` (D0097.3; D0097.2 and D0159.4 point to it).
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

## Decisions

- The PM, 2026-12-24 (lucky-monkey-astw): a measured count on `main` stands as the proof that the call limit is new; the 2000-thread test need not be run on the old source.

## Open

- A list row without a thread behind it (T3 counts it in `total` and leaves it out of the page) would make that list never add up, so the command line reads instead. Not seen.
- A PM checker's record no list names is no longer read, so an archived one is dropped after 24 hours instead of at once.
- The list of threads that are no subagent also leaves out a thread delegated from a linked environment once it is settled and idle; `main` named it.
- T3 lists a `failed` thread as `failed` even with awaited work, and a manual settle doesn't wait for delegated tasks, so a settled, failed parent of a running delegated task is in no list; the task's own thread is live and is found (review's edge).
- Every sprinter record of the project that no list names is read by id, one call each, as `main` did.
- When the signed read failed or there is no sign-in, `clean <id>` now asks about settled old records too (the list it filters by is the unsettled and live one).

For later items: none

Needs the user: none

## Impact

- components: the CLI's signed-in T3 read (`status`, `next`, `start`, `launch`, `drop`, `accept`, the pause commands, `list --open`, `clean`); `pages`, shared with the board's live, unsettled and settled lists; the settled one is not checked against `total`, as on `main` (searched `src` and `test` for `pages(`, `listLive`, `listUnsettled`, `listEvery`, `listProject`, `readThreads`, `signedInThreads`; `listAsked`'s one caller is `src/t3/read.ts`).
- docs: `docs/cli.md`, `docs/board.md`, `docs/decisions.md`.

## Verified

- The type check passes: `npm run typecheck`, exit 0, on the final code.
- T3's settle and paging rules: the files of `pingdotgg/t3code` at `c81ca3970` named above, read.
- CI is green on the final code, head `34b9bb898` (run [51466345559](https://github.com/exones/braid/actions/runs/51466345559); the commit after it changes only this item's folder in `braids/`), each job's log read once:
  - [verify (ubuntu-latest)](https://github.com/exones/braid/actions/runs/51466345559/job/159044124081): 2314 tests, 2310 passed, 0 failed, 4 skipped; Pester 193 passed, 0 failed, 2 skipped.
  - [verify (windows-latest)](https://github.com/exones/braid/actions/runs/51466345559/job/159044123371): 2314 tests, 2313 passed, 0 failed, 1 skipped; Pester 195 passed, 0 failed.
- At most 15 list pages per command with 2000 threads, and no old record of another braid read: the test "in a project of 2000 threads of which 20 work" passed in both jobs.
- On `main`, one real `status` with the installed version made 63 list calls and 15 thread reads in a project of about 1350 threads; the calls took 7.1 s of its 12.3 s: measured by the coordinator, 2026-12-24, timed per call.
- `list --open` signed in: "signed in, braid list --open starts no t3 process and marks the same braids stale as over the command line" passed in both jobs.
- Same agents both ways: "the signed-in read finds what the command line finds" compares the agents (depth two, recorded and not, settled and not), and the agent-state tables of `test/support/agent-states.ts` passed by the command line and signed in. The tables compare each command's answer; one cell differs on purpose (a finished child whose read is refused).
- A list that is cut short or doesn't add up: "a list with a page missing, or a total that is larger than its rows, is no answer" (with `accept` refusing) and "a thread list that doesn't end after 100 pages is no answer" passed in both jobs.
- A read out of time: "a signed-in read that runs out of time says how many pages and rows it got" passed in both jobs.

## Assumed or not checked

- not checked: any test on this computer; CI's runs above are the proof.
- not checked: the 2000-thread test on the old source; it was not run there (see Decisions).
- inferred: `launch` and `clean --yes` over a list that is cut short or doesn't add up do what they do today, since the signed read then gives no answer to every command alike; the tests with such lists run `accept`.
- inferred, not run: the new tests of fix round 1 fail on b5910bf22 (read through: the recorded thread in another project was taken as idle, the archived sprinter as a coordinator, the changing settled `total` sent the board to the command line).
- Changed test expectation, `test/clean-item.test.ts` (whole-project dry run): `gone-1` and `gone-2` are read by id once, not twice. The read that dropped out is the first one of the command's world read, for a record no list names; the lists of all projects now prove such a thread doesn't work, and `clean` still asks each by id before it drops the record.
- assumed: the installed T3 settles and lists as that source does.
- not checked: the time and the call counts on a real T3. With all projects in the lists a command may need more than the estimated calls, and a list whose `total` changes on both reads sends the command to the slow command line; the PM's live check looks at it.
