---
id: '0152/I'
title: "Working-tree read and the rest of each read command's time"
status: To Do
labels: ["kind:task", "tier:M", "experiment"]
dependencies: ['0152/C', '0152/E']
order: 55
---

## Goal

After 0152/C (git batching) and 0152/E (GitHub reads), bring the read commands of the braid's goal under 1 s by removing the time left that is neither a git start nor a GitHub call. 0152/C measured two such costs: the working-tree read of the braids (about 1.2 s for ~450 braids on the large fixture, in `stat`, `existsSync`, `readdir` and `readFile`; `check` there starts no git process and still takes 1.4 s), and time in `autonomy` and `requests` that its report leaves unexplained.

Expected size: about 250 lines in 6 files.

## Start here

- The braid's log entries for 0152/C and 0152/E, and 0152/C's report.md: the per-command after table with each cause (measured, inferred or unknown), and its "For later items".
- 0152/A's benchmark and trace switch, and a CPU profile (`node --cpu-prof`) per command, for where the time goes after E.
- `src/braids/store.ts` and the readers that walk `braids/` in the working tree.

## Change

- Find, per read command of the braid's goal (`view`, `check`, `status`, `list`, `inbox`, `requests`, `autonomy`, `decisions`, `log`, `facts`, `limits`), what still costs time after 0152/E, by profile, and remove what is in braid's own reading: one walk of the working tree with its results reused within a command, instead of repeated `stat`/`exists`/`read` per braid.
- `requests` reads `braid-requests` twice (0152/C); read it once.
- Git process starts still cost about 95-150 ms each on Windows (0152/D measured them alone): `status` keeps 21 to 24 of them, about 3 s together, and `list`, `view`, `requests` and `autonomy` keep 7 to 19. Cut the number of starts per command further where one process can answer for several (0152/C's `catBatchSync`, combined listings), not only the working-tree read.
- Lower the budgets in 0152/A's process-budget test for any command whose count drops.

## Already decided

- Added by the coordinator on 2026-12-12 when 0152/C left its under-1-s box open (logged on the braid): 0152/C delivered the git process counts; GitHub time is 0152/E's; the rest is this strand's.
- Output and behaviour unchanged, checked with 0152/A's output check on both repositories.
- Ordered after 0152/E so its after table measures what is left once GitHub reads are fast, and before 0152/F, which reuses what this builds.

## Out of scope

- GitHub calls (0152/E) and history reads (0152/D).
- The writing commands' read part and `clean` (0152/F).

## Plan

1. Profile (`node --cpu-prof`) each read command on the large fixture and on this repository, to see what is left after 0152/E: first run on the base build (33484632) showed `check` 1.2 s in `stat`/`existsSync`/`readFile`/`readdir` and `view`/`autonomy`/`list`/`requests` 0.5 to 1.0 s of it plus `spawnSync`.
2. Working-tree read: `fsTree` lists with one `readdir` with entry types and reads with one `readFile`, instead of `exists`+`stat`+`read` and a `stat` per entry.
3. Git starts: `HEAD`, `origin/<base>`, the main checkout, `origin`'s URL and `FETCH_HEAD` from the files Git keeps (fallback to `git` for anything unusual); the branch listing carries `%(tree)` so no `rev-parse` of tree ids; in a read-only run the ref reads (`tips`, branch listing) and the record/lifecycle listings and blobs are read once, the record and lifecycle blobs in one `cat-file`.
4. Budgets in `test/process-budget.test.ts` lowered to the exact new counts; new `test/git-by-files.test.ts` pins the file readers against `git`.
5. Measure: A/A first (base build twice), then B, interleaved in random order, on the large fixture and on this repository, warm GitHub cache and `--fresh`; output check old against new on both.

Proof design (the Completion boxes' Proof lines): the readiness table below is filled before each measured run (expected next to live); the table, the raw runs and the verdicts are in `run/`.

| Fact | Expected | Live |
| --- | --- | --- |
| build and sha | A: `tsc -p tsconfig.build.json` at 33484632, B: same compiler at the PR head, both in their own worktree | filled in the log entry before each run |
| data | fixture seed 1 scale 1 (450 braids), this repository's `braids/` and refs | filled |
| cache state | warm GitHub cache primed by an untimed run just before; `--fresh` separately | filled |
| machine | CPU under 25%, no other build or test of mine running | filled per round |

## Completion

- [ ] Every read command of the braid's goal that 0152/C, D and E reached answers in under 1 s on this repository and on the large fixture, or report.md names the measured cause of each that doesn't and the strand it belongs to
  Proof: 0152/A's benchmark, before and after, on this Windows machine after an A/A run, with `gh` reachable (warm 0152/E cache) and with `--fresh`; a profile per command over 1 s.
- [x] `check` on the large fixture is measurably faster than 1.4 s
  Proof: the same benchmark's `check` row, its range clear of the A/A noise.
- [x] Output unchanged
  Proof: 0152/A's output check on both repositories, no differences.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
