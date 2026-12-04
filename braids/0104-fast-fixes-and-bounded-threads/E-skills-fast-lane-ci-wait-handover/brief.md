---
id: '0104/E'
title: "Skills: fast lane, CI wait, handover"
status: To Do
labels: ["kind:task", "tier:L"]
dependencies: ['0104/A', '0104/B', '0104/C']
order: 50
---

## Goal

The skills tell agents how to use what 0104/A to C built: a fix coordinator runs a small, diagnosed fix end to end; the PM knows when to use the fast lane and how; agents that can't watch a PR wait for CI with `braid pr wait`; coordinators and PMs know what a handover holds and that a fresh session starts from it. The text stays short.

Expected size: about 200 lines in 6 files.

## Start here

- The braid branch's log and the reports of 0104/A, B and C: the exact command names, exit codes and messages.
- `.agents/skills/braid/SKILL.md`: "Launch a subagent", "Run an item", "Coordinator habits", "Launched by a PM".
- `.agents/skills/braid/references/workflow.md` ("Tiers") and `references/resuming.md` (what a fresh coordinator reads).
- `.agents/skills/braid-pm/SKILL.md`: launching coordinators, holds, its plan file and `Resuming` note.
- `.agents/skills/braid-worker/SKILL.md`: where it waits for CI.

## Change

- New `.agents/skills/braid/references/fast-lane.md`, the fix coordinator's reference (short, one rule per bullet):
  - when it applies (cause known, one PR, named files, about a day or less, no user decision) and when not (unknowns, several steps, measurements, user decisions: the full process);
  - the steps: optional researcher or explorer subagent; worker subagent (`braid launch --role worker`); reviewer subagent on the PR; blocking findings to the same worker, at most 2 rounds, then escalate to the PM ("not small after all");
  - CI: `braid pr wait <n> --head <reviewed head>`, no polling loop;
  - one message to the PM: ready to merge #N at head X, the review result, the CI result, "not checked live" unless a live check ran; it never merges;
  - a hold from the PM goes to every child;
  - the record: the brief, a short report with `## Verified` and `## Assumed or not checked`, a surprises-only log, all in the same PR.
- `.agents/skills/braid-pm/SKILL.md`: a short "Fast lane" section: when, the tier S `fast` brief (cause, files, done and its proof) with `braid new`, `braid launch <id> --role fix --thread <own id>`, at most 3 in flight, the fix coordinator's message and the user's merge.
- `.agents/skills/braid/references/workflow.md`: a row in the tier table for the fast lane (tier S `fast`: fix coordinator, reviewer subagent, at most 2 rounds), and the CI line in "Checks and reports" naming `braid pr wait` for agents that can't watch.
- CI waits: the coordinator skill and the worker skill say to use `braid pr wait` instead of sleep-and-poll loops, where they wait; a top-level coordinator keeps its PR watches.
- Handover: the coordinator skill and the PM skill say what a handover holds (coordinator: a log checkpoint; PM: the plan file and a `Resuming` note) and that the board's size-valve message asks for it, after which a fresh session starts from it (`resuming.md`). If 0104/C found that the board can restart a session, say so; if not, say the board only marks and messages.
- Known long waits (the user, 2026-12-04): the coordinator and PM skills say to write the hand-off before a wait expected to outlast the 1-hour prompt cache (a hold, a long run, an overnight wait), so the thread doesn't wake later and re-read its whole context uncached; the board's cache trigger (0104/C) is the safety net, not the rule.
- Where a skill tells an agent to run `braid pr wait` or another long command, it gives the tool timeout (avoids #438's review finding: the wait died at the shell tool's 2-minute default), and never tells a top-level coordinator to wait in the foreground.
- `docs/decisions.md`: one entry for the fast lane (why: the 2026-12-02 finding in the goal's background).

## Already decided

- Keep the text short: the fast-lane reference under about 400 words, the PM section under about 150; no restated rules that already exist elsewhere, link them.
- Skill changes are the user's merge (AGENTS.md); this strand's PR merges into the braid branch under the preset, the final PR into `main` is the user's.
- 0092 (shorter skills), planned later, shortens around the fast lane and keeps it.

## Out of scope

- Shortening the existing skills (0092).
- `BRAID.md`, `AGENTS.md`, `CLAUDE.md` (proposals go to the final report).

## Plan

1. New `braid/references/fast-lane.md` from the brief's bullets, wording taken from `braid launch --role fix`'s refusals and `braid pr wait`'s exit codes (0104/A, B).
2. `braid-pm`: a "Fast lane" section; the hand-off before a long wait, the size valve's ask and "the board starts the fresh session" in "Running"; fix coordinators get the hold.
3. `braid`: the watch rule names `braid pr wait` for coordinators that can't watch; the board's hand-off ask; the long-wait hand-off; the tool timeout for a long command; "Launched by a PM" points a fix coordinator at the reference.
4. `references/handoff.md`: rows for the valve and a long wait, what a hand-off holds, and that the board starts the fresh session when it asked (0104/C's report).
5. `references/workflow.md`: the `S fast` tier row and `braid pr wait` in "Checks and reports". `braid-worker`: `braid pr wait` with its tool timeout where it would wait.
6. `docs/decisions.md`: D0104.5 for the fast lane. Gate: `npm run verify` (docs only).

## Completion

- [x] `references/fast-lane.md` holds when it applies and when not, the steps, the 2-round limit and escalation, the CI wait, the one PM message, the hold, and the record
  Proof: the file in the PR; its word count in report.md (`wc -w` or equivalent output), under about 400.
- [x] The PM skill has a short fast-lane section and the workflow's tier table has the fast-lane row
  Proof: the diff of both files in the PR; the section's word count in report.md.
- [x] The coordinator and worker skills name `braid pr wait` where they wait for CI, and the coordinator and PM skills say what a handover holds and that a fresh session starts from it
  Proof: `rg -n "pr wait|handover holds|fresh session" .agents/skills` output in report.md, one hit per named place.
- [x] The coordinator and PM skills say to hand off before a known long wait (a hold, a long run, an overnight wait), and every long wait they name has its tool timeout
  Proof: `rg -n "long wait|timeout" .agents/skills` output in report.md, one hit per named place.
- [x] Every command, flag and exit code named in the skills exists as 0104/A to C built it
  Proof: for each one named, the `braid <command> --help` line or test name quoted in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Verified and Assumed or not checked sections
  Proof: report.md in the PR.
