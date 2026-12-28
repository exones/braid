# 0097/E: the tests fail without the change

[Run 51662404641](https://github.com/exones/braid/actions/runs/51662404641), `ubuntu-latest`, Node 26, workflow `run/fails-before.yml`, pushed only to the throwaway branch `tmp/0097-E-fails-before` (deleted). The control is the strand's head at that time (`f2bfaf182` plus the workflow): **31 of 31 passed**. Each variant is that head with one behaviour taken out (`run/undo.mjs`), built and run on the test of that behaviour. `base` is `fe591352f` with the head's two test files that load there.

## The four boxes

| Box | Test | Taken out | Failure |
| --- | --- | --- | --- |
| First minute within 1 s, reading shown | `board-first-read`: "pages answer within 1 s while no project has finished its first read" | `first-read`: a page waits for each project's first read again | `api/projects answered in 60006 ms`. The other 2 tests of the file pass: they don't test this |
| `backlog` over the sign-in | `backlog-signed` | `backlog`: the command reads T3 by the command line again; also `base` as it is | `T3 was asked over the sign-in`: actual false, expected true (both) |
| No synchronous git or gh | `board-action-threads`: "no action leaves a synchronous git or gh call on the board's thread" | `actions`: the writing actions run on the board's thread again | `nothing blocked`: the list holds `spawnSync git` and `spawnSync gh` calls (fast-import, push, update-ref and more) |
| Completed child with background work counts as running | `board-first-read-children`, both states | `child`: the first read lists no subagents; also `base` as it is | actual `[]`, expected `['kid']` (both states, both ways) |
| No hang on a lock the board holds (at least Hold and a queue move) | `board-action-threads`, the 13 waiters | `actions` | all 13 fail: after 60 s (the two Go actions 120 s) `the requests record is locked` or `the queue of pm/demo is locked`. Among them Hold of a braid, of a programme, Hold all, Queue, Unqueue, Requeue. "An action gets through while the board's own writes take the locks" fails the same way |

In the `actions` variant, "a hold written in the thread…", "two threads of one process don't share a temporary file's name" and "a refusal made in the thread reaches the page…" pass: they test the thread's side effects, not these boxes.

## The reply before the send (`board-answer-reply`, 6 tests)

| Taken out | Fails | With |
| --- | --- | --- |
| `reply`: the reply waits for the send again | the reply, stopped-board, failed-send and changed-answer tests | `no reply while the send runs` (30 s) |
| `guard`: nothing knows a wake is being sent | the reply-and-refresh test; the changed-answer test | a refresh sends it again (1 send, expected 0); 2 sends where 1 was expected |
| `mark`: marked as sent before the send | the stopped-board test (0 sends by the next board, expected 1); two more, whose send then isn't open when they end it | |
| `catch`: a send that throws isn't recorded | the failed-send test | `[null, false]`, expected `['send failed', true]` |
| `word`: a running send reads "sent" | the wording test | `A · Half-up — sent`, expected `— recorded` |

**One test passes under every variant, as it should:** "an answer that can't be recorded is refused with the reason". The condition was that the page says so as today, so it guards behaviour the change must not alter; none of the variants moves the reply before the record.

## Earlier runs

- [51653605117](https://github.com/exones/braid/actions/runs/51653605117) and [51656175711](https://github.com/exones/braid/actions/runs/51656175711): the control failed, so no variant ran. Both were mistakes in the new test file, not in product code: its "next board" was the same copy of the wake (the loader drops a query), and it awaited a refresh that waits for a running send.
- [51659276201](https://github.com/exones/braid/actions/runs/51659276201): all four boxes as above; two of the new tests didn't fail for their own reason (`guard` only timed out, `mark` not at all). Both were sharpened.
