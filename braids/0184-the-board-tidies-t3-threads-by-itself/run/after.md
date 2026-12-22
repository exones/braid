# 0184 live run on scratch threads (2026-12-21, about 23:41Z)

Readiness (expected next to live):

| What | Expected | Live |
| --- | --- | --- |
| Build | this branch, `npm run build` | built from the working tree on 1d332145 + the step, exit 0 |
| T3 | signed-in MCP session, `t3_thread_organize` available | the worker's own T3 MCP session; settle, snooze, archive answered |
| Threads | only scratch threads made for the run | three `t3_thread_launch scratch: true` threads, titled for the fake repo `tidyscratch` (no real repository's name) |
| Braids | one Done, one Queued | cards 0902 Done, 0901 Queued given to the step (`live-step.mjs`) |
| Memory | a scratch root | `~/.braid/artifacts/agento/0184/live-root/.braid/t3-tidy.json` |

How: the built step (`dist/board/tidy.js`) ran on the rows `t3_thread_list` gave (`before.json`); its `t3_thread_organize` calls (`calls-1.json`) were made one for one by the worker over its T3 session.

| Thread | Before | Step's call | After |
| --- | --- | --- | --- |
| 🧠 tidyscratch 0901 coordinator (Queued) | settled false, snoozed false | snooze | snoozed true, snoozedUntil 9999-12-31T23:59:59.000Z |
| 🧠 tidyscratch 0902 coordinator (Done) | settled false | settle | settled true, settledAt 2026-12-21T23:41:42.035Z |
| 💻 tidyscratch 0902 worker (Done) | settled false | settle | settled true, settledAt 2026-12-21T23:41:41.368Z |

- Once per state: the step run again 6 minutes later on the same unsettled, unsnoozed rows (as if the user had undone both by hand) made no call (`calls-2-same-state.json`: `[]`).
- A message wakes the snoozed coordinator: `t3_thread_send` to 0901's coordinator started a run (`delivery: started`); the list then showed `status: running, snoozed: false, snoozedUntil: null`.
- Nothing else changed: unsettled threads of every project 74 before, 72 after (the two settled); snoozed threads 13 before, 14 after (the one snoozed). Counts only: other threads' ids and titles are not recorded here (a public repository).
- The three scratch threads were archived afterwards.
