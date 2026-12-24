# 0193/C report

A coordinator is now told to write its hand-off with one call, `braid handoff <n> --moment <moment> --file -`, and to commit nothing. So a coordinator that follows the text while its PR waits no longer moves the PR's head.

## What changed

- `braid/references/handoff.md`: the table and one paragraph name the call. The file name, opening lines, commit, push and branch are gone for coordinators; those rules now stand in a paragraph about the PM's hand-off only, which works as before ("never an overwrite" and "older ones stay for tracing" became "older ones stay": a new file alone does not say that the old ones are kept). What a refused text does is left to the command's own error. The request's context and the report to the PM name the hand-off's file, not a commit and a branch, since the call prints a file name.
- `braid-pm/SKILL.md`: the report line a PM waits for matches: `hand-off written (<n> <title>): <file>`.
- `braid/references/resuming.md`: no longer says the hand-off is in `braids/<number>/handoffs/`; says that the command also prints the newest checkpoint of each item whose PR waited.
- `braid-worker/SKILL.md`: two checkpoint lines that 0193/A made untrue. A checkpoint is committed only if it was staged, and on `Go` or `Resume` the last one may be printed by `braid handoff <number>` instead of being in the log.
- `braid/SKILL.md`: unchanged. Its lines link to the reference and none says where a hand-off is committed.
- How the fresh session starts is unchanged (0194/D).

Words, counted by splitting on white space:

| File | Before | After |
| --- | --- | --- |
| `braid/references/handoff.md` | 960 | 951 |
| `braid/references/resuming.md` | 373 | 374 |
| `braid-pm/SKILL.md` | 5171 | 5166 |
| `braid-worker/SKILL.md` | 3228 | 3234 |
| Together | 9732 | 9725 |

## Docs

- Updated: `docs/decisions.md`, D0120.1 (the report line names the file, no branch; its reason tells the old place of a hand-off as history).
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, `braid help`. 0193/A already describes the call there.

## Validation

No test, build, type check or gate ran on this computer (the PM's limit of 2026-12-24). CI ran all of it at 1651fdc2, the last commit that changes a skill or a doc, green on both systems; the numbers are under Verified.

Decisions: the call is named without `--thread`, because it takes T3's own thread id when none is given.
For later items: none
Needs the user: process: this changes skill text that every coordinator, PM and worker reads; the user merges it with the early PR into `main`.

## Impact

- components: the skills `braid`, `braid-pm` and `braid-worker`. The report line `hand-off written …` is written by coordinators and read by PMs; both places are changed. One more reader: `classify` in `src/trace/messages.ts:32` sorts a message as a hand-off by `/hand-?off|fresh (?:session|context)/i` in its first 400 characters, which the new line still matches (searched `hand-off` and `hand-?off` in `src`).
- docs: D0120.1.
- client communication: after the merge into `main` the PM tells the running coordinators to use the call.

## Verified

- The gate, type check and full suites, in [CI's run at 1651fdc2](https://github.com/exones/braid/actions/runs/51493308680):
  - [verify (ubuntu-latest)](https://github.com/exones/braid/actions/runs/51493308680/job/159134163295) passed with the type check, 2461 Node tests (2457 passed, 0 failed, 4 skipped) and 195 Pester tests (193 passed, 0 failed, 2 skipped).
  - [verify (windows-latest)](https://github.com/exones/braid/actions/runs/51493308680/job/159157659958) passed with the type check, 2461 Node tests (2460 passed, 0 failed, 1 skipped) and 195 Pester tests (all passed). This is the job's one rerun: the [first attempt](https://github.com/exones/braid/actions/runs/51493308680/job/159134163561) failed one test, `test/worklist.test.ts:810` ("the command marks entries done while the board writes: no line of either is lost"), a known race in code this PR doesn't touch (leftover 2026-12-22-v55a, fixed in #779).
- No text still describes the old way: a search of `.agents/skills/` for `handoffs/`, `committed and pushed`, `commit and push` and `hand-off written` leaves these hits:
  - `handoff.md`, the PM's table row and the PM's restart message (`pm/<slug>/handoffs/`): the PM's hand-offs, which stay.
  - `handoff.md` and `braid-pm/SKILL.md`, `hand-off written (<n> <title>): <file>`: the new report line.
  - `braid-worker/SKILL.md`, "Phases: commit and push your log and work": not about a hand-off.
- The word counts: the table above, `git show ee5cf8f1:<file>` against the changed file.
- The commands work as written, by 0193/A's code (`src/commands/handoff.ts`, `src/braids/handoffs.ts` and `src/commands/logs.ts`, unchanged since 8f252cb6) and its tests in `test/handoffs.test.ts`, green on both systems in [CI's run at 8f252cb6](https://github.com/exones/braid/actions/runs/51486339038):
  - writing, `--moment after-A`, the opening lines, the thread taken from T3: "a hand-off has its opening lines, names the previous one of either place, and its writer's thread can be read". `daily` is used in "each item's newest checkpoint is printed below the hand-off, …", `limit` in most.
  - it pushes, prints the file name and moves no PR's head: "after a hand-off and a pause checkpoint a story's PR / a goal's final PR that was handed over still merges at the reviewed head".
  - `--file -` reads the piped text, and a refused text is kept with the command that sends it: "the printed command leaves out what was refused, and a --thread refused before the command runs keeps the piped text too".
  - `braid handoff <number>` finds the newest from the number alone: "braid handoff prints the newest of both places: only on the branch, only on the record, and in both".
  - a worker's checkpoint is staged only when no PR waits: "braid log while the PR waits: …"; `braid handoff` prints it otherwise: "each item's newest checkpoint is printed below the hand-off, …".

## Assumed or not checked

- inferred: an accepted hand-off piped through `--file -`. The test pipes a text that is then refused and kept whole; the accepted ones are read from a file, and both go through the same `input` function.
- inferred: `--moment wait` works as `limit` does; no test uses that word, and `checkMoment` accepts any short word but `checkpoint`.
- not checked: a real coordinator following the new text.
