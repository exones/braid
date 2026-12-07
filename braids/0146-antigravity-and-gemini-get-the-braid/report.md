# 0146 report

## What changed

- `scripts/Install-Skills.ps1` now installs by default into `~/.gemini/config/skills` (Antigravity), `~/.gemini/antigravity/skills` (older Antigravity) and `~/.gemini/skills` (Gemini CLI), next to the existing four, with `.braid-install.json`. `-Target` works as before. The home folder is taken from `USERPROFILE`, then `HOME`, then .NET's profile folder, so a test can point it at a temp folder (on Windows .NET ignores the environment).
- New Pester test "installs into the Antigravity and Gemini CLI folders by default, stamped".
- README.md and docs/getting-started.md name Antigravity and Gemini CLI and the folders.

## Live check (Antigravity, gemini-4-neon, thought_level low, worktree)

Child answer, quoted:

> Available agent skills: agy-customizations, antigravity-guide, braid, braid-experimenter, braid-idea, braid-pm, braid-researcher, braid-reviewer, braid-worker, conversations, run-workflow, swarm_monitor, swarm_pane
>
> braid-worker description: "Do one assigned braid item from its brief (a braid or strand id such as 0012 or 0012/A) - implement it, run the project's gate, open a PR into the base branch, and end the run with the report. Use when you have been given a braid or strand id by a braid coordinator; not for planning or reviewing."

It lists all seven braid skills. Caveat: the child's worktree is of this repository, whose `.agents/skills/` Antigravity reads, and the child cited that workspace path for braid-worker. So this shows Antigravity agents see the braid skills; it does not show which global folder it reads (the PM's stopgap copies are in all three).

## Validation

Test fails before, passes after (same filter, installer reverted then restored): before passed 0 / failed 1; after passed 1 / failed 0.

## Docs checked

Updated: README.md, docs/getting-started.md. Unchanged (no install-target mention): docs/cli.md, docs/board.md, docs/autonomy.md, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md, CLI help.

## For later items

- Usage, tracing and limits for Antigravity threads: not covered here (out of scope).
- If the global-folder question matters, repeat the live check from a project without `.agents/skills/`.

## Needs the user

none

## Impact

- install: `Install-Skills.ps1` writes three more default folders under `~/.gemini`, created when missing; the PM installs from main after the merge.
- docs: README.md and docs/getting-started.md.

## Verified

- Install suite: `scripts/Test-Pester.ps1 -Path test/pester/Install-Skills.Tests.ps1` exit 0, Tests Passed: 33, Failed: 0.
- Quick gate: `npm run verify -- -Tests test/cli.test.ts` exit 0, docs-gate passed, node tests 6 pass / 0 fail.
- New test fails before the change: see Validation.
- Antigravity lists the braid skills: child answer above.

## Assumed or not checked

- assumed: the picker in T3 (`$`) lists the skills; only an Antigravity child's own answer was checked.
- not checked: which global folder Antigravity reads (workspace skills were present).
- Picker suggested every test (shared file); per BRAID.md I ran the install suite plus a quick-gate pass with one Node test instead of the full suite; CI runs the rest.
