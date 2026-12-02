---
id: '0104'
title: "Fast fixes and bounded threads"
status: In Progress
labels: ["kind:story", "tier:L"]
dependencies: []
related: ['0092', '0094']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine, experiment P45. Small, already-diagnosed fixes get a fast lane (a fix coordinator subagent runs worker, reviewer and CI wait, and hands the PM one ready-to-merge message), CI is waited for by one blocking command instead of polling in a turn, long coordinator and PM threads are bounded by a size valve on the board, and per-item times (launch, PR, merge) can be read from braid's records. For the user and the PMs who run braid's projects. The PM's spec, verbatim, is [background.md](background.md); the user decided it (humble-island-46us B: the package, no redesign; funny-planet-rc3e: fast lane into this, per-strand resets replaced by the size valve).

Expected size: about 1,500 lines in 30 files, over six strands.

## Strands

| Strand | What | Tier | Depends on |
| --- | --- | --- | --- |
| 0104/A | `braid pr wait`: block until a head's checks finish | M | none |
| 0104/B | Fast lane: `braid launch --role fix`, the cap of 3, the board shows it | M | none |
| 0104/C | Size valve: thread size on the board, the safe-moment message, T3 restart if T3 allows | L | none |
| 0104/D | Item times: launch, PR, merge per item | M | none |
| 0104/E | Skills: fast lane reference, PM section, tier row, CI wait lines, handover text | L | A, B, C |
| 0104/F | Docs: the braid as a whole | S | all |

A, B, C and D are independent; they run one at a time in that order. E names the commands A, B and C built.

## Already decided

- The four parts and their limits are the spec's ([background.md](background.md)); nothing is redesigned. Out of scope: removing coordinators or the PM, fresh sessions at every step, the board merging PRs, changes to `BRAID.md`, `AGENTS.md` or `CLAUDE.md` (proposed in the final report instead, for example a `limits.thread-items` line or a `models.fix` line).
- `braid pr wait` replaces sleep-and-poll loops; it doesn't replace PR watches. A top-level coordinator keeps watching its PRs and ending its turn (D91, D117). The blocking wait is for agents that can't watch a PR: the fix coordinator and workers (subagents have no `watch_pull_request`, measured 2026-12-02). Its default timeout stays short (20 minutes) so a hold or the PM's message waits at most that long; the decisions record gets a new entry next to D91 saying so (strand A).
- Exit codes of `braid pr wait` follow `braid wait`'s: 0 green, 1 a check failed, 2 no answer (no PR, `gh` error, no check within the start limit), 3 timeout, 4 the PR's head moved away from `--head`.
- The fast lane is a story braid (tier S, label `fast`) into `main`: one PR holding the brief, a short report and a surprises-only log. Its fix coordinator is a subagent of the PM, launched with `braid launch <id> --role fix` (strand B), on the coordinator model from `BRAID.md` `models.coordinator` unless a `models.fix` line exists. Merging into `main` stays the user's (AGENTS.md); the fix coordinator only reports ready to merge.
- The size valve's safe moment reuses the board's stall conditions (idle, no agent running, no open request from the thread, no hold; src/board/nudge.ts) and its alarm-clock memory, so one message per crossing. `limits.thread-items` is read by code with default 3000; `BRAID.md` itself is not edited.
- Measurement reads only what braid keeps: the `started` and `accepted` events on the record branch (src/braids/lifecycle.ts) and the PR's created and merged times from GitHub. What's missing goes into the report; no new store.
- Related to 0092 (Shorter skills: a small core, rules in code, a light path; Outline on `main`): its light path for tier S items overlaps the fast lane. This braid adds the fast lane as its own short reference and a tier-table row; 0092, planned later, shortens around it and keeps it, rather than building a second light path. This braid merges first.
- Related to 0094 (Repeated agent steps done by code; Outline on `main`): it moves holds and post-install messages into code and puts the worker's gate in the foreground; it left "the board waiting for CI and merging" out. `braid pr wait` is the CI wait by command an agent calls, not the board waiting; 0094's hold-by-code later reaches fast-lane children too. No order between them; whichever is planned second reads the other's merged text.

## Out of scope

- Everything the spec puts out of scope (above).
- Changing how top-level coordinators wait for CI (PR watches stay).
- A new store for timings.

## Completion

- [ ] A PM can run a small fix through the fast lane: the reference, the PM section and the tier row exist, and `braid launch --role fix` launches a fix coordinator that the board shows
  Proof: 0104/B's tests and 0104/E's skill text merged on the braid branch; the final report links both.
- [ ] `braid pr wait` blocks until a head's checks finish and answers by exit code (green, failed, timeout, moved head), tested with `gh` faked
  Proof: 0104/A's tests in the gate's output of the final PR.
- [ ] The board marks coordinator and PM threads past `limits.thread-items` and sends the handover message once at a safe moment; the report says what T3's API allows for a fresh session
  Proof: 0104/C's tests (size check, safe-moment rule) in the gate; its report's finding on T3's API.
- [ ] Per-item times from launch to PR to merge can be read from braid's records, or the report says what is missing
  Proof: 0104/D's command output on this repository's merged braids in its report.
- [ ] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: 0104/F's report lists each doc checked as updated or unchanged.
- [ ] The gate passes on the final PR, and its report has what changed, Verified (commands and outputs) and Assumed or not checked, with proposed `BRAID.md`/`AGENTS.md` lines
  Proof: report.md in the final PR; CI green on its head.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
