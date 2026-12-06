---
id: '0107'
title: "braid usage shows heavy sessions"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: main
---

## Goal

A fast-lane fix for the PM (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). On 2026-12-03 the user saw 4% of the weekly Claude usage gone in 2 hours. The PM measured it with a one-off script over the Claude Code session transcripts and found that most of the usage was long contexts re-read on every call. **Cause:** braid has no way to show which sessions use the most, so finding them took a one-off script. This story makes that script a read-only command, `braid usage`, so the PM can check usage daily.

Expected size: about 300 lines in 6-8 files, tests included.

## Start here

- `src/cli.ts`: how commands are registered (`BRAID_COMMANDS`, the usage lines), and a read-only reporting command such as `limits` (`src/commands/limits.ts`, `src/braids/limits.ts`) for the shape of options, `--json` and output.
- The transcript format: each `<config dir>/projects/<project-dir>/<session>.jsonl` line, and each `<project-dir>/<session>/subagents/*.jsonl` line, is a JSON object with `timestamp` and, on assistant lines, `message.id`, `message.model` and `message.usage` (`input_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`, `output_tokens`). One message can appear on several lines: deduplicate by `message.id`. User lines hold the first user message (`type: "user"`, `message.content` a string or an array of parts).
- `docs/cli.md` and `README.md`, where the commands are listed; `.agents/skills/braid-pm/SKILL.md`, the "Running" or "The digest" section.

## Change

- `src/commands/usage.ts` (new) and, if it helps, a reader module under `src/` (for example `src/usage/transcripts.ts`): `braid usage [--since <iso or duration like 2h, 30m, 1d>] [--top <n>] [--json]`, read-only.
  - The config dir is `CLAUDE_CONFIG_DIR` when set, else `<os.homedir()>/.claude`. Tests set it to a temp folder.
  - Default `--since` is 24h. Skip any file whose modification time is before `--since`. Read each file as a stream, line by line (`readline` over `createReadStream`); never load a whole file. Count only calls whose `timestamp` is inside the window. A subagent file counts toward its parent session.
  - Per session with calls in the window, one line, sorted by weighted total, the top `--top` (default 10): its share of the window's weighted total (weights: cache read 0.1, cache write 1.25, input 1, output 5); its calls; its context now (input + cache read + cache write of its last call) and its largest context; tokens by kind; the model; the thread. Mark a session whose context now is over 300k tokens (for example `!` or `>300k`).
  - **Thread:** a T3 thread id (a UUID) or a braid id (`0012` or `0012/A` in a braid context, such as "braid 0012" or a `braid/0012-` branch name) named in the session's first user message, plus the project dir; "unknown" when neither gives one. Keep the matching simple and documented.
  - At the end, one total line: calls, tokens by kind, and the share of calls made while the context was over 300k (decided in fix round 1: per call, not per session).
  - `--json`: the same data as JSON.
  - `--help` and the usage line say Codex and Cursor transcripts are out of scope.
- `src/cli.ts`: register the command and its usage line.
- `test/usage.test.ts` (new): fixture transcripts written to a temp folder with `CLAUDE_CONFIG_DIR` pointing at it, never the real `~/.claude`. Cover: duplicate message ids counted once, a subagent file counted toward its session, an old file skipped by mtime (set with `fs.utimesSync`), a session over 300k marked, an unknown thread, and the total line. Made-up ids only.
- `docs/cli.md` and `README.md`: the command where commands are listed.
- `.agents/skills/braid-pm/SKILL.md`: exactly one line, such as "Run `braid usage --since 12h` about every 12 hours, with the hand-off, and after a surprising jump in usage." (user decision of 2026-12-03, relayed by the PM: twice a day, not once; the command's default `--since` stays 24h) Nothing else in skills.

## Already decided

- Read-only: the command writes nothing and sends nothing; the output stays on screen.
- Codex and Cursor transcripts are out of scope. If you find where their usage data lives (for example under `~/.codex/sessions/`), note it in report.md; don't read real files to find out beyond a directory listing.
- Weights and the 300k threshold are as above; no pricing in dollars.
- Nothing personal in code, fixtures, docs or commits: no user names, machine names, local paths, emails or private project names.

## Out of scope

- Codex and Cursor usage; any change to how braid launches agents; the board.

## Completion

- [ ] `braid usage` prints one line per session in the window (share, calls, context now and largest, tokens by kind, model, thread), marks sessions over 300k, and ends with the total line; `--since`, `--top` and `--json` work
  Proof: `test/usage.test.ts` with fixtures (duplicate ids, a subagent file, an old file skipped by mtime, an unknown thread, a session over 300k) passes; one run against a fixture folder, its output in report.md's Verified section.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; `docs/cli.md`, `README.md`, the help text and one line in the braid-pm skill.
- [ ] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane: one worker, one reviewer, at most 2 fix rounds. Never merge; merging into main is the user's call.
