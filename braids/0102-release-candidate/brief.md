---
id: '0102'
title: "Release candidate"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P40, the programme's last row. The user, 2026-11-29: "more and more it starts to be my main working tool ... I'd like to start working on a release candidate".

What a first public release needs:
- Install from npm on Windows, macOS and Linux, without this machine's setup.
- First run and getting started that work for a stranger.
- The README and docs written for outsiders.
- A licence and contributing notes.
- Versioning, a changelog and a release workflow.
- A clean-machine test of the skills install.
- Security notes on the board's token and Tailscale.
- Known limits.
- A clean line between what belongs to braid and what each project customizes (idea jtqq; the user: as the skill and CLI go public, "cleanly separate what belongs to Braid and what can be customized").
- Nothing personal in the repo (0093).

It is planned with the user before it starts. Publishing, tags and releases are the user's acts.

Related: 0100 (init) and 0101 (update) come first; 0092 (shorter skills) helps a stranger read the skills. This is an outline; its coordinator plans it with the user.

## Working at the end

A stranger on a clean Windows, macOS or Linux machine installs braid from npm and follows getting started to a first braid without help. The release is cut by the user through a documented workflow.
