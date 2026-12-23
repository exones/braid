# 0135/H Limits seed fixes: never save a guess, one unreadable project stops nobody

## What changed

- A listed project whose folder or `BRAID.md` is missing or not openable, whose `limits:` block is broken, whose `BRAID.md` has merge conflict markers in or before the front matter's end, has a `limits:` with no key under it or a `session:`/`weekly:` outside it, or has no front matter that closes, is now "unreadable", not "sets nothing" (`src/braids/machine-limits.ts`).
- While one is, `limits.json` is not written: readers use the readable projects' seed (10% left where none sets the key), the board warns once per project and reason, `braid limits` adds a note (`thresholds.unreadable` and `notes` in `--json`), and `braid limits set` without a file writes nothing and names the ways out. With a file nothing changes.
- A `~/.braid/projects.json` that exists but can't be read (corrupt, another version, can't be opened) counts the same: nothing is saved, the current project's values are used meanwhile, the warning and the note name the file and the reason, and `braid limits set` without a file writes nothing.
- The board's pace warnings are said once per key and text (`keyedWarn` in `src/commands/board.ts`), and again when the reason changes; before, each refresh repeated them. The pause step warns once per project and reason when an error other than a `LimitsError` makes it skip a project.
- Nothing about another project throws from the seed or the pause step: `linesOf` in the steerer and the pace skips a project it can't read (leftover 2026-12-23-vl5i).
- Texts: at a threshold with a spare slot the slot line says "the limit is reached and no launch starts until the reset"; a monthly window (`kind: monthly`, or 28 days and longer) reads "month's", thresholds still the session's; the gap's words follow the window's band ("5 points over", not "on pace (5 points over)").

## Why

The PM's live check of #690: an unreadable project at the first save left 10% and 10% in the file for good, silently.

## Validation

Proofs are in `## Verified`. One existing test (`board-pace`, "another listed project's unreadable BRAID.md …") expected no pace and a warning; it now expects the pace shown and no warning, since that project is skipped.

## Docs

- Updated: `docs/cli.md` (Seeded once), `docs/board.md` (the seed's write), `docs/decisions.md` (D0135.1).
- Unchanged, checked by searching for the seed and `limits.json`: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

For later items: none

Needs the user: none

## Impact

- components: `braid limits` (text, `--json`, `set` refusal), the board's warning, pause step and pace texts.
- data: `~/.braid/limits.json` is written later when a project can't be read; its format is unchanged.
- upgrade: an existing `limits.json` is read as before and never rewritten by the board.
- client communication: none needed beyond the docs.

Shared code, searched with `rg -n "readMachineLimits|limitsHere|machineProjects|ensureMachineLimits|setMachineLimit" src test`: `commands/limits.ts`, `commands/pace.ts`, `commands/pauses.ts`, `board/limits.ts`, `board/steerer.ts`, `pace/view.ts`, `pace/tick.ts`. All keep their calls; `MachineLimits` gains `unreadable` (empty with a file).

## Verified

- The new `paceTick`, `braid limits`/`set` and pause tests fail without the change: with `src/` set aside, `node --test test/machine-limits.test.ts test/board-steer.test.ts` gave 57 tests, 49 pass, 8 fail (the six `paceTick` cases, the `limits` case, the steerer case "BRAID.md can't be opened, without limits.json").
- Worker gate: `braid gate -- npm run verify -- -Tests <37 files>`: docs gate passed, typecheck and build ran, 580 tests, 580 pass, 0 fail, 0 skipped.
- The `projects.json` test fails without the change (`src/` at f3e70e94: `node --test test/machine-limits.test.ts` gave 14 tests, 6 pass, 8 fail, this one among them).
- The three text assertions fail on the old code (`src/` at f3e70e94, the same inputs through `slotWords` and `windowWords`): "0 of 2 in use · 2 spare: a new launch starts at once", "of the session's budget" for a monthly window, "on pace (5 points over)" at a gap of -5.3. The new code gives "the limit is reached and no launch starts until the reset", "of the month's budget" and "5 points over".
- Worker gate after the `projects.json` change: `braid gate -- npm run verify -- -Tests <8 files>` (`machine-limits`, `board-steer`, `board-pace`, `board-limits`, `pace`, `limits`, `launch`, `cli`, the readers of the changed module): docs gate passed, 158 tests, 158 pass, 0 fail, 0 skipped.
- After the review: the new tests fail on the reviewed source (`src/` at 0019c814: `node --test test/machine-limits.test.ts test/board-steer.test.ts` gave 62 tests, 58 pass, 4 fail: the lost indent, the emptied block, the once-only warning, the skipped-project warning); with the change 62 of 62 pass.
- Worker gate after the review fixes: `braid gate -- npm run verify -- -Tests <15 files>` (`machine-limits`, `board-steer`, `board-pace`, `board-limits`, `pace`, `limits`, `board`, `board-projects`, `board-unreadable`, `cli`, `board-stop`, `board-wake`, `board-acting`, `board-hold-all`, `board-hold-go`): 258 tests, 257 pass, 1 fail (`board.test.ts`, "serves the built page", `read ECONNRESET`). That file run again alone under the gate: 11 of 11 pass.

Test set: the picker suggested 140 of 181 files, mostly through `pace-view.ts` and `board.ts` imports. Run: the tests of the changed files and of the limits, pause, pace, launch and queue readers (`machine-limits`, `board-steer`, `board-pace`, `board-pace-ui`, `board-limits`, `pace`, `limits`, `board-acting`, `board-stop`, `board-hold-all`, `board-hold-go`, `board-wake`, `pauses`, `holds`, `hold-record`, `programme-switch`, `pm-requests`, `board-line`, `board-valve`, `launch`, `unreadable-other-items`, `cli`, `reviews`, `board-failure`, `lanes`, `held-lane`, `board-questions`, `board-background-work`, `board-sprinter`, `marks`, `line`, `queue`, `plan-queue`, `readiness`, `board-projects`, `board-unreadable`). Dropped: the rest, which reach these files only through imports; CI runs them.

## Assumed or not checked

- inferred: the `ECONNRESET` was load on the shared machine; the change to `board.ts` doesn't touch its server.
- assumed: T3 names a monthly window `kind: "monthly"` or gives it a length of 28 days or more; no real cache was read.
- not checked: the three texts in a real browser; they are covered by view tests only.
