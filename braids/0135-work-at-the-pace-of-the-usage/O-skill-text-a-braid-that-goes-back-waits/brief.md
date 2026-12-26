---
id: '0135/O'
title: "Skill text: a braid that goes back waits too"
status: Planned
labels: ["kind:task", "tier:L"]
dependencies: ['0135/K']
order: 55
---

## Goal

A coordinator whose braid is marked to go back to the queue recognises the refusal of its next strand's launch and does the same as without a free place. One sentence in the braid skill lacks this case.

Expected size: about 5 lines in 1 file.

## Start here

- `.agents/skills/braid/references/limits.md`, "No free place": the "What waits" sentence and the "Exit 4" point.
- The two refusals of `braid launch --role worker` as built (`src/commands/launch.ts` and what it calls), pinned by `test/launch.test.ts`.

## Change

- `.agents/skills/braid/references/limits.md`: "What waits" also names the next strand of a braid marked to go back to the queue, because more is at work than there are places. Exit 4 then says `<number> goes back to the queue: …`; do the same as for `no free place`. Quote the message as the code prints it, and check that every step of the "Exit 4" point also holds for this refusal; where one doesn't, say what differs.
- Shared: the braid skill, read by every coordinator; `limits.md` is also linked from the PM's skill.

## Already decided

- The user, 2026-12-26 (clever-button-wx16, A): complete the sentence; the user merges it with the final PR.
- Found by 0135/E's worker and confirmed by its reviewer (PR #830). The worker found the other skill sentences about the line and the places true.

## Out of scope

- Any other change to a skill, code, the docs in `docs/` (0135/E has them), and the wording of the refusal itself (leftover 2026-12-26-mw46).

## Plan

1. Read both refusals in `src/commands/launch.ts` and `src/pace/gate.ts`, and check each step of the "Exit 4" point against the one for a marked braid.
2. Complete the "What waits" and "Exit 4" points in `limits.md`; nothing else in the skill.
3. Check the docs of BRAID.md, run the type check, write report.md, open the PR.

## Completion

- [x] "No free place" says that a marked braid's next strand waits too, how its refusal reads and what to do then
  Proof: the diff, with the quoted words matching the message in the code; a wrong quote or a step that doesn't hold for this refusal would fail it. The skills' own tests pass in CI.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI on both systems for the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Failure modes (tier L, agent instructions): a coordinator that reads this refusal as an error or a hold and stops its reviews, or launches again in a loop. No regression test beyond the skills' own: it is text.