---
id: '0091'
title: "Checks in code for logs and evidence"
status: Outline
labels: []
dependencies: ['0090']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, row P42, from the user (2026-11-30). Follows 0090 (P41). Kept to the minimum on purpose: braid checks only what it can check deterministically, which is the shape of the brief and the report. Whether a claim is true can't be proved by code; that stays with 0090's rules, the reviewer and the PM live check.

The user, 2026-11-30: "this report lint is really fuzzy and it's not proving anything. Stale log is interesting but it can be misleading because it could be just not pushed. So I would really reduce to the minimum ... the only one worth doing is checking the report and the brief, which contains the definition of done as well as how to prove it."

What braid checks:

1. **The brief:** each Completion box (the definition of done) of a braid and a strand has its proof line, as 0090 defines it (one line for simple code, such as "the gate and non-regression pass"; the full proof design for comparisons, measurements, setups and spikes). `braid check` reports a box without one; the planning PR can't pass with one missing.
2. **The report:** at acceptance, `braid accept` refuses a `report.md` without the Verified and Assumed / not checked sections 0090 introduces, naming what is missing. An empty Assumed section is allowed ("none").

Dropped, with the user's reasons: a lint over report words (fuzzy, proves nothing); a stale-log flag on the board (a log may simply not be pushed yet); the gate failing on zero tests and setup fingerprints in `run/` scripts (each project's own scripts, not braid's; 0090's evidence rule covers them as practice).

The exact markers (how a proof line and the two report sections are written) come from 0090's final skill text; this braid reads them, it doesn't invent them. Older briefs and reports, written before 0090, are not failed retroactively.

Background: [0090's background.md](../0090-agents-keep-a-running-log-and-back-their/background.md).

This is an outline: its coordinator plans it when its turn comes, after 0090 is merged. Small: likely one story.

## Working at the end

A plan whose Completion box says nothing about how it will be proved, and a final report that doesn't separate what was verified from what was assumed, are each refused by braid with a message naming what is missing.
