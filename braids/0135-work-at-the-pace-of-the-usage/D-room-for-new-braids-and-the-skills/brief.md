---
id: '0135/D'
title: "The skills: starting braids over pace"
status: Planned
labels: ["kind:story", "tier:L", "ask:process"]
dependencies: ['0135/C']
order: 40
---

## Goal

The PMs and coordinators know what "nothing new over pace" means: the PM's take may give nothing, that is neither a hold nor an error, and running braids go on to their end.

Expected size: about 60 lines in 5 files, skill text only.

## Start here

- `.agents/skills/braid-pm/SKILL.md` ("Running", step 1: the limit, "Auto-advance", "Mid-way waits"; "Provider limits") and `references/plan-format.md` (`limit`, `queue`).
- `.agents/skills/braid/SKILL.md` ("Launched by a PM", "The line") and `references/limits.md`, `references/workflow.md` (the lanes table).
- 0135/C's report: the take's output, the board's message when the pace is back, and the form of the order in the plan file.

## Change

- braid-pm: when `braid queue --take` says over pace, start nothing, say so once in the digest, not at every wake, and end the turn; the board's `Queue:` message when the pace is back is the wake. Never retry in a loop. Naming a braid (`--take <number>`) goes past the pace only on the user's word.
- braid-pm: one order over Working and Queued, and it is the user's; the PM moves a braid in it only on the user's word. A started braid may go back to the queue by hand; it then waits like a new one and keeps its place.
- braid-pm: answer first what the highest braids in Working need (reviews, merges, live checks): finishing comes before starting.
- braid: over pace changes nothing for a braid in Working: workers, reviewers and fix rounds launch as always. A braid put back in the queue may wait longer for its `Go: continue`.
- `references/limits.md`: the pace beside the pause (the pace holds back new braids, the pause stops agents at the limit), and that the threshold is the machine's (`braid limits set`), not `BRAID.md`'s (the user, 2026-12-22, point 1).
- Shared: the skills every coordinator and PM reads.

## Already decided

- The programme's `limit` stays as it is, its default of 2 included: the pace comes on top of it. This replaces the braid's decision 14; `braid pace room` is not built, since the take answers.
- Skill changes are made because the user asked for this goal; the user merges them with the final PR (AGENTS.md).

## Out of scope

- Code. The fast lane and its cap: a sprinter's fix is not taken from the line. Any change to holds or the pause texts.

## Completion

- [ ] braid-pm says what to do when the take gives nothing for the pace, and what wakes the PM afterwards
  Proof: the skill diff, its quoted output matching 0135/C's code.
- [ ] The braid skill and its references say that a braid in Working never waits for the pace, and how the pace differs from the pause
  Proof: the skill diff; `rg -n "waiting for a slot|pace room|exit 4"` over `.agents/skills` finds nothing about the pace; the skills' own tests pass in CI.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Failure modes (tier L, agent instructions): a PM that reads "over pace" as a hold and stops its running braids; one that retries the take in a loop; one that goes past the pace by naming a braid itself; a coordinator that stops launching reviewers over pace.
