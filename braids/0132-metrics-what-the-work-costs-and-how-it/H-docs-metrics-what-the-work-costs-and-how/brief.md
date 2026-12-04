---
id: '0132/H'
title: "Docs: Metrics: what the work costs and how it flows"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: ['0132/A', '0132/B', '0132/C', '0132/D', '0132/E', '0132/F', '0132/G']
order: 80
---

## Goal

Bring braid's docs up to date for the braid as a whole: what tracing is, how to turn it on and off, what it stores and doesn't, where the database lives, `braid trace` and `braid stats`, the Metrics page, and the decisions behind them.

Expected size: about 250 lines in 8 files.

## Start here

- Everything this braid changed, from 0132/A on: the braid's brief and log, each strand's report.
- `BRAID.md` `docs`: the public and internal docs to check.

## Change

- `README.md`, `docs/getting-started.md`, `docs/cli.md` (`braid trace`, `braid stats`), `docs/board.md` (the Metrics page), `docs/decisions.md` (entries for tracing opt-in and local, per-user setting and database, calls as the unit, calibration, baselines), `docs/roadmap.md`, the CLI's help text where it lags.

## Completion

- [ ] The docs from BRAID.md `docs` describe tracing, `braid trace`, `braid stats` and the Metrics page as built, and the decisions record has their entries
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
