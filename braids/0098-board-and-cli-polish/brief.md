---
id: '0098'
title: "Board and CLI polish"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P14. A collection of polish items, likely several small strands. Order: after P5 (0086).

From Fable's review (idea 2026-11-24-l7dw):
- one BRAID.md reader;
- one CLI dispatch table, whose top-level catch keeps the error text;
- one git runner with a cached main checkout per root, so a refresh makes fewer synchronous git calls.

Slow commands. `braid clean`, `start` and `status` can take minutes; `status` took about 36 s idle in 0070's live check. Measure where the time goes, then make them fast or print progress. Candidates: git fetches; worktree removal on Windows, retried while a finished agent's process still holds files; npm installs in new worktrees. The user, 2026-11-23: "I already noticed that the braid commands like clean can become long, but I don't know why. Maybe some future program element would investigate".

Board and CLI:
- `braid list` and `view` show what the board shows.
- A dark theme for the board.
- A board-wide Questions list behind a header button, from 0070/C's mockup (deferred by the user's "a. A").
- Open thread uses T3's own link in the page, not the server's open action (leftover 2026-11-24-90kb; the user: "I prefer open with links now, not via backend").
- Programmes panel: Working collapsed by default, and a Held or Paused group, also collapsed (leftover 2026-11-24-l3l3; low priority).
- `braid board --url` also prints the Tailscale address when the board runs with `--host tailscale` (the user, 2026-11-26).
- The board stalls for up to about 5 s, so `braid board --url` and `service status` miss it (leftover z45n).
- The board writes the request record with synchronous git (leftover 2026-11-23-5bor).

Inbox ideas: they can be drafted first and edited later. Today an entry can't be amended, only replaced by a new one with the old one dropped. The user: "add to this programme the fact that we can't amend ideas now".

Also inbox 2026-11-18-1nfi, 2026-11-19-35gp and 2026-11-18-vumx.

This is an outline; its coordinator plans it, and may drop items the user no longer wants.

## Working at the end

`braid status` and `clean` finish in seconds, or show progress. The CLI and the board agree on what they show. Inbox ideas can be edited. The listed board rough edges are gone.
