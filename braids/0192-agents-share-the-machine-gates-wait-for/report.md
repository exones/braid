Agents on one computer now take turns with their gates, and the skills tell every agent to use that and to stop only processes it started. This repository's own test runs moved to CI, and one that does run locally gives way to other work. Four parts:

- **The code**, already in `main` with the early PR #685: `braid gate` runs at most two gates at once on the machine, across projects; the others wait and name who holds the gate slots.
- **The skill lines**, 0192/A (The skills run gates under a slot and stop only their own processes, PR #707), in `main` since the early PR #720: braid-worker sends the gate, and any other full test suite or build, through `braid gate`, says what exit 75 means, and holds the one rule on stopping processes. The braid, braid-reviewer, braid-researcher and braid-pm skills point to it. No skill got longer. Its own report has the details.
- **The CI rule**, 0192/B (CI runs the test suites; this computer runs the type check, PR #716), also in `main` with PR #720: `BRAID.md` names the type check as the worker gate, and CI's full suite is the test proof. Its own report has the details.
- **Light local test runs**, 0192/C (Local test runs give way to other work, PR #730), which the final PR brings into `main`: outside CI a test run in this repository has a low priority and runs at most 6 test files at once, and a test file name that doesn't exist, or a pattern that matches nothing, stops the run before any test starts. Its own report has the details and compares one gate slot with two.

What changed in the code:

- **A gate slot is held until the command has ended.** The slot file also records the process id of the command `braid gate` started; the slot is taken over only when both are gone. Before, a `braid gate` that was killed freed its slot while its tests ran on. The list of holders then shows the command's id and says its `braid gate` is gone.
- **`braid gate -- <command>`** runs that command under a gate slot, at the root of the checkout, and passes its exit code through. On Windows a command with a double quote, a percent sign or a line break anywhere is refused with exit code 1 before anything runs or a slot is taken, and the error names the character and the way out: a script file. `cmd.exe` expands `%NAME:old=new%` whatever is escaped, and reads the arguments a batch file forwards a second time, so part of such a command could run as another one. A batch file that passes its arguments on with `call`, or that turns on delayed expansion, may still change them; `docs/cli.md` says so.
- **The wait ends** after 10 minutes with exit 75, the holders named again and nothing started.

On Windows the recorded id alone was not enough: killing `braid gate` ends the shell it started too, while the shell's own child, the real command, runs on. So there a dead shell's children that still run, and that started after the slot was taken, count as the command. A waiting run asks Windows for them once per dead shell, through `powershell.exe` (4 s on the loaded machine); without an answer (too slow, or failed) the slot stays held and that run asks again after 30 s. Only where there is no PowerShell does the slot count as free, as before this change. If the lookup fails every time, the slot stays held until its file is removed, and `docs/cli.md` says when and how to do that.

The command's id gets into the slot file through a temporary file and a rename, so no other run reads the file empty then.

Who gets a freed gate slot: whichever waiting run asks first, each once a second. No line is kept: a run that starts over after exit 75 has the same chance as the others and misses only a slot that frees and is taken between its two runs. Keeping places would need a file per waiting run and their cleanup.

Size: 147 added lines in `src/commands/gate.ts` where the brief expected about 60. The Windows lookup and handing arguments safely to cmd.exe are the difference.

Docs: updated `docs/cli.md` (the row, an example, exit code 75), `docs/development.md`, `docs/getting-started.md`, `docs/roadmap.md`, `docs/decisions.md` (D0192.1, and D-gate-slots changed), `docs/decisions-history.md` and the help line in `src/cli.ts`. Checked and unchanged, still true: the README's line and `docs/board.md`'s mention of `braid gate`. `docs/autonomy.md`, `docs/braids-format.md` and `docs/npm-distribution.md` don't mention it. With 0192/A, `docs/getting-started.md`, `docs/roadmap.md`, `docs/cli.md` and the decisions also say that the skills run gates this way.

Decisions: the user's, silly-river-5s8y: these two ideas are built, and the skills may call `braid gate`. The PM's, fancy-planet-azqo, A: on Windows a double quote, a percent sign or a line break anywhere in the command is refused, with Completion box 3 worded to match. The PM's, quick-bucket-gefo, A: two gate slots stay, to be looked at again after the measurements. The user's, snowy-island-zd4l: PR #720 merged. Mine: the words after `--` are one command, not a shell line; `--braid` together with `--` is a usage error.
For later items: (1) A project whose gate command takes a machine-wide lock of its own, everix4 for one, holds a gate slot while it waits for that lock; it can drop the lock from its `BRAID.md` once this version is installed (the PM passes it on). (2) Five leftovers are in the inbox: 2026-12-23-nr0a (the gate test for a killed `braid gate` can fail on Windows), 2026-12-23-4rgt (an old slot file can linger in the second gate slot), 2026-12-23-gwr3 (delayed expansion turned on for the whole machine), 2026-12-23-ps73 (the board's Wake message loses some characters of an answer) and 2026-12-23-i3qt (plainer words for quoting every `--` in PowerShell).
Needs the user: process: the final PR removes one warning from `BRAID.md` (a wrong test file name used to run every test; now it stops the run); its merge into `main` is needed. The skill, `AGENTS.md` and other `BRAID.md` changes went in with PR #720, merged at the user's request.

## Impact

- components: the skills braid, braid-worker, braid-reviewer, braid-researcher and braid-pm (0192/A), for every project on a machine they are installed on; handled in PR #707.
- components: the `braid` CLI, `braid gate` only. `takeOverStale` in `src/braids/state.ts` is used as before and unchanged.
- data: the slot files `~/.braid/gate-1.lock` and `gate-2.lock` get an optional field, `command`. Their only reader and writer is `src/commands/gate.ts` (searched `src`, `test`, `scripts`, `docs` and the skills for `gate-[12].lock` and `commands/gate`: `src/cli.ts` calls it, `test/gate.test.ts` tests it, `docs/cli.md` describes it).
- upgrade: a slot file without the field reads as before. While an older `braid gate` still runs next to a new one, the older one frees a killed gate's slot as it did before.
- install: the new skill text needs a `braid` that knows `braid gate --`. `scripts/Install-Skills.ps1` installs both together; with `-SkipCli` and an older CLI, `braid gate -- <command>` is a usage error.
- client communication: after the merge and the install, running coordinators and PMs hear the skill news; owner: the PM.
- components: `scripts/Test-Node.ps1`, used by `npm run test`, `npm run verify`, `npm run verify:full` and CI; in CI only the check of named files is new. Handled in PR #730.
- docs: the new `--` form, the 10-minute limit and exit code 75, in the files above.

## Verified

- The skill lines: the rule on stopping processes stands once (`rg -n "by its id" .agents/skills`), no skill file is longer than before (`wc -w`), and a gate run as the new text says passed: the report of 0192/A, and its review at 40e1beee on PR #707.
- Agents leave test suites to CI here: `BRAID.md`, `AGENTS.md` and `docs/development.md` say so and `gate.worker` is `npm run typecheck`: PR #720, merged at 1e9e9577 with both checks green.
- A local test run has a low priority, runs at most 6 files at once and stops on a wrong name or an empty pattern: the Pester suite `test/pester/Test-Node.Tests.ps1`, passed on both systems (runs 51441817516 on Ubuntu and 51447108448 on Windows); the priority, limit and missing-file tests fail on the code before the change (run 51433120954). The report of 0192/C and its re-check on PR #730.
- At most two of six gates in two projects run at once, the four others name both holders, all exit 0: `test/gate.test.ts`, "six gates of two projects", passed. Known bad case, a scratch build with six slots: the test fails with 6 overlapping runs where 2 are expected (log, `Measured:` of 2026-12-23).
- A killed `braid gate` keeps its slot while its command runs, on Windows: "a slot whose braid gate was killed stays held", passed; on the code before the change it fails, exit 4 where 75 is expected (same log entry). The test isn't skipped on Ubuntu; the CI check `verify (ubuntu-latest)` on PR #685 is its proof there.
- `braid gate -- <command>` passes its arguments (spaces, empty, commas, `&` and every other printable character that isn't refused; on POSIX the refused ones too) and the exit code on: "runs that command under a slot", passed; on the code before the change it fails with a usage error. Through a real `npm run`: "npm passes on spaces, commas and &", passed.
- On Windows the same arguments arrive as given through a `.cmd` that forwards `%*`. A quote with `&` or `>`, a line break, `%OS:Windows=X%`, `%CMDCMDLINE:^=%` with `^&mkdir pwndir`, `100%` and a `%` in the program's name are each refused by name, with exit 1 while both slots are held (so before the look for a slot) and no file or folder created: "a batch file that forwards its arguments", passed. On 636acd8b both `%NAME:old=new%` cases still got through (the re-check on PR #685).
- Tried to break it on Windows: `node run/try-arguments.mjs dist/commands/gate.js`, exit 0. The 93 printable ASCII characters that aren't refused, alone and in all 8,649 pairs, as two arguments and joined, through node and through a `.cmd` that forwards `%*`: 2,188 commands with 57,846 arguments, 0 arrived changed, no file created. The 961 pairs of special characters each ran in a command of their own; the full set of pairs ran many to a command. On a build without the escapes the same script reports changed arguments (log, `Measured:` of 2026-12-23).
- A lookup that fails keeps the slot held and isn't repeated on the next poll: "a failed look for a killed gate's command", with a `powershell.exe` that fails, passed. It fails on the reviewed code, and with the 30 s pause set to 0 (exit 4 where 75 is expected).
- The wait ends with exit 75, holders named twice, slot files unchanged, nothing started: "the wait for a slot ends", with the limit shortened to 1.2 s, passed. On the code before the change it fails, but on the unknown `--` form, not on the endless wait.
- `braid gate --` without a command is a usage error that takes no slot: the test of that name, passed. It passes on the old code too, which knew no `--`.
- On Windows the shell dies with a killed parent while its child runs on: log, `Found:` of 2026-12-23 (first).
- The worker gate, run under a gate slot with the built CLI and a temporary home: `node dist/cli.js gate -- npm run verify -- -Tests test/gate.test.ts,test/cli.test.ts,test/quiet-warnings.test.ts`: exit 0 in 1 min 51 s, on the tree with `origin/main` (1973dc6a) merged in; tests 23, pass 22, fail 0, skipped 1 (the SIGTERM test, not for Windows).
- The local test set: the picker suggested every test, because `src/cli.ts` is shared. Only a help line changed there, so I ran the gate's own tests and the two files that check the help and start the CLI, and dropped the rest; CI runs them all.

## Assumed or not checked

- inferred: agents read the new skill lines as meant, exit 75 included; no fresh agent was given the text, and the one gate run under it got its gate slot at once.
- open, waiting for the PM's word: measurements on the shared computer: the type check's time, one test file at low priority, the processes it starts, and waits with one and with two gate slots (the report of 0192/C).
- not checked: the one-file test command in `BRAID.md` on the shared computer; local tests are stopped there.
- assumed: two gate slots also suit a smaller computer; none was measured (from the brief).
- inferred: Ctrl+C still reaches a command given after `--` as it reaches the gate in `BRAID.md`: it is started in the same console or process group; not tried by hand.
- inferred: the slot file is never read empty while the command's id is added: by the rename; no test races it.
- inferred: a wait of the full 10 minutes ends as the shortened one does: only the number differs.
