# 0132/D: Events, limit snapshots and the share of the weekly window

## What changed

- **Events.** `src/cli.ts` wraps the dispatcher once (`traceCommandEvent`): after a state-changing command it writes one `events` row (time, project, braid, strand, kind, `--thread`, duration, exit code). Read-only commands map to no kind and write nothing; tracing off reads only `trace.json`. Board actions the CLI never sees (valve ask, fresh session, the board's pause and resume) call the same writer. The Claude collector adds `compaction` events from `compact_boundary` rows.
- **Limit snapshots.** `src/trace/snapshots.ts` reads T3's provider caches into `limits`, at most every 5 minutes, stamped with the cache's own `checkedAt`; account details are never stored.
- **Calibration.** `src/trace/calibrate.ts` and `braid stats --window`: percent gained over effective usage between the points where the percentage changed (a weekly window is 0% at its start), rises with no usage seen excluded and stated as the unseen share, the spread as quartiles of the stretches' factors.
- **Messages.** `src/trace/messages.ts`: T3 messages with a sender thread plus braid requests, answers and forwards, kind label, length, roles and the woken run's cost; a request and its carrying T3 message are one row; no text stored.
- No schema change (version 1 stays, as the PM asked); row ids are a hash of the source key. Collect order is Claude, Codex, T3, then snapshots and messages.

## Why

So every number answers "how much of the limit did this cost" and the later metrics (0132/E) have events and messages to count.

## Validation

See Verified. Docs checked: `docs/cli.md` (updated: events, limits, messages, `--window`), `docs/decisions.md` (D0132.4 added), `README.md` (updated), the CLI help text (updated); `docs/board.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged.

## Open

- The live calibration rests on one stretch (the window start to the first snapshot): with one stretch `--window` prints the point and "no spread (1 stretch)"; the spread needs days of snapshots.
- Review round 1 (PR #499): no spread from one stretch; one `resume` event; skip reasons through `cleanReason`; wider command-kind table; write-failure test pins stdout and stderr; the snapshot rule is now by the readings' own times (see Verified).
- Gate: the suggested set was every test (shared `src/cli.ts`), so I ran 13 explicit files: the 5 trace files, stats, cli, board-valve, board-steer, board-stop, board-acting, board-wake, pauses (added for the board steps and the dispatcher; dropped the rest, CI runs the full suite). 168 tests, 238 s.
- `trace.test.ts` and `trace-sources.test.ts` now pass a nonexistent `caches` folder (a collect in a test must not read the real T3 caches) and expect `events 1` (their fixture holds a compaction).

For later items: 0132/E counts `events` and `messages`; `messages.kind` is a heuristic label (about half of messages classify as `other`, mostly task briefs). The PM or coordinator can name more shapes later. A skill line telling agents about `braid stats --window` is proposed for the final report.
Needs the user: none.

## Impact

- `src/cli.ts` `main`: every command now passes through one wrapper; tracing off it reads only `trace.json`; failures are counted, never thrown. Users: every command; output and exit codes unchanged (test compares on and off).
- `computeStats` gained an optional filter and rows an optional `counted`; its callers are `src/commands/stats.ts` and `test/stats.test.ts` (the Metrics page uses `dailyByRole`), both unchanged in result without `--window`.
- `braid resume --limit` records its `resume` event only in `src/board/resume.ts` (the one resume path); the dispatcher records plain `braid resume`.
- `src/board/valve.ts`, `steerer.ts`, `resume.ts` call `recordEventRow`, which writes nothing under the test runner unless given a home.
- `trace collect` also reads T3's `provider_threads` and the caches folder, read-only.

## Verified

- Each state-changing command writes one event, read-only none: `test/trace-events.test.ts` (table of 23 state-changing and 26 read-only commands; real dispatcher run with tracing on). Known bad case: with `list` added to the kinds, 2 of its tests failed (run 2026-12-05).
- Tracing off changes no output or exit code and creates no database: same test file (outputs compared on and off).
- Snapshots at most every 5 minutes, never twice for one reading: same file (fake clock).
- Calibration recovers a known factor within 5%, excludes rises with no usage (a fit that counts them is off by more than 20% in the test), halves agree (A/A): `test/trace-calibrate.test.ts`.
- Messages: exact rows and kinds for each kind, a request counted once with its carrier, no stored text (every stored string matches an id pattern; the first line of a text fails it), cost by thread row or provider sessions, a running run read again: `test/trace-messages.test.ts`.
- Live, calibration (log, Measured 2026-12-05): Claude seven_day 37% over 670M effective units since the window start = 0.055 points per million, 1 stretch (no spread), unseen 0%. `braid stats --window --by role` printed 37.2% for 732M effective units since 2026-12-03 (run on a copy of a full collect, `run/` of my artifacts folder).
- Live, messages for 2026-12-04 (UTC), 589 T3 messages with a sender and 589 rows: other 303, answer 138, report 71, handoff 58, hold-go 11, ask 8. Three rows checked by hand against T3 (answer, handoff, hold-go): sender, thread, length and run end equal; woken calls and output equal a recount from T3's provider session ids (1 call 204 out; 8 calls 2,549 out; 11 calls 4,880 out).
- Snapshots on the real database, by this branch's built CLI (not the board, which runs the installed braid; the board's own run is checked after install): `node dist/cli.js trace collect --quiet` every 2 minutes, 36 runs from 2026-12-05T23:02Z to 2026-12-06T00:13Z (`run/loop*.txt` in my artifacts folder), all exit 0, `trace status` Failures: none. T3's cache `checkedAt` moved (codex primary 10, 11, 12%, cursor 35.9 to 36.4%; the Claude seven_day stayed at 39%). The first 24 runs showed a window's readings 3.9 minutes apart: the 5-minute rule limited the takes, not the readings' own times (T3 re-checks at its own pace). Fixed (`snapshotLimits` skips a reading within 5 minutes of a stored one) and run again for 12 collects from 23:50Z: 4 readings of each of 7 windows, first 23:50:20Z, last 00:10:58Z, the smallest gap 5.0 minutes, the largest 10.2 (28 rows after the fix; 77 in all, 49 before it, of which some pairs are 3.9 to 4.9 minutes apart and stay). Claude_Everix seven_day: 23:51:28, then every 5.0 to 7.5 minutes, to 00:09:00.
- Test of the snapshot rule: a reading stamped 3 minutes after a stored one is not kept, in a collect 6 minutes after the last take, so the take gate is open and only the per-reading rule decides: 0 added, no new limits row (`test/trace-events.test.ts`). With the per-reading skip reduced to the old same-reading check, that test fails (run 2026-12-06); restored, it passes.
- One resume event: `braid resume 0070 --limit` through the real dispatcher on a fixture repo with one board pause gives one `resume` row; with the old kind table it gave two (the test failed, run 2026-12-06).
- One stretch has no spread: `test/trace-calibrate.test.ts` (`low` and `high` null, text has "no spread (1 stretch)" and no bracket).
- Gate: `npm run verify -- -Tests` over 13 files, exit 0, 170 tests, 170 pass, 260 s (`pwsh scripts/Verify.ps1`).

## Assumed or not checked

- inferred: the live spread: a weekly window moves too slowly to show one in an hour; it needs days of snapshots. Run `braid stats --window` after a few days.
- not checked: the board's own collector (it runs the installed braid, which has no snapshot code yet). The coordinator decided this branch's CLI collect on the real database stands in for the board's hour until the install; the board's own collect is checked live in 0132/E. The run above is this branch's collector on the real database, which also wrote the other tables into it (messages 6,572 rows, 1 compaction event).
- assumed: the board's refresh starts `trace collect` from the board's checkout, so `braid-requests` is read there; on the live data only 1 request row came from a stale local branch.
- assumed: message kinds are right for ratios, not for single messages (a heuristic from opening words).
- not checked: a board running live with the new hooks (valve ask, pause, resume events); the hooks are one `recordEventRow` call each and covered only by the existing board tests not failing.
- not checked: a uniform unseen background (another machine used steadily) inflates the factor; only gaps show as unseen share.
