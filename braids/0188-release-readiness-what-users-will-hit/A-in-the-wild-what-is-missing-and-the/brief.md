---
id: '0188/A'
title: "In the wild: what is missing, and the first hiccups"
status: Planned
labels: ["kind:spike", "tier:M"]
dependencies: []
order: 10
---

# In the wild: what is missing, and the first hiccups

## Goal

Spike. Question: what will a stranger hit when they install braid from the README and use it in their own repository with their own agents, and what does a public release still lack? The answer is a ranked list of hiccups (how likely, how blocking), each with what we can do about it (fix, doc, doctor check, refuse with a clear message) and its size, plus a release-gaps list. It feeds 0102 (Release candidate), 0100 (braid init and braid skills install) and 0101 (Versions and updates). Time box: one working day.

Expected size: report.md and sources.md, about 300 to 500 lines; run/ notes from the walks.

Method: braid-researcher. Look at about 25 sources: braid's own docs and install path (README, getting-started, npm-distribution, Install-Skills.ps1, the package's `bin` and `engines`), T3 Code's and the providers' install and sign-in docs, Node.js 26 availability per OS, and three to five comparable open-source CLIs' first-run docs for what they ship (licence, security notes, doctor command). Read each one rather than its title, record each in `sources.md` in this folder in the braid-researcher source line format, and cite source ids (`[S1]`) for claims in `report.md`.

## Start here

- `README.md`, `docs/getting-started.md`: the only two documents the stranger reads; walk them as written.
- `docs/npm-distribution.md`, `package.json` (`bin`, `engines`, `files`), `scripts/Install-Skills.ps1`, `scripts/Install-NodeToolchain.ps1`: what install really needs.
- `docs/board.md`, `src/board/tailnet.ts`, `src/board/github.ts`: the board's token, ports, service and remote access.
- `BRAID.md`, `.agents/skills/braid/SKILL.md` (Project facts, setup problems): what a new project needs before the first braid.
- `src/t3/`, `src/t3mcp/`: what braid assumes about T3; what happens with no T3, or only Codex or Cursor.
- `braids/0102-release-candidate/brief.md`, `braids/0100-*/brief.md`, `braids/0101-the-update-story/brief.md`, `braids/0093-*/brief.md` (on its branch): what is already planned, so findings name the braid they feed.

## Change

- `braids/0188-release-readiness-what-users-will-hit/A-in-the-wild-what-is-missing-and-the/report.md`, `sources.md`, `run/`: the report, sources and walk notes. Nothing else.

## Already decided

- Research only: nothing is built, and docs/, the roadmap, skills, AGENTS.md and BRAID.md are not edited. Findings propose follow-up braids; the user decides.
- The walk uses throwaway state only: a scratch HOME/USERPROFILE, npm prefix and repository under the worktree or the temp folder; never the real `~/.braid`, the board service, the user's T3, the keyring, or the F: drive. No real sign-ins: steps that need an account (T3, providers, GitHub token) are walked up to the sign-in prompt and recorded there.
- Machine load (PM, 2026-12-22): the disk on C: is nearly full. No container or VM is started until the coordinator says the PM has confirmed room; ask the coordinator before the first one. Then one container or VM at a time, removed after use (image included), and nothing on F:. The Windows walk is a scratch-profile walk on this machine; Linux is a container walk once allowed, otherwise a desk walk marked `inferred:`; macOS is a desk walk, marked `inferred:`.
- No public action: nothing published, no issues, no external accounts.
- Release gaps already listed in 0102 are checked, not re-listed blindly: say for each whether it is still open and how big.
- Related to 0102 (Release candidate), 0100 and 0101 (Backlog, on `main`): this strand feeds them; it doesn't plan them. Each follow-up names the braid it extends or says it is new.

## Out of scope

- Fixing any hiccup, writing docs for outsiders, picking a licence. Teams (0188/B), external trackers (0188/C) and a database (0188/D).

## Completion

