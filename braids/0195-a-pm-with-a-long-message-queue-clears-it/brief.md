---
id: '0195'
title: "A PM with a long message queue clears it in one turn"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

A PM whose thread has many messages waiting reads them all in one turn, instead of one turn per message, so the user's messages and the newest news don't wait for hours behind old ones.

On 2026-12-23 one PM had 58 messages waiting, the oldest over 8 hours old. Its first 11 turns after an internet outage went to reports of small helper tasks from before the outage, while three messages of the user waited. The user: "it's been like this for several times already".

## Start here

- `.agents/skills/braid-pm/SKILL.md`, "Running", item 7 ("Wait") and item 8 ("The board's messages").
- `t3_queue`, a T3 tool: `list` (without `threadId`: the own thread; pages with `cursor`), `read`, `cancel`.

## Change

One new item in "Running", at most about 130 words, in the skill's own style. It says:

- **When:** at a wake, when more than about 10 messages wait in the PM's own queue, or when the user or the board asks for it.
- **How:** note the start time and list the whole queue. The user's messages first. Then the rest by braid, acting only on each braid's newest state, after a look at what is still open. Decisions and merges keep their usual rules.
- **Cancel** only what was read in full and dealt with, or needs nothing; never a message of the user's before it is acted on and answered. What is unsure stays in the queue.
- **What arrived meanwhile:** messages keep coming during the sweep. List again and deal with those newer than the start time in the same way, until a pass finds nothing new (at most three passes; the rest comes in the normal way).
- **End** with one summary for the user: the start time, how many were handled, how many came in since, what was decided, what waits for the user, what was left.
- **Prevent:** a short command (an answer, a plan line, a request) is run in the PM's own turn, not by a helper, because each helper's report is a turn of its own and goes ahead of the queue.

Nothing else in the skill changes. No code.

## Already decided

- The user, 2026-12-23: "A, start now", for the skill rule first and the board part as a braid of its own (idea 2026-12-23-ak0f). On what arrives meanwhile: "when you start the sweep, the Q messages continue to accumulate, and you should still read those that arrived after you started the sweep", with the start time noted at the beginning.
- For the whole programme: "don't overblow skills".
- It is a skill change the user asked for; the user merges it.

## Completion

- [ ] The new item is in `.agents/skills/braid-pm/SKILL.md` and says the six points above in at most about 130 words. Proof: the diff.
- [ ] No other rule of the skill contradicts it. Proof: the review names the items it was read against.
- [ ] CI is green on Windows and Ubuntu at the final head. Proof: the run's link.

## Impact

- components: the braid-pm skill only.
- data, install, upgrade: none; it reaches a computer with the next install.
- docs: `docs/decisions.md` only if the review asks for it.
- client communication: after the merge the PM tells the running PMs.

## Autonomy

The project default. No local tests or builds: CI's full run at the final head stands in for the gate (the user, 2026-12-23: "Ci rule yes"). Temporary rules for this computer: stop no process, no scripts that list or watch all processes, no bursts of commands.
