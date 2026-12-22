---
id: '0188'
title: "Release readiness: what users will hit, teams, external tasks, a database"
status: Working
labels: ["kind:goal", "spike"]
dependencies: []
related: ['0100', '0101', '0102']
delivery: epic
---

# Release readiness: what users will hit, teams, external tasks, a database

## Goal

Programme pm/autonomous-dev-machine. The user, 2026-12-22: "preparation for release checkup. I need a thorough analysis of what's missing if we leave the project in the wild (meaning for people to use it in real environments). I need a rundown of obvious first hiccups that the users will encounter and what we can do about it. A separate research is what if we propose it for teams and external tasks (e.g. GitHub issues, Jira) -- external tasks probably separate story. For teams I mean each has its braid with own T3 but they all work on the same project. Another research: what could be improved if we used a DB (local or not)."

This is research only: each strand ends in a report (`report.md` in its strand folder) with findings, evidence and proposed follow-up braids, sized. Nothing is built, and docs/ and the roadmap are not edited before the user decides. It feeds 0102 (Release candidate) and 0101 (Versions and updates).

## Strands (the coordinator plans the detail)

- **A. In the wild: what's missing, and the first hiccups.** A stranger installs braid on a clean machine (Windows, macOS, Linux) and uses it in their own repo with their own agents. Walk it for real where possible (a clean user profile or container, the README and docs/getting-started.md only): install, first run, BRAID.md and skills setup, T3 and provider sign-in, GitHub, the board (token, ports, service), the first braid, the first PM programme, limits, failures and recovery. Also what this machine's setup hides (Volta, the board service, keyring, T3 versions, PowerShell 7, paths with spaces, non-GitHub remotes, monorepos, private forks, no T3 at all, Codex/Cursor only). Rank the hiccups by how likely and how blocking; for each, what we can do (fix, doc, doctor check, refuse with a clear message) and its size. Plus what a public release lacks (licence, security notes on the board token and remote access, privacy of the public record branches, telemetry, support, docs for outsiders).
- **B. Teams on one project.** Several people, each with their own T3, their own agents and their own braids, on one repository. What breaks or collides today: numbering of new braids, the record branches (braid-requests, braid-inbox, pm/<slug>), locks, holds and the board (whose questions, whose PM), notifications, usage pacing per person, checkouts, merges into main, skills versions. What a team mode needs (identity of who asked and who answers, ownership, permissions, shared versus personal state), options with trade-offs, and the smallest useful first step.
- **C. External tasks: GitHub issues, Jira.** braid items from and to external trackers: import an issue as a braid, keep status in sync, link PRs, close on merge, comments as questions; GitHub issues first, Jira second (its API, auth, workflows). What is natural, what fights braid's model, options and the smallest first step. The user expects this to become its own story.
- **D. A database.** What would improve if braid kept state in a database, local (SQLite, as `~/.braid/trace.sqlite` already does) or shared (hosted): today's state in `.braid/` files, git record branches and T3 reads; pain it would remove (speed, locks, merges between machines, queries, the board's reads), what it costs (sync, offline, git as the audit trail, install), and what teams (B) would need. Options with trade-offs and a recommendation.

Each strand: verified evidence with sources (file:line, measurements, docs links), the claims that couldn't be checked marked as such, and follow-up braids proposed with size. A short summary across all four for the user at the end.

## Already decided

- Four spike strands, 0188/A to 0188/D, plus 0188/E (Teams: the options per concern, added 2026-12-22, see the log), each tier M, research only, each a PR of `braids/` only into the braid branch. They are independent: the PM allows up to two at once (A with B first, then C with D), which this braid uses only when the machine allows; otherwise one at a time in that order. D reads B's report if it has merged, else marks team needs `assumed:`.
- No docs strand: the user's brief says docs/ and the roadmap are not edited before the user decides, so nothing changes in `docs`. The follow-ups each strand proposes carry their own docs boxes.
- The short summary across all four is the braid's `report.md`, written by the coordinator at Finish from the four strand reports.
- Machine load (PM, 2026-12-22): the disk on C: is nearly full; no container or VM until the PM confirms room, then one at a time; clean-machine walks stay light.
- Related to 0100 (braid init and braid skills install), 0101 (Versions and updates) and 0102 (Release candidate), all Backlog on `main`: this braid's findings feed them; it plans and edits none of them.

## Completion

- [ ] The strand reports are merged into the braid branch, each with sourced findings and sized follow-up braids
  Proof: `braid status 0188` shows 0188/A to 0188/E Done; each strand folder has report.md and sources.md.
- [ ] The braid's report.md gives the user a short summary across all strands: the top hiccups, the options for teams, trackers and a database, and the follow-up braids per option
  Proof: report.md in the final PR; each line traces to a strand report.
- [ ] For teams (each person with their own T3 and board, on one repository), one side-by-side comparison of git only (0188/B, 0188/E), GitHub issues (0188/C), a database (0188/D) and mixes, per concern (numbering, requests and questions, holds, ownership, boards and T3 per person, notifications, pacing) with pros, cons, build size, fragility and running cost, and how each keeps requests per person. Laid out for the user's decision: a leaning, if any, is labelled as a leaning, not a decision
  Proof: a comparison table in report.md, each cell tracing to the B, C, D or E report.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b)
Run by the PM (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b); the user started it 2026-12-22 ("another parallel braid"). Researchers and spike workers follow the braid-researcher method. No public action: nothing published, no issues or Jira tickets created, no external accounts. Clean-machine walks use throwaway profiles or containers, never the user's real ~/.braid, board service, T3 or the F: drive. Skills, AGENTS.md, BRAID.md are not changed.
