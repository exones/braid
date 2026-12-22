`braid doctor` and the board now show what braid left on the disk, and warn when the disk is low. The whole-project `braid clean` also prunes old run artifacts.

- **`braid doctor [--json] [--clean] [--all]`** (`src/commands/doctor.ts`) is read-only. Per project it shows:
  - the folders the last whole-project `braid clean --yes` kept, with item, size, reason and total;
  - the checkouts still in use, as one line;
  - the free space of each drive holding the checkout or a worktree folder, with a warning when it is low;
  - the artifact and NuGet cache sizes.

  `--clean` takes the list from a dry run made now. `--all` covers every listed project.
- **The leftover list is clean's own**, with no second scan: a whole-project `--yes` run, the board's hourly sweep included, writes what it kept to `.braid/leftovers.json`. A dry run writes no record.
- **The board** (`src/board/disk.ts`) shows a leftover note and a low-disk note among its amber warnings. It reads the record and the free space in the background, at most every 5 minutes, and walks no folder.
- **Low disk** means below the larger of 10 GB and 5 % of the drive, or below BRAID.md `disk-low:` (`20 GB` or `8%`).
- **The artifact prune** (`src/braids/artifacts.ts`) runs in the whole-project clean and in the board's sweep; without `--yes` it is a dry run. It removes the entries in `~/.braid/artifacts/<repo>/` of a braid that has been Done or Dropped for more than 14 days (BRAID.md `artifacts-keep:` sets another number of days, or `never` to turn the prune off; a value it can't read prunes nothing), and keeps:
  - every file cited under `braids/`, including paths cut at a space or a wildcard and files the braid's own texts name without a path;
  - any entry that holds a git worktree;
  - everything of a braid whose folder here differs from `origin/<main>`, because this checkout may lack the report that cites the files.
- **Sizes** (`src/braids/sizes.ts`) are cached in `~/.braid/sizes.json`, the stalest measured first. No new walk starts after 2 minutes in a `--yes` run, or 30 s in a dry run or doctor. This takes in leftover 2026-12-22-9zyf.

Why: drive C: filled up on 2026-12-22 and nothing had warned of it.

Validation: new tests in `test/doctor.test.ts`, `test/board-disk.test.ts` and `test/artifacts-prune.test.ts`, the worker gate, and dry runs on two real projects (below).

