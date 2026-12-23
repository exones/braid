`braid gate` now shares the machine the way the brief asks. This PR has the code, its tests and the docs that describe the code. **Still to come:** the skill lines (the worker runs its gate through `braid gate`, exit 75, the rule to stop only a process you started, and the pointers to it), which wait for 0093/A (Skills, tree and test keep personal data out). Their three Completion boxes are open: the braid-worker text, no skill file longer, and a worker following the new text.

What changed:

- **A gate slot is held until the command has ended.** The slot file also records the process id of the command `braid gate` started; the slot is taken over only when both are gone. Before, a `braid gate` that was killed freed its slot while its tests ran on. The list of holders then shows the command's id and says its `braid gate` is gone.
- **`braid gate -- <command>`** runs that command under a gate slot, at the root of the checkout, with its arguments and exit code unchanged.
- **The wait ends** after 10 minutes with exit 75, the holders named again and nothing started.

On Windows the recorded id alone was not enough: killing `braid gate` ends the shell it started too, while the shell's own child, the real command, runs on. So there a dead shell's children that still run, and that started after the slot was taken, count as the command. A waiting run asks Windows for them once per dead shell, through `powershell.exe` (4 s on the loaded machine); if that times out the slot stays held and the next try asks again, and if PowerShell can't run at all the slot counts as free, as before this change.

Who gets a freed gate slot: whichever waiting run asks first, each once a second. No line is kept: a run that starts over after exit 75 has the same chance as the others and misses only a slot that frees and is taken between its two runs. Keeping places would need a file per waiting run and their cleanup.

Size: about 115 added lines in `src/commands/gate.ts` where the brief expected about 60. The Windows case and passing arguments unchanged through cmd.exe are the difference.

Docs: updated `docs/cli.md` (the row, an example, exit code 75), `docs/development.md`, `docs/getting-started.md`, `docs/roadmap.md`, `docs/decisions.md` (D0192.1, and D-gate-slots changed), `docs/decisions-history.md` and the help line in `src/cli.ts`. Checked and unchanged, still true: the README's line and `docs/board.md`'s mention of `braid gate`. `docs/autonomy.md`, `docs/braids-format.md` and `docs/npm-distribution.md` don't mention it. No doc says the skills call `braid gate` already.

Decisions: the user's, silly-river-5s8y: these two ideas are built, and the skills may call `braid gate`. Mine: the words after `--` are one command, not a shell line, so arguments arrive unchanged; `--braid` together with `--` is a usage error.
For later items: (1) the skill lines of this story, after 0093/A is in `main`; `docs/getting-started.md` ("run by hand"), `docs/roadmap.md` ("Not built: the skills running the gate") and D-gate-slots ("No skill calls `braid gate` yet") change with them. (2) A project whose gate command takes a machine-wide lock of its own, everix4 for one, holds a gate slot while it waits for that lock; it can drop the lock from its `BRAID.md` once this version is installed. (3) npm's `braid.ps1` drops a bare `--` in PowerShell, so there it is written `'--'`; the usage error and `docs/cli.md` say so. `braid.cmd` and POSIX shells are not affected.
Needs the user: none

## Impact

- components: the `braid` CLI, `braid gate` only. `takeOverStale` in `src/braids/state.ts` is used as before and unchanged.
- data: the slot files `~/.braid/gate-1.lock` and `gate-2.lock` get an optional field, `command`. Their only reader and writer is `src/commands/gate.ts` (searched `src`, `test`, `scripts`, `docs` and the skills for `gate-[12].lock` and `commands/gate`: `src/cli.ts` calls it, `test/gate.test.ts` tests it, `docs/cli.md` describes it).
- upgrade: a slot file without the field reads as before. While an older `braid gate` still runs next to a new one, the older one frees a killed gate's slot as it did before.
- docs: the new `--` form, the 10-minute limit and exit code 75, in the files above.

## Verified

- At most two of six gates in two projects run at once, the four others name both holders, all exit 0: `test/gate.test.ts`, "six gates of two projects", passed. Known bad case, a scratch build with six slots: the test fails with 6 overlapping runs where 2 are expected (log, `Measured:` of 2026-12-23).
- A killed `braid gate` keeps its slot while its command runs, on Windows: "a slot whose braid gate was killed stays held", passed; on the code before the change it fails, exit 4 where 75 is expected (same log entry). The test isn't skipped on Ubuntu; the CI check `verify (ubuntu-latest)` on this PR is its proof there.
- `braid gate -- <command>` passes arguments (spaces, empty, quotes, `&|<>`, `%PATH%`, a trailing backslash) and the exit code through: "runs that command under a slot", passed; on the code before the change it fails with a usage error.
- The wait ends with exit 75, holders named twice, slot files unchanged, nothing started: "the wait for a slot ends", with the limit shortened to 1.2 s, passed. On the code before the change it fails, but on the unknown `--` form, not on the endless wait.
- `braid gate --` without a command is a usage error that takes no slot: the test of that name, passed. It passes on the old code too, which knew no `--`.
- On Windows the shell dies with a killed parent while its child runs on: log, `Found:` of 2026-12-23 (first).
- The worker gate, run under a gate slot with the built CLI and a temporary home: `node dist/cli.js gate -- npm run verify -- -Tests test/gate.test.ts,test/cli.test.ts,test/quiet-warnings.test.ts`: exit 0 in 1 min 23 s; tests 20, pass 19, fail 0, skipped 1 (the SIGTERM test, not for Windows).
- The local test set: the picker suggested every test, because `src/cli.ts` is shared. Only a help line changed there, so I ran the gate's own tests and the two files that check the help and start the CLI, and dropped the rest; CI runs them all.

## Assumed or not checked

- assumed: two gate slots also suit a smaller computer; none was measured (from the brief).
- inferred: Ctrl+C still reaches a command given after `--` as it reaches the gate in `BRAID.md`: it is started in the same console or process group; not tried by hand.
- inferred: a wait of the full 10 minutes ends as the shortened one does: only the number differs.
