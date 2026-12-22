---
id: '0099'
title: "The machine stays healthy"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P26. Three parts, in this order.

**1. Cleanup doesn't fight.** The user, 2026-11-25 ("F. Add"):
- T3's storage cleanup and `braid clean` don't fight. T3's side: merged subagent worktrees (#41694), slow worktrees (#42034), dangling gitlinks (#40119).
- `braid clean` retries folders it kept as "still in use".
- It removes per-braid caches, such as the NuGet caches in `~/.braid` (idea v2ub; the system drive filled up on 2026-11-25).

**2. A runaway process can't take the machine.** Outline only, by the user (2026-11-25): "no to a memory watchdog for now, let's first observe. BUT you can create an outline".
- Evidence: in another project, one unit test run through tsx grew to 79 GB on a 64 GB machine (commit charge 145 of 146 GB). That is past Node's default 4 GB heap limit, so it was off-heap memory, and `--max-old-space-size` would not have stopped it. Earlier, a worker killed about 70 processes machine-wide (ocb7).
- Sketch: gates and test runs that braid starts run inside a Windows job object (on Linux a cgroup or `ulimit -v`). A memory cap comes from BRAID.md (for example `limits.memory: 16GB`), and a timeout kills the whole process tree.
- The board watches every process its agents started, by T3 thread tree. Over a machine-wide cap, it stops the biggest one and says so on the card, with one push.
- Nothing outside braid's own process trees is touched.
- Observe first: decide after a week of P24's gate cap whether this is still needed.

**3. Disk.** From tk9f (2026-11-26):
- The board shows disk use per project (worktrees, caches).
- Sharing submodules between worktrees instead of a full copy of each (git alternates, `--reference`, or one shared checkout), as research with a report first.

This is an outline; its coordinator plans it, part 2 only on the user's word after observing.

## Working at the end

Disk use stays bounded: braid and T3 clean up without fighting, caches don't pile up, and the board shows where the space goes. If part 2 goes ahead, a test that eats memory is stopped at its cap, and the rest of the machine keeps working.
