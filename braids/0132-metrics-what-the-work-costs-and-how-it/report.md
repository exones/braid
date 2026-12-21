# Report: 0132 Metrics: what the work costs and how it flows

## What the braid delivered

braid can now measure what agent work costs and how it flows, locally and only when the user turns it on.

- **Tracing (0132/A, C, D, I, J, K):** `braid trace on|off|status|collect|mark`. A per-user setting and SQLite database (`~/.braid/trace.sqlite`, node:sqlite, no new dependency, 180-day retention) holds threads, calls from Claude Code, T3, Codex and Cursor (through T3's per-turn totals), events from braid commands and the board, messages between agents classified by kind, and limit snapshots, with the last weeks backfilled. Off means braid behaves as before and `braid stats` reads nothing. It stores only numbers, ids, titles and roles: no prompt or message text, no file contents, no local paths. PM threads count toward their programme.
- **Stats (0132/B, E):** `braid stats` gives effective usage (a cross-model price scale) by role, braid, strand, thread and day, `--window` as a share of the weekly window, the metrics (`--metric`: coordination ratio, cache hit rate, cold re-reads, cost per merged strand, reacting and the others), and `braid stats sql` for read-only queries.
- **Metrics page (0132/F, G):** the board's Metrics page with Overview, By braid, Thread trace and Control, following the mockups the user saw, with the named deviations in F's and G's reports.
- **Baselines (0132/G):** `braid stats baseline save|list|delete` (in `~/.braid/baselines.json`, no trace schema change) and `braid stats compare <name>`, with a verdict per metric of better, worse or can't decide, and unequal periods named.
- **Docs (0132/H):** getting started, the command and board docs, the roadmap and decisions D0132.1 to D0132.7.

Two early PRs brought A to D, I, J and K into main (#495, #502); this final PR brings E, F, G and H.

## Completion

All six boxes hold; see Verified. One part is not shown live: the board's valve, pause, resume and fresh-session events (see Assumed or not checked).

## Decisions

The recorded decisions are in the braid's log and `braid decisions 0132`. The ones that shape the product: tracing opt-in, local and text-free (the user, 2026-12-04); no local paths stored (review of #489); a cross-model price scale (0132/B); no trace schema change after migration 1, so baselines are a JSON file and markers an event kind (0132/C, D, F, G and the PM: migration numbers aren't reserved); verdict thresholds named before looking at data (0132/G).

## Verified

- Tracing on the user's machine at Finish (`braid trace status`, installed braid from main at #502, 2026-12-06T06:35Z): schema version 1; rows: threads 2876, calls 106647, events 68, messages 7355, limits 100; calls from 2026-11-03T12:31:42Z (oldest, backfilled; 103885 backfilled) to 2026-12-06T06:34:41Z; sources claude 105503, codex 167, t3 977; limit snapshots for Claude_Everix, codex and cursor; failures none.
- No text in the live database: a read-only scan of every text column of every table in `~/.braid/trace.sqlite` at Finish found 95 values over 200 characters, all in `threads.sessions` (comma-separated session ids) and `messages.receiver_thread` (T3 thread ids); none contains a space. With 0132/A's schema test (no column outside the allowed list) and 0132/D's test that a classified message stores only its labels and length.
- `braid stats`, its metrics and `braid stats sql`: 0132/B's and 0132/E's Verified sections.
- The Metrics page on real data: 0132/F's final screens (Overview, By braid, Thread trace, with tiles equal to `braid stats` figures) and 0132/G's Control screen (verdicts equal to `braid stats compare`).
- Baselines like for like: 0132/G's Verified section, including the known bad case (a baseline compared with itself says can't decide on every metric) and 7 days against 3 named as unequal.
- Docs: 0132/H's report lists each doc checked as updated or unchanged.
- CI green on every strand PR at its merged head (#489, #494, #497, #498, #499, #501, #503, #504, #505, #506, #507); `braid wait 0132` exit 0 before this PR.

## Assumed or not checked

- The board's `valve-ask`, `fresh-session`, `pause` and `resume` events: the code records them (`src/board/valve.ts`, `steerer.ts`, `resume.ts`), but none fired since the install at #502, so none is in the live database yet. Assumed from the code and tests, not seen live.
- The Control view in the dark theme and at phone width, and the Thread trace at phone width: not captured (0132/F and G reports; leftover 2026-12-06-0kn5).
- Cursor usage comes only through T3's per-turn totals; Cursor keeps no usage files of its own.
- The share of the weekly window applies the current window's calibration factor to earlier days; `--window` says so when its range reaches before the current window, and shares can then add past 100%.
- Open as leftovers: 2026-12-06-dj9e, 2026-12-06-4ztj, 2026-12-06-0kn5 (from 0132/F), 2026-12-06-heoj, 2026-12-06-upuo (from 0132/G), and the earlier ones named in the log.
