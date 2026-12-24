# Report: 0187/D Board leftovers

All 11 leftovers triage.md assigns to 0187/D are fixed, none re-routed.

## What changed

| Leftover | Change | Commit |
| --- | --- | --- |
| th6n | `braid board service remove` with the port still held removes the task, says so and exits 1 (it said "stopped the board") | 5773cfcc8 |
| 77go | A `--demo` board's Metrics page reads no trace database, no item facts and no calibration: it says "The demo board reads no trace data: a real board's Metrics page shows your own usage." | db5466160 |
| b0ck | An FYI's push body no longer starts "The PM asks you:" (the PM's own and a forwarded one) | 58b1e3aa3 |
| zbia | A PM turn's failed flag changes only once the turn ended, so a PM failing every turn is nudged once more and then reads stalled; the plan's `state` is part of what re-arms the nudge | d2df65b0e |
| 0f35 | "May run despite the hold" on a braid not in Working | 31a4c73a0 |
| bzh6 | The board watches the `pm/*` refs, so a queue write on this machine shows at once, not at the next 30 s read | 8231f2bb3 |
| gbx9 | The line waker compares against the commit the plan was read at (`PlanRead.tip`), not the branch's tip when it runs. The race was reproduced in a test: a Go landing between the two told the coordinator "was put back in the queue" | d75fa4108 |
| qrhj | "Continue <n> how?": a running braid is not in the PM's list, the sentence starts "The PM takes …", and an empty line draws no empty list | 8ee07a2e8, the last commit |
| z3uv | The Hold all form reads "26 open braids to hold · 9 working, told (7 threads) · already held: 16" | 3115e0dd3 |
| d6ak | `braid usage --source t3` takes the provider instance from the turn's provider thread; docs/cli.md says turn totals leave out subagent calls | 9b1f85444 |
| 4ztj | Metrics trace marker labels go in rows of their own; the By braid and thread cold shares are over per-call rows only, as `braid stats --metric cold` | cac895ddd |

Docs updated: docs/board.md (marks, Continue how?, nudges, Refresh, several projects, Metrics), docs/cli.md (`board service remove`, `usage`). Unchanged: README.md, docs/getting-started.md, docs/autonomy.md, the CLI's help text, docs/development.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md. No decision to record in docs/decisions.md.

Screenshots of the changed text (demo board) are kept outside the repository and shown in the worker's final report: the Hold all form, "Continue 0005 how?" and the demo's Metrics page.

Open:

- zbia: which turn last ended is remembered in the board's memory (0187/C holds `signals.ts`, where the nudge's memory lives). A board restarted while a failing PM's turn runs may nudge it once more than otherwise.
- d6ak: the inbox entry's other note, that a partial `turnTokenUsage` counts as exact, is not in triage.md's row and was not changed.
- bzh6: the watch sees this machine's ref changes. A queue write made elsewhere still shows after a fetch, as before.

For later items: none.

Needs the user: none

## Impact

- components: board (refresh on `pm/*` refs, line waker, programme nudge, Metrics page, Hold all and Continue dialogs, marks), notifications (FYI push body), `braid board service remove`, `braid usage`.
- data: none written differently; `PlanRead` has a new optional field `tip` in memory only.
- docs: docs/board.md and docs/cli.md as above.

## Verified

- th6n, red without the fix: `remove with the port still held …` in test/board-service.test.ts (new; the old code exits 0 with "stopped the board").
- 77go: the demo part of `GET /api/metrics/trace and /drill …` in test/metrics-page.test.ts (the old code served the fixture's calls to a demo board).
- b0ck, red on the old code (17 pass, 1 fail): `an FYI's push is titled FYI …` in test/notify-rule.test.ts.
- zbia: two new tests in test/board-nudge.test.ts (`a PM whose turns keep failing …`, `a nudged programme set stopped and later resumed …`); the first failed while the fix was half done, both pass now (27 of 27).
- 0f35 and qrhj, red on the old `Hold.tsx` (8 pass, 2 fail): the marks and Continue tests in test/board-switch-ui.test.ts.
- z3uv: `the Hold all form counts every open braid …` in test/board-switch-ui.test.ts (new function).
- bzh6, red with `refs: null` (fail), green with the watch: `a queue write on this machine reaches a running board at once …` in test/board-line.test.ts.
- gbx9, red before the fix (the "put back" message was sent), green after: `a Go that lands between …` in test/board-line.test.ts.
- 4ztj, cold share red on the old `metrics-page.ts` (7 pass, 1 fail): the By braid test in test/metrics-page.test.ts; marker rows: `close trace markers …` there (new module).
- d6ak: `the provider is the instance …` in test/usage-t3.test.ts.
- Gate: `npm run verify -- -Tests` with test/{board-line,board-nudge,board-service,board-switch-ui,metrics-page,notify-rule,notify,usage-t3,usage,programmes,pm-asks,marks,board-hold-all,board-projects,board-promote,board-async,board-snapshot,programme-switch,holds,plan-queue,queue-take-wake,trace-metrics,board-live}.test.ts: exit 0, 354 tests, 354 pass, 0 fail (about 50 minutes on a loaded machine). After the last change (empty list in Continue) the same command on test/board-switch-ui.test.ts: 11 of 11.
- CI at 66d9103c failed on Ubuntu in test/stats.test.ts (`GET /api/metrics reads the trace database of the braid home`): the test read a real trace database through the demo's sources, which 77go stops. The test now passes `sample: false` with the same fixture home and the same assertions. It was not in the set above.
- After that fix: `npm run verify -- -Tests` with test/{stats,metrics-speed,metrics-page,board-actions,board-answer,board-address,board-inbox,board-merge,board-projects,board-promote,board-sends,board-several-requests,board-snapshot,board-start,board-steer,board-tailnet,board-service,notify,reviews,t3-signin,t3}.test.ts (every file that uses the demo's sources, and the metrics ones): exit 0, 315 tests, 315 pass, 0 fail.
- The picker suggests every test (the `web/src` files are unclassified); left out are the other test files, which CI runs.

## Assumed or not checked

- assumed: T3's provider thread rows carry `providerInstanceId` under `id`, as the trace reader already reads them; not measured against the real T3 database.
- assumed: the `pm/*` ref watch works on Linux as on Windows; CI's Ubuntu run of test/board-line.test.ts is the check.
- inferred: the gbx9 race seen once in six Go alls is the one reproduced; no other path was found that sends the message after a Go.
