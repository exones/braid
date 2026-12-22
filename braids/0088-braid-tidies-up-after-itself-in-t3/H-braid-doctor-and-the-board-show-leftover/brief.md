---
id: '0088/H'
title: "braid doctor and the board show leftover checkouts and low disk"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: ['0088/G']
order: 17
---

## Goal

Nothing told anyone that checkouts were piling up until drive C: had 0.4 GB free (2026-12-22). `braid doctor` (planned as P18 in `docs/roadmap.md`, not built) and the board show the checkouts 0088/G's sweep finds left behind, with their size, and warn when the disk the worktrees live on runs low, before a gate or build fails with ENOSPC. Run artifacts grow the same way: `~/.braid/artifacts` held 46 GB on 2026-12-22 (one everix strand alone 14.7 GB, many braids 1.5 to 3.6 GB each, a ci-watch folder 1.75 GB), plus 7.5 GB of NuGet caches in `~/.braid/nuget`, and nothing removes a Done braid's artifacts (idea 2026-12-22-akld, from the PM).

## Start here

- 0088/G's whole-project sweep (its leftover list and the cleanup request) in `src/commands/clean.ts`.
- `docs/roadmap.md` line on P18 (`braid doctor`, a disk-space check); `docs/board.md`, the not-ready and warning lines.

## Change

- New `braid doctor [--json]`: per project, the leftover checkouts (path, item, why kept, size), their total, and the free space on each drive holding the main checkout or a worktree folder; a warning line when free space is below the threshold. Read-only; it removes nothing and says which command would.
- The board shows the same, read at most once every few minutes (state it): a line with the leftover count and size when there are any, and a warning when the disk is low, naming the drive and `braid clean --yes`.
- The low-disk threshold: a default (state it, e.g. 10 GB or 5 %, whichever is larger), overridable by an optional `BRAID.md` key (named in the docs; the default applies when it is absent).
- `braid doctor` and the board also show the total size of `~/.braid/artifacts` (per project, and the largest items) and of `~/.braid/nuget`.
- The whole-project `braid clean` also prunes the artifacts of a braid that has read Done or Dropped for more than a set number of days (state the default), keeping every file its brief, report or log cites; dry run unless `--yes`, and the acting board's sweep from 0088/G runs it too. NuGet caches are only shown, never pruned.
- Added 2026-12-22 (the PM, from a real case): a listed worktree whose folder exists without a `.git` (a `braid clean --yes` stopped midway) is recognised as half-deleted. braid never removes the folder. The run's line, the cleanup request and `braid doctor` show its size and a plain reason. With `--yes` its stale worktree record is pruned, and the item's branch then goes under the usual merged and pushed rules. The record stays, with the reason said, when it is locked or its HEAD is a commit on no branch and no remote; every record `git worktree prune` would drop is checked by that rule. A dry run changes nothing and says what it would do.
- Sizes are measured off the board's own read path, with a time limit, so a slow disk never stalls the board.
- Shared: the board's read path in `src/board/` (every board read).

## Already decided

- The PM, 2026-12-22, from the user: a scope addition to 0088; a data case under steady, so it goes to the user before it merges.
- No older braid versions run anywhere; existing data still loads.

## Out of scope

- Removing checkouts (0088/G); pruning NuGet caches; a size cap per item. Other doctor checks from P18 (path rules, `cleanup:` field).

## Plan

