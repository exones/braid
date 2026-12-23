# 0192/C: Local test runs give way to other work

PR #730, into the braid branch. Final code at 795e8fb.

## What changed

- `scripts/Test-Node.ps1`, outside CI: the run and everything it starts have a low priority. On Windows the script lowers its own priority class to below normal (never raises it) and restores it afterwards; `node` and its children inherit it. On Linux `node` starts through `nice -n 10`, which replaces itself with `node`. No extra process stays running.
- Outside CI at most 6 test files run at once, half the cores under 12. With `CI` set, priority and concurrency are untouched.
- A named test file that doesn't exist, or a pattern that matches no file, stops the run before any test starts, in CI too, naming it. An argument without a leading `-` counts as a file or pattern unless it follows an option in the script's list of those that take a value (the test runner's and the common runtime ones of Node 26); for another option write `--option=value`.
- A pattern (`*`, `**`, `?`, `[…]`, `{…}`) is matched with Node's `fs.globSync` in one short `node` run, and Node gets the matched files. Leaving it to Node doesn't work: `node --test` exits 0 when a pattern matches nothing (read in Node 26.13's `createTestFileList`), and on Linux PowerShell expands `*` itself first, `**` as one folder level (read in PowerShell 7.6's `NativeCommandParameterBinder`).
- A matching pattern now runs only what it matches. Before, it also ran every suite.
- `test/pester/Test-Node.Tests.ps1`: 20 new tests.
- `docs/development.md`, decision D0192.3 (and D-gate-slots' half-the-cores sentence), and the warning removed from `BRAID.md`.

## Why

Several agents share one computer. The one test file an agent may run locally should not slow down everything else (the user, 2026-12-23), and a mistyped name must not start every suite.

## Docs

- Updated: `docs/development.md` (the warning; the half-the-cores sentences; new section "A local run gives way"), `docs/decisions.md`, `docs/decisions-history.md`, `BRAID.md` (the warning only).
- Checked and unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md` (its `braid gate -- npm run test -- test/gate.test.ts` still holds), `docs/board.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI help text (no CLI change).

## One gate slot or two

The slot count is not changed here. Sources: **code** (read in this checkout), **CI** (run 51434134860), **earlier record**, **inferred**, **assumed**.

What `braid gate` runs:

- In this repository (code: `BRAID.md`, `docs/development.md`): the worker gate, `npm run typecheck`, two `tsc` runs one after the other; and, when tests are allowed, one test file (`braid gate -- npm run test -- test/<file>`). The braid gate is `none`. The type check took about 2 s on each CI runner (CI: log timestamps). Its time on this computer is not measured.
- In other projects (code: `braid-worker`, "Run gates under a gate slot"): their own `BRAID.md` gate, and any other full test suite or build. It can be minutes long. In this repository before D0192.2 the quick gate took about 2 minutes for a leaf module and 8 to 10 for a hub on a loaded machine (earlier record: 0087/C in `docs/development.md`).

How long a run waits (code: `src/commands/gate.ts`):

- With one slot, a run waits for the rest of the running gate. With two, only when both slots are held.
- A wait ends after 10 minutes with exit 75 and nothing started; the run is then repeated. There is no queue: a freed slot goes to whichever waiter asks next, each asking once a second. With one slot and several waiters, one of them can lose repeatedly (inferred).
- A type check of seconds behind another project's long gate would, with one slot, wait as long as that gate, and past 10 minutes get exit 75 and have to start again (inferred from the code; how often other projects' gates exceed 10 minutes is not known).

Processes (code and inferred; none counted on this computer):

- One test file under `braid gate` on Windows: `braid gate` (node), `cmd.exe`, npm (node), npm's script shell, `pwsh`, the `node --test` runner, one `node` for the file, plus what the file itself starts. `braid gate`, its `cmd.exe` and `pwsh` are read in the code; npm's shell and node's one-process-per-file default are assumed from npm's and Node's behaviour. On Linux there is no `cmd.exe`, and `nice` turns into `node`.
- A run of 6 files: the runner and up to 6 file processes at once, each with its own children. 88 of 185 test files import `node:child_process` (code, `rg -l`), so some start many short-lived processes; how many is not counted.
- Fewer files at once (6 here instead of 12, the 12 from the brief) halves the file processes and their children alive at once. The total started over a full run is the same, spread over a longer time (inferred).
- A waiting `braid gate` adds one idle `node` process and starts nothing on Linux. On Windows, only when the holder's `braid gate` and shell are dead, each waiter asks `powershell.exe` for the shell's children once, and again every 30 seconds while that fails (code: `orphansOf`).

For the recommendation (inferred): the type check is seconds long, but the one test file an agent runs under `braid gate --` can hold a slot for minutes, and so can another project's gate. With one slot, a type check or another test file waits behind either of these; with two it waits only when both are held. What one slot would add is that two test runs never go at once, which the low priority and the cap of 6 files now make less harmful (not measured). Keep two, unless two long runs at once still make the computer slow.

## Validation

See Verified. `npm run test` had no tests of its own before; the exit-code and temp-folder test is new. A stopped run is not tested. It does not remove its temp folder, neither before nor after this change (`Remove-Item` comes after the `finally`); the `finally` restores the environment and now the priority.

For later items: "a slot whose braid gate was killed stays held while its command runs" (`test/gate.test.ts`) failed once on windows-latest (run 51441817516): the refusal listed the killed `braid gate` as the holder. This change doesn't touch it. Inferred: Windows still reported the killed process as running for a moment.

Needs the user: none. (`BRAID.md` changes by one removed warning, as the brief asked; it reaches `main` through the user's merge.)

## Impact

- components: `scripts/Test-Node.ps1`, used by `npm run test`, `npm run verify` (`Verify.ps1` calls it), `npm run verify:full` and CI. In CI only the check of names and patterns is new; `Verify.ps1` passes existing files or none, which go to `node` as before. Searched `rg -n "Test-Node|npm run test|test-concurrency"` outside `braids/` and `epics/`: the callers are `package.json` and `Verify.ps1`; `test/support/git-pin.ts` relies on the leak check, which is unchanged; the rest are docs.
- docs: a local test run's low priority, its limit of 6 files, patterns and the missing-file error.

## Verified

- The tests fail on both systems before the change: run 51433120954 (commit 4814da2, tests only), 5 failed on each: 6 at once on 32 cores (got 16), three missing-file cases (exit 0), low priority (got 0).
- Patterns with `**`, braces and `*` run exactly what they match; one matching nothing stops the run beside a named file; two options the review named keep their values: run 51441817516 (commit 795e8fb), on both systems.
- Low priority outside CI, unchanged with `CI` set, for the test file's process and a process it starts: run 51434134860, both systems.
- At most 6 files at once, fewer under 12 cores, none added in CI; missing files stop the run; options pass through; a failed run gives exit 1 and removes its temp folder: run 51441817516.
- CI full suite at 795e8fb (run 51441817516): ubuntu-latest green, Pester 193 passed, 0 failed, 2 skipped; node 2097 tests, 2093 passed, 0 failed, 4 skipped. windows-latest Pester 195 passed, 0 failed; node 2097 tests, 2095 passed, 1 failed, 1 skipped (the `gate.test.ts` case above). The run on the PR's head, after this report's commit, is the final proof.
- Worker gate: `npm run typecheck`, exit 0. The fix changed no file `tsc` checks, so it was not run again.

## Assumed or not checked

- assumed: the hosted Windows runner runs below normal. Inferred from run 51431294669 (the first priority test passed on the unchanged script) and run 51433120954 (it failed once the test set Normal first).
- not checked: any test or script run on this computer (tests are not allowed yet).
- open, waiting for the PM's word: the type check's duration on this computer.
- open, waiting for the PM's word: one test file under the new priority here (duration, and that the computer stays responsive).
- open, waiting for the PM's word: processes alive during one test file and during a run of 6.
- open, waiting for the PM's word: a wait behind a long gate with one and with two slots.
- assumed: processes a test leaves running keep the low priority.
- the comparison's other claims carry their source (code, CI, earlier record, inferred, assumed) where they are made.
