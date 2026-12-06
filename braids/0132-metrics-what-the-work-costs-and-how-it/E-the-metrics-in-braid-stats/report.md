# 0132/E report: The metrics in braid stats

## What changed

- `braid stats --metric <name>` and `--metrics` (same filters, `--by`, `--json`) print 15 metrics: `coordination`, `cache`, `cold`, `context`, `cost-per-strand`, `reviews`, `fix-rounds`, `live-checks`, `communication`, `reacting`, `answers`, `flow`, `handoff`, `idle-wake`, `burn`. They are computed on read from the existing tables; no schema change (migration 2 stays with 0135).
- `src/trace/metrics.ts` (call metrics), `metrics-items.ts` (tier, review, fix rounds), `metrics-events.ts` (messages, events, limits), `metric-list.ts`; `src/commands/stats-metrics.ts` loads the item facts (briefs, lifecycle and GitHub as `braid times`) and prints.
- A metric whose source has no rows for the range prints `no data: <reason>`, never zero. Review yield: the review record holds no count, so each review is "unknown yield". Live-check failures: nothing records one, so it says so.
- `--by thread` shows the title with the tail of the id (else the id shortened), so the table fits; `--json` keeps the full id (`label` beside `key`).

## Why

Goal item 4 of braid 0132: make the cost and flow metrics routine and trustworthy, in the terminal, for the Metrics page (0132/F) to reuse.

## Validation

See Verified. Docs checked: `docs/cli.md`, `docs/decisions.md` (D0132.5), `README.md` and the CLI help in `src/cli.ts` updated; `docs/board.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` unchanged.

Values on the user's data, programme autonomous-dev-machine, 2026-11-29 to 2026-12-06 UTC (full output in `run/metrics-7d.txt`): coordination ratio 2.53x (PM 135.26M, coordinators 158.65M, workers 116.35M); cache hit rate 97.6%; cold re-reads 13.0% of usage (96 calls); context tax 25k per call under 50k context up to 97k per call at 400k and over; cost per merged strand by tier (this range) L, M, S in the output; PM reacting share and communication: see Review round 2 (they changed with 0132/K's closed-request messages); burn: Claude seven_day 40% used at 39.4% of the week, 1.02x, projected 101.6%. Flow launch to PR median 12m, PR to merge 43m. Answers, waiting on the user, CI wait, held, hand-off: no data, n and totals printed as "-" (see Open).

## Open

