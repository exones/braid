# 0191/D: The move carries the hand-offs

## What changed

- `test/record-move.test.ts`: the record that moves now holds a hand-off, and `braid handoff` prints the same before and after. New cases:
  - a hand-off written on the old branch after the move is printed after the command's fetch without a write, and the next write (a hand-off) takes it in and names it as the previous one;
  - the same with taking in switched off loses it (the known bad case);
  - one name written on both branches keeps both texts; the write that takes it in is the asynchronous one, whose change reads the hand-off through its view;
  - a hand-off taken in by an offline merge is kept when the write is redone on a new tip.
- `docs/braids-format.md`, "Renumbering": the estimate is given again with its why and `--by`; a new step 8 for the hand-offs under `handoffs/<old number>/`, which no command moves.
- No `src/` change: reading the code showed no fault.

## Why

`main` got the hand-offs after 0191/B built the move, so nothing tested the two together.

## Validation

No tests, type check or build ran on this computer (the PM's order); CI on the PR is the proof (Verified).

The renumbering statements, checked against the code:

- Without `--by`, `braid eta` records `pm` only when the request still reads `to: pm`, else `coordinator` (`etaCommand`, `src/commands/requests.ts`); a forwarded request reads `to: user` (`parseRecord`, `src/braids/requests.ts`). `--by` takes `coordinator` or `pm`; the why is the third argument.
- A time already past is refused (`etaAt` returns null for a past ISO time).
- Hand-offs in the braid's folder are read where the braid lives (`onBranch`, `src/braids/handoffs.ts`), so they follow the moved folder.
- The record's ones are listed by the number in their path (`recorded`), and `braid handoff` has no move or delete (`src/commands/handoff.ts`).
- A new hand-off is at least a second after every one under that number (`sendHandoff`), so sending 0005's own again makes it the newest.
- Checkpoints print the newest per item id of the number's folder (`checkpointsIn`).
- `--thread` left out is the caller's own thread (`handoffCommand`).

## Docs

- `docs/braids-format.md`: updated.
- `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI help: unchanged; no behaviour changed.

## Open

nothing

For later items: none
Needs the user: none

## Impact

no impact outside its own code

## Verified

- The renumbering steps match the code: the list under Validation.
- A hand-off reads the same before and after the move, and one written on the old branch after it is read after a fetch and taken in by the next write, with nothing lost: CI run 51503813694 at e2e6dce4, green on both systems. These tests in `test/record-move.test.ts` passed on both:
  - "a project with braid-requests moves with its first write: every kind of file reads the same before and after, and the old branch stays" (now with a hand-off);
  - "a hand-off written on the old branch after the move is printed after the fetch, and the next write takes it in";
  - "the same late hand-off without taking in the old branch is lost: the check above can fail";
  - "one hand-off name written on both branches keeps both texts, read and then taken in by the asynchronous writer";
  - "a hand-off an offline merge took in is kept when the write is redone on a new tip".
- Test counts from that run's log: Windows, Node 2480 tests, 2479 passed, 0 failed, 1 skipped, and Pester 195 passed, 0 failed, 0 skipped; Ubuntu, Node 2480 tests, 2476 passed, 0 failed, 4 skipped, and Pester 193 passed, 0 failed, 2 skipped.
- The merge of `main` at 0ddb92cc into the braid branch is proven by the same run: the PR's base holds it.

## Assumed or not checked

- inferred: no fault in `src/`: from reading `lateChangesG`, `takeInG`, `rebaseG` and `viewAtG`.
- not checked: the renumbering steps weren't run end to end.
