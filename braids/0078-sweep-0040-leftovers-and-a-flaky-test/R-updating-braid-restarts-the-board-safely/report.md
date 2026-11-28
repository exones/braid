# Report: 0078/R

## What changed

- `braid board service stop` and `start` (`--if-installed`; off Windows they point to the systemd recipe). `stop` disables the `braid board` task, ends its run and waits for the port; `start` enables it, runs it and prints `http://127.0.0.1:<port>/`. `restart` now enables the task first, so it also recovers a stopped one.
- `scripts/Install-Skills.ps1` is the one update sequence: stop, `npm ci`, build, pack, global install, version and exit-code checks, skills, start. The first failing step stops it with the step and its output; the board is not started, and a second line says how to recover.
- An installed `braid` that can't stop the task (missing, broken, or older than `stop`, as every install is on its first update) is retried with the freshly built `dist/cli.js` just before `npm install -g`.
- Docs: `docs/cli.md`, the help line, `docs/board.md` ("Updating", with the by-hand order for a linked checkout), `docs/getting-started.md`, D95 in `docs/decisions.md` with its former wording and a log line in `docs/decisions-history.md`.

## Why

Ending the task is not enough: its 5-minute repetition would start the board again during an install, so `stop` disables it. A stopped task also stays stopped at logon, so a half-built install is never started.

The script already builds in a temporary folder, so its own `npm ci` never touches a linked checkout; the `EPERM` of a by-hand `npm ci` in such a checkout is what `stop` and `start` are for, as `docs/board.md` says.

## Validation

- `node --test test/board-service.test.ts`: 18 passed (fake `schtasks`).
- `Invoke-Pester test/pester/Install-Skills.Tests.ps1`: 25 passed (stub npm and braid, temporary targets): the order of steps, a failing `ci`, `run build` and `install -g` never start the board, a failed start, and the fallback stop.
- Gate `npm run verify`: passed, 956 tests, 955 passed, 1 skipped, 0 failed. The docs gate was run again after the last decisions edit: passed.
- One throwaway scheduled task with its own name (`braid-probe-0078R-…`, `cmd /c exit 0`, deleted after) showed that `schtasks /change /disable` and `/enable` need no password or administrator, that a disabled task refuses `/run`, and that its status reads `Disabled`. The `braid board` task was not touched and nothing was installed globally.
- Not tried live: `stop`, `start` and the update against the real board.

Decisions: install output prints the board address without its token, because it lands in agent logs; `braid board --url` prints the tokened one. The order is kept as briefed (stop before `npm ci`), with the fallback stop only for a braid that can't. A held port makes `stop` exit 1, as `restart` does.
For later items: none
Needs the user: none
