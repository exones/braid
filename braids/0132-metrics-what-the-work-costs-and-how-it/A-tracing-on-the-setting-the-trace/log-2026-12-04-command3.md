## 2026-12-04 23:05Z

Found: Claude Code transcripts carry the cache write split per call in message.usage.cache_creation (ephemeral_5m_input_tokens, ephemeral_1h_input_tokens) and thinking in usage.output_tokens_details.thinking_tokens (part of output_tokens); T3 sets the session's custom-title to the T3 thread title, cut with '...'. So braid title / launch rows tie to Claude sessions by title prefix, not by id (the transcript holds no T3 thread id).

## 2026-12-04 23:05Z

Decided: braid title has no thread id today, so its trace row is keyed by --thread when given, else 'title:<title>', and the collector ties the session whose (cut) title matches. Options were a new required --thread (breaks callers), reading T3CODE_THREAD_ID (wrong when a coordinator titles someone else's thread), or the title key. Title key chosen: no caller changes, and launch --child rows carry the id and the title both.

## 2026-12-04 23:05Z

Decided: the board starts 'braid trace collect --quiet' as a child process rather than collecting in its own event loop: node:sqlite writes are synchronous and the 70 s backfill would stall refreshes. Only the real board (not --demo, not an injected T3 runner, so not the in-process tests) gets the ticker, so board tests never read the real ~/.braid/trace.json.

## 2026-12-04 23:05Z

Measured: on this machine's real transcripts (read-only; a temporary braid home so the user's setting is untouched): first collect 1412 files, 97,531 calls, 70 s; 1160 sessions, all inferred (no launch rows yet): worker 553, reviewer 173, coordinator 156, unknown 127, checker 99, pm 37, researcher 13, sprinter 2. Cache writes 23.5M at 5 m against 400.5M at 1 h; thinking 15.9M.

## 2026-12-04 23:05Z

Fixed: an incremental collect took 7 s, then 4 s. Causes: every run re-tied all 1160 inferred sessions, and every file was opened and its head hashed. Now only inferred sessions whose title matches a launch or title row are re-tied, and a file whose size equals its cursor's is skipped before opening; 1.4 s.

## 2026-12-04 23:05Z

Measured: trace totals against 'braid usage --source claude --since <24 h ago> --json --top 1000' per session (calls, input, cache read, cache write, output): right after a collect, 90 of 90 sessions identical. Before that collect, 5 live sessions differed by exactly their calls made since the last collect.

## 2026-12-04 23:16Z

Decided: (review of PR #489, blocking, the privacy rule) no local path is stored. Claude Code's project folder name encodes the working directory and so the user name: calls, cursors and inferred threads now keep 'claude-<12 hex of sha1(folder)>' as the project until a tie names the repository (then the calls take the thread's project), and the collector keys cursors.file by a 16-hex sha1 of '<folder>/<file>', which it recomputes for each file it lists. A test puts a fake user name in the fixture's paths and fails if any stored text value contains it or the Claude config path, with a known bad case.

## 2026-12-04 23:16Z

Fixed: CI (ubuntu) failed at f57317e on git-pin.test.ts: every test file that makes temp dirs must import ./support/git-pin.ts itself; trace.test.ts got it only through start-fixtures. Added the import; git-pin.test.ts and trace.test.ts pass.

## 2026-12-04 23:26Z

Fixed: (second review round, blocking) on Windows a local origin such as C:\Users\<user>\...\remote.git made originRepoName return the whole path after 'C:', since its regex split only on '/' and ':'; titles and threads.project then carried the user name. The regex now splits on '\' too; title.test.ts pins GitHub HTTPS and SSH, POSIX and Windows paths, and the trace privacy test now also fails on the temporary folder and the system temp folder.
