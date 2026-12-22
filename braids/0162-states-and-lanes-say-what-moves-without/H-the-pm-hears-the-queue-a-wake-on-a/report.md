## What changed

- **Queue wake** (`src/board/queuewake.ts`, a step after the nudge in `src/commands/board.ts`): a braid newly in the line of `pm/<slug>`, or a reordered line, while the programme has a free slot (running < limit, not held, PM thread not archived) sends the PM thread one `Queue: …` message, once per change. Removals, the PM's own change (commit subject ends `(by the PM)`) and no free slot send nothing; the board's first look is a baseline.
- **Take skips held** (`src/commands/queue.ts`): `braid queue --take` skips braids with a hold (own, programme, limit pause), a paused coordinator provider and dependencies not Done, names each (`skipped <n>: <why>; it stays in the line`), leaves the line's order, and prints `braid queue <n> --at 1` to put the taken braid back.
- **`braid answer` on a wait** (`src/commands/requests.ts`): the wait is looked up first; a wait for the PM's go names `braid wait <n> --lift --by pm` for any `--from`/`--reason` combination; any other wait refuses both flags in one message (leftover 2026-12-15-wa99).

Why: 0162/F's skill text already promises all three; 0162/F's review found the board did not.

## Validation

New `test/queue-take-wake.test.ts` (take cases, subject marker, wake cases with a fake T3 runner) and a new case in `test/requests-wait-answer.test.ts`. Docs: `docs/board.md` (new "The queue wake"), `docs/cli.md` (take, answer) updated; README unchanged (no flag or behaviour users read there).

The `Queue:` wording and the take's skip and put-back lines match the braid-pm skill (`Queue: …`, skips named, `braid queue <n> --at 1`); the skill gives no exact `Queue:` sentence beyond the prefix, so the brief's example was used.

## Verified

- Gate: `npm run verify` (picker's 63 test files, no additions or drops): exit 0, `tests 747, pass 747, fail 0`, 305 s. Output in the artifacts folder of braid 0162.
- Take skips and the wake cases: `test/queue-take-wake.test.ts`, 7 tests, pass.
- Answer combinations: `test/requests-wait-answer.test.ts`, pass.

## Assumed or not checked

- assumed: no live board run; the wake is tested on a real temporary git repo with a fake T3 runner, not against T3.
- assumed: a take on a machine whose provider cache says paused skips everything (the limit read is the existing `braid limits --role coordinator`); tests inject the answer.
- inferred: the board's own `Queue:` wake for a user's queue of a braid on a PM-less programme is not sent (needs plan `thread`).

For later items: the board's drag and drop queue actions (0162/E) go through the same commit, so they wake too; a persisted wake memory would also survive a board restart.

Needs the user: none

## Impact

- components: the board gets one more step (queue wake); `braid queue --take` output on stderr gains `skipped` lines; `braid answer` messages on waits change.
- data: queue commits by the PM thread carry `(by the PM)` in the subject; the plan file format is unchanged.
- upgrade: older CLIs/PMs read the same plan files; the suffix is only in a commit subject.
- docs: `docs/board.md`, `docs/cli.md`.
- client communication: the skills already state this behaviour (0162/F); no news needed.
