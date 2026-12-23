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
- **The artifact prune** (`src/braids/artifacts.ts`) runs in the whole-project clean and in the board's sweep; without `--yes` it is a dry run. It removes the entries in `~/.braid/artifacts/<repo>/` of a braid that has been Done or Dropped, with all its strands, for more than 14 days, when the entry's newest file is older than that too (BRAID.md `artifacts-keep:` sets other days, or `never`). The rule for all of it: whatever can't be read or isn't certain stays, and one line says why.
  - **Whose folder.** Projects with the same folder name share one artifacts folder. Nothing goes until the user has run `braid clean --own-artifacts` once in the project, which records the folder as this project's alone. Nothing goes while another project is listed with the same name, is named in the record, or was seen running `braid clean --yes` there.
  - **Cited files stay,** read from this checkout and from the tip of every local and remote-tracking branch (`src/braids/citations.ts`). A path counts whatever follows it (`gate.log:12`, `a.png#top`), and a cited folder keeps all it holds. The braid's own texts also keep a file they name without its path, and a folder inside the entry (`shots/`). With `--yes` every branch is fetched first. A failed fetch or read prunes nothing in that run.
  - **Also kept:** an entry that holds any Git repository; a braid whose folder here differs from `origin/<main>`; everything when `braid-requests` can't be read whole.
  - **Time limits:** each Git call may take 60 s, the fetch 2 minutes. Everything is read before anything is deleted, and a call that runs out of time prunes nothing.
  - **Only what was judged goes:** the listed files, one by one, then the folders left empty. A file written or changed meanwhile stays.
  - **What was deleted** is kept for 30 days in `.braid/pruned-artifacts.json`; `braid doctor` shows the last five, and the sweep's log line counts artifacts.
  - **Seeing it first:** before `--own-artifacts`, or under `never`, a dry `braid clean` lists what would go, marked as not being removed.
- **Sizes** (`src/braids/sizes.ts`) are cached in `~/.braid/sizes.json`, the stalest measured first. No new walk starts after 2 minutes in a `--yes` run, or 30 s in a dry run or doctor. This takes in leftover 2026-12-22-9zyf.

Why: drive C: filled up on 2026-12-22 and nothing had warned of it.

Validation: new tests in `test/doctor.test.ts`, `test/board-disk.test.ts`, `test/board-sweep.test.ts` and `test/artifacts-prune.test.ts`, the worker gate's tests (no single run finished, see Verified), and dry runs on two real projects (below).

