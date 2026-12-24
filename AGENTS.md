# Working on braid

braid is a TypeScript/Node.js CLI; see [README](README.md). This file lists the project facts and limits an agent can't guess. It doesn't explain general engineering practice.

## Project facts

- Names: the project and CLI are `braid`, the npm package is `@exones/braid`, and local state lives in `.braid/`. Leave `.agento/` and `.crew/` directories alone.
- Product code: strict TypeScript on Node.js `>=24.20.0 <25 || >=26.13.0 <27` (developed on 26), ESM, compiled to `dist/`. Automation and scripts: PowerShell 7.6+ (`pwsh`).
- Setup is in [docs/development.md](docs/development.md). [BRAID.md](BRAID.md) holds the facts braid agents read: the gate (the type check; CI runs the tests), the CI checks and the models.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (`feat:`, `fix:`, `docs:`, `build:`, `test:`, `chore:`). Merge with merge commits. Don't rebase or force-push shared branches.
- Standard npm scripts are in `package.json`. Agents run at most the one test file they work on, as [BRAID.md](BRAID.md) says; CI runs the suites, Pester's (`scripts/Test-Pester.ps1`) too. Setup details are in [docs/development.md](docs/development.md).
- Search with `rg`. In PowerShell, pass native command arguments as arrays and check `$LASTEXITCODE`.
- Keep code and scripts cross-platform: CI runs on Windows and Ubuntu, and Windows-only path, line-ending or permission assumptions have broken Linux CI before.
- New PowerShell tests are Pester 5 suites under `test/pester/` (`*.Tests.ps1`). The older hand-written fixtures under `test/fixtures/` stay until they are converted.
- The README describes what the product does and how to use it. Work status belongs in `braids/`, not the README.

## Hard limits

- Don't publish packages, create releases or tags, deploy, or change repository settings unless the user asks for it.
- Agents merge only on the user's explicit request, or as the braid's [autonomy preset](docs/autonomy.md) allows (the `braid` skill). Here that is a strand into its braid branch (`braid/<number>-<slug>`); everything into `main` stays the user's merge or their explicit request. A programme's autonomy while it has `merge: all` (`free`, set with `braid programme autonomy`) is the user's recorded, time-bound request for its PM to have stories and final PRs merged into `main` after a passed live check and green CI (`braid accept --merge --programme`). See [the workflow](.agents/skills/braid/references/workflow.md).
- Changes to `.agents/skills/`, `AGENTS.md`, `CLAUDE.md` or `BRAID.md` are made only when the user asks, and the user merges them.
- One writer per checkout. Don't reset, clean, switch branches or commit in a checkout that the user or another agent is working in, and leave changes you didn't make alone.
- No secrets in chat, files, commits or logs. Get credentials only through the host's secret mechanism.
- Don't hand-edit `.braid/` state files.
- `inspiration/` is reference material. Its permissions, hosts and credentials don't apply here.

## Where to look

- Goals and stories, here and in other projects, including "run 0012": [braid](.agents/skills/braid/SKILL.md). It decides story or goal and keeps items in `braids/` through the `braid` CLI. `epics/` holds past records, read-only.
- Doing one assigned item: [braid-worker](.agents/skills/braid-worker/SKILL.md), only in a worker thread a coordinator launched; never chosen for a user's request.
- Reviewing one item's PR: [braid-reviewer](.agents/skills/braid-reviewer/SKILL.md), only in a reviewer thread a coordinator launched.
- Answering one research question with checked evidence: [braid-researcher](.agents/skills/braid-researcher/SKILL.md), only as a researcher subagent a coordinator or worker launched, or as the method a spike worker follows.
- Ordinary questions and small direct edits need no skill.
- After a context compaction, if you are working under a braid skill (braid, braid-pm, braid-worker, braid-reviewer, braid-researcher, and braid-experimenter once it exists), reread that skill's SKILL.md and every reference file it tells you to read before your next action. Don't act on remembered rules.
- Items, tiers, branches and merges: [the workflow](.agents/skills/braid/references/workflow.md).
- Using the skills in other projects: [docs/getting-started.md](docs/getting-started.md).
- Decisions and their reasons: [docs/decisions.md](docs/decisions.md). Later stages: [docs/roadmap.md](docs/roadmap.md).

## Impact areas

The areas a report's `## Impact` names here ([what this file holds](docs/agents-md.md)):

- components: the `braid` CLI, the board, the skills, and the record branches (`braid-records`, the programmes' `pm/<slug>`).
- data: briefs, logs and reports in `braids/`, local state in `.braid/`, the record branches.
- install: the npm package and `scripts/Install-Skills.ps1`.
- upgrade: data braid already wrote (briefs, `.braid/` state, the record branches) still loads, here and in other projects. No older braid version needs support: braid is unreleased and installed at its latest everywhere, until versioned releases and an update path exist (0101).
- docs: `docs` in `BRAID.md`.
- client communication: news of a skill change to running coordinators and PMs (the PM, after the merge into `main`); the README for users.

## Providers and roles

The models per role and their settings are `models` in [BRAID.md](BRAID.md); the [braid](.agents/skills/braid/SKILL.md) skill launches them. Don't substitute another model or other settings without the user's agreement.
