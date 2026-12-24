# The artifact prune reads hand-offs too

## What changed

- The prune of old run artifacts now reads the hand-offs and checkpoints on `braid-requests` (`handoffs/<number>/`). A file only one of them cites stays.
- The reader's record folders come from the records' own definitions (`REQUESTS.folders`, `INBOX_SPEC.folders`), so a new record folder is read without a second list.
- A hand-off or checkpoint counts as its braid's own text: a file it names without a path is cited. Another braid's needs the path.

## Why

0193/A moved hand-offs and waiting items' checkpoints from the braid's folder to `braid-requests`, and the reader's hand-written folder list didn't name `handoffs`. In a project that ran `braid clean --own-artifacts`, a finished braid's file named only there was deleted after 14 days.

## Validation

`npm run typecheck` passed. No test, gate or build ran here (the limits on this PC); CI runs the tests. Results of CI, for the red proof (draft PR https://github.com/exones/braid/pull/782) and for this PR, are not in yet.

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

## Assumed or not checked

- assumed: the two "stays" tests are red on the old code and all new tests pass on this code; no test ran here, CI on PR #782 and on this PR shows it.
- assumed: CI's full suite is green on Windows and Ubuntu; not seen yet.
