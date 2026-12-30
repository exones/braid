# 0201/F report: the collector never locks the trace for seconds

A collect now holds the trace database's write lock for 0.2 to 0.4 s at most, against 9 to 13 s before.

## What changed and why

A collect held the trace database's write lock for seconds while it costed every stored message, and other writers give up after 5 s, so events were lost.

- **Messages** (`src/trace/messages.ts`): everything is read, classified and costed before the write lock. Costing reads each receiver's calls once and sums them in memory, with the same rows of `calls` as before. Under the lock one upsert per message writes a row only when something in it differs.
- **T3 turns** (`src/trace/collect-t3.ts`), the second longest hold (3 to 4 s on the copy): the launched and titled thread rows are read once per collect, not once per T3 thread, and the removal of covered T3 rows looks them up by session.
- **`receiver_sessions`** is built before the lock. A value of the wrong shape is ignored and written anew.
- **Sibling threads** (`src/trace/claims.ts`): the fault is real. T3 lists each provider session under one thread (0 of 5,048 under two), but the collectors match a T3 turn to a launched row by title too, so rows of threads with the same title list each other's sessions and a message to one claimed calls of another. A message now claims only calls of the sessions in `receiver_sessions` for its receiver, and a receiver that is a T3 thread gets that thread's sessions only, replacing what an earlier collect added up.

## Deviations from the brief

- "Cost only the messages that can still change": every message the pass reads is still costed, but before the lock and cheaply. Finding which costs can change would need to know which calls joined since the last collect (late transcripts, a thread tied anew, covered T3 rows removed), which the database does not record; a miss would break "the stored figures stay equal to what a full costing gives".

## A trade-off: 508 calls now unclaimed

