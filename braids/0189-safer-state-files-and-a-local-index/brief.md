---
id: '0189'
title: "Safer state files, and what a local index would gain"
status: Backlog
labels: ["kind:goal"]
dependencies: ['0097']
delivery: epic
---

# Safer state files, and what a local index would gain

## Goal

Programme pm/autonomous-dev-machine, row P85. The user's choice, 2026-12-22 (proud-button-2upl, B): "A plus a local index spike", from 0188/D (A database for braid state). Git stays the truth for everything shared. Fix the file writes that can lose state today, learn where a slow record write spends its time, and measure whether a local SQLite index would make braid's reads clearly faster.

## Background

- 0188/D's report, on `braid/0188-release-readiness-what-users-will-hit` (PR #657): pains P1, P2 and P5, options O-A, O-B and X1.
- `writeBroke` (`src/board/signals.ts`) and `writeSent` (`src/notify/notifier.ts`) rename a temporary file without `renameRetry` and without a lock; a stray `broke.json.<pid>.tmp` was found in `.braid/`.
- Record writes took a median 22 s (`ask`), 16 s (`answer`) and 7 s (`note`) in use, on a busy machine. Not known: how much is the lock, the fetch, the push, GitHub or T3.
- Read commands took 4 to 15 s with no network, also on a busy machine, so 0188/D could not compare options ("can't decide").

## Strands (the coordinator plans the detail)

- **Safe writes.** `writeBroke` and `writeSent` go through `renameRetry` under the lock the other state files use, with a test that fails without it. Any other state file written the same unsafe way is found and fixed too.
- **Spike: where a record write's time goes.** A timed breakdown of `ask`, `answer` and `note`: lock wait, fetch, commit, push, GitHub, T3. Ends in a report with sized follow-ups.
- **Spike: a local index.** A throwaway SQLite prototype (`node:sqlite`) for `list`, `status` and `requests`, against today's code: like for like, an A/A run first, on a machine checked to be quiet. The report may say "can't decide". Building the index is a later decision of the user's.

## Limits

- Both spikes follow braid-experimenter; they ship no product code.
- No hosted store and no external account: the user did not choose that option.
- Data written by braid today must still load.

## Order

After 0097 (The board never waits on git or t3): its strands 0097/C (braid ask and the request writes start fewer git processes) and 0097/D (The board's event loop never blocks) change the same writes and reads, so measuring before they land would measure code about to go.