- [ ] report.md answers the question: a ranked hiccups table (step, what the stranger sees, likelihood, blocking or not, what we can do, size S/M/L, the braid it feeds), covering install, first run, BRAID.md and skills setup, T3 and provider sign-in, GitHub, the board (token, ports, service), the first braid, the first PM programme, limits, failure and recovery
  Proof: question: which steps fail or confuse a stranger. Candidates per step: works as documented / works with an undocumented step / fails. Deciding finding per row: the walk's run/ note (command and output) for walked steps; for unwalked steps (macOS, real sign-ins) the row is marked `inferred:` with the source it rests on. A known bad case the walk must catch: install with no Node 26 on PATH (expected: a clear refusal or a confusing error, recorded as seen).
- [ ] The hidden-setup list: what this machine's setup hides (Volta, the board service, keyring, T3 versions, PowerShell 7, paths with spaces, non-GitHub remotes, monorepos, private forks, no T3 at all, Codex or Cursor only), each with what breaks and the evidence (file:line or a run)
  Proof: each entry cites code (file:line) or a run/ note; entries without either are under `## Assumed or not checked`.
- [ ] The release-gaps list: licence, security notes on the board token and remote access, privacy of the public record branches, telemetry, support, docs for outsiders, plus what 0102 lists, each open or closed with evidence and sized
  Proof: each gap cites the file that shows it open or closed, or a source id.
- [ ] Proposed follow-up braids: title, one-line goal, size, the braid it extends (0100, 0101, 0102 or new), in the order to run them
  Proof: the list in report.md; each item traces to rows above.
- [ ] Docs from BRAID.md `docs`: none edited (research only); report.md lists the docs it found wrong or missing for outsiders as findings
  Proof: the PR's diff touches only this strand's folder; report.md has the list.
- [ ] `sources.md` in this folder (per source: id, link, version, access date, how it was read, what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [ ] The PR changes only `braids/`, so the gate is `braid check --changed braid/0188-release-readiness-what-users-will-hit` (no npm gate)
  Proof: its output in report.md's Verified section.
- [ ] report.md written with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Frame: the decision is what 0100, 0101 and 0102 must contain (and what new braids are needed) before a stranger can use braid. Sub-questions: (1) does the install path in the README work on a clean profile, and what does it fail with; (2) what does the first run of each core command do without T3, without a board, without a GitHub remote; (3) what does this machine's setup hide; (4) which release gaps are open. Candidates per step: works as documented / works with an undocumented step / fails.

1. Desk walk: README, getting-started, npm-distribution, package.json, Install-Skills.ps1, Install-NodeToolchain.ps1, board.md (token, ports, service, Tailscale), BRAID.md template, the braid skill's setup checks, src/t3 and src/t3mcp (what braid assumes about T3), the 0100/0101/0102/0093 briefs. Findings cite file:line.
2. Windows walk on this machine (scratch profile under the temp folder, a path with a space): HOME, USERPROFILE, APPDATA, LOCALAPPDATA, XDG_* and npm prefix/cache pointed there; PATH built from the node binary folder only, so the user's installed braid, Volta shims and board are not reachable. The installer is walked by its steps (clone from GitHub, npm ci, build, pack, npm install -g into the scratch prefix) and by `Install-Skills.ps1 -SkipCli -Target <scratch>`, never the full script: its board-service stop would reach the real scheduled task. Known bad case: no Node on PATH, and an older Node, recorded as seen. Then the first run in a scratch repository (no remote, then a non-GitHub remote): --help, list, new, check, status, limits, t3 login up to the prompt, board --demo briefly. Commands and outputs go to run/ notes; scratch state is deleted after.
3. Linux and macOS: desk walks marked inferred:, from the code and sources (no container unless the PM allows one).
4. Web sources (~25): T3 Code and provider install and sign-in docs, Node.js 26 per OS, three to five comparable CLIs' first-run docs (licence, security notes, doctor command), via a braid-researcher subagent; each read source in sources.md.
5. report.md: ranked hiccups table, hidden-setup list, release-gaps list (0102's items checked), follow-up braids in run order, docs found wrong or missing for outsiders, Impact, Verified, Assumed or not checked. Gate: braid check --changed.
