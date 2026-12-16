---
id: '0171/E'
title: "Final review fixes: sprinter cards and the continue texts"
status: Planned
labels: ["kind:task", "tier:L"]
dependencies: []
order: 50
---

## Goal

Fix the final review of 0171's PR #605 (review comment https://github.com/exones/braid/pull/605#issuecomment-7783284182): the board offers line moves on a sprinter's braid that the line can't make, and two texts leave out who resumes a braid. Tier L only because one sentence of the braid-pm skill changes.

Expected size: about 60 lines in 5 files.

## Start here

- The review comment above: the blocking finding and suggestions 1 and 2.
- `src/board/model.ts` around 1425-1434 (`requeue`, `heldNote`) and `programmeOfBraid` in `src/board/programme.ts` (about 272-273): a braid tied to a plan only by a sprinter launch record counts.
- `src/commands/queue.ts`: `programmeOf`, `queueCommand`, `placeForGo`, `unqueueCommand`: they read `plan.rows` only.
- `src/board/steer.ts`: `goLineText`.
- `.agents/skills/braid-pm/SKILL.md`, Running item 1: unqueue.

## Change

- The board: offer "Back to the queue" (`requeue`) and the held card's "Go: to the front of the line" note only when the running plan has a row for the braid, as the CLI decides. Add a test with a row-less sprinter card (Working and held), as the reviewer reproduced it with `toBoard`, a plan with `rows: []` and `sprinters: [{braid: "0403"}]`.
- `goLineText`: say what the Back to the queue message and the skill say: finish the current step to its PR (CI and review run), start nothing new; the PM's continue resumes it.
- braid-pm Running item 1: unqueue of a started braid puts it back in Working, not Planned; say who resumes it (the PM sends its coordinator the continue). Keep the skill's word count no higher than now; give the counts before and after in report.md.
- Docs that state either point (`docs/board.md`, `docs/cli.md`): true after the change.
- Shared: `programmeOfBraid` and the board's lane moves, used by every card.

## Already decided

- The CLI's rule (a row in the running plan) is the right one; the board follows it, not the other way round.
- Sprinter braids stay out of the line (out of scope of 0171: the fast lane's sprinter slots).

## Out of scope

- Anything else in the review comment; suggestion 3 (the braid report) is the coordinator's.

## Plan

1. `deriveBoard` (`src/board/model.ts`): offer `requeue` and the held card's Go note only for a braid with a row in a running plan (a set built from `plan.rows`, as `programmeOf` and `placeForGo` read it), not for every braid `programmeOfBraid` tags; test it with a row-less sprinter card next to a row card, Working then held (`test/board-line.test.ts`).
2. `goLineText`: the Back to the queue message's sentence (finish the current step to its PR, CI and review run, start nothing new, end the turn; the PM's continue resumes you); update the tests that pin the text.
3. braid-pm Running item 1: unqueue of a started braid needs the PM's `Go: continue`; trim elsewhere so the word count doesn't grow.
4. `docs/board.md` (Back to the queue, Go goes back to the line) and `docs/cli.md` (unqueue): true after the change.

## Completion

- [x] A sprinter's braid with no row in the running plan gets no "Back to the queue" and no "to the front of the line" note; a braid with a row keeps both
  Proof: a new board test with a row-less sprinter card (Working, then held) that fails before the change and passes after; the existing `test/board-line.test.ts` passes.
- [x] The Go-to-the-line text and braid-pm's unqueue line say who resumes the braid and that the current step finishes first
  Proof: the test of `goLineText`'s text, and the braid-pm diff with word counts before and after in report.md.
- [x] Docs true for both
  Proof: report.md lists `docs/board.md` and `docs/cli.md` as updated or unchanged.
