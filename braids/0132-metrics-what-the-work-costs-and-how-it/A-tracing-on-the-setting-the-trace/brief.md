---
id: '0132/A'
title: "Tracing on: the setting, the trace database and Claude calls with backfill"
status: To Do
labels: ["kind:story", "tier:L", "ask:architecture"]
dependencies: []
order: 10
---

## Goal

The first half of the first increment: with `braid trace on`, braid keeps a local SQLite trace database and fills it with the threads braid launches and every Claude Code model call, the last days backfilled, so observation starts at once. For the user, who wants to see what the work costs, and for later strands, which read these tables.

Expected size: about 900 lines in 12 files.

## Start here

- The braid's brief (`braids/0132-metrics-what-the-work-costs-and-how-it/brief.md`), Goal items 1, 2 and 6 and "Already decided": the tables, the privacy rule, where the setting lives.
- `src/usage/transcripts.ts`: how Claude Code transcripts are found and read today (sessions, subagents, `threadOf`, titles); the collector reuses it rather than reading the files a second way.
- `src/usage/t3db.ts`: `node:sqlite` in use (read-only there).
- `src/notify/config.ts`: a per-user setting file under `~/.braid/`, the pattern for `trace.json`.
- `src/commands/launch.ts` (`--child`, `recordChild`) and the `title` command: where a thread is tied to its item and role.
- `src/commands/board.ts` (`refreshAll`): where the board can run the collector.

## Change

- New `src/trace/`: the setting (`~/.braid/trace.json`: on/off, path, keep days), opening the database (WAL, busy timeout), the schema (`meta` with the schema version, `threads`, `calls`, `events`, `messages`, `limits`, `prices`; `events`, `messages` and `limits` empty until 0132/D fills them, `prices` seeded here), the Claude Code collector (incremental by file and offset, idempotent by the call's message id, backfill rows marked), retention.
- New command `braid trace on [--path <p>] [--keep <days>] | off | status | collect [--since <when>]`; `status` prints the setting, row counts per table, the oldest and newest call and the backfill's extent. Help text and usage lines.
- `braid launch --child` and `braid title --role` write the thread's `threads` row when tracing is on; nothing when it is off.
- The board runs `collect` at most every 5 minutes when tracing is on, never blocking a refresh.
- `calls` columns (at least): source, granularity (call or turn), session, thread, project, model, time, uncached input, cache read, cache write 5 m, cache write 1 h, output, reasoning, context size, gap since the previous call in the session, backfilled. `threads`: thread id, session ids, project, programme, braid, strand, role, provider, model, settings, title, tied (launch, title or inferred), first and last seen. `messages` (added by the user, 2026-12-04; filled by 0132/D): time, project, braid, strand, sender thread and role, receiver thread and role, channel (t3 or request), kind (ask, answer, report, hold-go, nudge, handoff, other), length in characters, the woken run's call count and token totals by kind, and its end time; no text column.
- Shared: `braid launch` and `braid title`, used by every coordinator and PM; with tracing off their behaviour and output don't change.

## Already decided

- Everything under the braid's "Already decided"; in particular no new dependency (`node:sqlite`), the setting and database per user, one schema created whole here, calls as the unit, threads tied at launch else inferred.
- A trace failure (database locked, disk full, a malformed transcript line) never fails or slows the braid command that triggered it: it is skipped, counted, and shown by `braid trace status`.
- Role names: pm, coordinator, worker, reviewer, researcher, checker, sprinter, unknown.

## Failure modes (tier L)

- Two writers at once (the board's collector and a `braid launch`): WAL plus a busy timeout; a test runs both.
- A transcript file that grows while read, or is rewritten after a compaction: offsets are per file and size; a shrunk file is read again from the start, and the message id keeps it from counting twice.
- The collector killed mid-run: each file's rows and its offset commit in one transaction, so a rerun neither loses nor doubles calls.
- A database from a newer braid (higher schema version): braid refuses to write it and says so, rather than corrupting it.
- Tracing turned off: nothing opens the database, nothing is written; `braid trace off` leaves the file in place.

## Out of scope

- Prices applied, effective usage, reports, charts (0132/B); other providers (0132/C); events and limits rows (0132/D).

## Completion

- [ ] With tracing off (no `trace.json`, or `off`), no braid command opens or creates the database
  Proof: a test runs `braid launch --child`, `braid title` and a board refresh with tracing off and finds no database file; it fails if any of them creates it.
- [ ] `braid trace on` then `braid trace collect` fills `calls` from Claude Code transcripts, backfilled rows marked, every token kind per call matching the transcript
  Proof: a fixture transcript with known usage (including 5 m and 1 h cache writes, a subagent file and a compaction) gives exactly the expected rows; a second `collect` adds none; on the user's machine, `braid trace status` after one collect, with the totals for one session compared with `braid usage --source claude` for the same window (they match, or the difference is explained).
- [ ] `braid launch --child` and `braid title --role` tie a thread to project, programme, braid, strand, role, provider and model; other sessions are inferred and marked so
  Proof: a test for each command reads the row back; a fixture session with no launch gets an inferred role from its title.
- [ ] The two writers and the killed collector of "Failure modes" neither lose nor double a call
  Proof: a test runs a collect and a launch at once, and a test interrupts a collect between files and reruns it; the counts equal the fixture's.
- [ ] The schema holds only numbers, ids, titles and roles
  Proof: a test lists every column of every table against an allowed list and fails on any other text column; it fails on a known bad case (a column `text` added in the test).
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