A message sent to a T3 thread that has no row of its own is stored under the row of another thread with the same title (the collectors' title match). The message now claims only that row's own thread's calls, so the receiver's calls go unclaimed: 508 of about 54,000 claimed calls in the study's seven days, all run by the very thread the message was sent to. On the copy measured here they are the calls of **40 messages, each left with no claimed call, so it reads unknown, not zero**. The review, on its own fresh copy, counted 42 messages: 39 unknown, 3 partial. Nothing else loses a claim and none is newly claimed. Getting them back changes stored data, so it isn't done here (For later items).

## Two narrow effects of reading before the lock

Both heal by themselves.

- **Two collects at once** (the board's and a typed one): each now reads the calls before it locks, so the later writer can overwrite a newer cost with one from slightly older calls (the window is under a second plus the wait for the lock). An unfinished run (`run_end` empty) stays pending and is costed again; `receiver_sessions` and the watermark are rebuilt at the next collect. A finished row is corrected only while its message is still read again (from the watermark less 2 days, or the oldest open run); on the copy 670 open runs keep that window back to early November.
- **Covered T3 turns:** the sessions finer sources cover are read before the T3 lock. A transcript collected by a second process in between lets one T3 row be stored for a covered session until the next collect removes it; a message costed in between counts it twice, and the next collect costs it again.

## Lock times

Verdict: **this build holds the lock about 34 to 41 times shorter than the base** (ratio of medians B/A 0.02 to 0.03); the ranges do not overlap, and every one of 15 runs is under the 1 s bound named before the run while every one of 30 base runs is over 9 s. Measured: the longest time a second process could not take the write lock, per collect (`run/lock-probe.cjs`). Inferred: none. A and A' are the same base build (the A/A run): their medians differ by 1 to 7% per scenario.

| Scenario | Variant | Runs | Median | Range |
| --- | --- | --- | --- | --- |
| nothing new | A (base `9a7522d6`) | 5 | 10.31 s | 9.42 to 11.45 s |
| nothing new | A' (base again) | 5 | 9.62 s | 9.34 to 11.70 s |
| nothing new | B (`a5c3f614`) | 5 | 0.25 s | 0.22 to 0.30 s |
| an hour of new calls (238) | A | 5 | 10.05 s | 9.74 to 10.80 s |
| an hour of new calls | A' | 5 | 10.12 s | 9.26 to 13.19 s |
| an hour of new calls | B | 5 | 0.30 s | 0.22 to 0.41 s |
| first collect after the upgrade | A | 5 | 9.81 s | 9.06 to 11.32 s |
| first collect after the upgrade | A' | 5 | 9.89 s | 9.41 to 13.03 s |
| first collect after the upgrade | B | 5 | 0.27 s | 0.23 to 0.34 s |

The base's longest hold is the message pass; its second, the T3 turns, is 2 to 4.6 s. The whole collect takes about 17 s on base and 6 s here **with the T3 message search answered from a cache** (below), so those are not real durations. Raw values of every run, with the builds' commits and the load before each: `run/result.json`.

Readiness, the same for both sides:

| Fact | A, A' (base) | B |
| --- | --- | --- |
| build | `9a7522d6`, clean | product code `a5c3f614`, clean (built at `a79b205b`) |
| data | one copy of a real database and the T3 tables; each scenario from a database the same build had just collected | same copy; "first after upgrade" from the base's |
| reset before each run | a fresh scratch home and a fresh copy of the database | same |
| machine, order | this Windows computer, Node 26.13.0; random order, seed 18977 | same |
| CPU busy before each run | 10 to 45% | 12 to 48% |
| other Node processes | 6 to 8 | 7 to 8 |
| free disk | 180 to 186 GB | 180 to 186 GB |
| longest gap of the probe while the lock was free | 17 to 24 ms | 17 to 24 ms, one run 62 ms |

The computer was shared: others were asked to start nothing heavy and the board stayed on. No pair's load stood clearly above the rest, so none was repeated or discarded. Power and thermal state were not checked.

## Measured on a copy

One `VACUUM INTO` of the trace database and the seven T3 tables the collector reads, both over read-only connections; the builds ran with `HOME`, `USERPROFILE` and every other folder they read in scratch. Scripts: `run/`. The copies are deleted.

- Message rows, after a collect with an hour of made-up new calls: base and this build, 22,610 rows each, 0 different; with `--since 2026-01-01` (a full costing), 0 different. Against the full costing, both builds differ in the same 40 rows, 0 of them in cost (they differ in `kind`: older rows, classified by an earlier version). One changed value in a copy is reported as 1 row different.
- Calls claimed across two T3 threads, 2026-12-18 13:30 to 2026-12-25 13:30 UTC: before 250 of 54,058, after 0 of 53,550.

## Docs

- Updated: `docs/cli.md`, `docs/decisions.md` (D0201.3).
- Unchanged, nothing untrue in them: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

For later items:

- **508 calls no message claims.** A message to a T3 thread without its own row in the trace is stored under another thread of the same title, and since 0201/F claims only that other thread's calls (in seven days: 40 to 42 messages, shown as unknown). A possible way back, from the review and not verified: an extra entry in the `meta` value `receiver_sessions` for each such message, listing the sessions of the T3 thread it was really sent to, which `claimsOf` prefers over the receiver's entry. No schema or stored-row change, but it changes what that stored value holds. The other way: store the message under its own thread, which changes `receiver_thread` and the stored `woken_*` cost.
- **A collect spends about 5 minutes searching T3's messages.** To find the T3 message that carries each request, `collectMessages` runs one `LIKE` scan of T3's messages per request and name (up to 400 requests, about 0.25 s each on a copy with 37,000 messages). It holds no lock, but the board starts a collect every 5 minutes, so it may run almost all the time (inferred: only the copy was timed). Reading the messages once and matching the names in memory would do.
- The collectors match a T3 turn to a launched row by title, which is how rows come to list other threads' sessions.

Needs the user: none

## Impact

- components: `braid trace collect` (also the board's ticker). `braid stats --metric reacting` and `communication`, and the Metrics page, claim fewer calls across same-title threads. Searched `src` for every reader and writer: `receiver_sessions` (`claims.ts` reads, `messages.ts` writes), `claimsOf` (`metrics-events.ts`), `threadsOf` (`metrics-events.ts`, `collect-remote.ts`; unchanged), `woken_*` (`messages.ts` writes them, `claims.ts` reads `woken_calls`), `tieT3Thread` and `dropCovered` (inside `collect-t3.ts` only).
- data: no schema or format change. Message rows hold the same values as before and are rewritten only when they differ. `receiver_sessions` keeps its shape; its lists no longer add up across threads for a receiver T3 knows.
- upgrade: data already written loads as before. The claims use the old lists until the first collect of this build.
- docs: the list above.

## Verified

- Lock times: "Lock times" above, `run/result.json`, and the log of 2026-12-26, `Measured:`.
- Damaged entry, sibling claim, event during a collect: the three new tests in `test/trace-messages.test.ts` fail on the base commit 9a7522d6 (`[1, 2]` for `[1, 1]`; 2 refused writes for 0) and pass here (11 of 11).
- Costs with an open run, one that ends later and late calls: a new test in the same file, which passes on both builds.
- The T3 turn matching is unchanged: a new test in `test/trace-sources.test.ts` passes on both builds (8 of 8); `test/trace-figures.test.ts` 7 of 7.
- Row comparison and claim counts: "Measured on a copy"; `run/measure.mjs` fails on an empty comparison or an hour that adds no calls.
- The worker gate: `braid gate` (`npm run typecheck`) exit 0 on the final code (product code `a5c3f614`).

## Assumed or not checked

- assumed: the full suite passes on Windows and Ubuntu; CI runs it.
- inferred: a collect on the real database takes about as long as on the copy; only the copy was timed.
