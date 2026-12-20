# PM hand-off 2026-12-04T2117Z (0104 sprinter rename in flight)

- Time: 2026-12-04T2117Z (the plan's change log uses later "Z" labels for the same evening; T3 and git times are the true UTC)
- Moment: sprinter-rename (the user asked for a context reset)
- Thread: 9b3a8157-f696-45de-ac39-f35a4a90cf9b
- Previous hand-off: 2026-12-04T0405Z-held-after-0087.md

## Where things stand

- Programme state: running, limit 1 braid at a time (the user: "Client A is priority"). Fast lanes and plan-only coordinators are allowed beside it.
- Order after 0104 (the user approved): 0126 braid-experimenter → 0132 Metrics → 0124 Changes know their impact (after the Client A impact trials report) → 0125 Autonomy at every level → 0130 Planning and Moved statuses. Held since 2026-12-03, untouched: 0085, 0086, 0088, 0089, 0093. Then F22 "Live checks in a clean subagent" (yes, after 0104 merges).
- Merged into main today: #466 F17 0123, #467 outlines 0124/0125/0130, #469 F18 0127 Small skill rules, #472 F19 0128 Questions newest first, #473 F20 0129 braid new skips numbers on unmerged branches, #476 F21 0131 Reread braid skills after a compaction (AGENTS.md), #482 outline 0132. Installed from main at 98a5673 (after #476).
- The user turned on T3 "Compact idle threads: before the cache expires (beta)".

## Running

- 0104 Fast fixes and bounded threads (coordinator thread mcp:launch:67210ac7…): final PR #480 passed the third PM live check at 3c7c8044 (valve fixed by 0104/G and 0104/H); head moved to bbf4401b (a braids/ log line only, CI green). The user's answer to merge request funny-acorn-oc4y: first rename the fast-lane role `fix` → `sprinter` (roles are nouns) AND the item label `fast` → `sprinter` (relabel finished items 0123, 0127, 0128, 0129, 0131); "fast lane" stays the lane's name in prose; no alias for `--role fix` (never on main). Sent to the coordinator as a small strand on the braid branch: delta review, CI, then it sends the new head.
- Next on its "ready" message: a new clean checker (never a continuation) that checks only the sprinter launch (`braid launch --role sprinter`, label required, cap of 3, board display) on the new head; the rename must not touch valve code (if it does, re-check the valve too). Then a new merge request for #480 (`braid ask pm/autonomous-dev-machine ... --kind action --done-when pr:480`, options "A: merge it (the PM merges, then reinstalls braid)", "B: I'll merge it myself (the PM reinstalls right after)", "C: not yet", context without local paths). After the merge: install from main AT ONCE (scripts/Install-Skills.ps1; installed 0.2.0 rejects `limits.handoff-context`), skill news to running coordinators and the Client A PM, resume 0126 (braid resume 0126, Go to its coordinator mcp:launch:de9ce707…: final PR next; 0126/C #477 merged into its branch or not, check), start F22.
- 0126 braid-experimenter: held (braid pause) after 0126/C; final PR next on its go.
- 0132 Metrics: plan approved by the user (shiny-parrot-hp9a A), #484 merged into its braid branch, held (braid pause); its go request brown-tomato-prk6 is the PM's: answer it when 0104 and 0126 are merged into main (fresh session from its hand-off; it merges main first).

## Decisions and rules from this session (also in the plan's change log)

- Thresholds: cache trigger `handoff-context` 190000 in braid's BRAID.md (T3 compacts at 200k); border reset only above `border-reset-context` 140000; idle 45 min.
- Plans of braids the user shaped go to the user, not PM approval (memory braid-user-reviews-plans-they-ask-for).
- Every PM re-check is a new clean checker subagent, never a continuation.
- 0124 impact: trials on Client A 0019, 0048, 0044; their reports come to this thread.
- 0132 design: opt-in tracing into ~/.braid/trace.sqlite (events, threads with roles, calls with cache reads/writes, limits, prices), effective usage as % of the weekly window, braid stats, a board Metrics page; mockups at ~/.braid/artifacts/agento/0132/metrics-mockups.html.
- Usage (last 24 h, by title): coordinators 32%, PMs and checks 28%, workers 22%, reviews 15%; weekly Claude window ~23% at 20:11Z, on pace.

## Not in the plan or log

- Inbox ~122 open leftovers; a sweep is due, the user's call (raise in the next digest). New ideas today: m0fi (programme priorities and dependencies), aga8 (done in 0129), xvkk (braid ask --to pm between pushing a braid branch and its planning PR), t5qk (a conflict resolution gets a delta re-check), q2sm, va3r, b4fs, m3xa, x7st, t0dh, p1z6, 319k, hdpx.
- PR #456 (0117 worker pre-PR self-check) stays postponed.

## Next (exact)

1. Wait for 0104's coordinator: "sprinter rename done, #480 at <head>". Then the clean checker for the sprinter launch, then the merge request, then install, then 0126's go and F22.
2. Answer brown-tomato-prk6 (0132's go) only after 0104 and 0126 are both merged into main.
