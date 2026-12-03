# 0107 (braid usage shows heavy sessions): report

## What changed

- `braid usage [--since <iso|2h|30m|1d>] [--top <n>] [--json]` (`src/commands/usage.ts`, reader in `src/usage/transcripts.ts`): read-only. Reads `<CLAUDE_CONFIG_DIR or ~/.claude>/projects/<project>/<session>.jsonl` and `<session>/subagents/*.jsonl` line by line, skips files last modified before `--since` (default 24h), counts each `message.id` once (the last line wins, it has the full output count), counts only calls inside the window, and counts subagent files toward their session.
- One line per session, heaviest first (default top 10): share of the weighted total (read 0.1, write 1.25, input 1, output 5), calls, context now and largest, tokens by kind, model, thread; `!` marks a context now over 300k. A total line ends it: sessions, calls, tokens by kind, share of calls made over 300k context. `--json` gives the same data.
- Label (the thread column), in this order: (1) the latest `custom-title` row of the session's main file (`customTitle`, else `title`), cut to 60 characters (`…`); (2) the braid or strand id the first user message with text names (`braid 0012`, `0012/A`, a `braid/0012-` branch name); a strand letter must be uppercase and stand alone, so `2026/a` and `http://host/1234/a` don't match; (3) when another agent sent that message (T3's `[T3 Code: the agent in T3 thread "<id>" sent this message…]` header, never searched), `launched by <sender id>`; (4) a T3 thread id (UUID) in the text; (5) `unknown`. The project dir is always shown. A message holding only tool results is skipped.
- Old main file: the main file labels the session even when older than `--since`. Because the latest title can be anywhere, it is streamed to the end, but a line is parsed (`JSON.parse`) only when it contains `"custom-title"`, or contains `"user"` while no message is found yet; no usage is counted. Cost: one pass of reading and a substring check per line, no parsing of the assistant lines that make up most of a file; it happens only for a session with a recent subagent file and an old main file.
- Total line: the share is of calls made while the context was over 300k (per call, not per session); brief, `docs/cli.md` and the output agree.
- Registered in `src/cli.ts` with a help line (says Codex and Cursor are out of scope), listed in `docs/cli.md` and `README.md`; one line in the braid-pm skill's digest section (the PM runs `braid usage --since 12h` about every 12 hours, twice a day, by the user's decision of 2026-12-03; the command's default stays `--since 24h`).
- `test/usage.test.ts`: fixtures in a temp folder, `CLAUDE_CONFIG_DIR`-style config dir passed in; made-up ids.

## Docs checked

- `docs/cli.md`: updated. `README.md`: updated. CLI help text: updated. `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged, nothing they say is made untrue.

## Impact

none. A new command and a new module; `src/cli.ts` only gains one branch before `launch` and one help line. The one skill line is a blank line plus one sentence in `braid-pm`.

## Verified

- Fixture run (`braid usage --since 2h` against a temp config dir with two made-up sessions):
```
Claude Code usage since <2h ago> (weights: read 0.1, write 1.25, in 1, out 5; "!" = context now over 300k; Codex and Cursor not read)
!  99.6%     2 calls  context now 330k max 330k  in 20 read 650k write 1.0k out 150  claude-test-1  braid 0042/B (proj-a)
    0.4%     1 calls  context now 1.1k max 1.1k  in 100 read 1.0k write 0 out 10  claude-test-1  unknown (proj-a)
total: 2 sessions, 3 calls, in 120 read 651k write 1.0k out 160; 66.7% of calls made while the context was over 300k
```
  (the duplicated message id counted once: 2 calls from 3 lines.)
- `test/usage.test.ts`: 11 tests, 11 pass, incl. two custom-title rows (the later wins), a title beating a braid id in the message, an old main file with titles (and its in-window call not counted: the assertion would see 2 calls and doubled tokens if it were), a long title cut, `2026/a` and a lowercase url path not matching, and a launched session with a strand id (`braid 0014/G`), one without (`launched by <sender>`), a tool-result-only first message, and an old main file with a recent subagent file (named, counted for the subagent call only) (duplicate ids once, subagent counted toward its session, old file skipped by mtime, session over 300k marked, unknown thread, total line, `--top`, `--since`, bad options, empty folder).
- Gate (`npm run verify`, round 2, exit 0): tests 1028, pass 1027, fail 0, skipped 1, 636 s.

## Assumed or not checked

- The last commit (the twice-a-day wording of the braid-pm line) is text only: `braid check` ran, the full gate was not run again; the gate result above is from the code's last change.

- inferred: the transcript shape (`message.id`, `message.usage`, `timestamp`, first `type: "user"` line) is as the brief describes; I did not read real transcripts, only fixtures.
- Codex: its sessions sit in a per-year folder under the Codex home (`sessions/<year>/`); seen only as a directory listing, not read and not supported.
- inferred: Claude Code's session title row is `{"type":"custom-title","customTitle":"…"}` as the PM described (`title` also accepted); the latest in file order wins, rows have no timestamp checked.
- inferred: a real launched session's first message starts with the `[T3 Code: the agent in T3 thread …]` header as the PM described; I tested only made-up fixtures of that shape, never real transcripts.
- Windows only was run locally; CI runs Ubuntu too (the code uses `node:path` and no OS-specific calls).

For later items: Codex and Cursor usage; a "1 calls" singular nit in the line.

Needs the user: none.
