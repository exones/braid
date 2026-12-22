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
- Sizes are measured off the board's own read path, with a time limit, so a slow disk never stalls the board.
- Shared: the board's read path in `src/board/` (every board read).

## Already decided

- The PM, 2026-12-22, from the user: a scope addition to 0088; a data case under steady, so it goes to the user before it merges.
- No older braid versions run anywhere; existing data still loads.

## Out of scope

- Removing checkouts (0088/G); pruning NuGet caches; a size cap per item. Other doctor checks from P18 (path rules, `cleanup:` field).

## Completion

- [ ] `braid doctor` lists leftover checkouts with sizes and the free space, and warns below the threshold
  Proof: tests on scratch repositories and a faked free-space reading above and below the threshold.
- [ ] The board shows the leftover line and the low-disk warning, without slowing its read
  Proof: board tests with a fake disk reading; a slow size read times out and the board still answers.
- [ ] The artifact prune removes only a Done or Dropped braid's artifacts older than the set days, and keeps every cited file
  Proof: tests on a scratch artifacts folder: a cited file kept, a recent or still-open braid's kept, each guard's test fails when the guard is removed; a read-only dry run on this machine's real artifacts with the size it would free, in report.md.
- [ ] A real run of `braid doctor` on this machine, in report.md
  Proof: its output under report.md's Verified.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated (`docs/cli.md`, `docs/board.md`, `docs/roadmap.md`), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
