# 0097/O report

Signed in, a command now asks T3 for the threads it needs instead of every thread the project ever had. For the large project that is about 10 list calls instead of about 90.

PR #750, into `main`, an early part of 0097. The PM merges it.

## What changed

- **The read** (`listAsked`): the threads that are no subagent and the unsettled ones side by side, then the live ones; the last two with subagents.
- **Recorded threads no list names** are read by id when they belong to the command's own item or braid. Another item's is taken as idle, with no read.
- **Pages** (`pages`, the board's lists too): they follow `nextCursor`; rows must add up to `total`; after several pages the first is read again; a list that doesn't add up is read once more, then is no answer.
- **A read that runs out of time** says how many pages and rows it got.
- **`braid list --open`** reads over the sign-in first (`readThreads` as in 0097/M).
- **`braid clean`'s list for old records** (used only when the project's signed read fails or there is none) is the unsettled and live threads of every project. `listEvery` and `listProject` are gone.

## Whether the three lists can miss a working thread

T3's published source, `pingdotgg/t3code` at `c81ca3970`:

- `thread.settle` is refused while a run is preparing, starting, running or waiting, a request is pending, a user message is queued, or awaited background work is pending (`apps/server/src/orchestration-v2/Orchestrator.ts`, the `thread.settle` checks).
- Settling detaches the provider session, ending its other commands and monitors (same file, `detachSessionIds`), and ends PR watches (`ThreadSettlementService.ts`, `isAutoSettlementCandidate`).
- A new message or wake clears the settled mark (`Orchestrator.ts`, `settledOverride: null`).
- Awaited, subagent and `background_task` work makes a thread's listed status `waiting` (`OrchestratorMcpService.ts`, `threadStatus`), so it is in the live list.
- A page is cut at 30,000 bytes (`THREAD_RESULT_MAX_BYTES`), and the answer has `total`.

The coordinator's comparison with T3's own data agrees (the brief's Additions): every thread at work was unsettled. Every thread that is no subagent is in the first list whatever its settled mark, and the command's own recorded threads are read by id.

The PM's three cases, each with its test in `test/t3-cli-signed-read.test.ts`:

- **A settled thread that starts again:** the live list has it ("finds what the command line finds").
- **A working subagent of a settled or idle parent:** the live list has it (same test).
- **A thread that moves to the front, or leaves, while a list is paged:** the first page is read again, and a changed `total` makes the list be read once more ("moves to the front of a list, or leaves it").

## Calls per command, large project (2000 threads)

Estimated from the code and the brief's measured counts (82 no subagent, 57 unsettled, 20 live, about 22 rows a page); not run against T3. Every row also has 1 project list call. Thread reads are one per working thread, plus those named.

| Command | List calls before | Now | Thread reads that changed |
| --- | --- | --- | --- |
| `status` | about 91 | about 10 | plus the braid's recorded threads no list names (finished, settled subagents) |
| `launch` | about 91 | about 10 | the same |
| `accept` | about 91 | about 10 | the same, the item's |
| `clean <id>` | about 91 | about 10 | the same; none for another braid's records |
| `list --open` | 1 `t3 thread list` and 1 `t3 thread show` per running and recorded thread (processes) | about 10 | working threads only |

What the user will notice (estimate, until the PM's live check): the read takes about 2 to 3 s plus the working threads' reads, where it ran out of 20 s and then of the command line's 60 s with every thread shown as `?`.

## Docs

- Updated: `docs/cli.md` (`next`, `clean`), `docs/board.md` (T3 source, falling back), `docs/decisions.md` (D0097.3; D0097.2 and D0159.4 point to it).
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

## Open

- A list row without a thread behind it (T3 counts it in `total` and leaves it out of the page) would make that list never add up, so the command line reads instead. Not seen.
- A PM checker's record no list names is no longer read, so an archived one is dropped after 24 hours instead of at once.
- The list of threads that are no subagent also leaves out a thread delegated from a linked environment once it is settled and idle; `main` named it.
- `braid clean` without a number takes other records as idle in its first read; before removing anything it still asks by id about each recorded thread of a merged item.

For later items: none

Needs the user: none

## Impact

- components: the CLI's signed-in T3 read (`status`, `next`, `start`, `launch`, `drop`, `accept`, the pause commands, `list --open`, `clean`); `pages`, shared with the board's live, unsettled and settled lists (searched `src` and `test` for `pages(`, `listLive`, `listUnsettled`, `listEvery`, `listProject`, `readThreads`, `signedInThreads`).
- docs: `docs/cli.md`, `docs/board.md`, `docs/decisions.md`.

## Verified

- The type check passes: `npm run typecheck`, exit 0, on the final code.
- T3's settle and paging rules: the files of `pingdotgg/t3code` at `c81ca3970` named above, read.

## Assumed or not checked

- not checked: any test. No test ran here; CI's full suite on PR #750 is the proof.
- assumed: the installed T3 settles and lists as that source does.
- not checked: the time and the call counts on a real T3.
