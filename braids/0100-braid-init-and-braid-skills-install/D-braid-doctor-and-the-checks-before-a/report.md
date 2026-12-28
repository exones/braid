# 0100/D: braid doctor and the checks before a start name what is missing

## What changed

- `src/braids/setup.ts` holds the one list of setup checks, each fine, missing or can't tell with one line on what to do: git; `gh` and its sign-in; a GitHub remote (another host is named; an Enterprise host is one `gh` is signed in to); T3 installed, 0.1.2 or newer, running; braid's T3 sign-in; a provider that can run; the skills and whether they are this braid's; a board (advice); BRAID.md complete; with a Claude provider the wait settings and a CLAUDE.md that reads the `## braid` section (both advice).
- `braid doctor` prints these first, then the leftovers and the disk as before. `--json` has both (`setup`, `projects[].setup`). Exit 1 when something needed is missing. Outside a repository it checks the computer.
- `braid launch` refuses before it changes anything when T3 is missing or too old, or BRAID.md has a placeholder (each call limited to 5 s; what can't be told never blocks). `braid board` prints the missing lines once it runs and starts anyway. `braid init` ends with them.
- A missing `t3` reads "T3 Code isn't installed, or `t3` isn't on PATH" with the install address, on Windows too, where `cmd.exe` used to report it as "T3 is not running".
- `braid doctor --all` goes on past a project whose BRAID.md can't be opened, with `--clean` too: a failed system call in the dry run is a warning on that project (leftover 2026-12-23-f9vi).
- `first-run.yml` runs `braid doctor` on the clean machines and expects exit 1, naming T3 and `gh auth login`.
- The `gh` sign-in is judged per host, for its active account: the remote's host in a project, github.com outside one, with no remote or with a local folder as remote. It reads can't tell when the host can't be known (an SSH alias, another host, a remote that can't be read) or can't be asked. An older `gh` without `--active` is asked again without it, where only success counts.
- "T3 isn't running" reads only on a refused connection; a skipped (unreadable or invalid) Claude `settings.json` reads can't tell; a quoted Windows `PATH` entry counts; a failing setup check doesn't end `braid board`.
- Joined with #778 (the faster commands): `braid launch` runs the setup check after the hold and programme-line refusals and before the limits check, one local `t3 --version` call ahead of #778's lookups; `braid doctor` carries both the setup checks and #778's failed dry run.

## Why

A stranger should read which tool is missing, not an error from deep inside. The CLI hands the checks to the commands, so each command stays small (`launch.ts` and `board.ts` also changed in #778) and existing tests run no check of this computer.

## Validation

The worker gate (`npm run typecheck`) passed. No test ran on this computer (the PM's rule): CI is the proof, green at 523bf7ee ([CI run](https://github.com/exones/braid/actions/runs/51613220845), [first run](https://github.com/exones/braid/actions/runs/51613220837)). The last commit after it changes only this item's folder in `braids/`.

An earlier head, fe62a56b ([CI run](https://github.com/exones/braid/actions/runs/51605686333)), failed 2 tests of `test/setup.test.ts`, both faults of the tests (a stand-in with no `gh` that still answered `gh auth status`; `checkBraids` asked instead of the `braid check` command).

Docs from BRAID.md `docs`: updated `docs/cli.md`, `docs/getting-started.md` and the help text in `src/cli.ts`. Unchanged: `README.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items:

- 0100/F (Docs): the new names to document are `braid doctor`'s setup checks and their states (`fine`, `missing`, `can't tell`), the exit code, the start lines `not ready:` and `advice:`, and the message "T3 Code isn't installed, or `t3` isn't on PATH". A requirements page can point to `braid doctor`.
- With an SSH-alias remote, a computer signed out of `gh` altogether is told by nothing that it is signed out (review suggestion).
- A `gh` without `--active` that says "not logged in" reads can't tell, not missing (review suggestion).
- The "doctor, status, check and the board agree" test doesn't check that `braid check` itself ran through, so a crash would read ready (review suggestion).

Needs the user: none

## Impact

- components: the `braid` CLI (`doctor` now exits 1 when something needed is missing; `launch` can refuse; `board` and `init` print more lines); the board shows the new T3 message. Shared: `t3RunnerWith` now gives a missing-command error on Windows (users: every T3 read and send, which already met it on Linux); `onPath` moved from `skills.ts` to `src/onpath.ts`. Three tests that expected the old message were updated.
- docs: `docs/cli.md`, `docs/getting-started.md`, the CLI help.
- client communication: the README is unchanged; no skill changed.

## Verified

- The types check, the worker gate: `npm run typecheck`, exit 0, last at the last commit that changes code.
- CI is green at 523bf7ee, all 10 checks: [CI run](https://github.com/exones/braid/actions/runs/51613220845), [first run](https://github.com/exones/braid/actions/runs/51613220837).
- Tests, 3001 in each `verify` job, 0 failed: `verify (ubuntu-latest)` and `verify node 24 (ubuntu-latest)` 2995 passed, 6 skipped; `verify (windows-latest)` 2998 passed, 3 skipped. Pester: 216 passed, 2 skipped on Ubuntu; 218 passed on Windows. All in run 51613220845.
- `test/setup.test.ts` passes there: each check present, missing and unreadable where it has that state (whether T3 is installed reads only fine or missing), `braid launch` changing nothing and not held by a slow `t3`, the four-way agreement on BRAID.md, `braid doctor --all` with and without `--clean` past a BRAID.md that is a folder, a `gh` without `--active` (a stand-in), and on Windows `t3RunnerWith` and a quoted `PATH` entry.
- Leftovers and disk space read as before: `test/doctor.test.ts` (0088/H's) is unchanged by this PR and passes in run 51613220845.
- `braid doctor` on the clean machines exits 1 and names T3 and `gh auth login`: the `first run` jobs on Ubuntu, Windows and macOS in run 51613220837.

## Assumed or not checked

- assumed: a real `gh auth status --active`, and a `gh` without it, behave as the stand-ins do (checked with `gh auth status --help` only).
- not checked: the checks against a real T3, a signed-in `gh`, the secret store and real skills folders (the PM's rule); only the clean machines, where T3 and the sign-in are missing.
- not checked: a real `braid clean` dry run on a BRAID.md that can't be opened (the test calls the same file read), or one the system refuses to open (EACCES).
- inferred: `gh auth status` offline is told apart from signed out by its message text.
- inferred: any HTTP answer at T3's address means T3 runs.
- not checked: a skills folder installed on purpose from another ref reads "not the ones of this braid" (that is what the check compares).
