---
id: '0205/B'
title: "An alarm goes first to the agent that can act on it"
status: Planned
labels: ["kind:story", "tier:M", "ask:data"]
dependencies: []
order: 20
---

## Goal

When something breaks, the agent that can act on it hears it first, then the next one. The card says who was told and when it comes to the user.

Expected size: about 750 lines in 15 files, tests included.

## Start here

- [The braid's brief](../brief.md): "Who is told, and when" and the table of cases.
- `src/board/signals.ts`: the clock (`.braid/broke.json`), `stage`, `settle`, `due` and `escalate`: today's two steps for a stall. This strand makes them the rule for every alarm.
- `src/board/nudge.ts` (what is sent), `src/board/notices.ts` (the gate: one message per thread per 2 minutes), `src/board/acting.ts` (only one board sends).
- `src/board/model.ts`: `derive`, `withStalls`, `withLong`, `unreadableOwn`, `coordinatorWarning`. `src/board/long.ts`. `src/board/pm.ts`: how a request to the PM reaches the user.

## Change

- **One function** says, for a fault, how far it has come: whose turn it is, who was told when, when the next step comes, and whether it is the user's. The card, the messages and (in 0205/C) the panel and the pushes all read it.
- **Each alarm** of the table goes through it: failed checks, stall, overdue resume, broken wait, unreadable brief, long turn, a pause that failed or missed someone, a coordinator on another model, and an accepted PR with no request in a programme.
- **A lasting name** per alarm, `<id>-<what>` (for example `0123-A-checks`), the same until that fault ends.
- **The message:** which item, what is wrong, since when, what to do, and who hears it next and when. For a long turn also how to say that it is fine (`braid long`).
- A step counts as told only once the send went through. A thread that is gone, or a send that failed twice, moves on to the next step at once.
- A message is marked as sent right after the send, so a board restart doesn't repeat it (the part of leftover 2026-12-23-c5sy that this strand touches).
- **The card's line:** "Checks failed 25 min ago · the PM was told at 14:20 · comes to you at 14:40".
- The Needs You lane stays as it is in this strand; 0205/D takes it away.
- **Two false alarms** that would now climb to the user for nothing:
  - A strand isn't idle while an open request on its braid blocks it (leftover 2026-12-30-9m1m; `braid requests` already says "blocks <strand>").
  - A started braid taken out of the line waits for the PM's go: its idle message goes to the PM, not to the coordinator, who may not start it (leftover 2026-12-25-lwd1). If the board can't tell such a braid from one the PM has just let go on without storing something new, leave this one out, say so in report.md with what you found, and drop its box.
- A PM's failed last turn stays failed while T3 can't be read, so the PM isn't told twice (`turnFailed`, `src/board/programme.ts`; leftover 2026-12-22-l6it).
- **No lost mark:** a refresh writes `.braid/broke.json` whole from what it read at its start (`commit`, `src/board/signals.ts`), so a key written in between is lost. The new keys need a write that keeps it.
- Shared: `Signals` and `.braid/broke.json`, read by the model, the nudge, the programmes and the notifier.

## Already decided

- This strand is built before the user has approved the mockups: it adds the card's line as plain text in today's place and no other look. The marks are 0205/D's.
- The times, and that `.braid/broke.json` gets new keys (approved with the plan). A file from today's `main` reads as "nobody told yet" for the new alarms and keeps its stall marks.
- Several alarms for one agent at the same time come as one message.
- What makes a fault stays as it is, with today's exceptions (held, paused, snoozed, not active, the checker's cap), but for the two false alarms above.

## Out of scope

- The panel's rows and the pushes (0205/C). The lanes (0205/D).

## Plan

One pure climb function (`src/board/climb.ts`) over a `Fault`; `brokeClock` keeps each fault's first-seen time and hands the due tellings to the nudger, which sends one message per agent and marks each right after the send. The model and programmes raise the faults and put the card's line on their needs. The clock's commit merges into the file as it is now. Tests in `test/board-climb.test.ts`.

## Completion

- [x] Each alarm of the table is told to the first agent, then the next, at the times of the brief, once each
  Proof: clock tests per alarm at 9, 11, 21 and 41 minutes, with and without a PM; for failed checks and an unreadable brief they fail on `main`, where nobody is told.
- [x] A thread that is gone, or a send that fails, doesn't hold the alarm back
  Proof: tests with the coordinator gone, the PM gone, both gone, and T3 refusing the send.
- [x] A fault that ends stops the climb, and a new one starts from the beginning
  Proof: tests where the fault ends after each step and comes back.
- [x] A restart of the board repeats no message, and a `broke.json` from `main` loads
  Proof: a test that stops the board right after the send; a test with a file written by `main`.
- [x] A strand blocked by an open request on its braid is not called idle
  Proof: a test with that request, for the message, the card and the climb; it fails on `main`.
- [x] The idle message of a started braid taken out of the line goes to the PM
  Proof: a test that takes it out of the line and lets ten minutes pass; it fails on `main`. A second one: after the PM's go the message goes to the coordinator again.
- [x] A key written to `.braid/broke.json` during a refresh is still there after it
  Proof: a test that writes between the read and the commit; it fails on `main`.
- [x] No agent is flooded
  Proof: a test with five faults under one PM at once: one message.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
