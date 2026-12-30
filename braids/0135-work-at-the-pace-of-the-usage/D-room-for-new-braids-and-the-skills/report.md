The skills now say what a coordinator and a PM do when no place is free: start nothing, say it once, finish what runs and end the turn; the board and the PM's go wake them. Skill text only; with the mode `shadow` or `off` nothing waits, and the text says so.

What changed:

- **`braid/references/limits.md`**, new section "No free place": how it differs from a pause and a hold, what waits and what never does, exit 4 of `braid launch --role worker` (no retry, no wait or question of its own), a braid that is in no line, `--over-places`, and the note when the places aren't known. The file also says that the `session` and `weekly` thresholds are the machine's (`braid limits set`), not `BRAID.md`'s.
- **`braid/SKILL.md`**: exit 4 beside exit 3 in "Launch a subagent"; running the launch again is safe except after exit 4; "The line" names both launch refusals, and the case where the braid is in no line and no go comes.
- **`braid-pm/SKILL.md`**: "Auto-advance" stops taking once a take of the turn found no free place; a new bullet "No free place" beside it: what the take's refusal means, the board's `Queue: a place is free on …`, first the reviews, merges and live checks that free places, and `--over-places` only for a braid the user asked for by name. The digest's queued part, the board's nudge and the fast lane follow it.
- **`braid/references/workflow.md`**: the Queued lane and the table of failure modes. **`fast-lane.md`**: a sprinter whose worker gets no place ends its run and tells the PM. **`plan-format.md`**: the places come on top of `limit`.

"Slot" stays the word for the programme's `limit`, "place" is the pace's; no text calls a place a slot.

Decisions (the brief didn't settle them):

- A braid in no line (no PM) has nobody to wake its coordinator: it sets a timed wait of 2 hours and launches once at that wake. This is no loop: one launch per wake of the board, as the refusal itself says "launch it again later".
- A fast-lane fix has no plan row, so it is in no line either: its PM sets the same timed wait and tells the sprinter to launch again.
- The board's nudge to a PM whose programme only waits for a place: end the turn again, no question to the user.

Docs checked, all unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help, `docs/development.md`, `docs/decisions.md` (D0135.6 holds the user's decision), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`. None describes what the skills say about a missing place; 0135/J documented the behaviour.

For later items:

- The board could tell the PM of a fast-lane fix, or the coordinator of a braid without a programme, when a place is free; today only braids in a line are told, so these two use a timed wait.

Needs the user: none

## Impact

- components: the `braid` and `braid-pm` skills, read by every coordinator, PM and sprinter; `limits.md` is linked from both skills, `workflow.md`, `resuming.md` and `autonomy.md` (`git grep limits.md -- .agents`), and its existing headings are unchanged.
- client communication: running coordinators and PMs need the news after the merge into `main` and an install, and before `braid pace on`.

## Verified

- The quoted messages, flags and the exit code are the code's: `git grep -c -E` for each found it in `src/pace/gate.ts` (`no free place on`, `the places on … aren't known`), `src/commands/launch.ts` (`NO_PLACE_EXIT = 4`, `Nothing launched.`, `waits in its programme's line`, `is in no line, so nobody is told when a place is free`), `src/commands/queue.ts` (`; nothing taken`, `launch … with --over-places`) and `src/board/queuewake.ts` (`Queue: a place is free on`, `It is kept for 30 minutes`).
- What waits, what never does and what happens in `shadow` and `off`: read in `claimPlace` and `look` (`src/pace/gate.ts`), `launchCommand` (`src/commands/launch.ts`) and `placeCheck` and `takeFirst` (`src/commands/queue.ts`).
- The worker gate: `braid gate` ran `npm run typecheck` (both TypeScript projects), exit 0, no errors. It runs no tests.
- The braids are valid: `braid check` printed `braids OK: 190 braids, 442 strands`.

## Assumed or not checked

- assumed: the skills' own tests and the full suite pass; no test runs on this computer, so CI on the PR's final head is the proof, on both systems.
- not checked: an agent following the new text with the mode `on`; the machine's mode stays `shadow`.
- not checked: the timed wait of a braid in no line, tried for real; its command and its wake are as the skill already describes them.