- The installed braid has none of 0132/D's hooks (`events` holds 1 row), so `answers`, three flow rows and `handoff` print no data on the user's machine until #502 is installed; their logic is tested on fixtures only.
- Fix rounds are inferred (an item's reviewer threads after the first); the thread roles are inferred from titles for backfilled sessions, so the count is approximate.
- Wake cost can count one run under two messages that woke it; stated in the metric's line.
- Cold re-read TTL is taken from the call itself (1 h tier written, else 5 min). Strand costs cover threads tied to the strand; coordinator and PM usage is tied to the braid and not split.
- Gate: picker suggested every test (shared `src/cli.ts`); ran 10 explicit files (the new `test/trace-metrics.test.ts`, stats, the four trace files, times, cli, board; dropped the rest, CI runs the full suite), exit 0, 81 tests, 21 s.

For later items: 0132/F can read `Metric` objects from `src/trace/metric-list.ts`. A skill line telling agents about `braid stats --metrics` is proposed for the final report.
Needs the user: none.

## Impact

- `EffectiveCall` (`src/trace/stats.ts`) gained fields (programme, title, tokens, context, gap, granularity); users: `computeStats`, `dailyByRole`, `calibrate`, which read their old fields only. `StatRow` gained an optional `label` (thread tables); `--json` rows gain it for `--by thread` only.
- `prsByItem` in `src/commands/times.ts` is now exported; behaviour unchanged.
- `k` and `table` moved from `src/commands/stats.ts` to `stats-format.ts`; output unchanged (existing stats tests pass).

## Verified

- Each metric with a hand-computed value, and the bad cases: `test/trace-metrics.test.ts` (9 tests): a gap of 299 s is not a cold re-read, a 400 s gap with a 10k write is not, a 1 h cache within its hour is not; a strand not merged and one merged outside the range do not count in cost per merged strand; an unknown wake is not zero; no messages gives no data. With the 5-minute TTL changed to 4 minutes in the built code, the suite failed (1 of 9, run 2026-12-06); restored, 9 of 9 pass.
- Live, coordination ratio and cache hit rate by hand: `run/hand-coordination.txt` (PM 135,263,902 + coordinators 158,650,824 over workers 116,345,735 = 2.53) and `run/hand-cache.txt` (97.58%) equal `run/metrics-7d.txt` (2.53x, 97.6%).
- Live, the PM reacting share by hand: `run/hand-reacting.txt` (pm 288 messages, 52,669,643 woken) equals the metric (38.9% of 135.26M).
- Board collect cadence on the user's machine (log, Measured 2026-12-06): `run/collect-cadence.txt`, `last_collect` 01:13:27, 01:18:28, 01:23:29, 01:28:29 UTC, one about every 5 minutes.
- `--by thread` table fits (test: every line under 100 characters; a 64-hex launch id shown as `mcp:launch:a339e…a3f9`, title form on the live data `title (e21448)`); `--json` has the full id.
- Gate: `npm run verify -- -Tests` over 10 files: exit 0, 81 tests, 81 pass, 0 fail.

## Assumed or not checked

- assumed: the collects come from the board's ticker; the samples show the cadence, not the process (no board process was matched by name).
- not checked: `answers`, waiting on the user, CI wait, held and `handoff` on real data (no events yet); the item metrics when `gh` is unavailable beyond the fixture's `unavailable` path; Linux (CI runs it).
- inferred: the reviewer thread count equals the review count (761 reviewer threads on the machine, mostly inferred from titles).

## Review round 1 (PR #503)

- A missing source printed 0 in `flow` (n and total) and `reacting` (own usage): now null, printed "-" with the no-data note. `run/metrics-7d.txt` regenerated from one run; the figures above are from it.
- `--metric/--metrics --by thread` now uses the short thread label (title with id tail) in the table, `--json` keeps the whole id (`key`, plus `label`). Tests: `--metric cache|idle-wake --by thread` (table under 100 columns, no 64-hex id, `--json` key whole); the tracing-off and no-database tests now cover `--metric` and `--metrics`.
- Gate again: `npm run verify -- -Tests` over the same 10 files.

## Review round 2 (merge of the braid branch with 0132/K, and the PM's two small items)

- Merged `braid/0132-metrics-...` (0132/K, #504) into this branch; the conflicts (README, `src/cli.ts` help) kept both sides' text. The changed-nothing mark (`markNoChange`) and K's closed-request messages are used as they are.
- `answers` now reads the PM's request rows of `messages` (an answer; a request forwarded to the user), and the `answer`/`forward` events only when there are none, so it has data on days before the events existed. Test: fixture with 3 answers and 2 forwards (a coordinator's ask and a user's answer are neither), events path kept.
- `braid edit` that changes nothing: prints "Nothing changed in <id>", writes nothing and calls `markNoChange()`, so no `edit` event (test in `test/edit.test.ts`: first edit 1 event, same edit again still 1; with the mark disabled in the built code it fails).
- `messages.project` is filled at collect from the sender's thread, else the receiver's, for every row with none (older rows too, no re-read, no schema change). Test in `test/trace-messages.test.ts`. On the live copy 3,190 rows now say `everix`, 1,933 `braid`, 352 `dctl-studio`; 1,846 stay empty (neither side is a known thread, e.g. the user).
- Live, on a copy of ~/.braid/trace.sqlite (`VACUUM INTO`, the real file untouched) after a collect with this branch's build, 2026-11-29 to 2026-12-06 UTC, programme autonomous-dev-machine (`run/communication-live.txt`):
  - communication: 31 role pairs, e.g. pm -> coordinator 244 messages, wake cost 83.96M (344k each); coordinator -> pm 269, 47.67M; `other` kind is no longer the bulk (collect: report 2619, handoff 1530, other 1296, answer 1225, ask 462, hold-go 197 over all rows).
  - reacting share: PM 78.4% (106.10M of 135.26M), coordinators 77.0% (122.11M of 158.65M), both 77.6%. By hand with `braid stats sql` (`run/hand-reacting2.txt`): pm 489 messages / 106,098,723, coordinator 313 / 122,105,676. It was 38.9% and 50.6% before: closed requests now count as messages (pm -> pm 119, user -> pm 60, ...), and one run woken by several messages is counted under each, so this share is an upper bound.
  - answers against forwards: 27 PM answers, 74 forwards to the user, 73.3% forwarded. By hand (`run/hand-answers.txt`): 27 and 74.
- Gate: `npm run verify -- -Tests` over the 10 earlier files plus `test/trace-messages-closed.test.ts`, `test/edit.test.ts` and `test/done.test.ts` (the mark): exit 0, 118 tests, 118 pass, 0 fail, 73 s.