- **What clean kept** (`src/commands/clean.ts`): every worktree clean marks kept, and every orphan it keeps, now carries its reason and item. A whole-project run with `--yes` (the user's, and the board's hourly sweep) writes them to `.braid/leftovers.json` in the main checkout, with the worktree folders it looked in and the sizes below. A dry run writes no record: it hands the same report to its caller (`braid doctor --clean`).
- **Sizes** (new `src/braids/sizes.ts`): the size walk is cached in `~/.braid/sizes.json` (taken from leftover 2026-12-22-9zyf). Each entry is a folder, its bytes and when they were measured. A run measures the stalest entries first, until its time budget runs out: a folder walk already started finishes, and the rest keep their older size or show as not measured yet. Measured on this machine: a walk of `~/.braid/artifacts` (340,928 files, 34 GB) took 556 s cold, so no run measures everything at once. Checkouts are re-measured after 6 hours; artifact and NuGet entries after 24. Units: each leftover folder, each entry of `~/.braid/artifacts/<repo>/` (an item's folder or file), each other top-level entry of `~/.braid/artifacts` and its children, and each entry of `~/.braid/nuget`. Only the CLI hands clean `~/.braid` (as only `runBoard` adds the notifier), so in-process tests never walk or write the real one.
- **Free space** (new `src/braids/disk.ts`): `fs.promises.statfs` per folder (the main checkout, the braid worktree folder, the folders T3 makes checkouts in), grouped by drive (`stat().dev`), with a time limit. The threshold is the larger of 10 GB and 5 % of the drive. BRAID.md `disk-low:` (`20 GB` or `8%`) replaces it.
- **`braid doctor [--json] [--clean]`** (new `src/commands/doctor.ts`): read-only. For this project, or each project in `~/.braid/projects.json` when the folder is listed, it shows:
  - the leftovers from the last `.braid/leftovers.json` (with its age), or, with `--clean`, from a dry run of the whole-project `braid clean` made now: path, item, why kept and size, and their total;
  - free space per drive, and a warning line below the threshold that names `braid clean --yes`;
  - `~/.braid/artifacts` per project with its largest items, and its machine total;
  - `~/.braid/nuget`'s total, shown and never pruned.
- **The board** (new `src/board/disk.ts`, fed into `warnings` in `repoSources`): the board's read takes the last result at once and never waits. A refresh runs in the background at most once every 5 minutes: it reads `.braid/leftovers.json` and statfs, without walking a folder, and gives up after 20 s. It adds two amber notes: the leftover line (count, size, artifacts and NuGet totals, pointing at `braid doctor`) when there are leftovers, and the low-disk warning naming the drive, its free space and `braid clean --yes`.
- **Artifact prune** (new `src/braids/artifacts.ts`, a step of the whole-project clean): entries of `~/.braid/artifacts/<repo>/` whose name starts with a braid number. Such an entry goes when:
  - the braid reads Done or Dropped;
  - the last commit to its folder is more than 14 days old (`git log -1 -- braids/<folder>`; that commit is at or after the status change, so the age is never overstated);
  - none of its files is cited by a text file in the braid's folder (briefs, reports, logs, sources of the braid and its strands, as `artifacts/<repo>/<path>`; a cited folder keeps all of its contents).

  Cited files stay and the rest of the entry goes. Lines read `would remove artifacts …` and `kept … (cited)`, with a count line `artifacts: <n> removed (<size>), <m> kept`. It is a dry run without `--yes`.
- Tests: `test/doctor.test.ts` (scratch repos, a faked free-space reading above and below the threshold, `--json`), `test/board-disk.test.ts` (the warnings with a fake reading; a reading that never ends: the board still answers at once), `test/artifacts-prune.test.ts` (a cited file kept, an open or recent braid kept, each guard removed fails its test), and the leftover record in a clean test.
- Docs: `docs/cli.md` (doctor, clean's artifact step), `docs/board.md` (a "Disk and leftovers" section), `docs/roadmap.md` (P18: doctor's disk check built), `docs/braids-format.md` (the `disk-low:` key, `.braid/leftovers.json`), `src/cli.ts` help.

## Completion

- [ ] `braid doctor` lists leftover checkouts with sizes and the free space, and warns below the threshold
  Proof: tests on scratch repositories and a faked free-space reading above and below the threshold.
- [ ] The board shows the leftover line and the low-disk warning, without slowing its read
  Proof: board tests with a fake disk reading; a slow size read times out and the board still answers.
- [ ] The artifact prune removes only a Done or Dropped braid's artifacts older than the set days, and keeps every cited file
  Proof: tests on a scratch artifacts folder: a cited file kept, a recent or still-open braid's kept, each guard's test fails when the guard is removed; a read-only dry run on this machine's real artifacts with the size it would free, in report.md.
- [ ] A half-deleted worktree (its folder there, its `.git` gone) is named with its size and a plain reason, its stale record is pruned and its folder kept
  Proof: a test on a scratch repository: folder kept, size and reason in the cleanup request, record pruned, merged branch gone, second run stable; and one for a detached HEAD on no remote: record kept.
- [ ] A real run of `braid doctor` on this machine, in report.md
  Proof: its output under report.md's Verified.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated (`docs/cli.md`, `docs/board.md`, `docs/roadmap.md`), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
