# 0171/E report: final review fixes (sprinter cards and the continue texts)

Fixes the blocking finding and suggestions 1 and 2 of the final review of #605.

- **The board follows the CLI's rule.** "Back to the queue" (`requeue`) and a held card's Go note ("was Working · Go: to the front of the line", "back to its place") are offered only for a braid with a row in a running plan (`deriveBoard` in `src/board/model.ts`, a set built from the running plans' `rows`). Before, they keyed off `programmeOfBraid`, which also tags a sprinter's braid tied to the plan only by its launch record, so the card offered a move `braid queue` always refused and a Go note the Go didn't do. The card's 🧭 programme tag is unchanged.
- **`goLineText`** (`src/board/steer.ts`), the coordinator's text when a Go puts its held braid back in the line, now says what the Back to the queue message and the skill say: `… at place 1. Finish the current step to its PR (CI and review run), start nothing new, then end your turn. The PM's continue resumes you.`
- **braid-pm, Running item 1:** unqueue was "back to Planned, its plan kept"; now "out of the line; a started braid then needs your `Go: continue …`", so the PM knows it resumes the braid (an unqueue wakes neither the PM nor the coordinator). Word count of `.agents/skills/braid-pm/SKILL.md` (`wc -w`): 4868 before, 4864 after; the room came from "on your own, except", "by their word: then", "a replacement (item 3)" and dropping "and leaves it in place" after "skips … naming why".

Docs: `docs/board.md` (the Held lane row, Back to the queue and "Go goes back to the line": a row in a running plan; a sprinter's braid with no row gets neither; the go text quoted anew), `docs/getting-started.md` (the same for a release) and `docs/cli.md` (`braid hold` and `braid release`: a row in a running plan; `braid unqueue`: a started braid resumes when the PM sends the continue) updated. No decision of the user's to record.

For later items: none.
Needs the user: none (the skill change rides in #605, which is the user's merge already).

## Impact

- components: the board's Back to the queue button and held-card Go note no longer show on a sprinter's braid with no plan row (`rg "programmeOfBraid|requeue|heldNote" src web`: `deriveBoard` alone sets both; `web/src/Lanes.tsx` only reads them; the 🧭 tag and programme counts still use `programmeOfBraid`, unchanged); the coordinator's go text after a Go into the line (`goLineText`, called from `src/board/holding.ts` and `src/board/steerer.ts`); the braid-pm skill's unqueue line.
- docs: `docs/board.md`, `docs/cli.md`, `docs/getting-started.md` as above.
- client communication: the braid-pm change reaches running PMs with 0171's skill news after #605 merges.

## Verified

- A row-less sprinter card gets neither move; a row card keeps both: new test in `test/board-line.test.ts` ("a sprinter's braid with no row…"); before the fix it failed (`actual: [ 'In Progress', true ]`, log Found: 2026-12-16), after it passes.
- The new go text: `test/board-line.test.ts` and `test/board-hold-go.test.ts` assert the full text.
- Gate: `npm run verify -- -Tests` with 15 files (below): exit 0, tests 245, pass 245, fail 0, about 6 minutes.
- Word counts: `wc -w .agents/skills/braid-pm/SKILL.md` 4868 at da3678d2, 4864 after.

Test set: the picker suggested 120 of 160 files (`src/board/model.ts` is a hub); per BRAID.md I ran the tests of the moves, the line, the hold and Go, sprinters and programmes: board-line, board-hold-go, board-hold-all, board-lane-moves, board-steer, line, queue, queue-take-wake, plan-queue, sprinters, marks, programmes, board-card-chip, facts, launch. The rest is left to CI.

## Assumed or not checked

- inferred: no real board click or T3 message checked; the board reads `requeue`/`heldNote` only from the model (web unchanged).