Docs: updated `docs/cli.md` (the new "braid doctor" section, "braid clean"), `docs/board.md` ("Disk and leftovers"), `docs/getting-started.md` (`disk-low`, `artifacts-keep`), `docs/roadmap.md` (P18) and the help text in `src/cli.ts`. Unchanged: `README.md`, `docs/autonomy.md`, `docs/development.md` and `docs/npm-distribution.md` (none describe this), `docs/braids-format.md` (it doesn't list local `.braid/` state files) and `docs/decisions.md` (the user decided nothing new).

Files shared with 0097 (The board never waits on git or t3): `docs/board.md`, `docs/cli.md`, and with 0097/B also `src/commands/clean.ts`. This strand starts no new process from the board.

Open:

- The prune frees about 4 GB on these two projects today, out of 31.7 GB of artifacts: most belong to braids that are still going or finished less than 14 days ago. `artifacts-keep:` sets the days.
- On a 1.8 TB drive the default threshold is 93 GB, so the board on this machine will show the low-disk note as soon as this is installed. `disk-low:` changes it per project.
- The half-deleted worktree case the coordinator added on 2026-12-22 is not in this PR. It came to about 200 lines with tests, over the limit of about 80 set with it. It is leftover 2026-12-22-357t, built and tested on the branch `wip-0088-h-half-deleted`, and becomes its own strand after this one.

For later items: the half-deleted worktree case (leftover 2026-12-22-357t).
Needs the user: data: with this strand, `braid clean --yes` and the board's hourly sweep delete files in `~/.braid/artifacts/<repo>/` by themselves, by the rules above, unless BRAID.md says `artifacts-keep: never`. The first sweep after the install deletes without showing a list first; a dry `braid clean` shows it beforehand. The brief makes this the user's decision before the merge.

## Impact

- components: the `braid` CLI (new `doctor`; the whole-project `clean`) and the board (two new notes; its sweep now prunes artifacts too).
- data: files in `~/.braid/artifacts/<repo>/` are deleted by the rules above. New local files: `.braid/leftovers.json` and `~/.braid/sizes.json`. Callers of clean (`rg -l "cleanCommand|commands/clean"` in `src`): `src/cli.ts`, `src/commands/doctor.ts` (a dry run), and `src/board/sweep.ts` through the CLI.
- docs: the files above, and the new optional BRAID.md keys `disk-low` and `artifacts-keep`.
- client communication: once this is on `main`, tell running PMs and coordinators that artifacts of braids finished for 14 days go unless a file under `braids/` cites them.

## Verified

- Doctor lists the kept folder with its size and warns only below the threshold, with `disk-low:` applied: `test/doctor.test.ts`, 4 pass (scratch repositories, faked free space).
- The board answers at once while a disk reading hangs, and keeps its last notes: `test/board-disk.test.ts`, 3 pass.
- The prune removes only what the rules allow, and a dry run removes nothing: `test/artifacts-prune.test.ts`, 11 pass. Thirteen guards were each removed in `dist/`, and the matching test then failed: status, days, unknown age, cited path, bare name, git worktree, link, record event, stale checkout, dry run, and for `artifacts-keep:` `never`, an unreadable value and the value on `origin/main`.
- The worker gate at 95d6bb55, `npm run verify -- -Tests` with 16 files: exit 0, `tests 144, pass 144, fail 0`, 877 s. An earlier gate at 4c0295fb with a wider set (every `clean-*` test and the tests of the board's reads): exit 0, `tests 282, pass 282, fail 0`, 1900 s. The picker suggested every test, because `src/cli.ts` is shared. I ran the tests that reach clean, the sweep, the board's reads, the CLI's help, startup imports and process counts, and left the rest to CI.
- `braid doctor` on this machine for agento, through `run/doctor-dry.mjs`, which skips every write to the project and to `~/.braid` except the size cache (204 s, nearly all of it clean's dry run). Folder lines are left out because they hold local paths:

  ```text
  leftovers: 10 folders kept, 695 MB (from a dry run of braid clean just now)
  in use: 11 checkouts of work still going on, 1.2 GB (not leftovers; they go once their work is merged)
  disk C:\: 46.9 GB free of 1.8 TB, LOW (below 93.1 GB)
  artifacts: this project 2.8 GB (largest: 0061 744 MB, 0079 549 MB, 0159 463 MB); all of ~/.braid/artifacts 31.7 GB
  NuGet caches (~/.braid/nuget): 6.3 GB, shown only, never pruned
  warning: drive C:\ is low on space: 46.9 GB free of 1.8 TB, below 93.1 GB. braid clean --yes removes what braid left behind; braid doctor lists what stays
  ```

- The artifact prune as a dry run on this machine's real artifacts: agento `artifacts: 37 would be removed (376 MB), 4 kept`; everix4 4 would be removed (3.6 GB, nearly all of it braid 0013), 1 kept. Nothing was pruned.

## Assumed or not checked

- not checked: a real `--yes` prune, or the board's sweep doing one, on this machine; only scratch folders were pruned.
- not checked: a drive that really hangs. The board's test fakes the reading; that a hung drive is asked only once follows from the code (`statfsReader`).
- not checked: the notes in a running board's page. They use the existing warnings list.
- inferred: the last everix4 dry run ran without the write guard and probably refreshed read caches in that project's `.braid/` (`blob-cache.json`, `tree-cache.json` and `ancestry-cache.json` changed in the same minute; a running board writes them too). No other write is expected from it.
