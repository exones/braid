---
id: '0190/B'
title: "Answers and notices reach an agent once, and say how old they are"
status: Planned
labels: ["kind:task", "tier:L"]
dependencies: []
order: 20
---

## Goal

An agent gets each answer once, also across a board restart, an answer held back by a hold says when it was given, notices to a thread that no longer exists stop, and a limit push before the first refresh doesn't push every Done braid.

Expected size: 4 entries, about 11.5 h of work by triage.md's estimates.

## Start here

- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/triage.md`: the rows with verdict `fix -> 0190/B`, each with what is wrong, where, and the shape of the fix.
- `braid inbox show <id>` for each entry's full text (once taken, `braid inbox --all` finds them). For an id with a part number, only that part is this strand's.

## Change

- 2026-12-22-qszu, Old answers arrive as news after a hold (3h): `src/board/wake.ts`
- 2026-12-07-3x6f, The same answer can wake an agent twice (4h): `src/board/notices.ts`, `src/board/wake.ts`
- 2026-12-21-ojzo(2), Give up notices to a thread that is gone (3h): `src/board/notices.ts`
- 2026-12-06-xqn5(6), First limit push floods the phone with Done pushes (1.5h): `src/notify/notifier.ts`
- One commit per entry or per group of related ones, its message naming the ids.
- Shared: the wake and notice paths (src/board/wake.ts, src/board/notices.ts), used by every message the board sends.

## Already decided

- Starts: At once.
- See the parent brief: the triage is settled. An entry that turns out bigger than about half a day, already fixed, or a change to decided behaviour is not fixed here: the report says so with why.
- Tier L: this is restart behaviour. Failure modes, each with a regression test: the board stops between the send and the mark (no second send after a restart); the mark can't be written (the wake is not lost); a send fails for a reason other than a missing thread (still retried as docs/board.md says); an answer held back for weeks (delivered, with its date).
- Never lose an answer: where once and never can't both hold, sending twice wins, and the report says where that gap is left.
- ojzo(2): give up only on T3's "thread was not found" answer, and log one line naming who wasn't told. A growing pause between other retries is a user decision (meog(4)) and not built here.
- `writeSent` in src/notify/notifier.ts belongs to 0189 (Safer state files, and what a local index would gain): don't change how it writes.
- 0135/C (The gate: queued launches, priority and aging) edits src/board/wake.ts and notices.ts later and takes this in from main; its coordinator is told by 0190's.

## Out of scope

- Entries not listed above. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Plan

1. notices.ts: a sender may give the gate a `sent` callback, called right after its combined send; the wake writes its mark (or `met`) there instead of at the next refresh. A click takes the same notice out of the queue, and waits for one being sent (3x6f).
2. notices.ts: three sends that T3 answers with "thread was not found" give the thread up, with one log line. Every other failure goes on as before (ojzo(2)).
3. wake.ts: an answer held back, or older than an hour, says when it was given, and that the turn can end if it was acted on (qszu).
4. notifier.ts: a limit push on a file the notifier never wrote leaves a marker, so the next refresh is still the first run; `writeSent` is unchanged (xqn5(6)).
5. Tests in test/board-wake-once.test.ts and test/notify.test.ts, red on the old code; docs/board.md.

## Completion

- [x] Each listed entry is fixed, or the report says why not and where it goes
  Proof: report.md maps all 4 ids to a commit, or to a reason and a new verdict.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
