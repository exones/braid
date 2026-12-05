---
id: '0135'
title: "Work at the pace of the usage"
status: Outline
labels: ["kind:goal"]
dependencies: ['0132']
related: ['0132', '0064', '0074', '0134', '0086']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine. The system itself keeps the work on pace with the providers' usage windows. It starts more agents when usage is under pace and fewer when it is over pace, and it finishes work already in flight before it starts new work. The user no longer watches usage, the work never hits a hard stop at a limit or a long wait for a reset, and new things arrive steadily (a few a day) instead of in bursts.

The user, 2026-12-05 (ideas 2026-12-05-dlul and 2026-12-05-5vo2):

- **Why:** it takes pressure off the human. The system oversees usage and keeps the work steady. Ten parallel threads eat a window and then land nearly all at once; steady pace gives two or three deliveries a day and no sudden cognitive load.
- **The lever is the pace of spending, and finishing comes first.** It is not a cap on PRs waiting for review.
- **The picture is T3's pace bar.** For each window, the bar of usage left shrinks from right to left as tokens are spent, and a marker moves left with the time left. "On pace" means the marker is at or left of the bar's end. Under pace there is room to start more; when the marker passes the bar's end, the system slows down.
- **Held is not queued.** An item the user (or the PM for the user) held or parked is the user's decision ("not now", "not decided yet"). The scheduler never lifts that hold and never sets one. An item waiting only for room in the window is *queued*, a different state the scheduler owns.
- **Priority decides what runs.** With several programmes, several braids in each and several agents in each braid, something must decide what starts and what waits: a priority list kept up to date, so this stays automatic instead of asking the user each time.
- **No item waits forever.** Queued items must not sit at the end of the queue indefinitely (an SLA or aging).
- **The decisions are logged,** probably in the metrics database from 0132, so the user can see why something waits and the rule can be tuned.
- **No fixed limits.** The user, on the outline: a fixed limit defeats the adaptive idea. Wildly under pace, many things can run; considerably over pace, almost everything stops down to one worker until the pace comes back. (To consider, not binding in detail.)
- **Keep it simple.** Something sensible that can be built in reasonable time and shows results, not an elaborate scheduler.

## Today

- **Pace data exists.** `braid limits` reads each provider's windows: the used share, the threshold and the reset time (Claude weekly, Codex 5-hour and weekly, Cursor monthly). The board pauses a provider's agents at the threshold and asks the PM to resume after the reset (0064, 0074). This is the hard stop the goal removes from the normal path; it stays as the safety net.
- **Holds exist.** `braid pause --hold` (user or PM, with their words) and the provider-limit pause (the board's) are recorded in `.braid/pauses.json`. The board shows them in a Held lane (0086).
- **Concurrency is a fixed number.** It is the PM's `limit` (braids at once), set by the user. Inside a braid the coordinator launches strands one by one or in waves, and the PM runs sprinters beside the limit (at most 3).
- **Every agent that does work starts through `braid launch`** (worker, reviewer, researcher, sprinter, checker by `delegate_task` from a recorded launch). It is the one gate point; slicing rule 7: shape it once.
- **0132 (Metrics)** brings the trace database (`~/.braid/trace.sqlite`), per-call usage, and in 0132/B effective usage per role and braid. Spend rate per running agent comes from there.

## A sensible first shape (for the planning stage to test, not binding)

1. **Pace per window, computed by the board.** pace = used share ÷ elapsed share of the window. It is shown as T3's bar on the board and by `braid pace`. Under pace is < 0.9, on pace is 0.9–1.1, over pace is > 1.1 (the thresholds are settings).
2. **Slots, not a model.** For each provider the board keeps a number of *work slots* (agents allowed to run at once). Every N minutes it moves the number by one step: up when under pace, down when over pace. It has a floor of 1 (only the threshold safety net goes to 0) and no fixed ceiling: far under pace it may grow well beyond today's limit of 2 (the step could grow with the distance from pace). It has hysteresis, so the number doesn't flap. Feedback replaces any cost estimate, and 0132's spend rate per agent only explains the number later.
3. **Gate only launches, never preempt.** `braid launch` asks the board for a slot on its provider. With none free it records the item as **queued** (reason: pace, the provider, its place in line) and exits with a distinct code. The coordinator ends its turn, and the board wakes it when the item's slot opens. Running agents are never stopped by the scheduler. Coordinators and PMs are not slotted: they mostly wait, and their wakes are counted in the pace anyway.
4. **One priority order, finishing first.** The board sorts queued launches by:
   1. stage: a fix round or re-review on an open PR, then the next strand of a braid already running, then the first work of a braid not started;
   2. programme rank (the user orders programmes once; new ones go last until ranked);
   3. the plan's row order, then the braid's strand order.

   **Aging gives the SLA.** Every hour waiting raises an item by a step, and past a maximum wait (for example 24 h) it takes the next free slot. The board shows each queued item's wait time.
5. **Two kinds of waiting, never mixed.** *Held* (the user's or PM's decision, set and lifted only by them) and *queued* (the scheduler's, set and lifted only by it). A held item is never in the queue. Holding a queued item moves it out of the queue, and lifting the hold puts it back at its priority. A provider-limit pause stays the board's third, existing kind.
6. **The PM's `limit` gives way to the slots.** The PM launches a new braid only when the board says there is room (for example `braid pace --room`). The fixed `limit` goes; at most a safety cap against runaway launches, if one proves needed.
7. **A decision log.** Each scheduler decision goes into a table in the trace database: time, provider, window, pace, slots before and after, the item queued or granted, its rank and why. That gives "why is 0137/B waiting?" on the board and data to tune the steps. Open: this table in 0132's database (a schema contract with 0132) or a small table of its own. Decide at planning with 0132's coordinator.
8. **Shadow mode first.** The first increment computes pace and slots and logs what it *would* queue, but gates nothing. The user sees the bar and the would-be decisions for a day or two before the gate is switched on.

## Questions for the planning stage

- **Scope of one scheduler.** Usage is per account, so the slots must be shared by every project and programme on the machine. Does the board already see all of them (another project's PM uses the same board)? If not, where does the shared count live?
- **Priority across programmes.** Is it a rank the user sets on the board, or the order the programmes started? How does a sprinter (fast lane) rank: always first as a fix, or as its programme?
- **The coordinator's wait.** Does `braid launch` return "queued" and let the board wake the coordinator (like provider limits today), or does the board launch the queued item itself once a slot opens (fewer coordinator wakes, but the board then launches agents)?
- **What a slot is.** Is it one running agent of any role, or does a reviewer (a cheap model on another provider) count less? Probably per provider only, since each provider has its own window.
- **Short and long windows together.** For example Codex has a 5-hour and a weekly window. Probably the tighter pace of the two wins.
- **How fast slots grow and shrink,** and whether any safety cap is needed now that the fixed `limit` goes (the user: no fixed limits).
- **Model choice by pace** (a cheaper model when over pace) is out of scope for this braid, to keep it small. Note it for later.

## Working at the end

The board shows a pace bar per provider window with the current slots. With the user away for a day:
- the programmes run with the number of agents varying with the pace;
- nothing hits the threshold;
- finished work lands through the day rather than at once;
- a queued strand shows "queued · pace · 3rd in line · waiting 2 h";
- a user-held braid stays held throughout.

`braid pace` prints the same, and the decision log answers why each wait happened.

Expected size: a goal, three or four strands. A first increment could be the shadow mode (pace, slots, bar, log). Then the gate with the queued state, priority and aging. Then the PM's room, docs and skills.
