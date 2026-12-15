---
id: '0161'
title: "Waits and answers keep who they belong to"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0159']
delivery: epic
---

## Goal

Two braid CLI bugs seen by the everix 0071 coordinator on 2026-12-15 lose who a request belongs to:

- **mcc6 (a wait from one thread silently replaces another thread's).** `braid ask <item> --to self --done-when time:... --thread <A>` printed "replacing purple-pencil-jkzl" and removed the open self-wait on the same item that the item's worker had opened from its own thread <B>. The worker's wake was lost with no warning; a worker can then sit idle with no one waking it.
- **zus5 (braid answer can't say the PM answered).** `braid answer <handle>` always records "answered by the user". A request opened `--to pm` and answered by the PM (or the PM's proxy answers on requests forwarded to the user) shows the wrong answerer. `braid answer --help` has no way to say who answered. Today coordinators work around it by starting the answer with "PM:".

Fix both so a wait replaces only its own thread's wait, and an answer records who gave it.

## Already decided

- mcc6: a self-wait replaces only an open self-wait from the same `--thread`. A self-wait on the same item from another thread stays open beside it (both wake their own thread). If keeping both is hard in the data model, refuse instead and name the other wait's handle and thread; don't replace silently.
- zus5: `braid answer` takes `--by user|pm|coordinator` (follow the words `braid pause --by` already uses). Without `--by`, a request addressed `--to pm` that has not been forwarded to the user records the PM; everything else keeps today's "the user". The board and `braid status` show the recorded answerer.
- Records written before this change still read as today (no migration of old answers).
- Update the CLI help and the docs that describe `braid ask --to self` and `braid answer`. Skills (`.agents/skills/`), AGENTS.md and BRAID.md are not changed in this item; if a skill line should change, propose it in the report.
- Tier S fast lane: one PR into main, the user merges.

## Completion

- [x] A self-wait from thread B is not replaced by a self-wait on the same item from thread A; a self-wait from the same thread is still replaced as today.
  Proof: tests for both cases, and the output of the two commands in a throwaway repo.
- [x] `braid answer --by pm` records the PM as the answerer, and a `--to pm` request answered without `--by` records the PM; a request to the user still records the user.
  Proof: tests, and `braid status`/the board's request view showing the answerer.
- [x] Help and docs describe both behaviours.
  Proof: the diff of help text and docs.
- [x] `npm run verify` passes.
  Proof: its summary line.
