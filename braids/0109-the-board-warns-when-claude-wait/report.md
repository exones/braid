## Impact

- `BoardData` gains `warnings` and `ProjectInfo` gains `warnings` (`src/board/model.ts`, `src/board/combined.ts`): every reader of `/api/board` and `/api/all` gets an extra array, empty by default. `deriveBoard` takes it as a new last optional parameter, so existing callers are unchanged.
- `Sources` (`src/commands/board.ts`) gains an optional `warnings()`; sources without it (the demo, tests, the small sources) give none.
- The board page shows an extra amber note only when a warning exists. Readiness and `braid status` are unchanged.

## What changed

- `src/braids/claude-settings.ts`: reads `BASH_MAX_TIMEOUT_MS` and the subagent cache TTL with their source, the thresholds (`1800000`, `1h`) and their why in one constant, builds the warning text, and decides whether a Claude provider is in `models`.
- The board model, the combined board and `web/src/App.tsx` carry and show the warnings. It is a warning, not a readiness problem.
- `docs/board.md` (new "Claude wait settings" section) and `docs/getting-started.md` (one sentence; PR #443 is still open, so no link to its section and no duplicated settings text). Tests in `test/claude-settings.test.ts`.

## Deviations from the brief's order

I checked Claude Code's docs (settings, settings-reference, env-vars). They differ from the brief on one point: a settings file `env` entry replaces the value inherited from the shell "in most sessions", so the files' `env` blocks rank above the process env, not below. Implemented as the docs say: for `BASH_MAX_TIMEOUT_MS` the files' `env` (local, shared, user) then the process env then the default. For the TTL: the variable `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` (found the same way) beats the `subagentPromptCacheTtl` key (local, shared, user), which beats the default; the docs' settings-reference says the variable ranks above the key.

Skipped (stated in the code comment and docs/board.md): managed settings, `--settings` on the command line, `BASH_DEFAULT_TIMEOUT_MS` (Claude Code's ceiling is the larger of it and `BASH_MAX_TIMEOUT_MS`), `FORCE_PROMPT_CACHING_5M` and `ENABLE_PROMPT_CACHING_1H` (both rank around the TTL), folder trust for a project file's `env`, and the main checkout's local file when started from a worktree.

## Docs

From BRAID.md `docs`: `docs/board.md` updated; `docs/getting-started.md` updated; `README.md`, `docs/cli.md`, `docs/autonomy.md` and the CLI help unchanged (no command or option changed); internal docs unchanged (`docs/decisions.md`: no user decision recorded beyond the brief).

## Verified

- Values are read in the documented order with their source, `CLAUDE_CONFIG_DIR` honoured, defaults when nothing is set: `test/claude-settings.test.ts` (each level winning, env block over process env, key vs variable, CONFIG_DIR, defaults); `node --test test/claude-settings.test.ts` 10 of 10 pass.
- Missing file, invalid JSON, non-object file, non-object `env`, unusable value: quiet notes, no crash: same file.
- The warning text, the no-warning case and the no-Claude-provider case, and the board model and combined board carrying the warning while `problems` stays empty: same file.
- Docs described: the diff (`docs/board.md`, `docs/getting-started.md`).
- Gate `npm run verify`: exit 0; `tests 1027, pass 1026, fail 0, skipped 1`, duration 456.7 s on Windows (typecheck, docs-gate and tests ran).
- Claude Code's precedence: fetched from the docs pages above on 2026-12-03 (a summarising fetch tool read them, quotes in the log).

## Assumed or not checked

- assumed: the settings `env` block overrides the process env in every session this applies to; the docs say "in most sessions" and describe exceptions only by link, which I did not read.
- assumed: an invalid value in a settings file or variable is read as unset (Claude Code's own handling was not checked).
- not checked: the page in a browser (the web change is a small list; typechecked and built by the gate, not looked at). No Linux CI run yet.
- not checked: the Ubuntu CI run.
