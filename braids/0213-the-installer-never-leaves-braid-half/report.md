When a braid command still runs after `-WaitSeconds`, `scripts/Install-Skills.ps1` now stops before `npm install -g` with exit 1 instead of installing anyway. The message names each command and its process, says nothing was installed and the old braid is unchanged, and says to run the script again afterwards or with a longer `-WaitSeconds`. A board task that was enabled before the run is started again; a disabled one stays disabled; with no task nothing is said about a board.

Why: on 2026-12-27 installing anyway left the package folder without its `package.json`.

How it behaves:

- `braid board service stop` prints the same line for a task that was already disabled, so the script reads the task's definition (`schtasks /query /xml`, `<Settings><Enabled>false`) before stopping it.
- The task is started by the braid that stopped it: the installed one, or the freshly built one when the installed one couldn't stop it.
- A board started by hand from the installed CLI is still stopped before the wait, as before, and is not started again, also when the install then stops. Waiting first would instead have made the script wait for that board's own child commands.

Docs updated: the script's header comment (the paragraph on processes and the task after a failure), `docs/board.md` ("Updating" step 2 and the paragraph on failures), `docs/getting-started.md` ("Working on braid itself"), and D0213.1 in `docs/decisions.md`.

Decisions: the user, 2026-12-28 (bumpy-lemon-dc9f): stop when a command outlasts the wait. Mine: none beyond the behaviour above.
For later items: none
Needs the user: none

## Impact

- install: `scripts/Install-Skills.ps1` fails where it installed anyway; an update now needs the other braid commands to have ended (including long ones such as `braid wait`) or a longer `-WaitSeconds`. Its only other caller is the Pester suite and the docs (`rg -n "Install-Skills"`).

## Verified

- With a command still running at the deadline nothing is installed and the exit code isn't 0, and the tests fail without the change: with `scripts/Install-Skills.ps1` from 3a96503a, the new and changed tests gave `Tests Passed: 2, Failed: 6`; with the change they pass. The two that passed on the old script are the command that ends within the wait and the failed restart, whose assertion `Nothing was installed` was added after that run.
- The enabled, disabled, absent, built-braid and failed-restart board cases: `Invoke-Pester` filtered to `*outlasts*`: `Tests Passed: 5, Failed: 0`.
- The message's text: asserted in those tests and in the changed left-board tests.
- The whole file: `braid gate -- pwsh -NoProfile -File scripts/Test-Pester.ps1 -Path test/pester/Install-Skills.Tests.ps1`: `Passed: 79, Failed: 2, Skipped: 2`. The 2 failures were `leaves the same home as the script that copied the skills itself`: Volta's `node` installs itself into the test's scratch home on this computer. Both pass with the real `node` first on `PATH` (`Passed: 2, Failed: 0`, 379 files and folders equal).
- A disabled task's definition holds `<Enabled>false</Enabled>` in `<Settings>`: `schtasks /query /tn <an already disabled Windows task> /xml` on this computer.
- Type check: `braid gate`, exit 0.

## Assumed or not checked

- inferred: the braid board task's own definition shows a disable the same way as the Windows task read above; no task was created or changed to check it.
- assumed: the full suites pass on Ubuntu and Windows; CI runs them.
