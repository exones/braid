# 0100/C: the CLI says at start which Node.js it needs

## What changed

- `src/node-check.ts`: on a Node.js outside `engines.node` in `package.json`, one line on stderr and exit 1. `src/cli.ts` imports it first; `dist/cli.js` stays the entry.
- The line: `braid needs Node.js >=26.13.0 <27; this is v24.24.0. Get it from https://nodejs.org/en/download`
- `first-run.yml`: job `node floor` (Node 18, 22, 24) installs the packed braid and expects that line from `--version`, `list` and `board`. It is not in `ci.checks`.
- `test/node-check.test.ts` pins the range reading. The startup-module ceiling in `test/startup-modules.test.ts` went from 6 to 7 for the new module.

## Why

npm only warns at the install. Before the change, braid on Node 18 printed nothing and exited 0 for `--version`, `list` and `board`; on 22 and 24 it ran.

## Node 24 result

The full Node test suite passes on Node 24.24.0, on the code before this change ([run](https://github.com/exones/braid/actions/runs/51490412174)):

| OS | tests | pass | fail | skipped |
|---|---|---|---|---|
| Windows | 2115 | 2114 | 0 | 1 |
| Ubuntu | 2115 | 2111 | 0 | 4 |

- The typecheck passes too.
- `npm ci` needed `--engine-strict=false`, because `.npmrc` refuses the version.
- `scripts/Test-Node.ps1` doesn't work on Node 24: it passes the folder `test`, which Node 24 counts as one failing test ([first run](https://github.com/exones/braid/actions/runs/51489347142)). The run named `test/**/*.test.ts` instead.
- Not run on Node 24: the Pester suites, the package proof and the installer.

## Docs

- Updated: `docs/cli.md` (exit codes), `docs/development.md` (the check, the module counts).
- Unchanged, still true: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/decisions.md` (nothing decided by the user), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the help text.

## Open

- `first run (macos-latest)` on this PR was cancelled with no steps: it got no runner.

For later items:
- Widening `engines` to Node 24 looks possible on the test result; it needs `Test-Node.ps1` to name the test files, and the toolchain scripts and Pester suites checked on 24. A decision for the PM.

Needs the user: none

## Impact

- components: the `braid` CLI stops on every command on an unsupported Node.js, including the board service.
- install: an install on an unsupported Node.js now fails at the installer's `braid --version` check with this line.
- upgrade: a machine that ran braid on Node 22 or 24 stops working until it has Node 26.13 or newer.
- docs: the line and its exit code in `docs/cli.md`.

## Verified

- Node 18, 22, 24 print the one line and exit 1 for `--version`, `list`, `board`: the `node floor` jobs of [First run](https://github.com/exones/braid/actions/runs/51489322179) on f88e3695.
- The same job fails on the code before the change (7b21ddc5): [run](https://github.com/exones/braid/actions/runs/51489347142). Node 22 and 24 listed the braids and started the board; Node 18 printed nothing and exited 0.
- On Node 26 nothing changes: [CI](https://github.com/exones/braid/actions/runs/51489322143) on f88e3695, both `verify` checks green. Ubuntu: 2117 tests, 2113 pass, 0 fail, 4 skipped, Pester 173 passed. Windows: 2117 tests, 2116 pass, 0 fail, 1 skipped, Pester 175 passed.
- The worker gate (`npm run typecheck`) passes: it ran inside both `verify` jobs.
- `first run` on Ubuntu and Windows (Node 26) passes, in the same First run.
- The Node 24 counts: the job logs of the linked run.
- The throwaway branch is deleted: `git ls-remote --heads origin 'tmp/0100*'` printed nothing.

## Assumed or not checked

- Not run locally: the worker gate and any test, by the PM's temporary rule for this machine.
- inferred: the board service stops with the line on an unsupported Node.js, because it runs `dist/cli.js`; no service was run.
- inferred: the installer's failure on an unsupported Node.js, from its `braid --version` check; not run.
- Node versions older than 18 and 27 or newer were not run; 27.0.0 is covered by the unit test of the range only.
