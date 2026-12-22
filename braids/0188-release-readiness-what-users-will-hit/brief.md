---
id: '0188'
title: "Release readiness: what users will hit, teams, external tasks, a database"
status: Planned
labels: ["kind:goal", "spike"]
dependencies: []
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

## Autonomy

Run by the PM (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b); the user started it 2026-12-22 ("another parallel braid"). Researchers and spike workers follow the braid-researcher method. No public action: nothing published, no issues or Jira tickets created, no external accounts. Clean-machine walks use throwaway profiles or containers, never the user's real ~/.braid, board service, T3 or the F: drive. Skills, AGENTS.md, BRAID.md are not changed.
