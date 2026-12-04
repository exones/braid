---
id: '0130'
title: "Planning and Moved statuses"
status: Outline
labels: ["kind:goal"]
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine. The user, 2026-12-04: two states are missing.

1. **Planning.** While the user is still shaping a braid, it is in planning: its strands can be added, dropped, split and reordered freely; nothing launches; changes to it are not scope changes and ask nobody. It sits between Outline and an approved plan (To Do or In Progress), and the board shows it in its own lane or with its own mark. It ends when the user (or the PM, for a PM-run braid) approves the plan.
2. **Moved.** Work that leaves a braid no longer shows as an unfinished To Do strand. A strand can be marked moved, with a pointer to where the work went:
   - enough for its own increment: a new outline braid (the strand points to it);
   - small: a leftover idea in the inbox (the strand points to the idea);
   - still part of the braid's goal: not moved at all.
   A moved strand counts as closed for the braid's completion and shows as moved on the board, with the pointer.

Covers the CLI (`braid edit --status`, `braid list`, `braid check`), the board (lanes and cards), the skills (coordinator and PM: when a braid is in planning, how to move work out) and the docs (braids-format, board).

## Working at the end

The user and the PM shape a new braid: it shows "Planning" on the board; the coordinator drops one strand and splits another without asking anyone. The user approves the plan; the braid moves to To Do and its first strand launches. Later a strand's work turns out to belong elsewhere: the coordinator creates an outline braid for it and marks the strand moved with the new number; the board shows the strand as moved, the braid finishes without it, and the new outline appears in the plan.

## Open questions

- Whether Planning is a status of its own or a mark on To Do; how it relates to the board's lanes (0086 Board lanes collapse, Held lane, Hold all).
- Whether Moved is a status or Dropped with a pointer.
