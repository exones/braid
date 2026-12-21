---
programme: <slug>
title: <short goal>
goal: <the user's goal in one line>
thread: <your thread id>
limit: 2
state: running
hold:
next: <which row starts next, and what it waits for>
digest:
rows:
  - P1 | - | <title> | backlog
queue:
---
# PM plan: <short goal>

The front matter above is what the board reads (braid-pm's plan format); `braid check --plan pm/<slug>.md` checks it before every push.

Branch: `pm/<slug>`

## Goal

<the user's words, quoted>

## Decisions

The user's decisions, quoted and dated, then the PM's own (one line each, with the braid it answered).

- <date>, user: "<their words>"
- <date>, PM for P<n> · <number>: <what>, because <why>

## Braids

| Row | Sketch | Braid | Coordinator thread | Depends on |
| --- | --- | --- | --- | --- |
| P1 | <title>: <two or three lines> | <number or -> | <thread id or -> | <rows or -> |

Keep each row's braid and title the same as its `rows` line.

## Resuming

<what a fresh PM session needs beyond this plan: coordinator threads, waits, anything not written above; updated at each context reset>

## Next

<which row starts next, and what it waits for>

## Change log

- <date time>Z: <what changed and why>
