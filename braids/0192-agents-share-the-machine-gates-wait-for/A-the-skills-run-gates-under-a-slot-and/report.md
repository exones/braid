The braid skills now send a worker's gate through `braid gate`, and hold one rule for stopping processes: only what you started, by its id. The user asked for these edits (silly-river-5s8y).

What changed:

- **braid-worker, "Work"**, two new lines. The first: `braid gate` for `BRAID.md`'s worker gate, `braid gate --braid` for its braid gate (a coordinator is sent here too), `braid gate -- <command>` for one command, not a shell line: a gate with arguments, another full test suite or build; every `--` quoted in PowerShell; 10 more minutes in the time limit for the wait, never past the 30-minute ceiling; exit 75 with "no gate slot" means nothing started, so run it again. The second: stop only a process you started, by its id, never by name, pattern or path.
- **braid, braid-reviewer, braid-researcher, braid-pm:** the pointer each already had to braid-worker's "Work" now also names gate slots and stopping processes. The rules themselves stand only in braid-worker.
- **No skill got longer.** The words came from repeats: in braid-worker the "Don't poll" line's restatement of "Wait once" and of Deliver step 3, a second description of sending output to a file, the second naming of `gate.worker`, a second reason about re-read context, and a repeated "when your coordinator asks"; in braid-reviewer two sentences on when to run code, now one; in braid the second "no progress polling"; in braid-researcher and braid-pm a summary of the rules they point to.

Docs: updated `docs/cli.md` (quote every `--` in PowerShell), `docs/getting-started.md` (the skills run the gate this way), `docs/roadmap.md` (no longer "Not built"), `docs/decisions.md` (D-gate-slots, D0192.1) and `docs/decisions-history.md`. Checked and unchanged, still true: `README.md`, `docs/development.md` and `docs/board.md` on `braid gate`, and the CLI's help text. `docs/autonomy.md`, `docs/braids-format.md` and `docs/npm-distribution.md` don't mention it.

For later items: the usage line in `src/commands/gate.ts` says to quote "the '--'" in PowerShell; "every '--'" would also cover the second one in `braid gate -- npm run verify -- -Tests <files>`. None other beyond those in the braid's own report.
Needs the user: process: the PR changes the text of five skills, which the user asked for (silly-river-5s8y) and merges with the braid.

## Impact

- components: the skills braid, braid-worker, braid-reviewer, braid-researcher and braid-pm, for every project on a machine they are installed on. Searched `.agents/skills` for "gate", "kill", "process" and links to braid-worker's "Work": no other skill text runs a gate or stops processes against the new lines.
- install: the new text needs a `braid` that knows `braid gate --`. `scripts/Install-Skills.ps1` installs the CLI and the skills together; with `-SkipCli` and an older CLI, `braid gate -- <command>` is a usage error.
- docs: the five files above.
- client communication: after the merge into `main` and the install, running coordinators and PMs get the news. A project whose gate command takes a machine-wide lock of its own can then drop it (the braid's report, for later items).

## Verified

- This story's gate, run as the new text says, with the built CLI, Node.js by its real path and a temporary home: `node dist/cli.js gate -- npm run verify -- -Tests test/gate.test.ts,test/banned-words.test.ts,test/launch.test.ts`: exit 0 in 9 min 56 s on a loaded machine; tests 46, pass 45, fail 0, skipped 1 (the SIGTERM test, not for Windows). `braid gate` made its `.braid` folder in the temporary home and left no slot file behind.
- The test set: the picker suggested no test, typecheck or build, because only docs changed. Added: the gate's own tests (the text describes them), `banned-words` (it scans the repository's text) and `launch` (its messages name skill files). CI runs them all.
- After the review's wording fixes (docs only), the docs gate, typecheck, build and `test/banned-words.test.ts`, the one test that reads the changed files, run the same way: exit 0 in 2 min 49 s; tests 5, pass 5, fail 0, skipped 0.
- `rg -n "by its id" .agents/skills` finds one line, in braid-worker.
- `wc -w` of each `SKILL.md`, base 65fa4db9 against this PR: braid 8375, 8374; braid-worker 3229, 3227; braid-reviewer 1603, 1602; braid-researcher 985, 981; braid-pm 4990, 4987.

- Where PowerShell runs a script shaped like npm's `braid.ps1`, which passes `$args` on, `gate '--' npm run verify -- -Tests a,b` arrives without the second `--`; with both quoted, both arrive (run in pwsh with a stand-in script that prints its arguments). Through `node` directly both bare ones arrive.

## Assumed or not checked

- inferred: a worker reads the lines as meant, exit 75 included: no fresh agent was given the new text; this gate got its slot at once.
- inferred: with the full 10-minute wait, 20 minutes are left under the ceiling: twice the 8 to 10 minutes of the slowest quick gate `BRAID.md` names.
