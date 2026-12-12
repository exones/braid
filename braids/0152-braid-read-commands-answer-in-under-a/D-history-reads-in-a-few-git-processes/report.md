# 0152/D report: history reads in a few git processes

## What changed

- `src/board/done.ts`: the Done dates (`prefetchDoneDates`, the path `status`, the board and every command that reads live braids use) already read the whole history with one `git log -M -l0 --name-status` and the versions with one batch, but then re-read every brief whose first Done version is an add with its own `git log --follow` and one `git show` per version. On this repository that was 165 of 215 Done items, so `status 0150` started 330 git processes. A rename source can only exist when the commit that added the brief also deleted or renamed a file (a copy ends the chain either way), so the fallback now runs only then: 0 of 215 here, 0 of 1029 on the fixture. The synchronous `doneDate` (one `--follow` per file) is unchanged; no CLI path calls it without the batch first, so there was nothing to share there.
- `src/commands/facts.ts`: `facts` and `recap` read the briefs of the PR head (to find the item) and its logs and strand briefs (the `Decided:` entries) with one `git cat-file --batch` each, not a `git show` per file. A file the batch can't give reads as empty, as a failed `git show` did.
- `test/process-budget.test.ts`: `status` lowered from 71 to 21 git processes (exact). `facts` and `decisions` need no change: on the fixture `facts` has no PR to read (0 git) and `decisions` reads the working tree (3 git, the same as before); `log` writes and isn't a read.
- `test/done-date.test.ts`: the batched read gives the same dates as the one-file `--follow` read, renames included, and a commit that deletes a brief and adds two near copies of it is still resolved through `--follow` (fails on a build without the fallback: `run/test-known-bad.txt`).
- `test/facts.test.ts`: `recap` with 12 other briefs and 4 strands with logs starts no `git show` of a brief or log and exactly two batches; fails on the base build.
- `docs/development.md`: the "One process for many objects" bullet names the Done-date walk and the facts batches.

## Before and after

Process counts (git), base then new: this repository `status 0150` 354 to 24 (330 history reads: 165 `log --follow` and 165 `show`, as the brief said, plus the 24 others after C); fixture (scale 1) 2063 to 21, and 21 at scale 0.05 as well, so the count no longer grows with the history. `decisions` 3 to 3 and `facts` 0 to 0 on the fixture.

Times, median (min–max), `scripts/measure-braid.mjs`, A and A2 the same base build (43fb6924, the A/A run), B the change, interleaved in a random order per round, 7 runs for the quick commands, 3 for `status` (slow command: the script stops at 3, so its verdict is indicative); threshold 10%, bound 5% named before the run. CPU 9–38% per round (2 codex, about 6 claude, node processes of other agents), disk 343 GB free. Raw runs, order and readiness: `run/repo-d.json`, `run/fixture-d.json`, tables in `run/*.table.txt`.

| Repository, command | A | A2 (A/A) | B | Verdict (B against A) |
| --- | --- | --- | --- | --- |
| this repo, `status 0150` (T3 on the PATH, real gh) | 29.2 s (28.6–29.7) | 26.9 s (23.3–28.6) | 14.7 s (14.2–14.9) | faster, ratio 0.50, indicative (3 runs); A/A 0.92 |
| fixture, `status 0150` (T3 and login off) | 60.9 s (56.3–66.7) | 61.1 s (60.9–73.7) | 4.21 s (4.06–4.48) | faster, ratio 0.07, indicative (3 runs); A/A 1.00 |
| this repo, `decisions 0150` (7) | 797 ms (656–869) | 748 ms (663–1410) | 832 ms (645–1190) | same (1.04), A/A 0.94, ranges overlap; not changed |
| fixture, `decisions 0150` (7) | 1.39 s (1.32–2.01) | 1.53 s (1.34–1.79) | 1.50 s (1.38–1.66) | can't decide (1.08, ranges touch); not changed |
| fixture, `facts 456` (7, no PR: it stops at the GitHub read) | 240 ms | 228 ms | 240 ms | same (1.00) |

Where each command stands against 1 s (after medians):

