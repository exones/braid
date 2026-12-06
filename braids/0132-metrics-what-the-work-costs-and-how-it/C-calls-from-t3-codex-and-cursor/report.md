# 0132/C report: Calls from T3, Codex and Cursor

## What changed

- `src/trace/collect-codex.ts`: Codex's session files into `calls` (source `codex`, granularity `call`), read incrementally by file and byte offset like the Claude collector; a repeated `token_count` event counts once; the model is the newest `turn_context`'s; the working directory is kept as a hash.
- `src/usage/t3db.ts`: `readT3Turns`, one record per provider turn that has a total (`turnTokenUsage`), reusing the file's helpers; `braid usage`'s reading and output are untouched.
- `src/trace/collect-t3.ts`: those turns into `calls` (source `t3`, granularity `turn`) for every provider (Cursor's usage comes only from here); a session already in the transcripts or the Codex files is not stored from T3 and its earlier T3 rows are removed; threads are tied to a launched or titled thread, else an inferred `t3:<app thread>` row; a Codex session's calls take T3's thread.
- `braid trace collect` runs Claude, Codex, T3 and says what each added or skipped; `braid trace status` shows rows per source with their date range and whether each source was read or skipped (with the reason).
- No schema change (migration 2 stays with 0135): `source`, `granularity`, `cursors` (Codex keeps its model in `title` and last running total in `hint`) and `meta` (`t3_watermark`, `t3_status`, `codex_status`) were enough.

## Why

Effective usage had to cover every provider and no call counted twice. Codex files carry per-call counts, T3 only turn totals, so each source keeps its own granularity and nothing is split into invented calls.

## Validation

See Verified. On the user's machine the Codex files' sums equal T3's turn totals exactly for all four sessions that have a file (`run/live.txt`).

## Docs

- Updated: `README.md` (tracing bullet), `docs/cli.md` (the `trace` table row and Tracing: Codex and T3 sources), the `braid --help` line for `trace` (`src/cli.ts`), `docs/decisions.md` (D0132.3).
- Checked and unchanged: `docs/board.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`.

## Open

- `prices` has only Claude families: GPT, Grok and other models are counted at Sonnet's weights and listed as unpriced by `braid stats` (D0132.2); pricing them is a later `since` row, not done here.
- A T3 turn still running has only `tokenUsage` (last call); it is stored once its total arrives (turns older than the 2-day re-read window that never complete stay out; `withoutTotals` was 931 of 17k on the real data, mostly old turns with no total).
- A Claude thread's T3 rows are kept only while its transcripts are not on this machine; a T3 turn of a Claude session whose transcript was pruned later is removed, not kept.
- Codex subagent sessions have their own files and count as their own sessions; T3's main-agent total does not include them (`usageScope: main_agent`), so no double count was seen.
- Quick gate: the picker suggested 36 test files (`src/usage/t3db.ts` is imported by the board); all 36 were run as suggested, plus `test/trace-sources.test.ts` is among them (changed). Nothing added or dropped. 4 min 14 s.

For later items: price rows for GPT and Grok models (a `since` row via 0135's migration or a seed), if unpriced shares matter.
Needs the user: none

## Impact

- `src/usage/t3db.ts`: only an added export (`readT3Turns`, `T3Turn`); `readT3Usage`, `braid usage` and the board's users are unchanged.
- `cursors.title` and `cursors.hint` are shared with the Claude collector: the Claude collector keeps a session's title and first-message hint there, the Codex collector a file's model and last running total (rows are per file, so they never meet; a reader of `cursors` must not assume Claude's meaning). `meta` gains `t3_watermark`, `t3_status`, `codex_status`.
- `src/trace/collect.ts`: `titleMatches` is now exported; no behaviour change.
- `braid trace collect` and `status`: output gains lines for Codex and T3 (the first line is unchanged); `test/trace.test.ts` now points `CODEX_HOME` and `BRAID_T3_DB` at nothing so it never reads real data.
- The board's ticker runs the same command, so it now collects Codex and T3 too; failures are skipped sources, never a failed collect.

## Verified

- Codex per-call rows with known totals, repeated events and bad lines skipped, append adds only the new call: `test/trace-sources.test.ts` "Codex: one row per call ...".
- T3 per-turn rows for Codex, Cursor and Claude turns; an updated turn is updated, not added: "T3: Codex, Cursor and Claude turns land per turn ...".
- No call counts twice, Claude: "no call counts twice: a Claude thread in the transcripts and T3 ..." (also fails with the check removed: a mutated build gave 2 failures of 5).
- No call counts twice, Codex: file totals 3000 prompt / 400 output equal the T3 turn's, 2 rows, one thread.
- Missing column, missing file, missing table: "a changed or missing T3 table skips the source ..."; collect exits 0 and Codex rows are kept.
- On the real machine: `run/live.txt` (row counts per source, four Codex sessions equal to T3's totals).
- Review round: T3 skipped still removes the covered T3 rows (test "no call counts twice when T3 can't be read"); skip reasons carry no path (`cleanReason`) and a leak test with the known bad case ("privacy and counts"); bad lines are bumped per file, once.
- Gate after the review round (`src/cli.ts` is imported by most tests, so the picker ran 1193): `npm run verify` exit 0, 1193 tests, 1192 pass, 0 fail, 1 skipped.

## Assumed or not checked

- assumed: T3's `inputTokens` includes cache reads and writes for every provider (D0110.1; Codex files agree: sums matched with cache write 0).
- not checked: Cursor's turns against any second source (none exists); Linux (CI runs it).
