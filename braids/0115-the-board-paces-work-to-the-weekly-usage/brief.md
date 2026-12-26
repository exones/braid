---
id: '0115'
title: "The board paces work to the weekly usage limit"
status: Dropped
labels: ["kind:goal"]
dependencies: []
delivery: epic
---

## Goal

Superseded by 0135 (Work at the pace of the usage), decided by the user on 2026-12-05. Not in 0135, and so not built: narrower changes when over pace (item 3 below), and spend per braid (item 4), which is 0132/E's.

Programme pm/autonomous-dev-machine. The user, 2026-12-03: "the board could survey the weekly limit and whether we are on pace, over pace or under pace, and run the work accordingly. This would be amazing, because last week we overspent early and sat without work for almost two days. This would make prioritization more precise and also limit how broad the changes agents make are."

Today the board only reacts at the end: `braid limits` pauses a provider once its window passes the threshold, and everything stops until the reset. Nothing slows down earlier, so a heavy start of the week burns the window and the last days are idle.

What changes:

1. **Pace per provider window.** The board reads each window's usage and reset time (as `braid limits` already does from T3's usage caches) and compares the share used with the share of the window elapsed: under pace, on pace, or over pace, with a margin. It shows this on the board, with a forecast of when the window runs out at the current rate.
2. **Run the work accordingly.**
   - **Under pace:** more can run (the PM's braids-in-flight limit can rise by one, held braids can resume).
   - **On pace:** as today.
   - **Over pace:** fewer braids in flight, the lowest-priority running braids held at their next strand border (they write their hand-off), only fast-lane fixes and the plan's top items start, and the PM is told once.
   - The order comes from the PM's plan (priority of rows); a braid with no programme uses its own order.
3. **Narrower changes when over pace.** Briefs and workers get the pace: over pace, a worker doesn't absorb found work (it proposes it for later), keeps to the brief's files, and the coordinator prefers smaller tiers and splits. The reviewer's bar doesn't change.
4. **Spend per braid.** With per-thread usage from T3 (`braid usage`, 0110 (braid usage reads T3 for all providers, temporary)), the board shows which braids spent most of the window, so the PM can see what to slow down.
5. **The user decides the policy.** Thresholds, margins and what each pace does are settings (`BRAID.md` `limits:` or the programme's settings); the user can override for a day ("spend freely today").

## Working at the end

On a Tuesday of a week that started heavy, the board shows Claude "over pace: 45% used, 30% of the week gone, runs out Friday 14:00". It holds the two lowest-priority braids at their next strand border, tells the PM once, and only fast-lane fixes and the top plan item keep running. When the pace is back to normal, the held braids resume one at a time. The week ends with the window nearly used, and no idle days.

## Open questions

- The pace margin and the forecast (straight line or recent rate), and how often the board re-reads.
- Whether a weekly window and a shorter window (5-hour) both drive pacing, and how they combine.
- How priorities are expressed for braids outside a programme.
- How "narrower changes" is enforced: a brief field, a skill rule, or a check at review.
- Multiple machines or accounts sharing one window (the other developer's agents on the same provider account, if any).

Order: after the emergency usage work. Builds on `braid limits`, #446 (quiet resumes), and the T3 usage source of 0110. This is an outline; its coordinator plans it when its turn comes.
