# 0088/A: braid's git calls start no fsmonitor daemon

## What changed

- `src/braids/gitio.ts`: every git runner (`gitSync`, `gitAsync`, `catBatch`, `catBatchSync` and their `Checked` forms) now passes `-c core.fsmonitor=false` next to `core.quotePath=false`. New `noFsmonitorEnv()` returns an environment with `core.fsmonitor=false` appended to `GIT_CONFIG_COUNT`/`KEY_<n>`/`VALUE_<n>`, after any entries already there; a count Git would reject is left as it is. `spyOnGit` observers now also get the full argument list as a third argument (`argv`); the first two arguments are unchanged.
- `src/commands/gate.ts` and `src/commands/mergegate.ts`: the gate command runs with that environment. `src/board/github.ts`: `gh` (sync and async) does too, since it runs `git` for `pr merge`, remotes and config.
- `docs/cli.md`: the `braid gate` row says the gate, merge gate, `gh` and braid's own git calls run git with `core.fsmonitor=false`.
- `test/git-no-fsmonitor.test.ts`: three tests (below).

## Why

T3 passes `-c core.fsmonitor=false` on all its git calls; braid didn't. In everix4, whose config sets `core.fsmonitor=true` for its 82 worktrees, each braid command or gate that read the index started a daemon per worktree (0083, finding 9). The setting is fixed, not an option; no repository config is changed and no running daemon is stopped.

## Impact

- every braid command that runs git (shared runners in `gitio.ts`): the argument list gets two more entries, `-c core.fsmonitor=false`; output is unchanged. `rg -n 'gitSync|gitAsync|catBatch' src` shows only callers of these runners; no git is spawned elsewhere (`rg -n 'child_process' src`: the other spawns are `gh`, `t3`, `tailscale`, `schtasks`, `whoami`/`icacls`, `taskkill`/`ps`, OS openers and braid itself).
- tests that read `spyOnGit` arguments: unchanged, since the first two arguments are as before (`board-cheaper-reads`, `board-tree`, `git-cached-per-root`, `requests-record` pass).
- docs: the `braid gate` row of `docs/cli.md`.
- gate and merge-gate commands and `gh`: their environment gains one `GIT_CONFIG_*` entry; a gate that sets `GIT_CONFIG_*` itself keeps its entries.

## Docs checked

- `docs/cli.md`: updated. `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, the CLI help text, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged, nothing in them is made untrue.

## Verified

- git runners and `spawn` calls carry the setting, and the tests fail without it: `test/git-no-fsmonitor.test.ts` (3 tests: `gitSync` and `gitAsync` answer `false` to `git config --get core.fsmonitor` in a repository that sets `true`, and the `argv` of all four runners holds `-c core.fsmonitor=false`; `noFsmonitorEnv` appends to existing entries and leaves a bad count alone; `braid gate` and the merge gate run a probe that sees `core.fsmonitor=false`, its own `braid.kept` entry and `GIT_CONFIG_COUNT=2`). The file imports `test/support/git-pin.ts` first, as `git-pin.test.ts` requires; the pin sets `core.fsmonitor=false` in the environment, so the test drops the pin's `GIT_CONFIG_*` entries to measure braid's own setting. With `dist/braids/gitio.js` edited to drop the setting (flag and environment key), all 3 fail; restored, all 3 pass.
- no git spawn lacks it: after the merge, `rg -n 'child_process' src` and `rg -n '\b(spawn|spawnSync|execFile)\(' src` list every spawn; the git ones are in `gitio.ts` (lines 88, 137, 177, 239), the gate, merge gate and `gh` get the environment.
- no daemon (readiness: `git fsmonitor--daemon status` says not watching; scratch repository in the session scratchpad, `core.fsmonitor=true`, its own `HOME`; never `C:\code\everix4`; git 2.55.0.windows.3; output in full at `~/.braid/artifacts/braid/0088/daemon-check.txt`):
  ```
  $ git fsmonitor--daemon status   # readiness, before          -> not watching
  $ git status --short             # control: plain git
  $ git fsmonitor--daemon status   # after the plain git status -> watching   (the daemon starts: the check can fail)
  $ git fsmonitor--daemon stop     # stopped again               -> not watching
  $ braid log 0001 check --thread abcdefgh12345678   # runs git add
  $ git fsmonitor--daemon status   # after braid log             -> not watching
  $ braid gate                     # gate: git status --short
  $ git fsmonitor--daemon status   # after braid gate            -> not watching
  ```
- the worker gate (`npm run verify -- -Tests ...`, typecheck, build and tests): first run on `git-no-fsmonitor`, `gate`, `merge-gate`, `git-cached-per-root`, `board-cheaper-reads`, `board-tree`, `requests-record`, `t3`: exit 0, 60 tests, 59 pass, 0 fail, 1 skipped (the `SIGTERM` gate test, "Windows has no SIGTERM to catch"). CI then failed `git-pin.test.ts` (the new test file lacked the pin import); after the fix, the gate on `git-no-fsmonitor`, `git-pin`, `gate`, `git-cached-per-root`: exit 0, 16 tests, 15 pass, 0 fail, 1 skipped (same `SIGTERM` test). The other four files are unaffected by the fix (test-only).

## Assumed or not checked

- the test picker suggested 143 of 171 test files (gitio is a hub). I ran that whole suggestion once: 1192 tests passed, 0 failed, 1 skipped in 60 minutes, then the run was stopped at the tool's time limit (the machine was loaded by other agents' runs), so it has no summary line. The gate result above is the explicit set. I chose it because those files exercise the git runners, `spyOnGit`, the gate, the merge gate and `gh`; I dropped the others as clear misses (they only import the code). CI runs the full suite on this PR.
- assumed: Windows lower-case environment names (`git_config_count`) are not handled; `GIT_CONFIG_COUNT` is conventionally upper case and process.env spread keeps its case.
- not checked: the effect in a real everix4 worktree (never touched, by rule); `gh`'s own git calls were not measured for daemon starts, the environment is given as a precaution.

For later items: none.
Needs the user: none.
