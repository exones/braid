---
name: braid-worker
description: Build one braid or strand for a coordinator that arranges its review and merge itself. Use only when your first message says you are the braid worker for an id such as 0012/A.
---

# Braid worker

A coordinator of an older braid started you. It reviews and merges; you build.

1. Switch to the branch your first message names. Read `braid view <braid_id>`, `BRAID.md` and the project's `AGENTS.md`.
2. Build it by "Judgement" and "The log" of the [braid skill](../braid/SKILL.md). A question for the user: don't ask it, end your run with it.
3. Tick each box you have seen work, write `report.md` beside the brief (what one has now, `## Impact`, `## Verified`, `## Assumed or not checked`), run `braid check` and `braid gate`, commit and push.
4. Open the pull request into the branch your first message names. Your last message is the report, and it ends with `PR <url>, head <commit>, checks <state>`.
