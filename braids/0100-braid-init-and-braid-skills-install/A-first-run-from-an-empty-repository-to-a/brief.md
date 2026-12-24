---
id: '0100/A'
title: "First run: from an empty repository to a first planned braid"
status: Planned
labels: ["kind:story", "tier:M", "ask:process", "ask:architecture"]
dependencies: []
order: 10
---

## Goal

The thinnest path a stranger can try: install the packed braid, `braid skills install`, `braid init` in an empty repository, and a first planned braid. A CI job walks it on clean Windows, macOS and Linux machines, so it stays true.

Expected size: about 700 lines in 12 files, tests included.

## Start here

- `braids/0188-…/A-…/run/walk-windows-install.md` and `walk-windows-first-run.md` on `main`: what a stranger met, step by step.
- `package.json` (`files`) and `scripts/Test-Package.ps1`: what the package holds; the skills aren't in it.
- `scripts/Install-Skills.ps1`, from the stamp to the stale folders: the rules `braid skills install` keeps.
- `.agents/skills/braid/assets/braid-md.md`: the one template of BRAID.md. `src/braids/readiness.ts`: the required keys.
- `docs/agents-md.md` and the compaction line in `docs/getting-started.md`.

## Change

- `package.json`: the package carries the braid skills (`.agents/skills/braid*`), nothing else new.
- New `braid skills install [--target <folder>] [--force]`: copies the package's skills, in Node, into the skills folder of each agent found on the machine and into braid's own folder. An agent counts as present when its settings folder is in the home folder or its command is on PATH; none found: it says so and names `--target`. It keeps the script's rules: every target checked before anything is copied, a folder braid didn't install is left alone without `--force`, the same `.braid-install.json` stamp (the version; a commit only when known), a stamped skill that is gone is removed, each folder swapped in one move.
- New `braid init [--yes] [--gate <command>] [--model "<provider / model / options>"]`, run in a Git repository (else: one line saying to run `git init`):
  - writes `BRAID.md` from the packaged template with what it finds: `main` (GitHub's default branch through `gh`, else `origin/HEAD`, else the current branch, also with no commit yet), `gate.worker` (the npm script `verify`, else a real `test`), `gate.braid: none`, `ci` (`all` when there are workflows, else `none`), `evidence-from: 0001`. Optional keys it knows nothing about are left out. A required value it doesn't know stays the template's placeholder and is listed at the end with what to fill in. `--model` fills every role;
  - makes `braids/`, adds `braids/**/temp/` and `.braid/` to `.gitignore`;
  - adds a `## braid` section of at most six lines to the agents' file: `AGENTS.md`, and `CLAUDE.md` when it doesn't import it. Neither exists: it writes `AGENTS.md`, and a `CLAUDE.md` that imports it;
  - shows what it will write and asks once before writing (`--yes`, or no terminal: no question); commits nothing;
  - run again, it changes no value that is filled in, adds nothing twice, and lists what is still missing;
  - ends with what is left and the next steps in order: fill in, commit and push to GitHub, open the folder in T3, run `braid board`, tell the agent the goal.
- New workflow `.github/workflows/first-run.yml`, separate from `ci.yml`, not for PRs that change only `braids/` or `epics/`: jobs `first run (<os>)` for windows-latest, macos-latest and ubuntu-latest. Each packs braid, then on a scratch home with no pwsh on PATH installs the tarball, runs `braid skills install`, `git init`, `braid init --yes --gate … --model …`, `braid new`, fills a small brief and runs `braid check` and `braid status`.
- `src/cli.ts`: the two commands and their help lines.

## Already decided

- The names, what init asks and what it writes are the user's, approved with the plan. The CI workflow and the new commands are covered by that approval.
- The first run jobs are not added to `BRAID.md` `ci.checks`: other open braids' PRs don't have them yet and would wait for ever. The coordinator reads them on this braid's PRs; 0102 makes them required.
- GitHub's hosted machines are the clean machines: no VM or container on this computer. Planning by a real agent needs T3 and a paid provider, which CI doesn't have: the PM's live check walks that part, 0102 repeats it with a stranger's account.
- `Install-Skills.ps1` stays as it is here; 0100/E makes it use the new command.

## Out of scope

- Reading T3's providers and refusing placeholders (0100/B), the setup checks (0100/D), any skill text (0100/E), publishing.

## Completion

- [x] The path works from an empty folder on Windows, macOS and Linux without PowerShell
  Proof: the three `first run` jobs green on the PR's head, their logs showing the PATH without pwsh, the scratch home and each command's output; known bad case: one run on a throwaway commit with the `braid init` step removed fails at `braid check` or `braid status`, linked in the report.
- [x] `braid skills install` installs for the agents present only, and never replaces a folder it didn't install
  Proof: tests on a scratch home: one agent, several, none; a foreign folder refused before anything is copied; a stale stamped skill removed; a skills folder stamped by the old script updated.
- [x] `braid init` writes only true values, and a second run changes nothing
  Proof: tests on scratch repositories: empty without a commit, npm with and without a real test script, workflows present, `develop` as local HEAD with `main` as GitHub's default (stand-in `gh`), each combination of AGENTS.md and CLAUDE.md, a filled BRAID.md left byte for byte the same.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `src/commands/skills.ts`: `braid skills install [--target <folder>] [--force]`, the installer script's rules in Node, the skills read from the package's `.agents/skills/braid*`.
- `src/commands/init.ts`: `braid init [--yes] [--gate] [--model]`: detect, plan the writes, show them, ask once, write; an injected `gh` call for tests.
- Both handled in `dispatchMain`; help lines; `package.json` `files`; `Test-Package.ps1` requires the skills in the tarball.
- `.github/workflows/first-run.yml` (bash, three OSes, PATH without pwsh); one test file `test/init-skills.test.ts`; docs/cli.md, npm-distribution, decisions.
