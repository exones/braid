---
id: '0091'
title: "Checks in code for logs and evidence"
status: Outline
labels: []
dependencies: ['0090']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, row P42, from the user (2026-11-30). Follows 0090 (P41): what discipline alone won't hold, braid checks in code. The evidence research behind 0090 found that lightweight detectors caught agents' false success claims 4 to 8 times better than LLM judges (arXiv 2606.09863), and everix's gate fix #1729 (a test-results backstop after a gate went green with failing tests) is a working example.

Candidates, to be planned with the user (each optional per project, in BRAID.md):

1. `braid accept` refuses a final report without the Verified and Assumed / not checked sections that 0090 introduces, or whose Verified entries cite no log line or `run/` file.
2. A lint over `report.md` flags state words ("passes", "deployed", "on disk", "faster") with no `Measured:` or `Found:` entry behind them.
3. The gate wrapper fails on zero or missing test counts, and on a check that couldn't run.
4. Measurement scripts in `run/` emit a setup fingerprint (storage and mounts, limits, versions or digests, indexes, data, build sha), and a compare refuses a verdict when the two sides differ, as everix's 0021F-timings.ps1 does.
5. The board shows a stale log on a long-running item: no entry for N hours while its thread works.

Background and sources: [0090's background.md](../0090-agents-keep-a-running-log-and-back-their/background.md), sections "Evidence" and "What code could check".

This is an outline: its coordinator plans it fully when its turn comes, after 0090 has run for a while, so the checks follow what agents actually write.

## Working at the end

A report that claims something without evidence, a gate that ran no tests, and a comparison of two different setups are each refused by braid with a message saying what is missing, instead of reaching the user.