| Command | This repo | Fixture | Over 1 s: cause |
| --- | --- | --- | --- |
| `status` | 14.7 s | 4.2 s | here: the GitHub read. `gh pr list --state all --limit 500 --json <the board's fields>` alone takes 8.0–8.4 s (measured, 3 runs; `run/split-status-new.txt`), and with `gh` off the PATH `status` takes 5.3 s (measured, 3 runs, new build; 18 s on the base build, `run/split-status-base.txt`): that is 0152/E's. The 5.3 s are 24 git starts, 95–153 ms each when timed alone (measured, about 3 s together), node's start and the working-tree read (inferred: sum of the parts, not subtracted). Fixture: 21 git starts (about 2.5 s, inferred from the same 100–150 ms) and the working-tree read, `stat`, `existsSync`, `readFile` and `readdir` 2.4 s of one profile (measured, `run/profile-status-fixture-new.txt`): 0152/I's. T3 reachable or not changes nothing here (4.8 s against 5.1 s on the fixture, `run/split-status-fixture-new.txt`, 3 runs each; the fixture has no remote for T3 to name). |
| `decisions` | 0.83 s | 1.5 s | here under 1 s; fixture: 3 git starts about 0.4 s (inferred) and the working-tree read of 450 braids (the same 1.2 s as in 0152/C's profile, not measured again): 0152/I's. Not changed by this strand. |
| `facts` | not run here (needs an open PR) | 0.24 s | under 1 s on the fixture, where it stops before any history read; on a real PR it starts a constant number of git processes (test), its GitHub read is 0152/E's. |
| `log` | not a read | not a read | `braid log` appends to the item's log; its read part is 0152/F's. |

The under-1-s target (moved by the coordinator to 0152/E and 0152/I) is unmet for `status` and, on the fixture, `decisions`, for the causes above (the GitHub read, the working-tree read), which are other strands'; I did not read it down. The history read this strand owns went from 330 processes and about 20 s here (about 55 s on the fixture) to a walk of 0.25–0.4 s (`git log -M -l0` alone: 249–387 ms for 3140 commits here, measured) plus one batch.

## Verified

- Process counts and times: `run/repo-d.json`, `run/fixture-d.json` (`status` 354 to 24 here, 2063 to 21 on the fixture), tables in `run/repo-d.table.txt`, `run/fixture-d.table.txt`; log entry `Measured:` 2026-12-12.
- The Done dates are unchanged: `run/done-dates-repo.txt` (215 Done items) and `run/done-dates-fixture.txt` (1029): the base batch, the new batch and the one-file `--follow` reader agree on every item, 0 differ; the batch takes 13 s and 58 s on the base build and 0.3 s and 0.2 s on the new one. The script refuses to call nothing compared equal (exit 3, printed when I first pointed it at the wrong folder; not kept). On its own it doesn't tell the change from no fallback (`run/done-dates-known-bad.txt`: a build with no fallback also gives 0 differences here), so the test with the two near copies is the proof for the renames: it fails on that build (`run/test-known-bad.txt`) and passes on the change.
- Output unchanged, old build against new, on the same state: `run/compare-fixture.txt` (status, decisions, facts, view, check: 5 identical), `run/compare-repo.txt` (`status 0150`, `decisions 0150`, `facts 546`: 3 identical; `facts` exits 1 with the same error on both sides, as the PR is not open), `run/compare-repo-0152.txt` (`status 0152`, `decisions 0152`: identical). The output check's own known-bad case is 0152/A's (`run/output-check-planted.txt` there).
- Renames: `test/done-date.test.ts` "a renamed folder keeps the original Done date" and the batched-read test both pass on the change (the first is unchanged from before; not run against the base build).
- Gate: `npm run verify -- -Tests <14 files>`, `run/gate.txt`: exit 0, 160 tests, 160 pass, 0 fail, 3 min. Files: the suggestion had 97; I ran done-date, facts, process-budget, coordinate, done, board, board-async, board-cheaper-reads, board-live, start, wait, unreadable-other-items, requests-read, clean-leftovers (the tests of the changed modules and of the commands that load live braids and read Done dates; the rest of the 97 import `done.ts` only through those). CI runs the full suite.
- Docs: `docs/development.md` updated (the bullet on batched reads). Checked and unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI help (no output, flag or format changed), `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Assumed or not checked

- "The count doesn't grow with history" holds only while no Done brief is first added in a commit that also deletes or renames a file. Each such brief costs one `git log --follow` plus a `git show` per version, and no test measures that case (the test with two near copies checks the dates, not the process count).
- inferred: a `git log` in which the commit that added a brief deleted or renamed no file can't hide a rename source for it (a copy ends the chain either way); the dates of 1244 Done items on two repositories and the test with two copies agree, but no repository here has a brief renamed from a file that the whole-history log paired with another file, apart from the test's.
- `facts` on a real open PR was not run (none open for it here; the fixture has no GitHub): its change is covered by the `recap` test and the existing facts tests (16 pass).
- assumed: `git log -M -l0` stays one process whatever the history; its time grows with the history (0.25 s for 3140 commits here; not measured on a larger one).
- `status` and `decisions` time over 1 s: causes above, `inferred:` where marked; `status` times are 3 runs (indicative).
- not run: Linux (the CI does; the change uses no new git feature).

## Impact

- components: the `braid` CLI and the board, wherever Done dates are read (`status`, `view`, the board's cards and lanes, `clean`, `accept`) get the dates from the same batch with fewer processes; `facts` and `recap` read their files with a batch. Output identical.
- docs: `docs/development.md`.
- upgrade: none; no stored data or format changes.

For later items:
- 0152/E: `gh pr list` with the board's fields (`statusCheckRollup` among them) takes 8 s on this repository, 10 times the small field list (2.3 s); the largest part of `status` here.
- 0152/I: the working-tree read of 450 braids (2.4 s of one fixture profile) is now most of `status` and `decisions` without GitHub.
- `git log -M -l0` of the whole history on each run (0.25 s here) could be cached by HEAD in `.braid/` if histories grow.

Needs the user: none.
