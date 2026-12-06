---
id: '0109'
title: "The board warns when Claude wait settings are low"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: main
---

## Goal

The board tells the user when the Claude Code settings that decide what long agent waits cost are lower than braid needs, so nobody pays for it silently. Fast lane (PM-run), the user's request of 2026-12-03.

**Cause.** Two Claude Code settings decide what a long wait costs:

- `BASH_MAX_TIMEOUT_MS` (an env var, usually in a settings file's `env` block; default 600000). At this limit a foreground command moves to the background, and background-completion wakes have killed T3 sessions.
- `subagentPromptCacheTtl` (a settings key, `5m` or `1h`; env var `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL`; default `5m`). A subagent waiting longer than 5 minutes re-caches its whole context at full price.

Agents now run gates in the foreground for up to 30 minutes, which needs `1800000` and `1h`. Nothing tells the user when a machine has less.

Expected size: about 200 lines in 4 to 6 files, with tests.

## Start here

- `src/braids/readiness.ts`: the project readiness check (`readiness`, `readinessAsync`, `Problem`, `problemLine`). It is the existing "doctor"; `braid status` (`src/commands/coordinate.ts`) and `braid projects` print its lines.
- `src/commands/board.ts` (the source's `readiness`, around line 620), `src/board/model.ts` (`BoardData`: `problems`, `pausesNote`; `coordinatorWarning` for an existing warning), `src/board/combined.ts`, `web/src/App.tsx` (the header notes around line 2625, the problems banner around line 2680).
- `src/braids/limits.ts`: how BRAID.md `models` is read per provider (to tell whether a Claude provider is named).
- Claude Code's settings docs: https://code.claude.com/docs/en/settings (precedence, `env`, `CLAUDE_CONFIG_DIR`).
- `docs/board.md`, `docs/getting-started.md`.

## Change

- **A new module** (for example `src/braids/claude-settings.ts`) reads the effective value of each setting, with where it came from, in this order: the process env (`BASH_MAX_TIMEOUT_MS`, `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL`); the project's `.claude/settings.local.json`, then `.claude/settings.json` (`env.BASH_MAX_TIMEOUT_MS`, `env.CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL`, the key `subagentPromptCacheTtl`); the user's `settings.json` in `$CLAUDE_CONFIG_DIR`, else `~/.claude`; else Claude Code's default. Check this order against the settings docs and match it; where the docs differ (for example settings `env` over the process env, or the key over its env var), follow the docs and say so in report.md. Managed (enterprise) settings and CLI flags are skipped: say so in a code comment and docs/board.md.
- **The thresholds in one place:** a constant with `1800000` and `1h`, and the one-line why of each.
- **A warning, not a problem:** when the foreground limit is under 1800000 or the TTL isn't `1h`, the board shows a warning that names the setting, its current value and where it came from (a file path or `env` or `default`), what to set and where, and one line of why. It does not make the project "not ready". `braid status` may print the same line; the board is required.
- **Only with Claude:** shown only when a provider in BRAID.md `models` is a Claude one (an instance name or model starting `Claude`/`claude`, case-insensitive; decide the rule from how instances are named and log it).
- **Read-only and tolerant:** never writes a settings file. A missing file is skipped; an unreadable or invalid JSON file gives a quiet note in the warning's text (or a short note), never a crash or a failed read.
- Tests use a temp HOME and `CLAUDE_CONFIG_DIR` only, and inject the env; never the real `~/.claude`, `~/.braid` or port 7800.
- Docs: `docs/board.md` (the warning, the order read, what is skipped) and the setup docs (`docs/getting-started.md`). PR #443 (workers keep command output out of their context) adds a "Claude Code settings for agent threads" section there. If it has merged into `main` when you write the docs, merge `main` and point to that section; otherwise add one sentence that the board warns, no duplicate of the settings text.

## Already decided

- One story, one worker, one PR into `main`, no strands (fast lane).
- A warning on the board, not a readiness problem: the project still works.
- Process env first, as the PM specified, unless the Claude Code docs say otherwise (then the docs win and the report says so).

## Out of scope

- Writing or fixing the settings; managed settings; a per-machine check of the T3 server's env; any skill text.

## Completion

- [x] The effective values are read in the documented order with their source, the env overriding files, project files before the user's, `CLAUDE_CONFIG_DIR` honoured
  Proof: unit tests for each level winning, env override, `CLAUDE_CONFIG_DIR`, and the default when nothing is set.
- [x] A missing file or invalid JSON gives a quiet note, never a crash
  Proof: tests with a missing file, invalid JSON and a non-object `env`.
- [x] The board shows the warning text (setting, value, source, what to set, why) when a value is low, and nothing when both are fine or no Claude provider is in `models`
  Proof: tests on the warning text and on the no-Claude-provider case; a board model test that carries the warning.
- [x] `docs/board.md` and the setup docs describe it
  Proof: the diff; report.md lists each doc from BRAID.md `docs` as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's summary (test counts, duration) in report.md's Verified section.
- [x] report.md written with Impact, `## Verified` and `## Assumed or not checked`
  Proof: report.md in the PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane: the coordinator decides details and logs them; never merges. Before merging into main, the PM gets the PR and its head.
