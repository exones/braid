---
id: '0132'
title: "Metrics: what the work costs and how it flows"
status: In Progress
labels: ["kind:goal"]
dependencies: []
related: ['0115', '0104', '0126']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine. The user, 2026-12-04: not better `braid usage` output, but low-level tracing: when a setting is present, braid writes statistics to a local database (SQLite), and analysis tools show how much actual usage is spent on what, taking caching into account; observe for a couple of days, see charts from the raw data, with fine granularity and a time dimension, and keep the metrics as a control for later changes.

A first look (2026-12-04, last 24 h, grouped by thread title): coordinators 32%, PMs and PM checks 28%, workers 22%, reviews 15%; one PM session at 888k context alone 19%. Orchestration costs more than the work: the kind of finding this should make routine and trustworthy.

What changes:

1. **Tracing, opt-in.** A setting (`trace:` in `BRAID.md` or the user's braid config: on/off, database path, default `~/.braid/trace.sqlite`, retention) turns it on. Off: braid behaves exactly as today.
2. **What braid writes (append-only tables):**
   - `events`: every braid command and board action that changes state, with time, project, programme, item, actor thread, duration, exit code: launch, PR opened, review started and ended, CI wait started and ended, merge, hand-off written, fresh session, ask, answer, forward, hold, resume, valve ask, compaction seen.
   - `threads`: each agent thread braid launches, tied at launch to project, programme, braid, strand and role (PM, coordinator, worker, reviewer, researcher, checker, sprinter), provider, model and settings.
   - `calls`: per model call, from the most exact source available (Claude Code transcripts, which carry per-call usage with cache reads and 5-minute and 1-hour cache writes; T3's database; Cursor and Codex where they expose usage): time, thread, model, uncached input, cache read, cache write by TTL, output, reasoning, context size, the gap since the previous call.
   - `messages` (added by the user, 2026-12-04): one row per message between agent threads (T3 thread messages that have a sender thread; braid requests, answers and forwards): time, sender and receiver thread and their roles, kind (ask, answer, report, hold or go, nudge, hand-off, other; classified at collection time, no message text stored), length in characters, and the cost of the run it woke (the receiver's calls until that run ends).
   - `limits`: snapshots of each provider window (% used, reset time) every few minutes.
   - `prices`: per-model weights, versioned (Opus 5.5 cache read 0.05 of input, 1-hour cache write 2x, output 5x, and so on).
   A collector (`braid trace collect`, also run by the board) ingests calls incrementally; older history is backfilled from what the sources still hold, marked as backfilled.
3. **Effective usage.** Per call, tokens weighted by the model's prices, and calibrated against the `limits` snapshots into "% of the weekly window", so every number answers "how much of the limit did this cost".
4. **Metrics** (each per programme, braid, strand, role, model and time bucket):
   - effective usage and its split by role; the coordination ratio (PM + coordinators per unit of worker usage);
   - cache hit rate; cold re-reads (a large context re-written after a gap past the TTL) and their share; the context tax (cost per call against context size);
   - cost per merged strand by tier; cost per review and review yield (blocking findings per review); fix rounds and live-check failures;
   - flow: launch to PR, PR to merge, time waiting on the user, CI wait, held time;
   - hand-off effectiveness: context and cost per call before and after a reset; the idle-wake cost;
   - burn rate against the weekly pace (feeds 0115 The board paces work to the weekly usage limit);
   - communication between agents (added by the user, 2026-12-04): messages and wake cost per role pair and per braid, the share of PM and coordinator usage spent reacting to messages, and PM answers against forwards to the user. Why: the programme is in an optimisation stage, and the rules for what a coordinator asks the PM (small architecture inside a task decided there) are to be tuned on measured data.
5. **Analysis tools.**
   - `braid stats` in the CLI: ready-made reports (by role, braid, thread; a time range; `--json`), and `braid stats sql` for an ad-hoc query.
   - A Metrics page on the board with four dashboards (mockups shown to the user 2026-12-04): Overview (tiles and usage per day by role, with change markers), By braid (split by role, per strand, fix rounds, cold re-reads), Thread trace (call by call: cost split into cache read, uncached, cache write and output; context size on its own chart; idle gaps past the TTL; hand-off, fresh session and compaction markers), Control (before and after, daily ranges, a verdict of better, worse or can't decide).
   - Baselines: save a period as a named baseline ("before the size valve") and compare any later period with it, with the noise stated (braid-experimenter rules: like for like, ranges, "can't decide").
6. **Privacy.** Only numbers, ids, titles and roles (programme, braid, strand, role and model per thread); no prompt or message text, no file contents. The database stays local.

First increment (a thin end-to-end path): the setting, the `threads` and `calls` tables filled from Claude Code transcripts and T3 with a backfill, effective usage with the price table, and one report plus one chart (effective usage per day by role for one programme), so observation can start at once and the last days are already in it.

## Working at the end

Tracing has been on for two weeks. The user opens the board's Metrics page for programme autonomous-dev-machine: the Overview says 23.4% of the weekly window in 7 days, on pace, coordination ratio 2.7x, cache hit 97.9%, cold re-reads 6.1%; the By braid table shows which braid cost most per merged strand; a click on the costliest coordinator opens its call-by-call trace, where two red idle gaps each re-wrote a 200k context. The Control page compares "7 days with the size valve" against the saved baseline "7 days before it": usage per day and cold re-reads better, coordination ratio "can't decide". `braid stats --by role --since 7d` prints the same split in the terminal.

Expected size: about 4,000 lines in 45 files, over seven work strands and a docs strand.

## Plan

| Strand | What | Kind, tier | Needs |
| --- | --- | --- | --- |
| 0132/A | Tracing on: `~/.braid/trace.json` and `braid trace on\|off\|status\|collect`, the trace database with all six tables, `threads` rows at launch, Claude Code calls collected incrementally with a backfill | story, L | none |
| 0132/B | Effective usage, braid stats and the first chart: the price table, effective usage per call, `braid stats --by role\|braid\|thread`, `braid stats sql`, a Metrics page with one chart (effective usage per day by role for one programme) | story, M, ui | A |
| 0132/C | Calls from T3, Codex and Cursor: the other providers' calls, never counting a call twice, each marked with how exact it is | story, M | A |
| 0132/D | Events, limit snapshots and the share of the weekly window: `events` from every state-changing command and board action, `messages` between agent threads with their wake cost, `limits` snapshots, the calibration into "% of the weekly window" | story, M | A |
| 0132/E | The metrics in braid stats: coordination ratio, cache hit rate, cold re-reads, context tax, cost per merged strand by tier, review yield, fix rounds, flow times, hand-off effect, burn rate, communication between agents | story, M | B, C, D |
| 0132/F | The Metrics page: Overview, By braid, Thread trace, as in the mockups | story, M, ui | E |
| 0132/G | Baselines and the Control view: named baselines, like-for-like comparison with the noise stated, the verdict | story, M, ui | F |
| 0132/H | Docs: the braid as a whole | task, S | all |

**First increment (A, then B):** the thin end-to-end path. A starts observation; B makes it readable (one report, one chart). After B merges into the braid branch, the coordinator proposes an early PR of the braid branch into `main` so the user's installed braid starts tracing at once (the user merges it, AGENTS.md); later strands go on on the braid branch, and the final PR brings the rest.

C, D can run in either order after A; they are kept apart from B because B is already the first increment's whole width.

## Already decided

- **Decided by the user (2026-12-04), binding:** tracing is opt-in, off by default, and off means braid behaves exactly as today; it stores only numbers, ids, titles and roles (programme, braid, strand, role, provider, model), no prompt or message text and no file contents, and the database stays local; SQLite; the first increment starts observation at once; the board's dashboards follow the mockups the user saw (`metrics-mockups.html`, kept outside the repository with the PM's artifacts for 0132; its four views are described under Goal, item 5).
- **No new dependency:** Node 26's built-in `node:sqlite` (`DatabaseSync`), which braid already uses read-only in `src/usage/t3db.ts`. Writing uses WAL mode and a busy timeout, since the board's collector and CLI commands write at the same time.
- **Where the setting and the database live:** per user, in `~/.braid/trace.json` (like `notify.json` and `t3.json`: machine settings, written by `braid trace on|off`), one database for every project at `~/.braid/trace.sqlite` by default, each row naming its project. Why: the weekly window, the transcripts and T3 are per user and shared by every project, so calibration and the coordination ratio need all of them in one place; and braids don't edit `BRAID.md` (AGENTS.md). Retention default: keep 180 days of `calls` and `events` (`--keep <days>`), pruned by the collector; `threads`, `prices` and baselines are kept.
- **One schema, created whole in 0132/A** (all six tables, a `meta` row with the schema version), so later strands fill tables rather than change the format; a later change of a table is a numbered migration that keeps the rows. The tables are append-only apart from retention.
- **Calls are the unit.** Claude Code transcripts first (per call: uncached input, cache read, 5-minute and 1-hour cache writes, output, thinking; measured 2026-12-04: the transcripts carry `ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`). A source coarser than a call (T3's per-turn totals) is stored as one row per turn, marked with its granularity, never split into invented calls.
- **Threads tie at launch, else by inference.** `braid launch --child` and `braid title --role` write the thread's row (project, programme, braid, strand, role, provider, model); backfilled and unlinked sessions get their role and item inferred from the title and first message (the rules `src/usage/transcripts.ts` already has), marked `inferred`.
- **Prices are weights, versioned.** Effective usage of a call = each kind of token (uncached input, cache read, cache write by TTL, output) times that model's price for the kind, in one unit across models; each price row has a `since` date, so a price change never rewrites history.
- **"% of the weekly window" by calibration:** per provider, effective usage between two `limits` snapshots against the change in the window's `% used`, fitted over the window; usage the database can't see (another machine on the same account) shows up as the fit's residual and is stated with the number, not hidden.
- **The Control view follows braid-experimenter's rules** (0126): like for like (same programme or braid kind, same day count, weekdays stated), daily ranges, the noise from the baseline's own spread, and "can't decide" when the difference is within it.
- Related to 0104 (Fast fixes and bounded threads, final PR open): it touches the board's size valve and `braid usage`'s sources (`src/usage/t3db.ts`). 0132 starts after 0104 merges (the programme runs one braid at a time): merge `main` into the braid branch before 0132/A, and 0132/C builds on whatever `t3db.ts` is then. Its item times (0104/D: launch, PR, merge) are a source for 0132/E's flow times.
- Related to 0126 (braid-experimenter: trustworthy measurements and comparisons): it supplies the comparison rules 0132/G follows; 0126 merges first.
- Related to 0115 (The board paces work to the weekly usage limit, Outline): it will read this braid's burn rate and calibration; 0132 adds no pacing and no action on the board, only measurement. 0115 is planned after 0132 merges and reads its tables.
- `braid usage` stays as it is; tracing is separate. Whether `braid usage` later reads the trace database is a leftover for after this braid, not decided here.

- **Decided by the user (2026-12-04), binding: measure the communication between agents too** (Goal items 2 and 4, `messages`). Fitted as: the `messages` table in 0132/A's schema, its collection and wake cost in 0132/D (next to `events`, which already holds the braid requests), its metrics in 0132/E. A message's kind is a label set at collection time from the message's shape; its text is read only to classify and measure it and is never stored. The privacy rule stays: numbers, ids, titles, roles and these labels only.

## Out of scope

- Any action taken on the metrics (pausing, pacing, holding): 0115.
- Prompt or message text, file contents, tool inputs or outputs in the database; sending any of it anywhere.
- Changes to skills, `AGENTS.md`, `CLAUDE.md` or `BRAID.md` (a skill line telling agents about `braid stats` is proposed in the final report, not made).
- Cross-machine collection or a shared database.

## Completion

- [x] With tracing off, braid behaves as before; with `braid trace on`, the trace database fills with threads, calls (Claude Code, T3, Codex, and Cursor where it exposes usage), events, messages between agents and limit snapshots, the last days backfilled
  Proof: 0132/A to D's verified sections; at Finish, `braid trace status` on the user's machine shows row counts per table and the oldest backfilled call.
- [x] `braid stats` reports effective usage, as % of the weekly window, by role, braid, strand, thread and day, with the metrics of Goal item 4, communication between agents included; `braid stats sql` runs a read-only query
  Proof: 0132/B and 0132/E's verified sections.
- [x] The board's Metrics page shows Overview, By braid, Thread trace and Control on real data, following the mockups
  Proof: 0132/F and 0132/G's final screens on the user's data.
- [x] A saved baseline compares like for like with a later period, with the noise stated and "can't decide" possible
  Proof: 0132/G's verified section, including the known bad case (a baseline compared with itself says "can't decide", not "better").
- [x] The database holds no prompt or message text and no file contents
  Proof: 0132/A's schema test (no column outside the allowed list), 0132/D's test that a classified message stores only its labels and length, and a scan of the live database for long text values at Finish.
- [x] The docs say what tracing is, how to turn it on, what it stores and how to read it
  Proof: 0132/H's report lists each doc checked.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
