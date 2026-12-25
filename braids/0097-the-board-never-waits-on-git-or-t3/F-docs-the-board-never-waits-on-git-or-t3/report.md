# 0097/F: Docs: the board never waits on git or t3

## What changed and why

The docs now say what 0097 left braid doing. Most of it was written by the strands themselves; this item filled the gaps.

- `docs/board.md`: `braid status <number>` looks up the PRs of the whole project; the board's settled list is the one list not checked against its total, and what that can hide (a coordinator, a PM thread or an idle worker) and until when; a failed signed-in read doesn't list the settled threads again (the text said it did); the commands use the same sign-in; the first read after a start is no faster.
- `docs/cli.md`: "about a second" for the signed-in read is now "in seconds"; `t3 login` serves the commands too; three delete steps of `braid clean` can still hang (leftover 2026-12-25-srmx), and which worktrees are left to `git worktree remove`.
- `docs/braids-format.md`: after the fifth refused try, when `origin` has moved on, a cut-off push is given up.
- `docs/decisions.md`: D0097.6 (why the CLI reads T3 over the sign-in) and D0097.7 (why the board answers before a first read and before an answer's send); D0097.3 widened, with 15 list calls no ceiling; D64 changed by D0097.7; D0159.3 and D0159.4 point to D0097.5. Former wording and the log line are in `decisions-history.md`.
- `docs/roadmap.md`: 0097's line, with what is not built.
- `src/cli.ts`: the `t3 login` help line. `test/t3-cli-signed-read.test.ts`: "which is only shown" is out of one test name.

Already done by the strands before this item, and left as it was: the cleanup request while a thread is unasked (`docs/cli.md`, 0097/P); the reply before the send and its three duplicate cases (`docs/board.md`, 0097/E); the board while it starts (0097/E); the loop's delay log line (0097/T and E, `docs/board.md`); what `braid clean <n>` asks (0097/K, `docs/cli.md`, D0097.5); clean's steps, time limits and own folder delete (0097/G). No text about the parts of 0097/D that 0097/T took out was found.

## Docs checked

| Doc | Result |
| --- | --- |
| `README.md` | unchanged: nothing in it is untrue or missing for a user |
| `docs/getting-started.md` | unchanged: it already asks for `braid t3 login` and the `t3` command |
| `docs/cli.md` | updated |
| `docs/board.md` | updated |
| `docs/autonomy.md` | unchanged |
| CLI help text (`src/cli.ts`, usage lines) | updated: the `t3 login` line |
| `docs/development.md` | unchanged |
| `docs/decisions.md` | updated (and `docs/decisions-history.md`) |
| `docs/braids-format.md` | updated |
| `docs/roadmap.md` | updated |
| `docs/npm-distribution.md` | unchanged |

## Open

- The boxes' proof for the gate is the type check's output, which has no test counts, and CI on this PR's head, not finished when this was written.

For later items: none

Needs the user: none

## Impact

- docs: the files in the table; D0097.6 and D0097.7.

## Verified

- The worker gate passes: `npm run typecheck` (`tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`), exit 0, no errors. It has no test counts.
- The build passes: `npm run build`, exit 0.
- The records are well formed: `braid check`, `braids OK: 190 braids, 439 strands`.
- The renamed test and the full suite: the PR's checks at its head.

## Assumed or not checked

- not checked: any test; none ran on this computer.
- read from the code, not run: when the settled list is listed again (`src/board/t3-mcp.ts`), that `braid status` reads PRs without narrowing (`src/commands/coordinate.ts`) and which folder deletes have no stall detection (`src/braids/remove-worktree.ts`, `leftovers.ts`, `artifacts.ts`).
- taken from the strands' reports: the timings and load figures (GitHub runners, made-up data, a stand-in for T3).
