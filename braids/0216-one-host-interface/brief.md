---
id: '0216'
title: "braid reaches its agents through one small interface, with T3 as the first host"
status: Backlog
labels: ["kind:goal"]
dependencies: []
related: ['0204', '0209', '0212']
delivery: epic
---

## Goal

braid talks to the program that runs its agents (today T3) through one small interface. T3 can then change inside without breaking braid in many places, and a second host can be connected later without rewriting braid.

This is an outline: its coordinator plans the strands when it is launched.

## What the user wants

- The user, 2026-12-26: "I don't want to be independent if T3. I need a substrate (maybe interchangeable)".
- The user, 2026-12-28, first asked for "analysis which other things we could connect to it later (e.g. bare claude, codex, antigravity? Orca, other popular engines?) how agent orchestrator does it?".
- The user, 2026-12-28, on polite-carrot-63xm: A, "Gather the T3 code behind the small interface, try Paseo before building a second connection".

## Background

From the PM's analysis of 2026-12-28 (documents and code read, no other host was run; the coordinator gets the report from the PM):

- One interface, to hosts. The engine (Claude Code, Codex, Cursor) is only a value given at start; T3 already runs most of them.
- Six operations are required: start, send, stop, list, read, "who am I". The rest is optional: children the host wakes itself, steering, events, limits, tokens, answering a permission question, the queue, a fresh context, tidying, a link. A missing one means a careful default, never a crash.
- "unknown" is a real state and is never read as finished. The same key never starts two sessions and never wakes twice.
- Mistake to avoid: an interface that copies its first host. Gas City requires what tmux offers, and its T3 adapter has to fake it.
- Only braid's own code can use the interface; agents need one page per host in the skills that names the tools.

## In scope

1. All T3 code (commands, the reads of its private files, its threads and limits) stands behind the interface, with no change for the user.
2. A trial of Paseo on Windows with throwaway agents: start, send while running, wake a parent, restart. It settles whether the interface fits a second host and whether a running agent survives a restart.

## Out of scope

- A second connection as a product feature: decided after the trial.
- A connection to a bare engine, and a host of braid's own.

## The user's decisions

- Installing Paseo on this computer: ask right before the trial.
- A change to the skills is merged by the user.

## Order

After 0204 (Board clicks are instant and never lost) and 0212 (The board asks git only when something moved), which change the same modules. Its place in the line is the user's.
