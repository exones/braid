`scripts/Install-Skills.ps1` now stops only the installed board's own tree. Before, it took any process whose parent id matched the board's, and Windows reuses ids.

- The process table carries each process's creation time (`Win32_Process.CreationDate`; `Get-Process` `StartTime` elsewhere). A child counts only if its time is known and not earlier than its parent's, at every level.
- Right before each stop the process is read again by id; it is stopped only if the creation time is the same.
- A board, or a child, whose creation time can't be read is left running. The output names it, along with processes that were gone, were no longer the same, or whose stop failed (`Stop-Process` now runs with `-ErrorAction Stop`).
- A serving board is `board` followed only by the options of a serving run. `--url`, `--help`, `service` and anything unknown are waited for. A test reads the flag list in `src/commands/board.ts`, so a new flag missing from the script fails.
- `docs/board.md` updated. `docs/development.md` and `docs/getting-started.md` don't describe the stop and stay true. The script's header comment is updated.

Anything open: the script's real `Stop-Process` call was not run (never on this machine); the tests replace it.

Decisions: an unknown option after `board` counts as not serving, because "when in doubt, don't stop". A new serving option with a value (like `--port`) has to be added to the script by hand: the guard test covers only the valueless flags.
For later items: none
Needs the user: none

## Impact

- install: `Install-Skills.ps1` leaves running any process it can't prove is the board's own, so a failed `npm install -g` names it instead. The `-ProcessListCommand` seam also takes `Created`, and a `-ProcessStopCommand` that throws counts as a failed stop. Only the Pester suite uses the seams (`rg -n "ProcessListCommand|ProcessStopCommand"`: the script and `test/pester/Install-Skills.Tests.ps1`).
- docs: the installer's stop in `docs/board.md`.

## Verified

- Installer suite with the change: `braid gate -- pwsh -File scripts/Test-Pester.ps1 -Path test/pester/Install-Skills.Tests.ps1`: Tests Passed: 54, Failed: 0.
- The new tests fail on the old script: the same suite copied to a scratch folder and pointed at `HEAD`'s script before the change: Passed 42, Failed 12. The failures are the reused-id (first and deeper level), unreadable-time, re-check, failed-stop, `board --url`, `--help`, `--later-option` and `--demo-url` cases, plus one repository test that fails only because the copy runs outside the repository.
- Docs gate: `braid gate -- pwsh -File scripts/Test-DocsGate.ps1`: `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=3060`.
- The real process list gives creation times here: the script's `Get-ProcessTable` alone, read-only: 984 processes, 984 with a creation time; its own process read again by id had the same time.

## Assumed or not checked

- inferred: on Linux `StartTime` reads the same twice within one `pwsh` run; CI's Ubuntu job runs only made-up tables.
- assumed: the full suite passes; CI runs it.
