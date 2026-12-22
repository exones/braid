# 0132/A report: Tracing on: the setting, the trace database and Claude calls with backfill

## What changed

- New `src/trace/`:
  - `config.ts`: the per-user setting `~/.braid/trace.json` (on/off, path, keep days, when tracing was first turned on) and a failure counter `trace-failures.json`.
  - `db.ts`: the SQLite database (`node:sqlite`, WAL, 5 s busy timeout). The whole schema version 1 is created in one transaction: `meta`, `threads`, `calls`, `events`, `messages` (with the user's 2026-12-04 columns), `limits`, `prices` (seeded with weights, `since`-dated) and `cursors` (the collector's per-file offsets). A database with a newer version is refused and not written.
  - `threads.ts`: the thread rows. The tie order is launch > title > inferred. Roles are inferred from a braid thread title, else from role words.
  - `collect.ts`: the Claude Code collector. It reads incrementally by file, size and byte offset, keeps one row per message id (a later line of the same message updates the counts), and commits each file's rows and its offset in one transaction. A shrunk or rewritten file is read again from the start. After reading, it ties sessions to threads, sets each call's gap per session and subagent, and prunes rows older than the keep days.
  - `record.ts`: writes a thread row when tracing is on and swallows failures. It reads the programme from the `pm/*` plans.
  - `ticker.ts`: the board's collector. At most every 5 minutes it starts the collect as a child process and never waits on it.
- New command `braid trace on [--path] [--keep] | off | status | collect [--since] [--quiet]`, with its help line.
- `braid launch --child` and `braid title --role [--thread <id>]` write the `threads` row when tracing is on. With tracing off, their behaviour and output don't change.
- The real board (not `--demo`, not in-process tests with an injected T3) runs the ticker on every refresh.
- Tests: `test/trace.test.ts` (11 tests).

## Why

This is the first half of 0132's first increment: observation starts now, the last weeks are backfilled, and the later strands get stable tables to fill and read.

## Validation

See Verified. The live check on this machine compared the trace totals with `braid usage --source claude` for the last 24 hours: 90 of 90 sessions were identical.

## Docs

