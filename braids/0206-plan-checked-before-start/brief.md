---
id: '0206'
title: "A braid's plan is checked against today before it starts"
status: Backlog
labels: ["kind:goal"]
dependencies: []
delivery: epic
---

Outline by the PM, before planning. The coordinator that plans it checks everything here and makes the strands.

## Goal

A braid that was planned some time ago starts only when its plan still fits what `main` and the programme are today. When what happened since changes what the plan meant, the user is asked first. And nothing starts that the user hasn't put in the line.

## What the user wants

- The user, 2026-12-25: "The program never automatically takes for work the items that have not been explicitly queued and assigned a number in the queue because you can have multiple planned braids but not sitting in the queue."
- The user, 2026-12-25: "when you start a braid, or [...] especially when it's too much started, long time after it was planned, there should be some [replanning], which would include seeing when it was planned, seeing what's today, looking how much time passed, how many braids or PRs have been merged. and try to understand if the replanning should be done and if yes there are some blocking stuff that's shifted to ask the users that okay this happened which would change the meaning of what was planned initially".
- The user, 2026-12-25, on making this a braid right after 0205: "Yes for making a braid".

## The PM's proposal, which the user accepted as the braid

1. **Code looks first, at every go of a Planned braid and at a "continue" after a long rest:** how old the plan is, how many PRs and braids went into `main` since, and which of them touched the files, commands, decisions or braids this plan names. Young and untouched: it starts, and no agent spends anything on it.
2. **Else the coordinator reads those changes** and records one of three results:
   - **still right:** start;
   - **adjusted:** a small change, for example a part that is already done: it corrects the plan itself and starts;
   - **the meaning changed:** the goal, a promised result or a decision of the user's no longer fits. It starts nothing and asks the user: what was planned, what happened since, and the choices (go on as planned, change the plan, drop it).
3. **Only the line starts work.** Three ways around it to close: a release that starts an old worker of a braid that is only in the line (leftover 2026-12-25-rci2), a "continue" for a braid that isn't in the line, and fast fixes, which never join it (to settle: they may stay outside, but visibly).

## To settle when planning

- What counts as an old plan and a long rest, and what counts as touched, so that a normal start stays quiet. Measure it on the braids started in the last weeks.
- Where the plan's date and `main`'s commit at the approval are read from; braids planned before this may have no such record.
- Who may decide "adjusted" alone: the same bounds as a plan change today (`braid` skill, "Adjusting the plan").
- Whether the board shows the plan's age on a card in the line.
- A thread that was idle for long (idea 2026-12-17-bbnb, the user's) needs the same look at `main`: one mechanism for both, if it fits.
- The skills `braid` and `braid-pm` change: the user merges that part.

## What is known

- `braid queue --take` takes only from the line, in its order. The `braid` skill's go for a Planned braid starts the first ready strand without a look at what changed since.
- Until this is built, the PM asks each coordinator for the check with its go, by hand; what those checks find is input for the plan.
- Related: idea 2026-12-25-q44v, leftovers 2026-12-25-rci2 and 2026-12-25-2ycf (the word "Release"), 0135/K (One order over Working and Queued), 0196 (No PM or coordinator thread is swamped with messages).
