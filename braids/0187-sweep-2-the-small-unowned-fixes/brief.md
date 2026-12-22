---
id: '0187'
title: "Sweep #2: the small unowned fixes"
status: Planned
labels: ["kind:goal"]
dependencies: []
delivery: epic
---

# Sweep #2: the small unowned fixes

## Goal

Programme pm/autonomous-dev-machine, plan row P74. Fix the small leftovers in the braid inbox that no planned braid owns, so the everyday snags agents and the user hit go away. Like 0170 (Sweep #1): area strands of about a day each.

The user, 2026-12-22: "make sure we only sweep what's necessary, not outdated". So triage comes first and is strict.

## Triage first (strand A)

The inbox holds about 200 open leftovers. Before any fix:

- Check each against current `main`. Drop it, with a one-line reason, when it is already fixed, no longer applies (the code or feature changed or was removed), is a duplicate, or is too vague to act on.
- Drop items whose only point is compatibility with older braid versions: the user, 2026-12-22: braid is unreleased and always installed at the latest, so no older braid code runs anywhere. Existing data (records, `.braid/` state, briefs) must still load.
- Route items a planned or running braid owns to that braid (note it on its plan row through the PM), as 0170/A did. Running now: 0088 (braid tidies up after itself in T3), 0097 (The board never waits on git or t3); planned: 0135 (Work at the pace of the usage) and the rest of the plan's rows.
- What remains and is small, real and worth it: group into area strands of about a day each. Anything bigger or a new feature is proposed to the PM, not swept.
- The triage list (each item: keep, drop with reason, route) goes to the PM with the plan.

Starting points: row P74 in `pm/autonomous-dev-machine.md` (the 103 propose-small from 0170/A's routing list, PR #607, and the items added since), and the inbox (`braid note --list` or the board). Recent ones include 2026-12-22-8hr9 (an open strand PR read as no PR), bzh6 (stale Queued card), 8ci8 (braid eta's time zone), 581j (end-to-end test of a slow T3 list), q6sn (0183 live-check findings); 2026-12-22-e9sq is done by 0186.

## Autonomy

Run by the PM (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). The user queued it 2026-12-22. Merges into main are the user's. Skills, AGENTS.md, BRAID.md are not changed in this braid.
