---
id: '0101'
title: "The update story"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P19. The user: "bigger than just usability". Inbox 2026-11-23-lakj.

- **`braid skills update`**, and one update path for everything: the CLI, the skills per provider, and the running board service.
- **Checked:** the versions match, and the board restarted.
- **The source** is npm or a git ref.
- It replaces running `scripts/Install-Skills.ps1` from a checkout that may be stale. Today the PM installs with `git merge --ff-only origin/main` and then that script, which also restarts the board.

Related: after 0100 (braid init and skills install); needed by 0102 (release candidate). After a skill-changing update, 0094's "reread the skills" message fits here. This is an outline; its coordinator plans it.

## Working at the end

One command updates braid from npm or a ref. It reports that the CLI, the skills and the board run the same version, and the board was restarted on it.
