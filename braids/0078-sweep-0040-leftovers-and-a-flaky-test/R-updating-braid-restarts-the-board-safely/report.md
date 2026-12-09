# Report: 0078/R

## What changed

- `braid board service stop` and `start` (`--if-installed`; off Windows they point to the systemd recipe). `stop` disables the `braid board` task, ends its run and waits for the port; `start` enables it, runs it and prints `http://127.0.0.1:<port>/`. `restart` enables the task first, so it also recovers a stopped one.
- `scripts/Install-Skills.ps1` is the one update sequence: stop, `npm ci`, build, pack, global install, version and exit-code checks, skills, start. The first failing step stops it with the step and its output; the board is not started, and a second line says whether it still runs (never stopped) or its task is disabled, with the two `schtasks` commands that start it with any braid. A notice right after the stop says the same, for an interrupted run, and a failed first stop's output is printed.
- An installed `braid` that can't stop the task (missing, broken, or older than `stop`, as every install is on its first update) is retried with the freshly built `dist/cli.js` just before `npm install -g`.
- A ref from before `stop` and `start` installs as before (install, then `restart --if-installed`). If the task had been disabled, the script enables it with `schtasks` first, since the older `restart` doesn't (test seam `-SchtasksCommand`).
- Docs: `docs/cli.md`, the help line, `docs/board.md` ("Updating", with the by-hand order for a linked checkout), `docs/getting-started.md`, D95 in `docs/decisions.md` with its former wording and a log line in `docs/decisions-history.md`.

## Why

Ending the task is not enough: its 5-minute repetition would start the board again during an install, so `stop` disables it. A stopped task also stays stopped at logon, so a half-built install is never started.

The script already builds in a temporary folder, so its own `npm ci` never touches a linked checkout; the `EPERM` of a by-hand `npm ci` in such a checkout is what `stop` and `start` are for, as `docs/board.md` says.

## Validation

- `node --test test/board-service.test.ts`: 18 passed (fake `schtasks`).
- `Invoke-Pester test/pester/Install-Skills.Tests.ps1`: 32 passed (stub npm, braid and schtasks, temporary targets): the order of steps; failing `ci`, `run build`, `pack`, `install -g`, version and exit-code checks never start the board and name the recovery; a braid without `stop` leaves the board running; a failed first stop keeps its output; a ref without `stop`; a rollback enables before restarting; a failed start.
- Gate `npm run verify` after the review fixes: passed, 956 tests, 955 passed, 1 skipped, 0 failed.
- One throwaway scheduled task with its own name (`braid-probe-0078R-…`, `cmd /c exit 0`, deleted after) showed that `schtasks /change /disable` and `/enable` need no password or administrator, that a disabled task refuses `/run`, and that its status reads `Disabled`. The `braid board` task was not touched and nothing was installed globally.
- Not tried live: `stop`, `start` and the update against the real board.

Decisions: install output prints the board address without its token, because it lands in agent logs; `braid board --url` prints the tokened one. The order is kept as briefed (stop before `npm ci`), with the fallback stop only for a braid that can't. A held port makes `stop` exit 1, as `restart` does. After the review: recovery lines name the `schtasks` commands, which work with any installed braid; a ref without `stop` falls back to install and restart, with a `schtasks` enable first for a disabled task.
For later items: none
Needs the user: none
