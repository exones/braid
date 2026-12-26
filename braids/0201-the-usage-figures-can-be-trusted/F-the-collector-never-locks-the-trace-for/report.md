# 0201/F report: the collector never locks the trace for seconds

**Draft: the write-lock times are not measured yet.** The figures for them below are hints from one run of each on a busy computer, not proof.

## What changed and why

A collect held the trace database's write lock for seconds while it costed every stored message, and other writers give up after 5 s, so events were lost.

- **Messages** (`src/trace/messages.ts`): everything is read, classified and costed before the write lock. Costing reads each receiver's calls once and sums them in memory, with the same rows of `calls` as before. Under the lock one upsert per message writes a row only when something in it differs.
- **T3 turns** (`src/trace/collect-t3.ts`), the second longest hold (3 to 4 s on the copy): the launched and titled thread rows are read once per collect, not once per T3 thread, and the removal of covered T3 rows looks them up by session.
- **`receiver_sessions`** is built before the lock. A value of the wrong shape is ignored and written anew.
- **Sibling threads** (`src/trace/claims.ts`): the fault is real. T3 lists each provider session under one thread (0 of 5,048 under two), but the collectors match a T3 turn to a launched row by title too, so rows of threads with the same title list each other's sessions and a message to one claimed calls of another. A message now claims only calls of the sessions in `receiver_sessions` for its receiver, and a receiver that is a T3 thread gets that thread's sessions only, replacing what an earlier collect added up.

## Deviations from the brief

- "Cost only the messages that can still change": every message the pass reads is still costed, but before the lock and cheaply. Finding which costs can change would need to know which calls joined since the last collect (late transcripts, a thread tied anew, covered T3 rows removed), which the database does not record; a miss would break "the stored figures stay equal to what a full costing gives".

## A trade-off to decide

A message sent to a T3 thread that has no row of its own is stored under the row of another thread with the same title (the collectors' title match). The message now claims only that row's own thread's calls, so the receiver's calls go unclaimed: 508 of about 54,000 claimed calls in the study's seven days. Getting them back means storing such a message under its own thread id (`receiver_thread`, stored data), which also changes its stored `woken_*` cost. Not done; proposed below.

## Measured on a copy

One `VACUUM INTO` of the trace database and the seven T3 tables the collector reads, both over read-only connections; the builds ran with `HOME`, `USERPROFILE` and every other folder they read in scratch. Scripts: `run/`.

- Message rows, after a collect with an hour of made-up new calls: base build and this one, 22,610 rows each, 0 rows different; with `--since 2026-01-01` (a full costing), 0 different. Against the full costing, both builds differ in 40 rows, in `kind` alone (rows about 52 days old, classified by an earlier version), 0 in cost: to be confirmed by the script's cost count in the final run.
- Calls claimed across two T3 threads, 2026-12-18 13:30 to 2026-12-25 13:30 UTC: before 250 of 54,058, after 0 of 53,550.
- Write lock, **hint only**: base 10.7 to 14.1 s (messages) and 2 to 4 s (T3 turns); this build 0.25 to 0.31 s.

## Docs

- Updated: `docs/cli.md`, `docs/decisions.md` (D0201.3).
- Unchanged, nothing untrue in them: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

For later items:

- A collect on the copy took about 5 minutes, nearly all of it searching T3's messages once per request and name for the text that carries it (about 0.25 s a search, up to 400 requests). It holds no lock, but the board starts a collect every 5 minutes. One read of the messages, matched in memory, would do.
- Store a message under its own T3 thread when only another thread's row lists its session (the trade-off above).
- The collectors match a T3 turn to a launched row by title, which is how rows come to list other threads' sessions.

Needs the user: none

## Impact

- components: `braid trace collect` (also the board's ticker). `braid stats --metric reacting` and `communication`, and the Metrics page, claim fewer calls across same-title threads. Searched `src` for every reader and writer: `receiver_sessions` (`claims.ts` reads, `messages.ts` writes), `claimsOf` (`metrics-events.ts`), `threadsOf` (`metrics-events.ts`, `collect-remote.ts`; unchanged), `woken_*` (`messages.ts` writes them, `claims.ts` reads `woken_calls`), `tieT3Thread` and `dropCovered` (inside `collect-t3.ts` only).
- data: no schema or format change. Message rows hold the same values as before and are rewritten only when they differ. `receiver_sessions` keeps its shape; its lists no longer add up across threads for a receiver T3 knows.
- upgrade: data already written loads as before. The claims use the old lists until the first collect of this build.
- docs: the list above.

## Verified

- Damaged entry, sibling claim, event during a collect: the three new tests in `test/trace-messages.test.ts` fail on the base commit 9a7522d6 (`[1, 2]` for `[1, 1]`; 2 refused writes for 0) and pass here (11 of 11).
- Costs with an open run, one that ends later and late calls: a new test in the same file, which passes on both builds.
- The T3 turn matching is unchanged: a new test in `test/trace-sources.test.ts` passes on both builds (8 of 8); `test/trace-figures.test.ts` 7 of 7.
- Row comparison and claim counts: "Measured on a copy"; `run/measure.mjs` fails on an empty comparison and reports one row for one changed value.
- The worker gate: `npm run typecheck` exit 0.

## Assumed or not checked

- not checked: the write-lock times as proof (the quiet measurement is pending).
- assumed: the full suite passes on Windows and Ubuntu; CI runs it.
- inferred: a collect on the real database takes about as long as on the copy; only the copy was timed.
