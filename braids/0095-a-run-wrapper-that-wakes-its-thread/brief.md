---
id: '0095'
title: "A run wrapper that wakes its thread"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P37. The user chose it on 2026-11-29 (curly-blanket-n836, A), after two inputs. A braid-researcher run found that waiting is a real reliability problem for every agent host, and that the existing wrapper tools are tiny and mostly Unix-only. Another project's PM reported its long runs:
- Runs of 30 min to 5.5 h, with long silences.
- Waits on a lock of up to 5 h.
- A small-model runner sitting in a turn for the whole run.
- Three missed wakes, sessions ended early, a false pass, and unreadable logs.

What a wrapper does when it runs a long command:
- It watches for success and failure patterns.
- It has a silence limit and a total limit.
- It writes a result file with the exit code, test counts, times and the log path, and keeps the full log on disk.
- When the command ends, it wakes the owning thread, across machines too, so no agent has to sit in a turn.

Cross-platform. It starts with a short design spike on that project's real runs. Lock notices stay that project's concern.

It fits 0090's evidence rule: the result file is the measured record of a run. Order: after P36 (0094). This is an outline; its coordinator plans it.

## Working at the end

An agent starts a two-hour test run through the wrapper and ends its turn. When the run ends, or goes silent past its limit, the agent's thread wakes with a result file that says what happened and where the log is. No agent sat polling, and a failed run never reads as a pass.
