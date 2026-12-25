# 0100: braid init and braid skills install

## What it delivered

Someone who has never seen braid installs the package, runs `braid skills install` and `braid init`, and has a repository ready for a first braid, on Windows, macOS and Linux, without PowerShell. What is missing on the computer is named, with what to do, before it breaks something.

- **0100/A (First run), #751:** the package carries the skills; `braid skills install` and `braid init`; the CI workflow `First run` walks the packed braid on clean machines from an empty folder to a planned braid.
- **0100/B (braid init fills the models from T3), #777:** the models come from T3's own providers over braid's sign-in; `braid check` and the "not ready" lines refuse a missing or unfilled BRAID.md.
- **0100/C (The CLI says at start which Node it needs), #770:** one line and exit 1 on a Node.js that is too old or too new.
- **0100/E (One skills installer), #784:** `scripts/Install-Skills.ps1` copies the skills through `braid skills install --from`; the skills name the new commands.
- **0100/G (A command with a `<name>` is no placeholder), #786:** only an unfilled value is refused.
- **0100/H (braid runs on Node 24 and 26), #794:** 24.22.0 and 26.13.0 are the lowest; CI runs the whole suite on Ubuntu with 24 on every PR.
- **0100/D (braid doctor and the checks before a start), #798:** one list of setup checks for `braid doctor`, `braid init`, `braid board` and `braid launch`.
- **0100/F (Docs), #800:** README and getting-started give the path by command; the first run on Ubuntu with 26, lost since 0100/H, is walked again.

## What changes for a project or a computer that already uses braid

- `braid check` fails, in the project's CI too, when a project with `braids/` has no `BRAID.md`, lacks `gate`, `main`, `ci` or `models`, or has a value left unfilled. It says which key and what to do, for example `BRAID.md: placeholders left: <keys>; fill each one in, in BRAID.md`.
- `braid doctor` exits 1 when something braid needs is missing; before, it only reported leftovers and the disk.
- `braid launch` refuses before it changes anything when T3 is missing or older than 0.1.2, or `BRAID.md` has a placeholder.
- `scripts/Install-Skills.ps1` refuses a ref whose braid has no `skills install --from`: such a ref is installed with its own script.
- braid runs on Node.js 24 too, and stops with one line on any other line than 24 and 26.

## Needs the user

- `process`: the changed agent instructions: `AGENTS.md` (the Node.js range), and the braid skill's `SKILL.md` (one line), `references/setup.md` and `assets/braid-md.md`. The braid skill's files went from 16974 to 16908 words.
- `process`: two Pester tests are deleted with the behaviour they covered, installing a ref older than `braid board service stop` and `start`, which is now refused: `installs a ref without stop and start as before: install, then restart` and `enables a disabled task before restarting it when a rollback installs a braid without start`.
- `process`: the new check `verify node 24 (ubuntu-latest)` runs on every PR but isn't required: making it required (GitHub, and `ci.checks` in `BRAID.md`) is the user's choice.
- `process`: the `verify` jobs now have a limit of 90 minutes, and the tests on 24 run without `--test-force-exit`, which had silently lost 32 results.

## Open

- Four small faults the live check found, none blocking, are leftovers: the lines `braid init` prints (2026-12-24-u5wn), the model of `steering.first` (2026-12-24-5z2f), no Node.js line in `braid doctor` (2026-12-24-4wua).
- A first braid by a real agent, `braid t3 login`, `braid board` and the update commands are walked by no CI job.
- Leftovers of this braid: 2026-12-24-vbj5, -5ewl, -k2i6 (0100/B); -duy5 (0100/E); -c8ks (0100/G); -g22c, -rmok, -6bto, -xfbj (0100/H); -brne, -h64b (0100/D); -um7b; -7rhc, -zzha, -e8tt (0100/F); -5z2f, -4wua, -u5wn (the live check).
- For 0101 (Versions and updates): `braid update` builds on this install. For 0102 (Release candidate): publishing, the requirements page, the outsiders' README, a walk with a real provider account, and the Windows run with Node.js 24 before a release (the steps are in 0100/H's report).

## Impact

- components: the `braid` CLI (new `init`, `skills install`; `doctor`, `check`, `launch`, `board` as above), the board's "not ready" lines and its message for a missing T3, the braid skill (setup text, `BRAID.md` template). Handled in the strands.
- data: `braid init` writes `BRAID.md`, `braids/`, `.gitignore` lines and a `## braid` section into a user's repository, after asking. No stored format changes.
- install: the package holds the skills; `engines` takes 24.22.0 or newer and 26.13.0 or newer; `scripts/Install-Skills.ps1` goes through the new command. Handled in 0100/A, 0100/E and 0100/H.
- upgrade: data braid wrote still loads. Projects with an incomplete `BRAID.md` see `braid check` fail; getting-started says how to fix it (0100/F).
- docs: handled in the strands and, as a whole, in 0100/F.
- client communication: news of the skill change to running coordinators and PMs after the merge into `main`: the PM.

## Verified

- Every strand is merged after an independent review with nothing blocking left and green required checks: the braid's log names each PR, head and review.
- One implementation installs the skills: `scripts/Install-Skills.ps1` calls `braid skills install --from`, and CI compared old and new script on both systems: same files, stamps and folders (0100/E's report).
- The setup text is shorter: 16974 words before, 16908 after, over the braid skill's files (0100/E's report).
- CI is green on 276af519, the final PR's last commit that changes anything outside `braids/`, all 11 checks: [CI run](https://github.com/exones/braid/actions/runs/51647247972), [first run](https://github.com/exones/braid/actions/runs/51647247725). Node tests, 3001 in each `verify` job, 0 failed: Windows 2998 passed, 3 skipped; Ubuntu with 26 and with 24 2995 passed, 6 skipped. Pester: 218 passed on Windows; 216 passed, 2 skipped on Ubuntu.
- braid runs on Node.js 24 as on 26: the hand-started [run 51647244420](https://github.com/exones/braid/actions/runs/51647244420) on the same commit, four jobs green, Windows with 24.24.0 among them (3001 tests, 2998 passed, 3 skipped, 0 failed; Pester 218 passed).
- With the real T3 and a signed-in `gh`, read-only, on a build of 276af519 (the PM's live check, wild-forest-64rt): `braid init` offered exactly the four providers T3 lists as usable and wrote their models; `braid check` refused the placeholder left; `braid doctor` ran; a launch with a placeholder was refused and left no file, branch or record behind.
- A missing or too old tool is named: the tests of `test/setup.test.ts` and `test/node-check.test.ts`, one per tool, green in all three `verify` jobs of that CI run.
- The first run is green on Windows, macOS and Ubuntu with 26 and on Ubuntu with 24, in the first run linked above; macOS on its third attempt, as the first two got no runner. It fails without `braid init`: [run 51474783055](https://github.com/exones/braid/actions/runs/51474783055).
- T3's provider list was read once for real, in the expected form (0100/B's log).

## Assumed or not checked

- not checked live: a launch that passes the check; `braid init` reading the default branch of a real GitHub remote; `braid skills install` into the real skills folders; `braid doctor` with a running board.
- not checked: `scripts/Install-Skills.ps1` with the real npm launcher and a real board task; the next install of braid shows it.
- not checked: the question `braid init` asks, in a real terminal.
- inferred: `gh auth status` offline is told apart from signed out by its message text.
