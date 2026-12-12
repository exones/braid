---
id: '0152/G'
title: "Board service as a warm cache for the CLI"
status: Outline
labels: ["kind:task", "tier:M", "experiment", "ask:architecture"]
dependencies: ['0152/F']
order: 70
---

## Goal

Outline, decided with the user after 0152/F. If the after tables of 0152/B to F still show read commands over 1 s, or a median over 0.3 s, the board service, which already runs and holds the same data warm, answers the CLI's read commands first, with the CLI reading itself when the service isn't running.

From 0152/J (the user, 2026-12-12, bumpy-blanket-8uie): what is left over 1 s after 0152/J, `requests` on the large fixture (1.28 s warm median), belongs here. `status` and `facts` are exempt from the goal; if the board cache also makes `status` faster, fine, but no box for it.

## Open questions

- Is it needed at all? Decided on 0152/F's after table, with the user (the PM recommended deciding then).
- How the CLI asks the service (its local HTTP endpoint, a socket), how fresh its data must be, and what happens when the service has a different braid version.
- If the answer is no, this strand is dropped with a log entry saying why.

## Completion

To be written when detailed.
