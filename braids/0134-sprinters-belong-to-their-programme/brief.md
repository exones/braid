---
id: '0134'
title: "Sprinters belong to their programme"
status: Outline
labels: ["kind:story"]
dependencies: []
related: ['0104', '0133']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine. A sprinter (the fast lane from 0104: `braid launch <id> --role sprinter`, a PM's subagent for a small diagnosed fix) belongs to the PM's programme with no manual steps, and the board shows a programme's sprinters apart from its braids.

Today the board ties a braid to its PM only through the plan file's rows (stall and reminder escalation to the PM, resume after a limit pause through the PM, forwarded handovers in the programme panel, the programme's hold), and `braid handover --to pm` / `braid ask --to pm` need the brief's `PM-run (thread <id>)` line. A sprinter item has neither unless the PM adds both by hand. Seen 2026-12-04: 0133's brief lacked the line, so its handover to the PM would have failed; it had no plan row until the user asked. The user (2026-12-05): small sprinters shouldn't take rows among the big braids; show them in their own section, collapsed by default.

What changes (to be planned):

1. **The launch record is the link.** `braid launch --role sprinter --child` already records the PM's `--thread` with the sprinter. The board ties the sprinter's item to the programme whose plan names that thread, for every behaviour the plan rows give a braid today.
2. **`--to pm` without the brief line.** `braid handover --to pm` and `braid ask --to pm` on a sprinter item find the PM's thread from that record when the brief has no `PM-run` line.
3. **A Sprinters section** in the programme's panel, collapsed by default: running, waiting for the user's merge, done today; each with its item, title and thread.
4. **The launch checks.** `braid launch --role sprinter` warns (or refuses) when no running plan has that PM thread.
5. **braid-pm:** sprinters need no plan row; the PM's interim rule (a `(sprinter)` row per sprinter and the `PM-run` line in the brief) goes.

Ideas folded in: 2026-12-04-qvkw (launch check, PM-run line), 2026-12-04-4epi (no rows, collapsed section).

## Working at the end

The PM launches a sprinter for a one-line fix and adds nothing to the plan or the brief. The board's programme panel shows "Sprinters 1" collapsed; opened, it lists the item running. The sprinter's `braid handover --to pm` reaches the PM; a stall escalates to the PM; a programme hold reaches it.

Expected size: a story, tier M.
