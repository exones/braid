# 0100/E One skills installer, and the skills name the new commands

## What changed

- `scripts/Install-Skills.ps1` no longer copies skills. It exports the ref's skills, stamps them as before (ref, commit, source, CLI version) and calls `braid skills install --from <export> --target <each folder>`: the braid it has just installed, or with `-SkipCli` the installed one.
- `braid skills install --from <folder>` is new: it installs that folder's braid skills instead of the package's and keeps a stamp a skill there already has.
- At its start the script checks Node.js (against `engines` in `package.json`), npm (not with `-SkipCli`) and Git: one line per missing one with what to install, then it stops.
- It says a board may still be running only when the `braid board` task exists.
- Without `-SkipCli` it refuses a ref whose braid has no `skills install --from`, judged from the exported source, before the board is stopped or anything is replaced. The code that installed refs older than `board service stop` and `start` is gone with its two tests (such refs are now refused).
- A failed skills step ends with the recovery lines: the new CLI is installed, the board task is disabled, how to start it.
- Skills: `references/setup.md` names the commands (`braid init`, `braid skills install`); `assets/braid-md.md` loses what `braid init` does by code and names `clean-sweep`. The nested `steering` form was already there.
- `verify:full` runs the Pester suites after the build, because the installer's suite runs the built CLI.

Words in the braid skill (`wc -w`):

| File | before | after |
|---|---|---|
| all files of `.agents/skills/braid/` | 16974 | 16908 |
| `SKILL.md` | 8376 | 8366 |
| `references/setup.md` | 173 | 189 |
| `assets/braid-md.md` | 785 | 713 |

## Why

Two implementations of the same copying drift apart, and setup by hand is what `braid init` now does.

## Validation

CI on this PR; locally only the type check, by the PM's rule for this computer. The script was not run locally.

The comparison with the old script runs in CI, in both `verify` jobs: `leaves the same home as the script that copied the skills itself`, with the CLI step (npm stubbed) and with `-SkipCli`.

- It takes the old script from commit 428c2fc4 and runs both scripts for the same ref (`HEAD`) with their default folders, each in a scratch home of its own seeded alike: an older install, a stamped skill that left the ref, an unstamped `braid-mine`, another skill.
- It compares the list of all files and folders with each file's SHA-256. In the stamps only the value of `installedAt` is left out.
- It fails on a missing, extra or changed file or folder, on any other stamp field, when the old script did not install into all seven folders, and when the old commit is missing from a full clone. In a shallow clone (the release workflow's) it is skipped and says why.
- Left out by exact name, only in PowerShell's own cache folder: `StartupProfileData-*`, `ModuleAnalysisCache*` and `telemetry.uuid`, which pwsh writes itself, different in each run. Any other file there or elsewhere in the home still counts, and a failure names every difference.
- It also changes one skill file and one stamp field and expects the comparison to see each.

## Open

- About 390 added lines against 150 expected, about 260 of them tests; the coordinator accepted the size at about 340.
- The template's `clean-sweep` line is true once PR #706 (0088, early) is in `main`; before that braid ignores the key.
- Until this braid is in `main`, the new script without `-SkipCli` refuses `origin/main` and every branch without `--from`: such a ref is installed with its own script. Nothing changes then: not the board task, the CLI or the skills.
- With `-SkipCli`, an installed braid without `--from` gives one line, "run without -SkipCli", and changes nothing.

## Docs

- Updated: docs/cli.md, docs/getting-started.md, docs/board.md, docs/development.md, docs/decisions.md, the CLI help (`src/cli.ts`).
- Unchanged, checked: README.md, docs/autonomy.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md.

For later items:
- `BRAID.md` says other projects get the skills through `scripts/Install-Skills.ps1`; `braid skills install` is the other way now. It needs the user's go.

Needs the user: none

## Impact

- components: the `braid` CLI (`skills install --from`) and the skills every coordinator reads (`braid`: setup text, `BRAID.md` template). Callers of `skillsCommand`: `src/cli.ts` and the tests; without `--from` it behaves as before. The template is also read by `braid init`, which leaves optional keys such as `clean-sweep` out and copies the "Items are braids" line, now without the `.gitignore` sentence.
- install: `scripts/Install-Skills.ps1`, which the PM installs with: same switches, folders, files and stamps; without `-SkipCli` it now refuses a ref whose braid doesn't know `--from`, so a rollback to before this change uses the older script.
- upgrade: installs made by the old script are updated and cleaned as before (same stamp).
- docs: see above.
- client communication: running coordinators and PMs get the news of the skill change after the merge into `main`.

## Verified

- The worker gate passes: `npm run typecheck`, no errors.
- `braid check`: "braids OK: 188 braids, 406 strands".
- Word counts: `wc -w` over the tracked files of `.agents/skills/braid/`, at the base commit and on this branch.
- On Windows the old and the new script leave the same home but for PowerShell's own startup profile, with the CLI and with `-SkipCli`: the full list of differences in [`verify (windows-latest)` at 5603e85a](https://github.com/exones/braid/actions/runs/51508986082/job/159185551322) holds only that file.
- [`verify (ubuntu-latest)` at 5603e85a](https://github.com/exones/braid/actions/runs/51508986082/job/159185551681) is green: 2499 Node tests, 2495 passed, 0 failed, 4 skipped; Pester 206 passed, 0 failed, 2 skipped; docs gate passed. Its log says "compared 375 files and folders of the script at 428c2fc with this one's … equal", with the CLI and with `-SkipCli`; the missing-tool and refused-ref tests pass there and in the Windows run.

## Assumed or not checked

- not checked yet: the comparison and the Node tests on Windows with the last test change; CI runs them on this PR.
- not checked: the script with the real npm and npm's own `braid` launcher; the tests stub npm and call the built CLI through a wrapper. The PM's next install shows it.
