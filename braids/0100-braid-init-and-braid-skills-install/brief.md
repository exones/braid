---
id: '0100'
title: "braid init and braid skills install"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P18.

- **`braid init`.** One command makes a new repository a braid project. It writes BRAID.md from what it finds, creates `braids/`, adds the agent-instruction pointers, and lists what is left to fill in.
- **`braid skills install`.** Installs the skills for the providers present, without braid's own `scripts/Install-Skills.ps1`.

Setup findings from 2026-11-23 (inbox 2026-11-23-4p5c):
- read the default branch from `gh`;
- autonomy presets by name;
- steering in the BRAID.md template;
- one-line fields.

Inbox: 2026-11-23-ot5m.

Related: 0101 (the update story) comes after it, and 0102 (release candidate) needs both. This is an outline; its coordinator plans it.

## Working at the end

In a fresh repository, `braid init` then `braid skills install` give a working braid project. The user only fills in what init lists as missing.
