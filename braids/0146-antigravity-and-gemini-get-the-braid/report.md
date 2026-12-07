# 0146 report

## What changed

- `scripts/Install-Skills.ps1` now installs by default into `~/.gemini/config/skills` (Antigravity), `~/.gemini/antigravity/skills` (older Antigravity) and `~/.gemini/skills` (Gemini CLI), next to the existing four, with `.braid-install.json`. `-Target` works as before. The home folder is taken from `USERPROFILE`, then `HOME`, then .NET's profile folder, so a test can point it at a temp folder (on Windows .NET ignores the environment).
- New switch `-ListTargets`: prints the default target folders and exits before any git, npm or file work, so it cannot install.
- New Pester test "lists the Antigravity and Gemini CLI folders among the default targets, under the home, without installing": runs `-ListTargets` with `USERPROFILE`/`HOME` set to a temp folder, asserts every target is under it, equals the seven expected folders, and that none was created.
- README.md and docs/getting-started.md name Antigravity and Gemini CLI and the folders.

## Live check (Antigravity, gemini-4-neon, thought_level low, worktree)

Child answer, quoted:

> Available agent skills: agy-customizations, antigravity-guide, braid, braid-experimenter, braid-idea, braid-pm, braid-researcher, braid-reviewer, braid-worker, conversations, run-workflow, swarm_monitor, swarm_pane
>
> braid-worker description: "Do one assigned braid item from its brief (a braid or strand id such as 0012 or 0012/A) - implement it, run the project's gate, open a PR into the base branch, and end the run with the report. Use when you have been given a braid or strand id by a braid coordinator; not for planning or reviewing."

It lists all seven braid skills. Caveat: the child's worktree is of this repository, whose `.agents/skills/` Antigravity reads, and the child cited that workspace path for braid-worker. So this shows Antigravity agents see the braid skills; it does not show which global folder it reads (the PM's stopgap copies are in all three).

## Validation

The new test cannot pass on the old installer and cannot install with it: the old script (`897e2c2e`) run as `old-installer.ps1 -ListTargets` with a temp home exits 1 with `A parameter cannot be found that matches parameter name 'ListTargets'` at parameter binding, before any code runs (the temp home held only pwsh's own `AppData`). The earlier "fails before" run was unsafe; see Surprises.

## Docs checked

Updated: README.md, docs/getting-started.md. Unchanged (no install-target mention): docs/cli.md, docs/board.md, docs/autonomy.md, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md, CLI help.

## Surprises

Incident (found by the PM, fix round 1): to show the first version of the new test failing "before", I ran it against the old installer. That test ran the installer with no `-Target`, setting only `USERPROFILE`/`HOME` to a temp folder. The old installer took the home from .NET's `GetFolderPath('UserProfile')`, which on Windows ignores those variables, so it installed the Pester fixture repo (a skill `braid-demo` "v1" and a `braid` "coordinator") into the real `~/.claude`, `~/.codex`, `~/.cursor` and `~/.braid` skills and removed the real braid skills there as stale. Agents in other projects were broken for about 45 minutes until the PM reinstalled from main. Cause: I ran an installer test whose isolation I had not verified on the script under test. I should have read what the old script did with the home first.

Fix: the default-target test no longer installs at all (`-ListTargets`); every test of the installer in this repo (below) passes `-Target`.

Installer tests read (`rg Install-Skills` finds only `test/pester/Install-Skills.Tests.ps1`, plus a link mention in `scripts/Test-DocsGate.ps1` that runs nothing):
- Every `Invoke-Install` call (37 uses: -Force, -Ref variants, -Cli variants with stubbed npm/braid, the real-repo run at line 151) goes through the helper, which always passes `-Target` (two temp folders under `$TestDrive`) and `-RepositoryRoot`; no caller's `-Extra` contains `-Target`.
- The one other direct `pwsh` call is the new `-ListTargets` test, which writes nothing.
- No other test or script calls `Install-Skills.ps1`.

## For later items

- Usage, tracing and limits for Antigravity threads: not covered here (out of scope).
- If the global-folder question matters, repeat the live check from a project without `.agents/skills/`.

## Needs the user

none

## Impact

- install: `Install-Skills.ps1` writes three more default folders under `~/.gemini`, created when missing; the PM installs from main after the merge.
- docs: README.md and docs/getting-started.md.

## Verified

- Install suite: `scripts/Test-Pester.ps1 -Path test/pester/Install-Skills.Tests.ps1` exit 0, Tests Passed: 33, Failed: 0 (run once, after the code was read; includes the new `-ListTargets` test). Quick gate `npm run verify -- -Tests test/cli.test.ts` exit 0, docs-gate passed, 6 node tests pass, 0 fail.
- Quick gate: `npm run verify -- -Tests test/cli.test.ts` exit 0, docs-gate passed, node tests 6 pass / 0 fail.
- New test cannot run against the old installer: see Validation (parameter-binding error, nothing installed).
- Antigravity lists the braid skills: child answer above.

## Assumed or not checked

- Incident: an earlier run of this item's first new test against the old installer wrote the fixture skills into the real home and removed the real braid skills (cause above); the PM reinstalled. Nothing else was checked about what else it touched (`~/.gemini` folders were not created by it: it installed only the old four defaults).

- assumed: the picker in T3 (`$`) lists the skills; only an Antigravity child's own answer was checked.
- not checked: which global folder Antigravity reads (workspace skills were present).
- Picker suggested every test (shared file); per BRAID.md I ran the install suite plus a quick-gate pass with one Node test instead of the full suite; CI runs the rest.
