---
id: '0132/C'
title: "Calls from T3, Codex and Cursor"
status: To Do
labels: ["kind:story", "tier:M"]
dependencies: ['0132/A']
order: 30
---

## Goal

The calls of agents that aren't Claude Code: from T3's database (every provider, per turn), Codex's session files and Cursor where it exposes usage, into the same `calls` table, so effective usage covers every provider and no call counts twice.

Expected size: about 500 lines in 8 files.

## Start here

- The braid's brief: "Already decided" (calls as the unit, coarser sources stored per turn and marked).
- `src/usage/t3db.ts` and D0110.1 in `docs/decisions.md`: T3's tables, what `turnTokenUsage` and `tokenUsage` mean, why it is temporary. Read it as it is after 0104 merges into `main` and `main` into the braid branch.
- `src/trace/` from 0132/A: the collector's incremental pattern.
- `~/.codex/sessions/<year>/...` on the user's machine: Codex's session files (measured 2026-12-04: present); look for per-call token counts.

## Change

- `src/trace/`: a T3 source (per turn, granularity `turn`; a Claude thread already covered by its transcripts is skipped, matched through T3's provider thread to the Claude session), a Codex source (per call when the files carry per-call counts), and a Cursor source only if T3 or Cursor exposes its usage; else Cursor is listed as unmeasured in `braid trace status`, as `braid limits` already does.
- Shared: `src/usage/t3db.ts`, used by `braid usage`; reuse its reading and keep `braid usage`'s output unchanged.

## Already decided

- T3's database stays a temporary, read-only source (D0110.1): any surprise skips the source with a reason in `braid trace status`, never fails the collect.
- Where a provider gives only totals, the row says so; nothing is split into invented calls.

## Out of scope

- Changing `braid usage`.

## Completion

- [ ] T3, Codex and (where exposed) Cursor calls land in `calls` with their source and granularity, backfilled as far as each source reaches
  Proof: fixture tests per source with known totals; on the user's machine, `braid trace status` row counts per source, and one Codex thread's totals compared with T3's figure for it.
- [ ] No call counts twice: a Claude thread in both T3 and the transcripts is counted once, from the transcripts
  Proof: a fixture with one Claude session present in both sources gives one set of rows; the test fails if the T3 rows are also kept.
- [ ] A changed or missing T3 table skips the source with a reason and the collect still succeeds
  Proof: a test with a fixture database missing a column.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
