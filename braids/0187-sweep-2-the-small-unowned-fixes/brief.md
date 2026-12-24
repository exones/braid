---
id: '0187'
title: "Sweep #2: the small unowned fixes"
status: Working
labels: ["kind:goal"]
dependencies: []
related: ['0097', '0088']
delivery: epic
---

# Sweep #2: the small unowned fixes

## Goal

Programme pm/autonomous-dev-machine, plan row P74. Fix the small leftovers in the braid inbox that no planned braid owns, so the everyday snags agents and the user hit go away. Like 0170 (Sweep #1): area strands of about a day each.

The user, 2026-12-22: "make sure we only sweep what's necessary, not outdated". So triage came first and is strict.

A user can try after it: `braid inbox --leftovers` lists only leftovers noted after 2026-12-22's cut, and the fixed snags (a strand's open PR read as "no PR", braid facts reading "1,200 lines" as 200, subcommands refusing `--help`, a taken braid sitting in Queued) are gone.

## Triage (done during planning)

The brief's strand A, the strict triage, ran during planning at the PM's request (the triage list goes to the PM with the plan): six researchers checked every open entry against main at 306e79617, the coordinator merged and spot-checked them. The result is [triage.md](triage.md): 206 rows (the 199 leftovers open on 2026-12-22 and the 7 ideas the brief and row P74 name), 57 keep, 119 drop (22 fixed, 6 obsolete, 1 compat, 6 duplicates, 1 vague, 83 not worth it), 17 routed to owner braids, 13 proposed to the PM. The strand letters below are the fix strands; no strand is the triage.

## Already decided

- triage.md is the list. Each fix strand takes the rows `keep → 0187/<its letter>`; nothing else is fixed here.
- After the plan is approved and before the first strand, the coordinator applies triage.md to the inbox: `braid inbox take <keep ids> --into 0187`, `braid inbox drop <drop ids> --why "<the row's reason>"`, and for routed rows `braid inbox take <ids> --into <owner>` once the PM has the owner's go (the PM notes them on the owner's plan row, as 0170/A did); proposed rows stay open for the PM. `braid inbox reopen` undoes any of them.
- Leftovers f9y0, pruw and sqmn go to 0097 (The board never waits on git or t3), asked by 0097's coordinator 2026-12-22; idea sbie (braid clean took 16 minutes) too, so 0187 doesn't touch accept's or drop's T3 reads.
- Related to 0097 (The board never waits on git or t3, running) and 0088 (braid tidies up after itself in T3, running): both change T3 and git reads, and 0088 changes `braid clean`. 0187/E's clean fixes (w7fx, lflg) and asbp (the board's tidy step) start from a fresh main and stay out of the T3 call paths those braids rework; a conflict is merged, not fought over: whichever lands second adapts.
- No compatibility with older braid versions (the user, 2026-12-22): braid is unreleased and always installed at the latest. Existing data (records, `.braid/` state, briefs) must still load.
- Programme rule (the user, 2026-11-22): small and local fixes; no new states or record kinds.
- A listed leftover that turns out bigger than about 2 h, or already fixed: don't fix it; the strand's report says so with why (re-route, `propose`, or closed with evidence).

## Out of scope

- Rows not marked keep. Skills, AGENTS.md, CLAUDE.md, BRAID.md (rows about them went to 0092).
- New features and the 13 `propose` rows.

## Completion

- [x] Every keep row of triage.md is fixed in its strand, or that strand's report says why not and where it went
  Proof: each strand's report.md maps every assigned id to its commit or reason; the counts match triage.md (A 9, B 12, C 12, D 11, E 10, F 3).
- [x] The inbox matches triage.md
  Proof: `braid inbox --leftovers --no-fetch` after the last strand merges lists no id that triage.md drops, takes into 0187 or routes (proposed rows excepted); a script compares the two lists.
- [x] The PM has the routed rows and the proposed rows
  Proof: the message to the PM thread with both lists.
- [x] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: 0187/F's report.md lists each doc checked as updated or unchanged.

## Autonomy

Run by the PM (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). The user queued it 2026-12-22. Merges into main are the user's. Skills, AGENTS.md, BRAID.md are not changed in this braid.

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
