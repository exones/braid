---
id: '0146'
title: "Antigravity and Gemini get the braid skills"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0132', '0135']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, fast lane. The user, 2026-12-07: "we are not shipping skills for Antigravity and Google models", then jolly-mitten-k3q9 A: run it now as a fast lane (installer, docs, live check in an Antigravity thread).

An agent running in Google Antigravity (through T3's `antigravity` provider) or in Gemini CLI, in any project, finds the braid skills, the same way Claude, Codex and Cursor agents do, and every `scripts/Install-Skills.ps1` run keeps them current.

## What the PM found (2026-12-07)

- `scripts/Install-Skills.ps1` (default `$Target`, about line 130) installs into `~/.cursor/skills`, `~/.codex/skills`, `~/.claude/skills` and `~/.braid/skills` only. README.md (the "Claude, Codex and Cursor" bullet and the install line) and docs/getting-started.md (the install section) say the same.
- The user ran a PM and two coordinators on T3's `antigravity` provider (Gemini 4 Neon) in another project: T3's skill picker (`$`) said "No skills found". No `~/.gemini/config/skills`, `~/.gemini/antigravity/skills` or `~/.gemini/skills` existed.
- Antigravity reads a workspace's `.agents/skills/` (this repository already works) and a global folder: its current docs name `~/.gemini/config/skills/`; older versions used `~/.gemini/antigravity/skills/` (one docs variant names `~/.gemini/antigravity-cli/skills/`). Gemini CLI reads `~/.gemini/skills/` (one folder deep). Sources: https://antigravity.google/docs/skills.md, https://geminicli.com/docs/cli/skills/.
- As a stopgap the PM copied the installed skills (main e9b5ddaf) into `~/.gemini/config/skills`, `~/.gemini/antigravity/skills` and `~/.gemini/skills` on this machine; whether T3's picker now lists them is not yet known.

## Start here

- `scripts/Install-Skills.ps1` (the default targets; how each target gets `.braid-install.json`), its Pester suite under `test/pester/` if one covers the targets, README.md, docs/getting-started.md.
- T3's `antigravity` provider in `delegate_task` (`orchestrator_capabilities`): models `gemini-4-neon` and others, option `thought_level`.

## Change

- Add the Antigravity global folders (`~/.gemini/config/skills` and the legacy `~/.gemini/antigravity/skills`) and Gemini CLI's `~/.gemini/skills` to the default targets, created when missing, with the same `.braid-install.json`. Keep `-Target` working as today. A test (Pester, or the existing fixture) that fails before: the default target list includes them.
- README.md and docs/getting-started.md name Antigravity and Gemini CLI next to Claude, Codex and Cursor, with the folders.
- Live check (the proof that matters), read-only on the real machine: launch one short child with `delegate_task` on provider `antigravity`, model `gemini-4-neon` (`thought_level` low), `isolation: worktree`, task: "List the agent skills available to you by name, and print the `description` line of the skill named braid-worker. Change nothing." Quote its answer in report.md. The PM's stopgap copy is already in all three folders, so this shows which path Antigravity reads (if it lists none, say so plainly and stop: tell the PM "not small after all" with what you saw). Do not install into the real home from your branch; the PM installs from main after the merge.
- Never stop processes by image name; stop only processes you started, by PID. Never touch drive F:, the real `~/.braid` state or the board on port 7800. Drive C: is low on space: keep temp folders small and delete them.

## Already decided

- Same skills for every agent; no Gemini-only copies, and no change to `.agents/skills/` text in this braid (a needed skill change goes to "For later items" in report.md).
- Which roles, if any, run on a Gemini model is the user's choice (`BRAID.md` `models`); not changed here.
- Fast lane: one worker, one reviewer, one PR into `main`; the PM checks it live and merges under the programme's free mode (no skill, AGENTS.md, CLAUDE.md or BRAID.md file is touched).

## Out of scope

- Usage, tracing and limits for Antigravity threads (note what you see in report.md under "For later items").
- `.agents/skills/` text, `BRAID.md`.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

- [x] `Install-Skills.ps1` installs the braid skills into `~/.gemini/config/skills`, `~/.gemini/antigravity/skills` and `~/.gemini/skills` by default, with `.braid-install.json`
  Proof: a test that fails before; report.md quotes it.
- [x] An Antigravity agent in T3 lists the braid skills
  Proof: the `antigravity` child's answer quoted in report.md.
- [x] README.md and docs/getting-started.md name Antigravity and Gemini CLI and their folders
  Proof: the diff.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [x] The gate command from BRAID.md passes
  Proof: the gate's exit code and summary lines in report.md.
- [x] report.md written with Impact, Verified and Assumed or not checked
  Proof: report.md in the PR.
