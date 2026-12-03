---
id: '0094'
title: "Repeated agent steps done by code"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P36. The user, 2026-11-29, on the board (cheerful-camel-ccbt, "1, 3, 4"), chose which repeated agent steps become code:

1. **Merging `main` into a braid branch is a command.** It merges and pushes when nothing conflicts, and starts a worker only on a conflict. Today each such merge is a full strand with a worker and a review; 0084 needed three.
2. **A hold reaches every working agent of the braid by code,** as limit pauses already do, and the replies are counted.
3. **After an install from `main`,** every PM and coordinator gets the "reread the skills, stay held" text by code instead of by hand.

Not included: the board waiting for CI and merging (the user's option 2). The user has reservations about it, and it stays open.

Also decided (curly-blanket-n836, A): a skill line saying the worker runs the gate as one foreground call with the long timeout, with no background gate and no polling. Research on 2026-11-29 found about 1.5% of calls here are waits, and background waits break T3 sessions. This is a skill change, so the user merges it.

2026-12-03 (user, through 0105): the exception replaces the "no background gate" part: a command that can't fit the 10-minute foreground limit may run in the background with one `t3_background_wait`, with the risk that the agent runs it again if the session ends. 0095 will remove the exception.

Ideas 2026-11-29-bii6 (ask refuses local details) and 2026-11-29-d2ri (clean sweeps more) stay in the inbox. bii6 overlaps 0093 and 0092's rules-into-code step.

Order: after 0084 (done) and P31. This is an outline; its coordinator plans it when its turn comes.

## Working at the end

A braid branch catches up with `main` in one command, with no worker unless there is a conflict. "Hold" reaches every working agent with no agent forwarding it by hand. After an install, every PM and coordinator is told to reread the skills without anyone typing it. Workers run the gate in the foreground.
