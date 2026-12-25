---
id: '0205'
title: "The board has no Needs You lane: what waits for you is in the Questions panel"
status: Backlog
labels: ["kind:goal", "ui"]
dependencies: []
delivery: epic
---

Outline by the PM, before planning. The coordinator that plans it checks everything here and makes the strands.

## Goal

The user finds everything that waits for them in one place, the Questions panel. The lanes only say how far the work is, and an alarm goes first to the agent that can act on it.

## What the user wants

- The user, 2026-12-25: "lately I find Needs You lane a bit useless... most of questions go via PM, so no braid is ever there. and what's shown I don't need to answer. So I always keep it closed".
- The user, 2026-12-25: "maybe it was not such a great idea after all...".
- The user, 2026-12-25, on wooden-guitar-yncw: "A. Remove the lane (recommended)".

## What A said

1. The Questions panel is the one place for what waits for the user, merges included.
2. Each card stays in its real lane, with a mark when the user owes it an answer or when something broke.
3. An alarm (failed checks, a coordinator on another model, a long turn) goes to the coordinator or the PM first. It reaches the user's Questions panel only when nobody acts on it in time, or at once when the braid has no PM.

## To settle when planning

- What each case that puts a card in Needs You today becomes (`docs/board.md`, the lane rules): a request, a merge, "Merge PR #N" after an acceptance, failed checks and stalls, a pause that failed or a weekly limit, a long turn, a brief that can't be read. None may get lost: each has a place in the panel, or an agent that gets it.
- How long "in time" is for each alarm, who is told first, and what happens when that agent's thread is gone.
- A project without a programme: the panel must be enough there too, and on the phone.
- The "Needs You" counts in the header and on the programmes, the pushes to the phone (they are keyed on the lane), and what a finished answer does to the card.
- Stored data: nothing old may stop loading (the lane's code name is `Waiting`).
- The words in the skills (`braid-pm`, `braid`: limits, workflow) and the docs change too; the user merges the skills.
- Mockups first, on a desktop and on a phone, for the user's review before anything is built.

## What is known

- By design a request a PM forwards shows on the programme, and the card keeps its lane (`docs/board.md`, lane rules 2 and 3). Seen on 2026-12-25: 0135 had two requests with the user and its card was not in Needs You, while both cards in that lane were alarms.
- About 60 files name the lane.
- Related: 0135/K (One order over Working and Queued) changes the lanes first; 0202 (The question stands above its context) changes the panel and what puts a programme in Needs You; 0204 (Board clicks are instant and never lost) changes what a click shows; decisions D46, D124 and D0149.1.
