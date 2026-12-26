# 0135/E: Docs for working at the pace of the usage

## What changed

- **A "What happens when" table** for the pace, as built, in `docs/board.md`.
- **`docs/cli.md`, Pace:** how to turn the rule on, how the pace relates to the pause at the limit, how to read `braid pace log`, what happens to a window with no reset time, and where a braid sent back stands in its line.
- **Stale statements corrected:** `docs/getting-started.md` still said the thresholds are changed with `limits:` in `BRAID.md`, and `docs/board.md` said the same on the chip and named a "band". The roadmap said a launch that waits for a place was not built.
- **`docs/getting-started.md`:** one paragraph on the pace.
- **"Position" and "place":** the order's uses of "place" in the docs' own prose now read "position". Quoted command output, the `--at <place>` option and the queue wake's messages stay as the code says them.
- **Decisions:** why no tokens are used and why the speed is a range (D0135.4), where a braid sent back stands (D0135.10), and D0135.12: 0135 supersedes 0115.
- **0115:** its brief is `Dropped` (as already recorded by `braid drop`) with a first line under its Goal naming 0135 and what stays out; the roadmap says the same.
- **Help text:** one clause of `braid launch`'s help in `src/cli.ts` said a braid marked to go back "goes to the front of its line". It goes behind the started braids there that the setting puts higher. `braid pace`'s help said the setting applies when more braids than places are at work; what counts is stories and strands. No behaviour changed.

## Docs checked

| Doc | Result |
| --- | --- |
| `README.md` | unchanged: its paragraph on the pace is true |
| `docs/getting-started.md` | updated |
| `docs/cli.md` | updated |
| `docs/board.md` | updated |
| `docs/autonomy.md` | unchanged: no preset text names the fixed limit |
| the CLI's help text and usage lines | two clauses updated |
| `docs/decisions.md` | updated |
| `docs/braids-format.md` | updated (order words only; `pace.json` was already described) |
| `docs/roadmap.md` | updated |
| `docs/development.md` | unchanged |
| `docs/npm-distribution.md` | unchanged |

## Open

- **The command line still says "place" for the order:** the output and help of `braid queue`, `braid wait --for pm` and `braid release`, the `--at <place>` option, the queue wake's messages, and the board's messages after a move. That is code; left as it is.
- **One refusal message counts braids:** `braid launch`'s `<number> goes back to the queue: more braids are at work on <provider> than it has places` (`src/commands/launch.ts`, pinned by `test/launch.test.ts`). The condition is stories and strands. It is a message, not help text, so it is left.
- braid's own `BRAID.md` keeps its `weekly` key, which is now only the seed; the final PR's notes should tell the user. It is not edited here.
- The test title at `test/launch.test.ts:660` still says "goes to the front of its line". Not changed: it pins no text.

For later items:

- **Skill `braid/references/limits.md`, "No free place"** says: "**What waits:** the worker of a new story or strand, or of an item with no work for 24 hours." True now, but not all of it: with `braid pace on` and more braids at work than places, the next strand of a braid the pace marked is refused too (exit 4, `<number> goes back to the queue: more braids are at work on <provider> than it has places (…), and it is among the lowest. Nothing launched.`). The same section quotes only the `no free place on …` message for exit 4. What the coordinator then does is the same.
- The skills' other sentences on the line and the places read true: `braid-pm`'s "Running" on `braid queue --at` and `--order`, and the `queue:` and `limit` entries of its `plan-format.md`.

Needs the user: none

## Impact

- components: the help of `braid launch` and `braid pace` (one clause each, `src/cli.ts`). No behaviour.
- docs: `docs/board.md`, `docs/cli.md`, `docs/getting-started.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`; 0115's brief.
- client communication: none beyond the docs; the skill sentence above is a proposal for the user.

## Verified

- The worker gate passes: `braid gate` ran `npm run typecheck` (both TypeScript projects) on 2026-12-26, again after the review's fixes, exit 0, no errors. It is only the type check and has no test counts.
- The braids are valid and 0115 reads Dropped: `braid check` printed `braids OK: 194 braids, 444 strands`; `braid view 0115` shows `Status: Dropped`.
- The statements added to the docs were read against the code: the seed's write (`paceTick`, `src/pace/tick.ts`), the rule (`decide`, `src/pace/places.ts`), a braid's position when sent back (`placeInLine`, `src/pace/order.ts`), the log's lines (`rowText`, `src/commands/pace.ts`), the held card's words (`heldNoteOf`, `src/board/model.ts`).

## Assumed or not checked

- not checked: tests. None ran on this computer; the gate is the type check only, and CI on this PR (the full suite, as `src/cli.ts` changed) is the proof.
