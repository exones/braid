---
id: '0105'
title: "Workers keep command output out of their context"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Agents' context grows from command output and polling, and every later turn re-reads it, which burns the weekly usage. Measured 2026-12-03 from the agents' session transcripts: worker sessions grew from about 50k to about 300k tokens of context in 1.5 hours, with 65 to 90 shell calls each; most of the growth was build, test and gate output printed straight into the context. Some agents also polled other threads or background tasks in a loop: one called `t3_thread_wait` 20 times, another 11 times, plus `t3_background_wait`. The user approved this fix on 2026-12-03.

Three rules, in the skills:

1. **Long command output goes to a file.** A worker, reviewer or researcher sends the output of long-running or verbose commands (the gate, builds, test runs, installs, logs) to a file in its scratch or temp folder, and reads back only the exit code, the summary lines and the failures (a tail, or a search for errors), never the whole output. Short commands stay as they are.
2. **No polling.** Agents don't loop on `t3_thread_wait`, `t3_background_wait`, `task_status` or sleep to watch another thread, child or background task. They end the turn and let the result wake them, or run a command they need right now in the foreground with a long enough tool timeout.

3. **Known command sequences run as one script.** When the agent knows a sequence of commands before it starts (the usual git steps: fetch, merge, status, add, commit, push), it runs them as one script call, not one call each; every separate tool call re-reads the whole context. The script stops at the first failed step and prints which one failed (in PowerShell, check `$LASTEXITCODE` after each native command), and its long output goes to a file per rule 1. Exploring, where the next command depends on the last result, stays step by step. Added by the user, 2026-12-03.

Expected size: a few lines in 3 to 5 skill files, plus a decision row.

## Start here

- `.agents/skills/braid-worker/SKILL.md`: the main place; its "Work" and gate steps.
- `.agents/skills/braid-reviewer/SKILL.md` and `.agents/skills/braid-researcher/SKILL.md`: the same short rules, pointing to the worker's where they can.
- `.agents/skills/braid/SKILL.md` ("Launch a subagent", step 4: "Never poll it") and `.agents/skills/braid-pm/SKILL.md` (step 6, "never poll a thread"): what the coordinator and PM already say; keep everything consistent, add only what they lack.
- `.agents/skills/braid/references/limits.md` ("Don't poll or schedule anything"), and decisions D77, D91 in `docs/decisions.md` for the existing no-wait rules.

## Change

- Shared: the braid-worker, braid-reviewer and braid-researcher skills, read by every worker, reviewer and researcher.
- One or two lines per skill, not a new section. Say each rule once (in braid-worker) and point to it from the others where that reads well; the coordinator and PM skills get only what they lack.
- The rule must work on Windows (pwsh) and Linux: name the pattern (redirect to a file, read the exit code, then a tail or a search for errors), not one shell's syntax only.
- Docs: a decision row in `docs/decisions.md` with the rule and the measured cause above; any doc this makes untrue.

## Already decided

- Skill-only change; no CLI change. Fast lane: one worker, one reviewer, one PR into `main`; the user merges it.

## Out of scope

- The fast lane itself and bounded threads (braid 0104 (fast fixes and bounded threads)).
- Changing the coordinator's waits (D91, D117) beyond consistency.

## Completion

- [x] braid-worker says both rules (long output to a file and read back only exit code, summary and failures; no polling loops on `t3_thread_wait`, `t3_background_wait`, `task_status` or sleep; a known command sequence runs as one script that stops and names the first failed step), and braid-reviewer and braid-researcher carry or point to them
  Proof: `rg -n` over `.agents/skills` in report.md showing each of the three rules' lines per skill; the reviewer reads them blind against this box.
- [x] The braid and braid-pm skills and the references agree with these rules: no text tells an agent to poll, wait in a loop or print a whole long output
  Proof: `rg -n -i "poll|t3_thread_wait|t3_background_wait|task_status|sleep" .agents/skills` in report.md, each hit judged consistent or changed.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged, plus the decision row.
- [x] The gate command from BRAID.md passes
  Proof: the gate's exit code and summary lines (test counts) in report.md's Verified section, taken from its output file, per the new rule.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Add the three rules once in braid-worker "Work" (output to a file, no polling, known sequences as one script); braid-reviewer and braid-researcher point to them; braid and braid-pm get only the missing call names and a pointer; decision row D0105.1; no CLI change.
