---
id: '0171/C'
title: "The skills learn the line"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0171/A', '0171/B']
order: 30
---
## Goal

The braid and braid-pm skills describe the line as 0171/A and 0171/B built it, in no more words than today: a wait for a slot is `braid wait --for pm` (the braid goes in the line), the PM's go for a started braid is "continue", Held takes no slot and Go returns to the line, and the user's "Back to the queue" is answered by finishing the step and ending the turn. The user asked for this change of the skills with this goal (2026-12-16).

Expected size: about 40 lines changed in 3 to 5 files, net shorter.

## Start here

- The braid's brief (`../brief.md`) and the reports of 0171/A and 0171/B (the exact commands, outputs and message texts).
- `.agents/skills/braid/SKILL.md` "Launched by a PM" (the Planned-until-start and "Waiting for the PM's go mid-way" bullets) and "Talking to the user" (the timed wait line naming `--for pm`).
- `.agents/skills/braid-pm/SKILL.md` "Running" item 1 (the limit and what it counts, Auto-advance with the Start text, Mid-way waits) and "Hold".
- `.agents/skills/braid-pm/references/plan-format.md` (`limit`, `queue`), `.agents/skills/braid/references/workflow.md` (the lanes table), and grep `.agents/skills/` for `--for pm`, `slot`, `Held from Working`, `waits on the PM`.

## Change

- braid-pm: the limit counts Working braids (waits included), never Queued or Held; Auto-advance sends `continue` instead of `Start` when `--take` says so (one sentence with both texts); Mid-way waits shrinks to what the line now does; Hold: a held braid takes no slot, Go puts it back in the line; a queued row with no braid: launch its coordinator to plan it (planning takes no slot), and take it in its place once `--take` stops skipping it.
- braid: the mid-way wait for a slot is `braid wait <number> --for pm` (the braid goes in the line, the turn ends; the PM's `continue` resumes it from the next ready strand); a "Back to the queue" message: finish the current step to its PR, start nothing new, end the turn; a refused worker launch means the braid is in the line.
- workflow.md's lanes table: Working, Queued and Held rows as the braid decided.
- Prefer naming the command (whose refusals carry the rule) over restating the rule.

## Already decided

- Net words of the changed sections do not grow; report.md gives counts before and after per file (`wc -w` of each changed section or file).
- Changes to `.agents/skills/` are tier L and the user merges them into `main` (AGENTS.md).

## Out of scope

- Any other skill rewrite (0092, 0139).
- CLI or board changes: report a gap as a leftover.

## Plan

1. Word counts before, per changed section, with one script (`wc -w`), run again after.
2. braid `SKILL.md`: "Launched by a PM" gets one go bullet (`Go: start` / `Go: continue`, the texts `braid queue --take` names) and one line bullet (`braid wait --for pm`; the board's `Queue: … put back` message or a refused worker launch: finish the step to its PR, start nothing, end the turn; after a Go, wait for the continue). The timed-wait line in "Talking to the user" says `--for pm` is a wait for a slot. `references/resuming.md` no longer sets `--for pm` waits again.
3. braid-pm `SKILL.md` Running item 1: the limit counts Working (waits included), never Queued or Held; the user's moves include back to the queue and `P<n>`; a queued row with no braid gets its coordinator at once and is taken from its place once Planned; Auto-advance sends the go `--take` names; Mid-way waits shrinks to the line. Hold: no slot, Go puts a started braid back in the line.
4. `plan-format.md` (`limit`, `queue`) and `workflow.md`'s lanes table: Working, Queued and Held as 0171 decided.
5. A grep of each named command and text in `src/`, the `rg` for the old phrases, the gate's picked set, report.md.

## Completion

- [x] braid and braid-pm describe the line, the continue go, the coordinator's answer to "Back to the queue" and the hold that frees its slot, with the commands 0171/A and 0171/B built
  Proof: the skills' diff; each command and message text named in the skills exists in `src/` (a grep per name, in report.md's Verified).
- [x] braid-pm says how a queued row with no braid gets planned and started from its place
  Proof: the diff of braid-pm's Running section.
- [x] The changed sections are no longer than before
  Proof: report.md's word counts before and after per changed section.
- [x] No skill names `Held from Working` as taking a slot, or a Working "waits on the PM's go" badge
  Proof: `rg` over `.agents/skills/` for those phrases, its output in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
