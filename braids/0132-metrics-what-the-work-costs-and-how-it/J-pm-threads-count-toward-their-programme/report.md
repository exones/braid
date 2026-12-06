# 0132/J report

## What changed

`braid trace collect` now ties a PM thread to its programme by id, not only by a slug in the title (`src/trace/record.ts`, `tieProgrammes`, new `pmThreadMap`).

1. The T3 thread id named by the plan: the front-matter `thread:`, the `- Thread:` line of each `pm/<slug>/handoffs/*.md`, and any id on a change-log line that mentions a PM thread.
2. A resumed session: a PM row (`claude:<session>`) whose id or sessions match a thread or session already tied.
3. Fallback: the programme slug in the title, now with spaces for hyphens ("🧭 agento pm: autonomous dev machine" matches `autonomous-dev-machine`), on word boundaries.

The tie runs at every collect on rows without a programme, so stored rows are fixed without a migration. No schema change (version 1). Only PM-role rows follow 1 to 3; other roles still tie by braid number only.

## Validation

New test in `test/stats.test.ts`: a PM thread named by `thread:`, one by a hand-off, one by the change log, a resumed session, a spaced-title match, and the known bad case (another programme's PM thread, and a non-PM thread whose title names the slug, stay untied); a second collect changes nothing.

## Docs

Checked: `docs/cli.md` (updated, the `braid trace collect` bullet); README, getting-started, board, autonomy, decisions, development, braids-format, roadmap, npm-distribution: unchanged (they don't describe the tie).

## Open

None. The quick gate's suggestion was 75 of 108 files, all through `record.ts` imported by `braids.ts`; only `tieProgrammes` changed, used by `trace collect`. I ran the tests that reach it: stats, trace, trace-sources, title, usage.

For later items: none. Needs the user: none.

## Impact

`tieProgrammes` is called only from `src/commands/trace.ts`; `programmeMap` and `programmeOf` are unchanged in behaviour. For users: PM rows that were untied now count toward their programme in `braid stats` and the board's Metrics page.

## Verified

- Gate: `npm run verify -- -Tests test/stats.test.ts,test/trace-sources.test.ts,test/trace.test.ts,test/title.test.ts,test/usage.test.ts` exit 0, 45 tests, 45 pass, 0 fail.
- Live: before collect, `node dist/cli.js stats --by role --programme autonomous-dev-machine` (7 days) had no `pm` row; after `node dist/cli.js trace collect`: `pm 2537 calls, 135.26M effective, 28.0%` (total 10029 calls, up from 7480). The brief's before figure was 726 calls tied.

## Assumed or not checked

- The change-log rule (an id on a line mentioning a PM thread) is a heuristic; it is only applied to rows with role `pm`.
- Rows that no plan, session or title links stay untied (about 30 of 44 PM rows are other programmes' or untitled).
