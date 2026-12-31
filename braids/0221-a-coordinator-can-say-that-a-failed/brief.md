---
id: '0221'
title: "A coordinator can say that a failed check is expected"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

A coordinator that looked at a failed check and knows it stays red for now can say so, with why and until when. The board then tells neither the PM nor the user until that time.

Expected size: about 120 lines in 5 files.

## Cause

Since 0205 (The board has no Needs You lane) an alarm that nobody ends climbs from the coordinator to the PM to the user. The failed-checks alarm (`checksFault` in `src/board/model.ts`) ends only when the checks aren't red any more, an agent of the item runs, or the item has an open question. A stall also stops for an open timed wait (`braid wait <id> "<why>" --until <time>`), failed checks don't. On 2026-12-31 a coordinator checked such a red check (expected until two other PRs merge), told its PM, had an open timed wait, and the user still got the row "Nobody acted."

## Change

- An open timed wait of the braid or strand (its own time still ahead) that was opened after the board first saw these checks fail holds the failed-checks alarm off: no message to the coordinator or PM, no row, no push, in no count.
- A wait opened before the checks failed doesn't count: it says nothing of them. A new `braid wait` replaces the old one, so the coordinator only runs it again.
- When the time has passed or the wait is closed while the checks are still red, the alarm starts again from its beginning. When another check fails than those red at the wait, it starts again too.
- The card keeps a quiet line: what failed, and "expected until <time>: <why>".
- The alarm's message to an agent names the way: fix the PR, re-run the check, or, if it is expected, `braid wait <id> "<why>" --until <time>`.

## Already decided

- By the PM (2026-12-31): a timed wait, no new command and no new kind of record. "Leave it" stays the user's alone. Only failed checks change; a merge nobody asked for, an unreadable brief and a long turn stay as they are.
- What is stored about it, if anything, goes into the local `.braid/broke.json` as a new key; files of today still load.
- No change of a skill: the message names the command.

## Plan

1. `derive` (`src/board/model.ts`): a timed wait of the item or its braid, opened after each red check was first seen, makes the failed-checks condition false; the card gets `expected`.
2. `.braid/broke.json` gets `<id> red` (check name to first sighting), kept until the PR is green or gone (`src/board/signals.ts`).
3. The quiet line in `web/src/App.tsx`, the message's text, tests (shown failing on the base code), docs.

## Completion

- [x] A timed wait opened after the checks failed keeps the alarm from the PM and the user until its time; the card says it is expected, until when and why.
  Proof: tests in `test/board-climb.test.ts` and `test/board-rows.test.ts` that fail on today's code: wait opened after the failure (no message, row or count), and before it (as today).
- [x] It comes back when the time has passed, when the wait is closed, and when another check fails.
  Proof: one test each, also over a restart (the state read again from the file).
- [x] The message to the agent names the command.
  Proof: a test of the text.
- [x] The docs describe the behaviour this braid built.
  Proof: `docs/board.md` ("Alarms climb", "Broke") and `docs/cli.md` (`wait`) say it; `docs/decisions.md` has the decision with its why.
