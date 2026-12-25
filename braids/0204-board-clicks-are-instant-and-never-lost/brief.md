---
id: '0204'
title: "Board clicks are instant and never lost: the git work happens behind them"
status: Backlog
labels: ["kind:goal", "ui"]
dependencies: []
delivery: epic
---

Outline by the PM, before planning. The coordinator that plans it checks everything here and makes the strands.

## Goal

The user clicks on the board and goes on at once. The board does the git work, the push and the telling of the agent behind the click, and no click is ever lost, left unsent or done twice.

## What the user wants

- The user, 2026-12-25: "sending questions fast, board processes git paperwork. if issue, it returns to the board with error and retry".
- The user, 2026-12-25: "same for snooze and other actions actually. but of course there should be robust not to lose answers and not leave them unsent in any case...".
- The user, 2026-12-25: "yes, we need some kind of "outgoiing" queur or smth. BTW would be nice to see it in the UI if needed".
- The user, 2026-12-25, on planning it right after 0202: "A".

## The PM's reading, given to the user, who agreed to have it planned

1. Answer, acknowledge, dismiss, snooze, queue, change the order, hold and release: the page shows the result as soon as the click is saved on this computer.
2. The saved clicks are a list of what is owed, on disk. An entry leaves it only when the record has it, it is pushed and the agent is told. A crash, a restart or an update of the board takes the list up where it stopped.
3. Each click has its own id, so trying again never does it twice. The order is kept, for example hold before release.
4. The board tries again by itself. If that keeps failing, the item comes back with the answer kept, the reason in plain words and Retry. One that was answered or withdrawn meanwhile comes back too, saying by whom and with what.
5. That list is the **Outgoing** queue, and the user can see it: a small line such as "Outgoing: 2" shows only while something is in it, turns red when an entry fails, and a click opens the list. Each entry says what was clicked and when, how far it is (saved here, on the record, pushed, agent told), the error in plain words, and has Retry. What went out leaves it by itself. What stays unsent for long pushes the user once.
6. Merge and Start show "under way" until they have really happened. Hold shows "holding" until the agents have been told.

## To settle when planning

- Whether the agent is told once the answer is saved here, before the push. What another board or `braid` command on a second computer then sees, and who wins when both answer.
- What there is already and can carry this: the marks for who is still to be told (D126), the sends the browser keeps (`braid-sends`), the commit kept on the local `braid-records` when a push fails, the delivery file of holds. One list instead of a fifth one: the user wants no "spaghetti states".
- Stored data: the list's file, its form and what an update does with it. It goes to the user with the plan.
- A second step, not confirmed by the user: `braid ask` hands an agent's question to the running board in the same way and works as today without one.
- Mockups first for what the page shows: under way, came back with an error, the Outgoing line and its list, on a desktop and on a phone. Also whether an entry can be taken back while it hasn't gone out.

## What is known

- An opened card waits today until the git record has the answer: a median of 2.9 s in 0097/E's measurement, 10 s and more on a busy computer (`docs/board.md`, "While it sends"). Only telling the agent runs behind it, with Retry.
- On 2026-12-25 git pushes failed several times on a short network fault and went through on the next try.
- Related: 0097 (The board never waits on git or t3), 0190 (Sweep #3), 0194 (Answers can be changed, and the board restarts sessions itself), 0202 (On the board the question stands above its context); idea 2026-12-25-n3u4.
