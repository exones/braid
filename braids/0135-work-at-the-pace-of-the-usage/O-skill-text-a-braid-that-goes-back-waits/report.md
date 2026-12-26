# 0135/O: a braid that goes back waits too

## What changed

`.agents/skills/braid/references/limits.md`, "No free place", two points:

- **What waits** also names the next strand of a braid marked to go back to the queue, because more is at work than there are places.
- **Exit 4** also quotes that refusal (`<number> goes back to the queue: more braids are at work on <provider> than it has places (2), and it is among the lowest. Nothing launched.`) and says to do the same for both.

Why: a coordinator that knew only `no free place on …` could take the other message for an error or a hold, stop its reviews or launch again in a loop.

## The steps of "Exit 4", checked for a marked braid

All of them hold, so the text names no difference.

- No branch, no status changed: both refusals are one `return` in `src/commands/launch.ts`, before `startBranch`.
- `waits in its programme's line`: both print it through `backInLine`. Only the place in the line differs (behind the started braids the rule puts higher, instead of at the end), which changes nothing the coordinator does. The `is in no line` line is the same too.
- Don't launch again, no `braid wait` or `braid ask`: the braid is in the line already.
- Finish what runs: relaunches, fixes and reviews of a marked braid go ahead.
- The PM is told and its `Go: …` wakes the coordinator: the line entry is an ordinary one, written by the same command.

## Docs

None affected; each doc in `BRAID.md` `docs` was checked for the places and the line. `docs/cli.md` ("Who goes back") and `docs/decisions.md` (D0135.10) already describe this refusal. Unchanged and not made untrue: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

Decisions: the user, 2026-12-26 (clever-button-wx16, A): complete the sentence. Own: none
For later items: none
Needs the user: none

## Impact

- components: the braid skill's `limits.md`, read by every coordinator and linked from the PM's skill (`braid-pm/SKILL.md`, "No free place"); its other links (`braid/SKILL.md`, `workflow.md`, `autonomy.md`, `resuming.md`; search: `limits.md` in `.agents`, `docs`, `test`, `scripts`) point at the file or a heading, and no heading changed
- client communication: running coordinators and PMs are told of the skill change after the merge into `main`

## Verified

- The quoted words match the code: the message in `src/commands/launch.ts` (`goes back to the queue: more braids are at work on … than it has places (…), and it is among the lowest`, then `. Nothing launched.`), pinned by `test/launch.test.ts`, "a marked braid's next strand is refused and the braid goes to the front of its line (0135/K)".
- The steps hold: read in `src/commands/launch.ts` (`launchCommand`, `backInLine`, `sentBackPlace`) and `src/pace/gate.ts` (`forLaunch`, `claimPlace`).
- Worker gate: `braid gate` (`npm run typecheck`), exit 0, no errors.
- `braid check`: braids OK.

## Assumed or not checked

- inferred: the PM is told of a free place for a braid sent back as for any other in the line; read from the code, not tried with a running board.
- not checked here: the test suites, the skills' own tests among them; CI runs them on this PR.
