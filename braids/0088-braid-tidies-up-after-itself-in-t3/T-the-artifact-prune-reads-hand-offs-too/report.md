# The artifact prune reads hand-offs too

## What changed

- The prune of old run artifacts now reads the hand-offs and checkpoints on `braid-requests` (`handoffs/<number>/`). A file only one of them cites stays.
- The reader's record folders come from the records' own definitions (`REQUESTS.folders`, `INBOX_SPEC.folders`), so a new record folder is read without a second list.
- A hand-off or checkpoint counts as its braid's own text: a file it names without a path is cited. Another braid's needs the path.

## Why

0193/A moved hand-offs and waiting items' checkpoints from the braid's folder to `braid-requests`, and the reader's hand-written folder list didn't name `handoffs`. In a project that ran `braid clean --own-artifacts`, a finished braid's file named only there was deleted after 14 days.

## Validation

`npm run typecheck` passed. The local gate didn't run, and no test or build ran here (the limits on this PC); CI ran the tests, green on both systems at a04b3df5 (PR https://github.com/exones/braid/pull/783). The red proof, the test file alone on the old code (draft PR https://github.com/exones/braid/pull/782, since closed), failed on the two "stays" tests on both systems and on nothing else.

Review: [nothing blocking, no suggestions](https://github.com/exones/braid/pull/783#issuecomment-8019902708).

New tests in `test/artifacts-prune.test.ts`:

- "a finished braid's old file that only a hand-off on braid-requests cites by path stays"
- "a finished braid's old file that only its own hand-off or checkpoint names, without a path, stays"
- "another braid's hand-off that names a file without a path keeps nothing of this braid" (passes before and after)

A text that can't be read still stops the whole prune: hand-offs go through the same loop as every branch text, which the existing test "a text that can't be read prunes nothing in the run" covers.

## Docs

- `docs/cli.md`, "Cited files stay": updated.
- `README.md`, "Cleaning up after merges": updated, also with the hourly clean (`clean-sweep: on`, off by default).
- `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md`, `docs/roadmap.md`, the CLI's help text: unchanged; none lists what the prune reads in a way this makes untrue.
- `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/npm-distribution.md`: not affected.

For later items: none

Needs the user: none

## Impact

- components: `braid clean` (and so the board's hourly sweep) keeps more artifacts: those cited by a hand-off or checkpoint on `braid-requests`. It removes nothing it kept before.
- docs: `docs/cli.md` "Cited files stay"; the `README.md` cleaning-up line.

## Verified

- Types check: `npm run typecheck`, exit 0.
- No import cycle from the two new imports: a script following the value imports of `src/braids/requests.ts` (18 modules) and `src/inbox/branch.ts` (13) reaches neither `citations.ts` nor `artifacts.ts`.
- The folder list comes from the records' definitions: the diff of `src/braids/citations.ts`.
- CI's full suite is green on Windows and Ubuntu on the final code (a04b3df5): [Ubuntu](https://github.com/exones/braid/actions/runs/51505342118/job/159173576362) 2741 tests, 2737 passed, 4 skipped; [Windows](https://github.com/exones/braid/actions/runs/51505342118/job/159173576128) 2741 tests, 2738 passed, 3 skipped.
- The two "stays" tests are red on the old code, on both systems, and nothing else fails: [Ubuntu](https://github.com/exones/braid/actions/runs/51505262317/job/159173328204) 2741 tests, 2735 passed, 2 failed, 4 skipped; [Windows](https://github.com/exones/braid/actions/runs/51505262317/job/159173327716) 2741 tests, 2736 passed, 2 failed, 3 skipped.

## Assumed or not checked

none
