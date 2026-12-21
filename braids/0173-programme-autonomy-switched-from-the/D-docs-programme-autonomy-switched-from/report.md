# 0173/D report: Docs for Programme autonomy, switched from the board

## What changed

The strands had already documented most of 0173 (`programme autonomy`, `accept --programme`, the card control and its message, the two layers, D0173.1 to D0173.4). This strand filled what was left:

- **Upgrade notes** (`docs/getting-started.md`, "Updating to the programme autonomy release"): an older CLI refuses a plan with `autonomy:`; no plan gets that line until 0173 is in `main` and installed on every machine; `ci: []` now reads as `all`; PM-run braids run on the project default; `--merge --preset` into `main` is refused for a programme's braid. README's Quick start points there.
- **`docs/board.md`:** the action list now names all eighteen registered actions (it listed ten, leaving out `close`, `queue` and the other lane moves).
- **`docs/getting-started.md`:** the card's chip as a way to switch, and the two layers under "Merging and autonomy presets".
- **`README.md`:** how the programme's autonomy is switched; the board row of the docs table.
- **`docs/cli.md`:** the card sets the autonomy too; `braid check` warns on `ci: []`; `check --plan` checks the preset names.
- **`docs/roadmap.md`:** a line for braid 0173.

Why: the braid's last Completion box, that the docs match what 0173 delivered.

Docs checked (`docs` in `BRAID.md`):

| Doc | Result |
| --- | --- |
| `README.md` | updated |
| `docs/getting-started.md` | updated |
| `docs/cli.md` | updated |
| `docs/board.md` | updated |
| `docs/autonomy.md` | unchanged (A to C cover it) |
| The CLI's help text (`src/cli.ts`) | unchanged (A and C cover `programme autonomy` and `accept`) |
| `docs/development.md` | unchanged (0173 changes nothing it describes) |
| `docs/decisions.md` | unchanged (D0173.1 to D0173.4 are there, D82 and D103 point to them) |
| `docs/braids-format.md` | unchanged (A and C cover the plan key, `ci: []` and `accept`) |
| `docs/roadmap.md` | updated |
| `docs/npm-distribution.md` | unchanged (packaging is not affected) |

`plan-format.md` already describes `autonomy:` (0173/A), so the skills are untouched.

## Client notice for the PM (send after the merge into `main`)

> braid 0173 (programme autonomy) is in `main`.
> 1. Update the CLI and skills on every machine that runs braid on your project (`scripts/Install-Skills.ps1`). Until all of them are updated, don't add `autonomy:` to any plan: an older CLI refuses it and reads the plan as unreadable.
> 2. `ci: []` in `BRAID.md` now means the PR's reported checks, as `ci: all`.
> 3. PMs: reread `braid-pm`. You decide and merge by `braid programme autonomy <slug>`, launch braids without `--autonomy free` and with the short `PM-run` line, merge into `main` only with `braid accept … --merge --programme` while the preset has `merge: all`, and take back forwarded handovers when it switches to that.
> 4. With no `autonomy:` on the programme and no default in `BRAID.md`, new work runs on `careful`: nearly every decision and merge goes to the user.

Anything open: nothing.

For later items: none.

Needs the user: none

## Impact

- docs: README, getting-started (with the upgrade notes), board.md's action list, cli.md, roadmap.
- client communication: the notice above, for the PM to send after the merge into `main`.

## Verified

- The worker gate passed: `npm run verify`, exit 0. It ran the docs gate (`docs-gate: passed`) and selected no tests, typecheck or build (`select-tests: no tests, typecheck or build: only docs changed`, 5 changed files), so its test count is 0.
- Also run, to cover what the docs describe: `npm run verify -- -Tests test/programme-autonomy.test.ts,test/programme-autonomy-board.test.ts,test/cli.test.ts`, exit 0: `ℹ tests 27`, `ℹ pass 27`, `ℹ fail 0`.
- The eighteen actions: the `actions` object in `src/commands/board.ts` (`repoSources`) and `laneMoveActions` in `src/board/lane-moves.ts`.
- The `ci: []` warning's wording and scope: `ciWarnings` in `src/braids/check.ts`.

## Assumed or not checked

- inferred: how an older CLI reacts to `autonomy:` (refuses the key, plan unreadable) comes from 0173/A's report and `plan-format.md`; no older CLI was run.
- inferred: what `ci: []` did before (`braid accept` and `braid ci` waited on nothing; preset merges refused) comes from 0173/A's report and the reviewer's note on D0173.2.
