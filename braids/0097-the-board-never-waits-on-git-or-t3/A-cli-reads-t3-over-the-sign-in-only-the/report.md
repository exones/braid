The CLI now reads T3 over the stored sign-in first, as the board does, and falls back to the `t3` command line (with 0186's limits) when signed out, `access: cli`, refused, unanswered within 20 s, or the project is unknown. `accept`, `next`, `start`, `launch`, `drop`, `status` and the pause commands use it. `next`, `start`, `launch` and `drop` read only their braid's threads and its strands' (leftover sqmn). A try that hits its limit is cancelled (an `AbortSignal` through the runner, the MCP client and `cachedT3`): no `t3` process or MCP call starts after it, and the refusal names the list, the PR checks or the shows (f9y0). The stale `readItem` comment is fixed (pruw).

Why: `t3 thread list` took 50 s here and 131 s in a big project; the sign-in read takes about 1 s.

Validation: new `test/t3-cli-signed-read.test.ts` (6 tests) with a fake MCP client and a fake runner; the tests below.

Test picker: the suggestion was 139 of 175 files (shared `t3.ts`/`coordinate.ts`). I ran 21 instead: the new one, the accept/status/next/start/launch/drop/pauses/holds/limits/clean-read tests, the T3 and board-T3 tests; dropped the other imports-only ones (trace, board UI), CI runs the full suite.

Docs checked: `docs/cli.md` (updated: next, accept), `docs/board.md` (updated: T3 read line), `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (unchanged), the CLI help text (unchanged: no flag or usage changed).

Open: the whole commands still take 37-67 s here under load, from git and GitHub reads (0097's other strands), not T3. `braid accept` and `start` weren't timed: they change state. `held-moves` (backlog, `backlogAny`) still reads with the `t3` command line.

Decisions: the signed-in read has its own 20 s budget before the fallback; `only` may be a braid (`{ braid }`) matching its strands.
For later items: 0097/B builds on `T3Options.signal`/`readT3`'s cancel; `held-moves.ts` could use `readSnapshot` too; `readSnapshot` ignores `t3CacheMs` (the signed read is not cached).
Needs the user: none

## Impact

- components: `readT3`'s options (`signal`, `only` as a scope, tally `checks`), the `T3Runner` type (optional 4th `signal`), `cachedT3`, `McpOptions.signal`; readers found with `rg "readT3|T3Runner|cachedT3"`: the board's CLI fallback, `clean`, `held-moves`, `pauses`, `coordinate`; all pass no signal and behave as before. `listProject` is new in `t3-mcp.ts`; the board's loop is unchanged.
- docs: `docs/cli.md` (`braid next`, `braid accept`), `docs/board.md` (the T3 read).
- install: none.
- upgrade: none; no stored data or format changes.

## Verified

- Gate: `npm run verify -- -Tests <21 files>`: 244 tests, 244 pass, 0 fail, docs-gate passed (output `~/.braid/artifacts/agento/0097/gate2.log`; the first run had 2 failures: a clean-item heartbeat test that failed once under load and passes alone, and my test's fixed waits, now polled).
- Signed in, the CLI runner isn't called; when the client fails or is signed out it is: `test/t3-cli-signed-read.test.ts` test 1.
- Scoped reads: only the item's or braid's threads are read (1 of 10 reads for `0002`; project-wide 10), for `next`: test 2 and 3.
- Nothing starts after the limit: test 4; it fails with the cancel guard removed in the runner wrapper (checked by patching `dist`).
- The refusal names the list, the PR checks and the shows: test 5.
- Timing, readiness (signed in, access auto, CPU load 80-84 %, board on 7800 untouched): signed-in read 0.80 s (0.52 s scoped) here; 1.80 s (1.78 s scoped) in the big other project, read-only; log entry "Measured" 2026-12-22. The thread counts of the projects: not counted.

## Assumed or not checked

- assumed: the signed-in snapshot equals the board's for what the commands use; it builds on `snapshotOf` but wasn't compared field by field with the CLI read on live data.
- not checked: `braid accept`, `start`, `launch` wall times (they change state); the whole `status`/`next` took 37-67 s from git/GitHub reads under load.
- not checked: the disk-full retry note: no ENOSPC occurred.
