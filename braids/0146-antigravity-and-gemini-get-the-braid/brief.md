---
id: '0146'
title: "Antigravity and Gemini get the braid skills"
status: Outline
labels: ["kind:story"]
dependencies: []
related: ['0132', '0135']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine. The user, 2026-12-07: "we are not shipping skills for Antigravity and Google models".

An agent running in Google Antigravity or Gemini CLI, in any project, finds and uses the braid skills the same way Claude, Codex and Cursor agents do, and braid can run its roles on Gemini models through T3 when the user chooses to.

## What the PM found (2026-12-07)

- `scripts/Install-Skills.ps1` installs the skills into `~/.cursor/skills`, `~/.codex/skills`, `~/.claude/skills` and `~/.braid/skills` only. The README and getting-started say "Claude, Codex and Cursor".
- Antigravity reads skills (a folder with `SKILL.md`, `name` and `description` front matter, the same shape as ours) from the workspace's `.agents/skills/` (so this repository already works) and from a global folder. Its docs name `~/.gemini/config/skills/` now; older versions used `~/.gemini/antigravity/skills/`; one docs variant names `~/.gemini/antigravity-cli/skills/`. A forum report says global skills were not found on Windows in one version. Which path the installed version reads must be checked on a real install, not taken from the docs.
- Gemini CLI reads user skills from `~/.gemini/skills/` (one folder deep), lists them with `/skills` or `gemini skills list`, and asks before activating one.
- T3 offers an `antigravity` provider (Gemini 4 Neon, Carbon, Hydrogen and Orchestrator models, option `thought_level`) that can run child tasks, and Cursor offers Gemini models too. `BRAID.md` `models` names no Google model today.
- Usage and tracing: braid reads Claude Code and Codex calls directly and T3's per-turn totals for the rest (Cursor included); Antigravity threads should show through T3's totals, unchecked. Provider limits for an unmeasured provider show "not measured" (as for Cursor).

## Change (to settle at planning)

- The installer also installs into the Antigravity global folder(s) and `~/.gemini/skills`, with the same `.braid-install.json` record; the docs and README name Antigravity and Gemini CLI.
- Check the skills read correctly there: front matter accepted, references found by relative path, and the T3 tools they name (`delegate_task`, `t3_thread_send` …) work from an Antigravity thread in T3. List what differs (tool names, wait behaviour, compaction) and fix the skill text only where needed (the skills are the user's merge).
- The board and `braid usage`/`braid stats` show Antigravity threads with their provider and model; limits show "not measured" unless T3 reports them.
- Whether any role runs on a Gemini model by default is the user's choice (`BRAID.md` `models`); this story only makes it possible and documents the option names.

## Already decided

- Same skills for every agent; no Gemini-only copies.
- Nothing on drive F:; checks use a temp home.

## Open questions

- Which global path(s) to install into (all known ones, or detect the installed version)?
- Does Gemini CLI need anything beyond the folder (e.g. `gemini skills link`), and does it count as a supported agent or only Antigravity?
- Should the user try a role on Gemini (for example a reviewer on Gemini 4 Neon) as part of this story's proof?

## Size

Expected: one story, tier S or M (installer, docs, a live check in a real Antigravity thread, possibly small skill fixes). Could run as a fast lane once the open questions are settled.
