---
id: '0135/D'
title: "The skills: when no place is free"
status: Planned
labels: ["kind:story", "tier:L", "ask:process"]
dependencies: ['0135/J']
order: 40
---

## Goal

Coordinators and PMs know what to do when there is no free place: start nothing, say so once, end the turn, and go on when the board or the PM says a place is free.

Expected size: about 60 lines in 5 files, skill text only.

## Start here

- `.agents/skills/braid-pm/SKILL.md` ("Running", "Auto-advance", "Mid-way waits", "Provider limits") and `references/plan-format.md` (`limit`, `queue`).
- `.agents/skills/braid/SKILL.md` ("Launch a subagent", "Launched by a PM", "The line"), `references/limits.md`, `references/workflow.md` (the lanes table).
- 0135/C's and 0135/J's reports: the words, the exit code and the messages as built.

## Change

- braid: a worker launch refused for want of a place is neither an error nor a hold. The braid is back in the line; finish what runs (reviews, fixes, CI), then end the turn until the PM's `Go: continue`. No retries. Reviewers, fixes and relaunches go ahead as always.
- braid-pm: when the take says no place is free, start nothing, say it once in the digest and end the turn; the board's `Queue:` message is the wake. Going past it (by name, with the flag) only on the user's word.
- braid-pm: first what frees places: reviews, merges and live checks of the braids in Working.
- `references/limits.md`: the pace beside the pause (the places hold back new items; the pause stops agents at the limit), and that the threshold is the machine's (`braid limits set`), not `BRAID.md`'s.
- Shared: the skills every coordinator and PM reads.

## Already decided

- The user, 2026-12-25 (sleepy-tiger-qfi2 A): the next strand of a running braid may wait too.
- The programme's `limit` stays as it is; the places come on top.
- Skill changes are made because the user asked for this goal; the user merges them with the final PR (AGENTS.md).

## Out of scope

- Code. The order over Working and Queued: 0135/K adds its own lines if it needs any. Holds and the pause texts.

## Plan

- One section, `No free place`, in `references/limits.md` holds the rules (what waits, what never does, exit 4, the way past); both skills point to it.
- The PM's part (the take, the board's message, finishing first, the flag) is one bullet beside "Auto-advance". Short pointers in the coordinator's launch step and "The line", the workflow's tables, the fast lane and the plan format.
- Every quoted message is checked against the code.

## Completion

- [x] Both skills say what to do without a free place and what wakes the thread afterwards
  Proof: the skill diff, its quoted output matching 0135/J's code.
- [x] They say what never waits, and how the places differ from the pause and from a hold
  Proof: the skill diff; no text left about "waiting for a slot" for the pace; the skills' own tests pass in CI.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Failure modes (tier L, agent instructions): a coordinator that reads the refusal as a hold and stops its reviews; one that retries the launch in a loop; a PM that goes past the places by itself.
