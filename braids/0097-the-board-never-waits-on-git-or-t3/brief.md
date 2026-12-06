---
id: '0097'
title: "The board never waits on git or t3"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P34, **parked**. The user, 2026-11-28 (brown-cloud-p70q, B: "Ship, follow-up braid"), then parked it: "About 1 second: I don't care for now, I just need to arrive to something in the following days". It starts only on the user's word.

The problem:
- 0077 shipped but misses its targets under load: a page in 1 s and fresh data in 60 s.
- The cause: the board starts git and the t3 CLI in a way that blocks its main thread, and each start takes 7-24 s on a busy machine.
- From 0077's live check (2026-11-28): under load only the page `/` missed its target (p90 339 ms, max 5.8 s; `/api/session` max 47 ms). `/` is served with synchronous file reads (`src/commands/board.ts`, around lines 1063-1067).
- `braid ask` runs about 40 git processes, taking 21-61 s on a loaded machine.

The change: the board runs those programs without blocking (async spawn or a worker), with a cap on how many run at once. Pages and health then answer within 1 s, and data is never older than 60 s, even while gates run.

Proof: tests for the cap, and a load measurement like 0077's, with a readiness table for the load setup (0090's evidence rule).

## Working at the end

With three gates running on the machine, the board still opens instantly and shows data at most a minute old.
