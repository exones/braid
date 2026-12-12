# 0152/H Docs: braid read commands answer in under a second

The docs now describe braid as it is after 0152, and agree with each other: one reading of every strand report (A, B, C, D, E, I, J, F; G was dropped) against the docs from `docs` in `BRAID.md`.

## What changed

- `docs/development.md`: the "One process for many objects" bullet (0152/D's review finding) now says what each reader does with a file the batch did not give: `blobTexts` reads it again by itself, `viewAtG` and `readMany` return null, `facts` and `recap` read it as empty. New bullets: "Read once, write at the checked tip" (`clean` reads once for all braids; `deleteBranchAt` and its test; the writing commands as read runs) and "Where it stands (0152)" (what is under 1 s, what is exempt, what `--fresh` costs).
- `docs/decisions.md`: D0152.1 now also names the `clean` dry run and says `facts` and the other caches (T3, fetch) are never read by deciding commands; new D0152.4 (the kept-benchmark form: a hand-run timing script and an exact process-count test in CI, no timing in CI; the goal's outcome and the user's exemptions; the board as a warm cache dropped); D0085.2's `git branch -D` is now `git update-ref -d` at the checked tip.
- `docs/cli.md` and `docs/braids-format.md`: the `clean` description said a merged branch is deleted with `git branch -D`; it is deleted at the checked tip and kept when it moved.
- `docs/roadmap.md`: an entry for braid 0152 (built).
- `README.md`: a "Fast reads" bullet (30 s caches, `--fresh`, merges and `accept` fresh).
- No code change; the help text in `src/cli.ts` was checked against the strand reports and needed none.

## Docs from BRAID.md `docs`

- `README.md`: updated (Fast reads bullet).
- `docs/getting-started.md`: unchanged; it names no command timing, flag or cache.
- `docs/cli.md`: `--fresh` rows of `list`, `view`, `status`, `requests` and `clean` (with the three caches, and "never read by writing and deciding commands") were already right from E, J and F; only the `clean` branch deletion changed.
- `docs/board.md`: unchanged; the board's own snapshot read is not what 0152 changed (the board as a warm cache was dropped).
- `docs/autonomy.md`: unchanged; nothing in it concerns reads.
- The CLI's help text: unchanged; `list`, `view`, `status`, `requests` and `clean` already carry `--fresh` and the 30 s note.
- `docs/development.md`, `docs/decisions.md`, `docs/roadmap.md`: updated, as above. `docs/braids-format.md`: updated (the `clean` line). `docs/npm-distribution.md`: unchanged; no package or install change.

## Verified

- Docs against the code: `--fresh` flags, caches and file names checked with `rg` against `src/cli.ts`, and `deleteBranchAt`'s `update-ref -d` against `src/commands/clean.ts`.
- Numbers quoted (list 44 s to 0.5 s, `clean` dry run about 125 s to 1.5 s, `requests` fixture 1.28 s, `status` 1.2 to 3.7 s) come from the strand reports of 0152/A, F and J and the braid's Completion text, not from a new measurement.
- The worker gate: see the PR's checks; the run is recorded below.

## Assumed or not checked

- assumed: the strand reports' numbers are right; I did not re-measure.
- assumed: `readMany` and `viewAtG` return null for a missing object, as the 0152/D review states (not re-read in the code).

## Impact

- docs: development, decisions (D0152.1, D0152.4, D0085.2), cli, braids-format, roadmap and README as above.
- client communication: the README bullet; no skill changed.

For later items: none.
Needs the user: none.