- `README.md`: new feature bullet (updated).
- `docs/cli.md`: `braid trace` row, `braid title --thread`, and a new "Tracing" section (updated).
- `docs/decisions.md`: D0132.1 records the user's decisions on tracing (updated).
- CLI help in `src/cli.ts` for `trace` and `title` (updated).
- Checked and unchanged: `docs/getting-started.md`, `docs/board.md` (the board's 5-minute collect is described in `docs/cli.md#tracing`; 0132/H owns the docs pass), `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- Privacy (review of PR #489): no local path is stored. Claude Code's project folder name encodes the working directory and so the user name. The database keeps `claude-<hash>` of the folder name as the project until a tie names the repository; then the calls take the thread's project. The collector's per-file cursor is keyed by a hash of the file's path. `cursors.head` is a hash of the file's first bytes.
- A file rewritten to exactly the same size is not seen until it grows. This is rare: a compaction rewrite changes the size.
- The seeded prices are standard Anthropic multipliers relative to each family's uncached input (cache read 0.1, 5 m write 1.25, 1 h write 2, output 5). The braid brief's example says Opus 5.5 cache read 0.05. The scale across models and the real values belong to 0132/B, which adds new `since` rows.
- The live check's temporary braid home is still at `/tmp/tmp.3jJoCgKVZW` (about 100k numeric rows, no text). The sandbox refused its removal, so it needs deleting by hand.

For later items: 0132/B reads `calls` with `prices` matched by model prefix (`claude-opus-*`). `reasoning` is already inside `output` for Claude, so B should not count it twice. 0132/C writes `granularity = 'turn'` rows with `source = 't3'`. 0132/D fills `events`, `messages` and `limits` and can use `recordThread` for ties. Proposal (not made): a skill line telling coordinators to pass `--thread` to `braid title` when they title their own thread, so ties don't rely on title matching.
For later items: the review's non-blocking point (the schema version is checked before the WAL pragmas) is fixed in this PR.
Needs the user: none

## Impact

- `braid launch --child` (used by every coordinator and PM): when tracing is on, it also writes one row. Off, nothing changes: no file is read beyond `trace.json`. Tested.
- `braid title` (used by coordinators): new optional `--thread`. Off, output and behaviour are unchanged (existing `title.test.ts` and `branch-only.test.ts` pass).
- `startBoardWith`: new optional last parameter `traceTick`. Existing callers are unaffected, and only `boardCommand` passes it.
- `originRepoName` (`src/braids/repo.ts`; used by launch, title, the board, notify and `src/board/t3.ts`): the regex that reads the repository name from `origin` now splits on `\` as well as `/` and `:`. With a GitHub origin nothing changes. With a local Windows path it now gives the folder's last part (`remote`) instead of `\Users\...\remote`, so no path reaches a title or `threads.project`. Pinned by a unit test in `test/title.test.ts` (GitHub HTTPS and SSH, POSIX path, Windows path).
- `src/usage/transcripts.ts`: unchanged. It is reused through `claudeConfigDir`, `shortTitle` and `threadOf`.

## Verified

- Tracing off creates no database: `test/trace.test.ts` "with tracing off …". `launch --child`, `title --thread`, a board tick and `collect` run with no `trace.json` and again after `off`. The test asserts that neither the default nor the configured database file exists and that the ticker starts nothing.
- Calls match the transcript per token kind (5 m and 1 h writes, thinking, a subagent, a compaction row, a message streamed over two lines, a bad line), backfill is marked, and a second collect adds none: test "on, then collect …".
- Growth, a cut last line, and a shrunk or rewritten file neither lose nor double calls: test "a file that grows …".
- A collector killed between files, run again, ends with exactly the fixture's calls: test "a collect killed between files …".
- Two writers at once: test "two writers at once …". A `braid trace collect` child process (2006 calls) runs while this process writes launch rows in a loop until the child exits; asserted more than 5 overlapping writes. Afterwards all calls and all rows are present, with no failure counted.
- Launch and title ties, title-prefix tying of a session, an inferred PM and an inferred reviewer, and a launch tie not overwritten by a title tie: tests "launch --child and title --role tie …" and "a session inferred from its title …".
- A newer schema is refused and left unchanged, and the launch still succeeds with the failure counted: test "a database from a newer braid …".
- Only numbers, ids, titles and roles in the schema: test "the schema holds only …". It fails on the known bad case (`messages.text TEXT` added).
- No stored value holds a local path or the user name: test "no stored value holds a local path …". The fixture's Claude config path and project folders carry a fake user name. After a launch and a collect, no text value in any table contains it, the config path, the test's temporary folder or the system temp folder (this covers a local `origin`'s path on Windows, the second review round's finding). It fails on the known bad case (a folder name written into `calls.project`).
- The CI failure at f57317e (`git-pin.test.ts`: `trace.test.ts` did not import the pin itself) is fixed: log `Fixed:` entry.
- Live backfill and the comparison with `braid usage`: log entries `Measured:` (2026-12-04), 1412 files, 97,531 calls, 70 s; 90/90 sessions identical to `braid usage --source claude --since 24h` right after a collect.
- Second fix round gate: `npm run verify -- -Tests` with the trace, title, launch, branch-only, git-cached-per-root, board-no-false-stalls, notify, t3, board and cli test files (the callers of `originRepoName` and of the trace writes). Docs gate passed (text=1797), then typecheck, build, and 94 tests with 94 passed and 0 failed, in 1 min 9 s.
- First fix round gate: `npm run verify -- -Tests test/trace.test.ts,test/git-pin.test.ts,test/launch.test.ts,test/title.test.ts,test/usage.test.ts`. Docs gate passed (text=1797), then typecheck, build, and 43 tests with 43 passed and 0 failed, in 2 min 11 s.
- Worker gate (first round): `npm run verify -- -Tests test/trace.test.ts,test/launch.test.ts,test/title.test.ts,test/branch-only.test.ts,test/cli.test.ts,test/board.test.ts,test/usage.test.ts`. Docs gate passed (text=1788), then typecheck, build, and 61 tests with 61 passed and 0 failed, in 54 s. The picker suggested every test (`src/cli.ts` is shared). I ran the item's tests plus the tests of each changed command (`launch`, `title`, `branch-only` for `titleCommand`, `cli` for the help text, `board` for the board wiring, `usage` for the shared transcript reader). CI runs the full suite.

## Assumed or not checked

- inferred: the board ticker starts a real collect in the running board. Its decision logic is tested with an injected starter, but no live board was started.
- assumed: the transcript layout (`cache_creation`, `output_tokens_details.thinking_tokens`) holds for older Claude Code versions. Without the split, a write counts as 5 m.
- not checked: Linux (CI runs it).
