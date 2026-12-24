# 0135/G: Early PR review fixes

## What changed

- The panel's shadow line now reads "braid shows what it would do. No launch waits." `docs/cli.md`, "Pace", says that for now `on` behaves as `shadow`. Screenshot 193 is retaken, and the `pace-modes.html` mockup's line matches. 0135/C puts "`braid pace on` makes it real" back.
- `readLimitsView`: if the pace can't be computed, the view has `pace: null` and the board warns once per project and message on standard error. Without `limits.json` the threshold read itself reads every listed project's `BRAID.md`, so it is guarded too and falls back to this project's own thresholds. A `try` around `paceBoard` alone, as the review suggested, would have left that case failing.
- `paceTick`: the seed is written only with at least one served project and an acting lease on one of their providers; otherwise it is only computed in memory.
- `docs/decisions.md`, D0135.1: the reason states the upgrade's effect.

## Validation

See Verified. The three new tests fail on the base sources and pass with the change.

Docs updated: `docs/cli.md` ("Pace", "Machine thresholds"), `docs/board.md` ("The pace"), `docs/decisions.md` (D0135.1), `docs/design/board-mockups/pace-modes.html`. Checked and unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

Test set (the picker suggests every test, because `web/src/Limits.tsx` is unclassified): `pace`, `board-pace`, `board-pace-ui`, `board-limits`, `machine-limits`, `board-acting`, `board-steer`, `board-stop` (all `test/*.test.ts`). Left out: every other file, among them `board-failure`, `board-hold-all`, `board-hold-go`, `board-projects`, `board-wake`, `import` and `reviews`, which name a changed module or doc but don't reach the changed behaviour. CI runs them.

For later items:
- With no `limits.json`, an unreadable `BRAID.md` of a listed project can still fail the board's limits pause for that refresh (`src/board/steerer.ts`, `linesOf` calls `limitsHere`), and likely `braid limits`. It was so before this change; making the seed skip such a project is a change to the seeding rule.

Needs the user: none

## Impact

- components: the board (the limits panel's shadow line; a view without a pace where it failed before) and its pace tick (who writes `limits.json`).
- data: `~/.braid/limits.json` is no longer written by a board without a provider lease or with no project. An existing file is read as before.
- docs: `docs/cli.md`, `docs/board.md`, D0135.1, the pace-modes mockup and screenshot 193.

## Verified

- The gate passes: `braid gate '--' npm run verify '--' -Tests <the set above>` exited 0: docs gate passed, `tests 113`, `pass 113`, `fail 0`, `skipped 0`.
- The new tests fail before the change: with `src/board/limits.ts`, `src/board/pace-view.ts`, `src/pace/tick.ts` and `web/src/Limits.tsx` at ca0222b4, `node --test test/pace.test.ts test/board-pace.test.ts` gave `tests 34`, `pass 31`, `fail 3` (the shadow line; `EISDIR` from the view; `no lease` wrote the seed). With the change: `pass 34`.
- No "makes it real" left: a search of `docs/`, `src/` and `web/src/` found no match.
- The screenshot shows the new line: `docs/design/board-screenshots/193-pace-shadow-panel.png`, from `braid board --demo --demo-pace shadow` in headless Chrome with a temporary home.

## Assumed or not checked

- assumed: the "no projects" case of `paceTick` also failed before the change (the old code wrote the seed unconditionally); the failing run stopped at the "no lease" assertion.
- inferred: the limits pause and `braid limits` fail as described under For later items; read from the code, not run.
- not checked: the user's installed board (the task forbade touching it), and the full test suite, which CI runs.