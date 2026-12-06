---
id: '0106'
title: "Fresh coordinator sessions at every strand border"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: main
---

## Goal

Long-running coordinator and PM threads burn the usage. Measured 2026-12-03 from the session transcripts: about 85% of usage came from re-reading long contexts. Every model call re-reads the whole context, and a wake after an hour idle re-caches it at full price. Coordinators carried 470k to 840k tokens, because one coordinator runs all of a braid's strands, and the PM thread grows the same way. A fresh start (skills, brief, a hand-off) costs about 30k to 50k tokens. The user decided this fix on 2026-12-03.

Four rules, in the skills:

1. **Coordinator: a hand-off at every strand border.** When a strand is merged into the braid branch, and before launching the next worker, the coordinator writes a new `braids/<n>/handoffs/<UTC time>-<moment>.md`, commits and pushes it, tells the PM "hand-off written at <commit> (<n> <title>)" and ends its turn. The PM then sends it a queued message with `freshContext: true`: "Fresh session for braid <n>. Reread your skills (braid), run `braid view <n>` and read a new `braids/<n>/handoffs/<UTC time>-<moment>.md`; continue from its next step; don't redo finished work; ask the PM if anything is unclear." Also once a day: a coordinator whose session has run a day without a strand border writes a hand-off at its first safe moment (no worker running) and gets the same reset. A braid with no PM: the coordinator writes the hand-off and tells the user it's ready for a fresh session (one line).
2. **Coordinator: a new task always gets a fresh worker.** Fix rounds on the same PR still go to the same worker, as today. A new strand, or new work for an old worker or spike thread, never does.
3. **PM: a daily hand-off of its own.** The plan file carries a "Resuming" note. Once a day, at a quiet moment, the PM updates it and its plan, pushes them, and restarts itself with a queued `freshContext` send to its own thread. The skill says this self-restart is to be tried live by the PM. The PM also sends the fresh-session message to coordinators after their hand-offs (rule 1).
4. **The hand-off's fields are written once,** in one short reference, `.agents/skills/braid/references/handoff.md`, and the skills point to it. Fields: where each strand stands; open PRs with heads and what they wait for; children still running, with thread ids; open requests and decisions so far; anything not in the brief or log; the exact next step. braid 0104 (fast fixes and bounded threads) later adds an automatic trigger (the size valve); write the reference so that trigger can point to the same file.

Keep it short: a few lines per skill, conditions in a table if needed, no new long sections.

## Start here

- `.agents/skills/braid/SKILL.md`: "Launch a subagent" step 4 ("Fixes, answers and verdicts go to a worker's child …": keep consistent with rule 2), "Run an item", the after-the-merge step for strands, and the "Resuming" paragraph near the top.
- `.agents/skills/braid/references/resuming.md`: a fresh session after a hand-off reads the hand-off first; point there.
- `.agents/skills/braid-pm/SKILL.md`: its plan file, coordinator messages and "Resuming" section.
- `.agents/skills/braid/references/workflow.md`, if it describes the strand-to-strand step.
- `docs/decisions.md` (D08: versioned context for fresh sessions), `docs/braids-format.md` (files in a braid folder), README and docs from BRAID.md `docs`.

## Change

- Shared: the braid and braid-pm skills, read by every coordinator and PM; the new reference `.agents/skills/braid/references/handoff.md`.
- New reference: the hand-off's fields and when it is written (strand border, daily), short, phrased so another trigger can point at it.
- A few lines per skill pointing to the reference; no new long sections.
- `handoffs/` is a new folder in a braid folder: say so where the braid folder's files are listed (`docs/braids-format.md`), and check `braid check` accepts it.
- Docs: a decision row in `docs/decisions.md`, "a fresh session at every strand border", with the measured cause above; any doc this makes untrue.

## Already decided

- Skill-and-docs change; no CLI change. Fast lane: one worker, one reviewer, one PR into `main`; the user merges it.
- The PM's self-restart is untested; the skill says the PM tries it live.

## Out of scope

- The automatic size-valve trigger (braid 0104 (fast fixes and bounded threads)).
- Output-to-file and no-polling rules (braid 0105 (Workers keep command output out of their context)), changing the same skills in parallel: if it merges first, merge `main` and resolve.

## Completion

- [x] `.agents/skills/braid/references/handoff.md` lists the hand-off's fields and triggers (strand border, daily), and the braid skill says: write it at each strand border and daily, commit and push, tell the PM (or the user without a PM) and end the turn; a fresh session reads it
  Proof: `rg -n "handoff" .agents/skills` in report.md showing each pointer; the reviewer reads them blind against rule 1 and rule 4 of the Goal.
- [x] The braid skill says a new strand or new work always gets a fresh worker, fix rounds on the same PR the same worker, with no contradicting text left
  Proof: `rg -n -i "child|t3_thread_send|fresh worker" .agents/skills/braid` in report.md, each hit judged consistent or changed.
- [x] The braid-pm skill has the daily self hand-off (plan "Resuming" note, push, queued `freshContext` send to its own thread, marked to be tried live) and the fresh-session message to coordinators after their hand-offs
  Proof: the quoted lines in report.md; the reviewer checks the message text matches rule 1.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, with the decision row
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's exit code and summary lines in report.md's Verified section.
- [x] report.md written with Impact, Verified and Assumed or not checked sections; a surprises-only log
  Proof: report.md and the log in the PR.

## Plan

Add the `handoff` reference; edit the braid and braid-pm skills (fresh worker per new task, hand-off at strand border and daily, PM message, plan "Resuming" note); update braids-format and decisions; run the gate.
