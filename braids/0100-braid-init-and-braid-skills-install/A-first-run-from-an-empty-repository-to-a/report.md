# 0100/A First run: from an empty repository to a first planned braid

## What changed

- The package carries the braid skills (`.agents/skills/braid*/**` in `package.json` `files`); `scripts/Test-Package.ps1` requires them in the tarball.
- New `braid skills install [--target <folder>] [--force]` (`src/commands/skills.ts`): the installer script's rules in Node.
- New `braid init [--yes] [--gate] [--model]` (`src/commands/init.ts`).
- New workflow `.github/workflows/first-run.yml`: `first run (windows-latest | macos-latest | ubuntu-latest)`, not in `ci.checks`.
- Tests: `test/init-skills.test.ts`.

Choices the brief did not settle:

- No agent found: nothing is installed, braid's own folder neither, and the exit code is 1.
- Antigravity counts as present on `.gemini/antigravity` or the `antigravity` command; Gemini CLI on `.gemini` or `gemini`.
- A new `BRAID.md` keeps the template's required keys and `evidence-from`; `L:`, the other optional keys and the template's explanatory body are left out (its relative links would break in another project). The body is the first bullet and a link to getting-started.
- An existing `BRAID.md` only has placeholders filled; a missing required key is listed, not added.

## Why

The first step of the public release: a stranger installs braid and plans a first braid without PowerShell or a clone.

## Validation

CI only. On 0e0049aa: `verify` and all three `first run` jobs green. The review fixes below came after it; their proof is CI on the PR's head.

## Review fixes (review at e5dfa882)

- `init` leaves a file that is not UTF-8 (or holds NUL bytes, as UTF-16 does) untouched, names it and prints the text to add by hand. Valid files keep their bytes, BOM and CRLF too.
- A `.gemini` that holds only Antigravity's folders no longer counts as Gemini CLI.
- `--target ""` is a usage error.
- With `backlog/` and no `braids/`, `init` makes no `braids/` and says to run `braid import-backlog`.
- `init` names the repository root in its preview and result.
- `docs/cli.md` says an installed skill folder is replaced whole.
- `first-run.yml` fails on "Still to fill in" and runs `braid.cmd` through cmd on Windows.
- Suggestion 7 of the review (optional placeholders listed by `init`) is left to 0100/B.

## Docs

- Updated: `docs/cli.md`, `docs/getting-started.md` (Set up a repository), `docs/decisions.md`, `docs/npm-distribution.md`, the CLI help.
- Unchanged: `README.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`. The full user docs are 0100/F.

## Open

- The local worker gate was not run (the PM's rule for this computer: no local suites, gates or heavy builds); CI's `verify:full` runs the type check.
- On macOS several jobs never got a hosted runner (GitHub capacity); those runs read as failed with no steps.

For later items:

- A repository with only `AGENTS.md` gets no `CLAUDE.md`, as the brief says; an agent that reads only `CLAUDE.md` then misses the section (0100/F or 0100/D).
- `--model` puts the same model into `steering.fallback`, which the template describes as another provider (0100/B).
- `braid check` passes with no `BRAID.md` while `braid status` calls the project not ready (0100/D).

Needs the user: none

## Impact

- components: `braid` CLI gets `skills install` and `init`, with help lines.
- data: `init` writes `BRAID.md`, `braids/`, `.gitignore` lines and a `## braid` section into a user's repository. Skills installed by the command get a `.braid-install.json` with `cliVersion`, `installedAt` and, when known, `commit`; its other reader, `scripts/Install-Skills.ps1`, only checks that the file is there (searched `braid-install` in `src`, `test`, `scripts`, `.github`).
- install: the npm package now holds `.agents/skills/braid*`.
- upgrade: skill folders stamped by the old script are updated by the new command (tested); no existing data changes.
- docs: the two commands in `docs/cli.md`, the help, getting-started, decisions, npm-distribution.
- client communication: README for users is 0100/F; no skill text changed.

## Verified

- The path works on clean Windows, macOS and Linux with no `pwsh` on PATH: the three `first run` jobs of https://github.com/exones/braid/actions/runs/51474785015 (head 0e0049aa); their logs print PATH, the scratch home and each command's output.
- Known bad case: with `braid init` removed (a throwaway commit on a deleted branch) all three fail at `braid status` with "BRAID.md is missing", after `braid check` passed: https://github.com/exones/braid/actions/runs/51474783055
- `skills install`, the brief's cases: `test/init-skills.test.ts`, "skills install: ..." tests, in the `verify` jobs of https://github.com/exones/braid/actions/runs/51474784988
- `init`, the brief's cases: the "init: ..." tests of the same file and run.
- Gate and suites: `verify (ubuntu-latest)` and `verify (windows-latest)` success in https://github.com/exones/braid/actions/runs/51474784988 (type check, build, Pester, node tests, package proof). The ubuntu job of the first push counted 2111 tests, 2107 pass, 0 fail.
- Review fixes: the new tests in `test/init-skills.test.ts` (non-UTF-8 files, original bytes, Antigravity-only, `--target ""`, `backlog/`) and the `first run` jobs, on the PR's head; not yet observed when this was written.
- Why the package entry ends in `/**`: log entry "Fixed:" (npm pack --dry-run, 0 files against 26).

## Assumed or not checked

- assumed: the question before writing works in a real terminal; tests pass the answer in, and CI has no terminal.
- assumed: each agent's settings folder and command names are right for real installs; checked only with stand-ins.
- inferred: the unit tests hold on macOS; only the `first run` walk ran there.
- Not checked: planning a braid with a real agent in T3 (the PM's live check).
