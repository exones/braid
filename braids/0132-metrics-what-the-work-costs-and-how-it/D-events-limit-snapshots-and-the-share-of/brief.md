---
id: '0132/D'
title: "Events, limit snapshots and the share of the weekly window"
status: To Do
labels: ["kind:story", "tier:M", "experiment"]
dependencies: ['0132/A']
order: 40
---

## Goal

Fill `events` with every state change braid makes, `messages` with every message between agent threads and the cost of the run it woke, and `limits` with snapshots of each provider window, and calibrate effective usage into "% of the weekly window", so every number answers "how much of the limit did this cost".

Expected size: about 1,000 lines in 15 files.

## Start here

- The braid's brief: Goal item 2 (`events`, `limits`), item 3, and "Already decided" (calibration).
- `src/cli.ts`: the command dispatch, where one wrapper can record each state-changing command with its time, duration and exit code.
- `src/braids/lifecycle.ts` (`recordEvent`) and the request commands (`ask`, `answer`, `forward`, `withdraw`, `handover`, `accept`): the events braid already records; `src/board/` (`acting.ts`, `pause.ts`, `stop.ts`, `steer.ts`, `wake.ts`) for the board's actions; the size valve from 0104 for valve asks.
- `src/braids/limits.ts` and `src/board/limits.ts`: how `braid limits` reads each provider's windows.

## Change

- `src/trace/`: events (time, project, programme, item, actor thread, kind, duration, exit code; kinds as in the braid's Goal item 2, with "compaction seen" from the transcripts' compaction rows), limits snapshots (provider, window, % used, reset time) taken by the collector at most every 5 minutes, and the calibration: per provider window, effective usage between snapshots against the change in % used, with the unseen share stated.
- `src/trace/`: messages (added by the user, 2026-12-04): one row per message between agent threads, from T3 thread messages that have a sender thread and from braid requests, answers and forwards, with time, sender and receiver thread and their roles, channel, kind (ask, answer, report, hold or go, nudge, hand-off, other; classified at collection time from the message's shape, the text never stored), length in characters, and the woken run's cost (the receiver's calls from the message until that run ends). A request and the T3 message that carries it are one message, not two.
- `braid stats`: a `--window` unit ("% of the weekly window") next to effective usage, with the calibration's spread.
- Shared: the dispatcher in `src/cli.ts`, used by every command: with tracing off nothing changes; with it on, the record never changes a command's output or exit code.

## Already decided

- Read-only commands (`list`, `view`, `status`, `stats`, ...) write no event; only state changes do.
- An event never holds the command's text arguments beyond ids, kinds and codes; a message row holds no text, only its labels, length and ids.
- inferred: T3's database records the sending thread of a message one thread sends another (the user and the PM name "T3 thread messages that have a sender thread"); measured by the PM 2026-12-04 through T3's thread-read tool (not the database): a message one agent sends another carries `senderThreadId` and `creationSource: "mcp"`; the user's carry `createdBy: "user"` and `creationSource: "web"`. Whether the database columns have the same names is not yet measured: check it on the live database first; if T3 doesn't record it, stop and report what it does record before building that half.

## Out of scope

- The metrics built on events (0132/E).

## Completion

- [ ] Each state-changing command and board action writes one event; read-only commands write none
  Proof: a test runs a list of commands against a fixture and compares the events table with the expected kinds; it fails if `braid list` writes one.
- [ ] Limit snapshots are taken at most every 5 minutes while tracing is on
  Proof: a test with a fake clock; on the user's machine, `braid trace status` shows snapshots for each measured provider after an hour of the board running.
- [ ] Calibration turns effective usage into "% of the weekly window", with its spread and the unseen share
  Proof: a synthetic test where usage and snapshots are generated from a known factor recovers it within 5%; on the user's data, the factor and its spread for the Claude weekly window in report.md, with the number of snapshot pairs it rests on; a known bad case (snapshots with no usage between them) is excluded, not fitted.
- [ ] Messages between agent threads are collected with sender, receiver, roles, kind, length and the woken run's cost, and no text
  Proof: a fixture with T3 messages and braid requests of each kind gives exactly the expected rows and kinds, a request carried by a T3 message counted once; a test fails if any stored value holds the message's text (a known bad case: a classifier that stores the first line); on the user's machine, the row count per kind for one day in report.md, with three rows checked by hand against their threads.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Readiness (measured 2026-12-05 on the live T3 database `statev2.sqlite`): table `orchestration_v2_projection_messages` holds each message's `payload_json`; a message one agent sends another has `senderThreadId` and `creationSource: "mcp"` in that payload, not in a column. So the messages half is buildable.

- No schema change (version 1 stays): `events`, `messages` and `limits` exist. `messages.id` and `events.id` (INTEGER keys) get a 48-bit hash of the source key, so collecting twice never doubles a row.
- `src/trace/events.ts`: `eventOf(argv)` maps a state-changing command to a kind (read-only commands map to none); `main()` in `src/cli.ts` is wrapped once: with tracing off it only reads `trace.json`, with it on it writes one row (time, duration, exit code, item, `--thread`) after the command ran, in a try/catch that never touches output or exit code. Board actions that don't go through the CLI (valve ask and fresh session, board pause and resume) call the same writer. Compaction rows are found by the Claude collector (`system` / `compact_boundary` lines) and become `compaction` events.
- `src/trace/snapshots.ts`: reads T3's provider caches (`usageLimits.windows`) and writes one `limits` row per provider window, at the cache's own `checkedAt`, at most every 5 minutes (a `meta` key) and never twice for the same `checkedAt`.
- `src/trace/calibrate.ts`: per provider window and reset period, snapshots are cut into segments of at least 1 point; each segment gives percent change over the effective usage of that provider's calls in it; segments with no usage are excluded (their percent counts as the unseen share), the factor is sum(percent)/sum(usage), the spread the min to max of the segment factors. `braid stats --window` adds "% of the weekly window" and states the spread.
- `src/trace/messages.ts`: T3 messages with a sender thread (and braid requests, answers and forwards read from `braid-requests`) become `messages` rows, kind classified from the text's shape (the text is dropped at once), length, and the receiver's calls from the message until its run ends. A T3 message that names a request's code or words is the request's carrier: one row.
- Collect order stays Claude, Codex, T3 (T3 last); messages and snapshots come after.
- Proofs: tests for each Completion box as the `Proof:` lines say; the calibration against the user's data is the experiment: A/A (two disjoint halves of the snapshots must give factors that agree within the stated spread), a known bad case, and the verdict may be "can't decide".
