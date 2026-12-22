---
id: '0188/D'
title: "A database for braid state"
status: Planned
labels: ["kind:spike", "tier:M", "experiment"]
dependencies: []
order: 40
---

# A database for braid state

## Goal

Spike. Question: what would improve if braid kept its state in a database, local (SQLite, as `~/.braid/trace.sqlite` already does) or shared (hosted), instead of `.braid/` files, git record branches and T3 reads, and what would it cost? The answer: today's state map with measured costs, the pains a database would remove and those it wouldn't, the options (stay on files and git, a local SQLite cache or index, SQLite as the source of truth, a shared hosted store, and mixes) laid out for the user's decision, with sized follow-up braids per option. The user (2026-12-22, via the PM) wants the full picture first and decides later: the report recommends nothing as settled; it may mark a leaning, labelled as a leaning. Time box: one working day.

Expected size: report.md and sources.md, about 250 to 400 lines; run/ measurement notes.

Method: braid-researcher for sources; braid-experimenter for the measurements (the `experiment` label). Look at about 15 sources: braid's own state code, Node.js 26's built-in `node:sqlite` (stability, platforms), SQLite's docs on concurrency, WAL and network filesystems, and two or three local-first or git-backed tools' choices (for example git-bug, Fossil, Beads, or a hosted option such as a managed Postgres or Turso/libSQL). Read each one rather than its title, record each in `sources.md` in this folder in the braid-researcher source line format, and cite source ids (`[S1]`) for claims in `report.md`.

## Start here

- `src/braids/state.ts`, `src/braids/store.ts`, `src/braids/gitio.ts`, `src/braids/kept.ts`: `.braid/` files and how they are written; the locks and temp files (a stray `*.tmp` next to `broke.json` was seen on this machine).
- `src/board/fetchcache.ts`, `src/board/ghcache.ts`, `src/board/t3cache.ts`, `src/board/record.ts`: the board's caches and reads of git, GitHub and T3.
- `src/braids/requests.ts`, `src/inbox/branch.ts`, `src/board/programme.ts`: the record branches as a store: audit trail, sharing between machines, conflicts.
- `src/trace/db.ts`: braid's existing SQLite use: library, schema, how it is opened.
- `docs/decisions.md`: any earlier decision on storage, git as the audit trail, or no runtime dependencies.
- `braids/0188-release-readiness-what-users-will-hit/B-teams-on-one-project/report.md` (merged): the collision table, F1 and F2, and what a shared store would need.

## Change

- `braids/0188-release-readiness-what-users-will-hit/D-a-database-for-braid-state/report.md`, `sources.md`, `run/`. Nothing else.

## Already decided

- Research only: nothing is built or migrated; docs, skills, AGENTS.md and BRAID.md are not edited. A throwaway micro-benchmark script under `run/` is allowed if a claim needs it; it is not product code.
- The real `~/.braid` and `.braid/` are read only (SQLite opened read-only); nothing is written to them, and the board service is not restarted. Measurements of braid commands run in this worktree.
- Machine load (PM, 2026-12-22): the machine was overloaded by test runs and the disk on C: is nearly full. Measurements note the machine's load at the time (the experimenter's quiet-machine check) and stay small; nothing on F:.
- No hosted accounts are created; a hosted store is judged from docs.
- Related to 0188/B and 0188/E: B and E say what teams need and the git-only designs; D says which store options meet it. If E's report isn't merged yet, D uses B's and marks what it assumes.
- Shape (the user, 2026-12-22, via the PM): an options report for the user's decision, not a recommendation.

## Out of scope

- Building a store, a migration, or a sync service.

## Plan

1. Map each kind of state to its writers and readers by `rg` over the "Start here" files and every `.braid/` file name; list the real `.braid/`, the record branches and `~/.braid` (read only).
2. Measure, by braid-experimenter: read commands cold and warm with an A/A on a throwaway `--shared` clone with isolated homes (`run/commands.sh`); GitHub round trips (`run/network.sh`); today's JSON cache against SQLite on a copy (`run/cache.mjs`); field durations from `~/.braid/trace.sqlite` opened read-only. Readiness and the 20% threshold go in the log's `Plan:` first.
3. Read about 15 sources (Node's `node:sqlite`, SQLite's WAL, network and corruption pages, Beads, Fossil, git-bug, Turso, Neon) and record them in `sources.md`.
4. Write `report.md`: the state map, pains removed and not, the options with follow-ups, and the team table next to B's F1/F2 and E's designs (marked unmerged).

## Completion

- [x] The state map: each kind of state today (`.braid/` files, `~/.braid`, the record branches, worktrees, T3 reads, GitHub reads), who writes and reads it, how it is shared between machines, and its measured cost where it matters (for example the board's reads per refresh, a `braid list` or `braid status` run, file counts and sizes)
  Proof: a readiness table first (machine load, braid version, repository size, expected next to live), then at least 5 runs per measured command with the spread, in run/; a cost with too much spread to call is reported as such. File:line for who writes what.
- [x] The pains a database would remove (speed, locks, merges between machines, queries, the board's reads) and those it wouldn't, each tied to a state-map row and its evidence
  Proof: each pain cites a measurement, a file:line, or an observed failure (for example stray temp files, lock waits in trace data), else it is under `## Assumed or not checked`.
- [x] The options (files and git as today, a local SQLite index or cache, SQLite as the source of truth, a shared hosted store, and mixes), each with: pros; cons; how complex it is to build (rough size S/M/L and what it touches); how fragile it is (failure modes, offline use, conflicts, what breaks when one machine or person is behind); what it costs the user to run (install, hosting, accounts, money, upkeep); and what changes for one person and for a team. No option is recommended as settled; a leaning, if any, is labelled as one
  Proof: question: which store, if any, pays for itself. Candidates: the options. Deciding evidence per option: the measured costs above against its expected gain, marked `inferred:` unless a run/ benchmark shows it; each pro, con and fragility cites a state-map row, a 0188/B or 0188/E row, file:line or a source id.
- [x] The team setup (each person runs their own T3 and board on their own machine, all on one GitHub repository): per team concern (numbering, requests and questions, holds, ownership, boards and T3 per person, notifications, pacing), which database designs address it, next to 0188/B's git-only steps F1 and F2, with the same pros, cons, size, fragility and running cost; and how each design keeps the user's constraint that requests are per person ("if I took the implementation, it's me who answers and not the team": a braid's questions go to the person who owns it)
  Proof: a table, one row per concern, one column per design, each cell citing B's or E's row, file:line or a source id; the per-person-requests constraint is a row of its own.
- [x] Docs from BRAID.md `docs`: none edited (research only)
  Proof: the PR's diff touches only this strand's folder.
- [x] `sources.md` in this folder (per source: id, link, version, access date, how it was read, what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [x] The PR changes only `braids/`, so the gate is `braid check --changed braid/0188-release-readiness-what-users-will-hit` (no npm gate)
  Proof: its output in report.md's Verified section.
- [x] report.md written with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
