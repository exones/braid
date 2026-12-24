# 0100/D: braid doctor and the checks before a start name what is missing

## What changed

- `src/braids/setup.ts` holds the one list of setup checks, each fine, missing or can't tell with one line on what to do: git; `gh` and its sign-in; a GitHub remote (another host is named; an Enterprise host is one `gh` is signed in to); T3 installed, 0.1.2 or newer, running; braid's T3 sign-in; a provider that can run; the skills and whether they are this braid's; a board (advice); BRAID.md complete; with a Claude provider the wait settings and a CLAUDE.md that reads the `## braid` section (both advice).
- `braid doctor` prints these first, then the leftovers and the disk as before. `--json` has both (`setup`, `projects[].setup`). Exit 1 when something needed is missing. Outside a repository it checks the computer.
- `braid launch` refuses before it changes anything when T3 is missing or too old, or BRAID.md has a placeholder (each call limited to 5 s; what can't be told never blocks). `braid board` prints the missing lines once it runs and starts anyway. `braid init` ends with them.
- A missing `t3` reads "T3 Code isn't installed, or `t3` isn't on PATH" with the install address, on Windows too, where `cmd.exe` used to report it as "T3 is not running".
- `braid doctor --all` goes on past a project whose BRAID.md can't be opened, with `--clean` too: a failed system call in the dry run is a warning on that project (leftover 2026-12-23-f9vi).
- `first-run.yml` runs `braid doctor` on the clean machines and expects exit 1, naming T3 and `gh auth login`.

- After review: the `gh` sign-in is judged for the remote's host and its active account only (`gh auth status --active`; an older `gh` without it is asked again without it, where only success counts and anything else reads can't tell), and reads can't tell when that host can't be known (an SSH alias, another host, a remote that can't be read), never judged on github.com; "T3 isn't running" only on a refused connection; a skipped (unreadable or invalid) Claude `settings.json` reads can't tell; a quoted Windows `PATH` entry counts; a failing setup check no longer ends `braid board`.

## Why

A stranger should read which tool is missing, not an error from deep inside. The CLI hands the checks to the commands, so each command stays small (`launch.ts` and `board.ts` also change in #778) and existing tests run no check of this computer.

## Validation

`npm run typecheck` passed. No test ran on this computer (the PM's rule): CI is the proof.

CI at fe62a56b, the last head it ran ([CI run](https://github.com/exones/braid/actions/runs/51605686333), [first run](https://github.com/exones/braid/actions/runs/51605686435)): `first run` passed on Ubuntu, Windows and macOS and the `node floor` jobs passed; `verify (windows-latest)` passed 2821 of 2826 tests and failed 2, the Ubuntu `verify` jobs failed the same 2 of `test/setup.test.ts` (2818 of 2826 passed). Both were faults of the tests (a stand-in with no `gh` that still answered `gh auth status`; `checkBraids` asked instead of the `braid check` command), fixed since. The head after that, which merges the braid branch with #778, has not run yet.

Docs from BRAID.md `docs`: updated `docs/cli.md`, `docs/getting-started.md` and the help text in `src/cli.ts`. Unchanged: `README.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items:

- 0100/F (Docs): the new names to document are `braid doctor`'s setup checks and their states (`fine`, `missing`, `can't tell`), the exit code, the start lines `not ready:` and `advice:`, and the message "T3 Code isn't installed, or `t3` isn't on PATH". A requirements page can point to `braid doctor`.

Needs the user: none

## Impact

- components: the `braid` CLI (`doctor` now exits 1 when something needed is missing; `launch` can refuse; `board` and `init` print more lines); the board shows the new T3 message. Shared: `t3RunnerWith` now gives a missing-command error on Windows (users: every T3 read and send, which already met it on Linux); `onPath` moved from `skills.ts` to `src/onpath.ts`. Three tests that expected the old message were updated.
- docs: `docs/cli.md`, `docs/getting-started.md`, the CLI help.
- client communication: the README is unchanged; no skill changed.

## Verified

- The types check: `npm run typecheck`, exit 0, also after the merge of the braid branch.
- `braid doctor` on the clean machines exits 1 and names T3 and `gh auth login`, at fe62a56b: the `first run` jobs of [run 51605686435](https://github.com/exones/braid/actions/runs/51605686435).
- The Windows tests of `t3RunnerWith` and of a quoted `PATH` entry pass, at fe62a56b: `verify (windows-latest)` in [run 51605686333](https://github.com/exones/braid/actions/runs/51605686333).

## Assumed or not checked

- assumed: the two corrected tests, the `braid doctor --all --clean` test and the merged code pass; CI has not run this head.
- assumed: `gh auth status --active` behaves as its help says (checked with `gh auth status --help` only).
- not checked: the checks against the real T3, `gh`, secret store and skills folders (the PM's rule).
- inferred: `gh auth status` offline is told apart from signed out by its message text.
- inferred: any HTTP answer at T3's address means T3 runs.
- not checked: a skills folder installed on purpose from another ref reads "not the ones of this braid" (that is what the check compares).
