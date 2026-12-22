# 0187/F: Docs: Sweep #2: the small unowned fixes

## What changed

The three doc leftovers are fixed, and the docs pass over 0187/A to E and G found a few gaps the strands had left.

| Id | Fix |
| --- | --- |
| 6dz5 | `docs/agents-md.md`: who merges into `main` is the autonomy preset's answer (the programme's under a PM), not `AGENTS.md` keeping `main` yours. |
| kopr | D118 says the panel's place and the 1600 px width are replaced by D0183.1 and D0183.4. |
| q6sn (3) | `docs/board.md`, Snooze: the card takes the lane it has without the snoozed question (as `src/board/model.ts` derives it), not "keeps its lane". |

From the docs pass:

- **CLI help** (`src/cli.ts`, text only): `launch` names `--decision` and `--time-box` (0187/C), `drop` the refusal while GitHub or T3 can't be read and `eta` local time (0187/B, C), `--help` after a command (0187/B).
- **Decisions:** D0172.1 amended for what re-arms a PM's nudge (0187/D), former row under former wording. D0187.1 added for the user's answer on `.braid/head-lookups.json` (0187/G, quick-donkey-11bs); G's report says there was no decision of the user's.
- **Getting started:** the installer also stops a hand-started board of the installed CLI and waits for other `braid` commands (0187/E).
- **Roadmap:** one line for the sweep.

## Docs checked

- Updated: `docs/getting-started.md`, `docs/board.md`, `docs/agents-md.md`, `docs/decisions.md`, `docs/decisions-history.md`, `docs/roadmap.md`, the CLI help text.
- Unchanged: `README.md`, `docs/autonomy.md`, `docs/npm-distribution.md` (nothing there states a changed behaviour); `docs/cli.md`, `docs/development.md`, `docs/braids-format.md` (the strands' own edits cover it). No doc says `braid clean` never reads `.braid/head-lookups.json`, and none describes bzh6's second half (matching a plan row to its braid number) as done.

## Validation

Docs only, apart from four help strings. On the coordinator's instruction (this PC was at 100% CPU) no test, typecheck or build ran locally; CI runs the full suite.

## Open

- D0183.9 still says a snoozed question's card "keeps its lane with a badge", the same wording q6sn fixes in `board.md`. It predates 0187, so it was left.
- D0180.9 lists the card marks without "May run despite the hold" (0187/D, for a braid not in Working): incomplete, not untrue, left.
- Not touched, as 0187/H's (PR #669): D0159.1 and the shared-folder lines of `docs/braids-format.md` and `docs/cli.md`.

For later items: the two decision wordings above, with cnhf (shortening `decisions.md`).

Needs the user: none

## Impact

- components: four `braid` help lines.
- docs: the files listed above.

## Verified

- The docs gate passes: `scripts/Test-DocsGate.ps1 -RepositoryRoot <this worktree> -ToolRoot <the main checkout, for node_modules>`, exit 0 (`docs-gate: passed`).
- `braid check` exit 0 and `git diff --check` clean.

## Assumed or not checked

- not run locally: typecheck, build and tests (the `src/cli.ts` help strings included); CI covers them.
- not checked: the worker gate `npm run verify` as a whole, so its Completion box is left unticked; CI's `verify` on both systems stands for it.