Docs: updated `docs/cli.md` (the new "braid doctor" and "Run artifacts" sections), `docs/board.md` ("Clean sweep", "Disk and leftovers"), `docs/getting-started.md` (`disk-low`, `artifacts-keep`), `docs/roadmap.md` (P18) and the help text in `src/cli.ts`. Unchanged: `README.md`, `docs/autonomy.md`, `docs/development.md` and `docs/npm-distribution.md` (none describe this), `docs/braids-format.md` (it doesn't list local `.braid/` state files) and `docs/decisions.md` (the user decided nothing new).

Files shared with 0097 (The board never waits on git or t3): `docs/board.md`, `docs/cli.md`, and with 0097/B also `src/commands/clean.ts`. `src/braids/gitio.ts` gains `withGitLimit`, a time limit for every synchronous Git call made inside a function; only the prune uses it. This strand starts no new process from the board.

Open:

- On agento the prune would free 371 MB today; everix4 had 3.6 GB before this round and was not measured again. `~/.braid/artifacts` holds 31.7 GB: most belongs to braids that are still going or finished less than 14 days ago.
- Four agento entries stay because they hold a Git repository, 0061 (744 MB) among them.
- On a 1.8 TB drive the default threshold is 93 GB, so the board on this machine will show the low-disk note as soon as this is installed. `disk-low:` changes it per project.
- The half-deleted worktree case the coordinator added on 2026-12-22 is not in this PR. It came to about 200 lines with tests, over the limit of about 80 set with it. It is leftover 2026-12-22-357t, built and tested on the branch `wip-0088-h-half-deleted`, and becomes strand 0088/I.

For later items: none; the half-deleted worktree case is planned as 0088/I.
Needs the user: data: braid keeps run files (screenshots, logs) of every braid on this machine, and this strand can delete the old ones for good. After the merge nothing is deleted until you run `braid clean --own-artifacts` once in a project; from then on `braid clean --yes` and the board's hourly sweep delete there by the rules above. A dry `braid clean` shows the list first. The brief makes this your decision before the merge.

## Impact

- components: the `braid` CLI (new `doctor`; the whole-project `clean`) and the board (two new notes; its sweep now prunes artifacts too).
- data: files in `~/.braid/artifacts/<repo>/` are deleted by the rules above. New local files: `.braid/leftovers.json`, `.braid/pruned-artifacts.json`, `~/.braid/sizes.json`, and `.owner.json` in the artifacts folder, which every whole-project `--yes` run writes to note its project. Such a run with old entries to judge also fetches every branch of origin. `gitSync` (`src/braids/gitio.ts`) and `loadLifecycle` behave as before for their other callers: the time limit applies only inside `withGitLimit`, and `loadLifecycleWhole` is a new function. Callers of clean (`rg -l "cleanCommand|commands/clean"` in `src`): `src/cli.ts`, `src/commands/doctor.ts` (a dry run), and `src/board/sweep.ts` through the CLI.
- docs: the files above, and the new optional BRAID.md keys `disk-low` and `artifacts-keep`.
- client communication: once this is on `main`, tell running PMs and coordinators about `braid clean --own-artifacts`, and that where it has run, artifacts of braids finished for 14 days go unless a text on some branch cites them.

## Verified

- Doctor lists the kept folder with its size and warns only below the threshold, with `disk-low:` applied: `test/doctor.test.ts`, 4 pass (scratch repositories, faked free space).
- The board answers at once while a disk reading hangs, and keeps its last notes: `test/board-disk.test.ts`, 3 pass.
- The prune removes only what the rules allow, and a dry run removes nothing: `test/artifacts-prune.test.ts`, 20 pass. It covers the reviewer's three cases (an open braid's branch, `origin/main` ahead of the checkout, a plan on a `pm/` branch), a missing and a broken Git object, a failed fetch, a timed-out Git call, and for the folder: no record, a mismatched or malformed one, and the same name in two projects; and from the second re-check its five citations with something after the path, a cited folder with a suffix, a sibling that still goes, a named folder, and a file written after the listing.
- In fix round 1, each of 30 guards was removed in `dist/`, and a test then failed: 27 in the prune, its citations, owner and record, and in the board the record's check, the catch and the sweep's count (`test/board-disk.test.ts`, `test/board-sweep.test.ts`).
- Doctor shows the last deleted entries (`test/doctor.test.ts`, 5 pass), and a malformed `leftovers.json` never becomes an unhandled rejection in the board (`test/board-disk.test.ts`, 4 pass).
- The worker gate did not finish in one run: `npm run verify -- -Tests` with 17 files at 4247dbb7 was stopped at the 30-minute limit, on a machine at 100 % CPU with over 100 node processes of other work. It reported `tests 138, pass 136, fail 2`; the two are `clean-request` and `start-clean`, the files cut off by the stop, with no failed assertion. A second run with only these two was cut off the same way after 16 of `clean-request`'s 24 tests passed. I then ran the 12 tests neither run had reported, one by one: 12 pass. So every test of the 17 files passed at this code, but no single gate run exited 0.
- The first Linux CI run, at 869367d5, failed 14 tests of `test/artifacts-prune.test.ts`: its scratch repository had no Git identity, which this machine's global config hid. It now sets one, as the shared fixtures do. With no global or system Git config, `artifacts-prune`, `doctor`, `board-disk` and `board-sweep` then passed on Windows and on Linux (WSL Ubuntu, Node 22; CI uses 26): 30 of 30 on each.
- Fix round 2, after its last code change: `artifacts-prune`, `doctor` and `board-disk`, with no global or system Git config, on Windows: `tests 29, pass 29, fail 0`. By the PM's load rule the worker gate was not run again, so CI on the pushed head is the full run of this code.
- The set: the prune, doctor, the board's disk notes and sweep, the Git pin, clean's own tests, process budgets, startup modules, the CLI's help, lifecycle and the Git readers. The picker suggested every test, because `src/cli.ts` is shared; the rest is left to CI.
- `braid doctor` on this machine for agento, through `run/doctor-dry.mjs`, which skips every write to the project and to `~/.braid` except the size cache (569 s on the loaded machine). Folder lines are left out because they hold local paths:

  ```text
  leftovers: 51 folders kept, at least 5.7 GB (1 not measured yet) (from a dry run of braid clean just now)
  in use: 29 checkouts of work still going on, 3.9 GB (not leftovers; they go once their work is merged)
  disk C:\: 55.3 GB free of 1.8 TB, LOW (below 93.1 GB)
  artifacts: this project at least 2.8 GB (3 not measured yet) (largest: 0061 744 MB, 0079 549 MB, 0159 463 MB); all of ~/.braid/artifacts at least 31.7 GB (11 not measured yet)
  NuGet caches (~/.braid/nuget): 6.3 GB, shown only, never pruned
  warning: drive C:\ is low on space: 55.3 GB free of 1.8 TB, below 93.1 GB. braid clean --yes removes what braid left behind; braid doctor lists what stays
  ```

- The artifact prune in the same dry run: `artifacts: nothing would be removed (no record says the folder is this project's alone; braid clean --own-artifacts writes it); without that, 35 (371 MB) would be, 6 kept`. Nothing was pruned. Keeping folders named without a path costs little here: the list still has 35 entries, and frees 371 MB where it was 372 MB. Reading the citations on every branch took 25 s there and 31 s on everix4, on the loaded machine.

## Assumed or not checked

- not checked: fix round 2's three new rules were not removed one by one to see their tests fail; the reviewer's five cases were deleted by the code before it. They have not run on Linux yet.
- not checked: a citation that exists only as an uncommitted text in another worktree. The prune reads this checkout's files and the branches' commits, so such a file could go.
- not checked: a project with the same folder name that is not listed and never ran `braid clean --yes`. braid can't notice it; `--own-artifacts` is the user's word that there is none.
- not checked: a real `--yes` prune, or the board's sweep doing one, on this machine; only scratch folders were pruned.
- not checked: a drive that really hangs. The board's test fakes the reading; that a hung drive is asked only once follows from the code (`statfsReader`).
- not checked: the notes in a running board's page. They use the existing warnings list.
- inferred: the last everix4 dry run ran without the write guard and probably refreshed read caches in that project's `.braid/` (`blob-cache.json`, `tree-cache.json` and `ancestry-cache.json` changed in the same minute; a running board writes them too). No other write is expected from it.
