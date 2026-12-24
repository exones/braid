# 0100/F Docs: braid init and braid skills install

## What changed

- `README.md` "Quick start": the path by command (build the package from a checkout, `npm install -g`, `braid skills install`, `braid t3 login`, `braid init`, `braid doctor`, a first braid). PowerShell and the hand copy of the template are gone; the notes on updating older machines are left to getting-started.
- `docs/getting-started.md`: "Install the skills and the CLI" starts with the same commands and adds updating and Node.js versions switched per project; `scripts/Install-Skills.ps1` moved under "Working on braid itself". "Set up a repository" is `braid init` and `braid doctor`, with what a project set up before does when `braid check` refuses its `BRAID.md`.
- `docs/board.md`: the two places that told a user to run the installer script point at getting-started.
- `docs/cli.md`: what puts `braid` on `PATH`.
- `docs/roadmap.md`: 0100 as built.
- `.github/workflows/first-run.yml`: Ubuntu on Node.js 26 is walked again. The `include` entry with `node: "24"` had joined the one Ubuntu job, so the workflow ran no `first run (ubuntu-latest)`, against its header; the matrix now has `node: [""]`, which makes the entry a fourth job. Taken into this item by the coordinator.
- `docs/decisions.md`: D29 and a working default name `braid skills install`; four rows in the 0100 section (non-UTF-8 files and the new `BRAID.md`, the refused old ref, the one list of setup checks, the Node.js line).

## Why

The new path was described in pieces; the first pages a stranger reads still asked for PowerShell and a hand-written `BRAID.md`.

## Quick start against `first-run.yml`

The workflow walks these on Windows and macOS with Node.js 26, on Ubuntu with 24 and, with this PR's fix, on Ubuntu with 26.

| Quick start | CI (`first run`) |
| --- | --- |
| `git clone`, `cd braid` | checkout action |
| `npm ci --ignore-scripts` | same |
| `npm run build` | same |
| `npm pack --ignore-scripts` | same, with `--pack-destination` |
| `npm install -g ./exones-braid-0.2.0.tgz` | `npm install -g <tarball>` |
| `braid skills install` | same |
| `braid t3 login` | not walked: needs a real T3 |
| `git init -b main` | same |
| `braid init` | `braid init --yes --gate … --model …`: CI has no T3 to take models from, and no terminal |
| `braid doctor` | same (expects exit 1 there: no T3, no `gh` sign-in) |
| `braid board`, "braid: add dark mode" in T3 | not walked: a server and a real agent; CI stands in with `braid new`, `braid brief`, `braid check`, `braid status` |

## Docs

- Updated: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/cli.md`, `docs/roadmap.md`, `docs/decisions.md`.
- Unchanged: `docs/autonomy.md` (nothing about install or setup), `docs/development.md` (names the installer script only as a tool for this repository's work), `docs/braids-format.md` (says nothing about install or what `braid check` refuses in `BRAID.md`; its `braid-requests` mention is history), `docs/npm-distribution.md` (the release path is as before; 0100/A recorded the packaged skills), the help text in `src/cli.ts` (the `skills install`, `init`, `check`, `launch`, `doctor` and `board` lines read against the code, no change).

## Open

- `package.json`'s version is written into the install command (`exones-braid-0.2.0.tgz`); a version change has to change README and getting-started.
- The update commands were not run anywhere, the board service's stop and start around `npm install -g` included.

For later items:
- `BRAID.md` says other projects get the skills through `scripts/Install-Skills.ps1`; `braid skills install` is the other way now. It needs the user's go.
- `docs/npm-distribution.md` still says "The CLI is a skeleton" (older than this braid); for 0102.
- A Volta user without PowerShell has no fix for the exit codes of the `braid` launcher other than a Node.js Volta doesn't manage.

Needs the user: none

## Impact

- docs: the files under "Docs"; no product behaviour changed.
- components: the `First run` workflow has one more job, `first run (ubuntu-latest)`; the other job names stay. It is not in `ci.checks`.
- client communication: the README's Quick start is new for users; no skill changed.

## Verified

- The worker gate passes: `npm ci --ignore-scripts`, then `npm run typecheck` (`tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`), exit 0, no errors, at 860f4297; no TypeScript has changed since.
- The Quick start's commands against the workflow: the table above, read from `.github/workflows/first-run.yml`.
- The `braid check` messages in getting-started: read from `braidMdProblems` and `braidMdErrors` in `src/braids/braid-md.ts`.
- The setup checks, states, exit code, start lines and launch refusals in `docs/cli.md`: read against `src/braids/setup.ts`.
- CI is green on 13a18980, the last commit that changes anything outside this folder: [CI run](https://github.com/exones/braid/actions/runs/51625891522) (second attempt), [first run](https://github.com/exones/braid/actions/runs/51625891550). All 11 checks passed.
- Node tests, 3001 in each `verify` job, 0 failed: `verify (windows-latest)` 2998 passed, 3 skipped; `verify (ubuntu-latest)` and `verify node 24 (ubuntu-latest)` 2995 passed, 6 skipped. Pester: 218 passed on Windows; 216 passed, 2 skipped in both Ubuntu jobs.
- `verify (windows-latest)` was red on the first attempt and green on a rerun of the same head: 1 of 3001 tests failed, "finding 2: a go lost with a process killed before its texts left is sent by the restarted board, once" (`test/board-release-last-word.test.ts`), the known flaky test of leftover 2026-12-24-xfbj, in code this PR doesn't touch.
- The matrix makes four `first run` jobs, all passed: `windows-latest`, `macos-latest`, `ubuntu-latest` and `ubuntu-latest, Node 24`, in the first run linked above.

## Assumed or not checked

- assumed: the Quick start and update commands work on a stranger's machine as `first run` walks them; none was run here.
- inferred: on Windows a running board holds files that `npm install -g` replaces, from `docs/board.md` on the installer.
- inferred: how a version manager keeps global packages per Node.js version, and that a Node.js outside Volta keeps the exit codes; neither tried.
