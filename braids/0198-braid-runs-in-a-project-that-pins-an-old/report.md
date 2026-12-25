# 0198: braid runs in a project that pins an older Node.js

PR: https://github.com/exones/braid/pull/803

## What changed

- `scripts/Install-Skills.ps1`: a Volta launcher (Volta's own, or the script's from an earlier install) is always replaced, not only when an exit code is lost. `braid` and `braid.cmd` run the installed `cli.js` with the selected Node.js, both by full path. The script then runs `braid --version` with an unsupported `node` first on PATH. The replacement now comes before the version check, so an earlier launcher whose Node.js is gone is repaired by installing again.
- A launcher that is a link is removed before writing, never written through (off Windows Volta's launcher is a link to its own program).
- `src/node-check.ts`: the line adds that a version manager may have picked the version the project pins.

## Why

Under Volta plain `node` is the version the current project pins, so a project that pins 22 stopped every braid command.

## Docs

Updated: `docs/getting-started.md`, `docs/cli.md` (the quoted message). Checked, none affected: `README.md`, `docs/board.md` (the board task finds `braid` on PATH, as before), `docs/autonomy.md`, the CLI help text, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

The Completion boxes that need a green CI run are unticked: the run of the final head had not finished when this was written.

For later items: none

Needs the user: none

## Verified

- The new Pester tests are red without the change, on Windows and Ubuntu: CI run https://github.com/exones/braid/actions/runs/51684542848 at 88c092c (tests alone). Ubuntu: 3 failed (both replacement tests and the link test), 215 passed. Windows: 2 failed, 217 passed, the link test skipped.
- `node floor` was red on Node 18, 22 and 24.21.0 at e22073f because the workflow compares the whole line: CI run https://github.com/exones/braid/actions/runs/51685216229. Its expected line now has the new sentence.
- At ff00951c `verify (windows-latest)`, the first run jobs and the `node floor` jobs were green: the checks of PR 803. On Ubuntu (Node 26 and 24) one test failed, 219 passed: CI run https://github.com/exones/braid/actions/runs/51685625643. The case for a link to `volta-shim` had a test-case key `Name` that a setup loop's `$name` overrode, so the target had another name and the launcher rightly stayed. The keys are renamed; the installer is unchanged.

## Assumed or not checked

- assumed: the change is green on the final head; its CI run was not read. The last run read (ff00951c) was green on Windows and red on Ubuntu in one test.
- assumed: the message test in `test/node-check.test.ts` is red without the change; the tests-only run stopped at Pester, before the Node.js tests.
- assumed: off Windows, Volta's `braid` is a link whose target is named `volta-shim`; tested only against stand-in links, on no real Volta.
- assumed: the tests added in the review rounds (the failing proof, the link cases) fail without their code; not seen red in CI without it.
- not checked: an install under a real Volta on any system (nothing is installed here before the merge).
- assumed: `braid.cmd` works when the Node.js and package paths are plain ASCII; it is written as UTF-8, which `cmd` may misread for other characters (the earlier launcher did the same with the package path).

## Impact

- install: under Volta, `scripts/Install-Skills.ps1` always rewrites `braid` and `braid.cmd` with full paths, and fails if the result doesn't answer with an unsupported `node` first on PATH.
- components: the unsupported-Node.js line of the `braid` CLI is one sentence longer (searched `braid needs Node` in `src`, `test`, `docs`, `scripts`: the other hits are the installer's own message and its tests, unchanged).
- components: CI's `node floor` job (`.github/workflows/first-run.yml`) compares the whole unsupported-Node.js line, so it reads the message; its expected line is updated (`rg 'braid needs Node' .github`: that one hit).
- upgrade: a launcher an earlier script wrote is recognised and rewritten; no stored data changes.
- docs: `docs/getting-started.md`, `docs/cli.md`.
