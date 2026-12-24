---
id: '0196/D'
title: "The programme card shows what waits and what is still to do"
status: Planned
labels: ["kind:story", "tier:S", "ui"]
dependencies: ['0196/A', '0196/B']
order: 40
---

## Goal

When much is open for a PM, the user sees it on the programme's card: messages that wait unread, those taken to the worklist and still to do, and since when. When all is normal the card says nothing about messages.

Expected size: about 120 lines in 5 files, and one mockup page.

## Start here

- The programme card and its marks in `web/src/App.tsx` (`LongThread`, the PM line); `docs/design/board-mockups/` for the form of a mockup.
- 0196/A's report (count and oldest), 0196/B's (open entries of the worklist, and the "too much for one thread" mark), and the brief of 0177 (Context size on the board), which adds a number to the same line.

## Change

1. Mockup first (done): `mockup.html` in this folder. The user chose form A, the sentence, shown only when alarming.
2. The line on the programme card, wide and on the phone's card and row: `src/board/worklist.ts` (what the card says), `sweep-queue.ts`, `programme.ts`, `feed.ts`, `src/commands/board.ts`, `web/src/App.tsx`, the demo data.

## Already decided

- The words say "waiting unread", not "queue": a short queue doesn't mean the work is done, since a thread takes its messages off the queue before it works on them.
- "Still to do" comes from 0196/B's worklist file, read at most once per refresh.
- Form A, and only when it matters (the user, 2026-12-24: "if everything is normal and number of queued message is under threshold, then we show nothing"). The PM's rule:
  - Alarm off and waiting unread plus still to do at or under `braid worklist threshold`: nothing about messages.
  - Alarm off and above it: the plain sentence.
  - 0196/B's "too much for one thread" alarm on: one warning in place of the old amber line and the sentence, until the alarm ends. Its push stays.
  - Threshold `off` or a count unknown: nothing new; the old amber line does what it did.
- The threshold is `readThreshold`; count as the alarm does (`openWork`). News is not counted. A coordinator's card stays as it is.
- Until the PM lifts them, on this PC: stop no process, no script that lists or watches all processes, no loops or bursts of commands, no local test suites or heavy builds, no demo board, no browser run. Suites run in CI.
- braid is public: no local paths, user names, client names or text of real messages in code, tests, docs or the PR. Tests use made-up messages. The page's pictures come from CI or from the PM's live check.

## Out of scope

- A list of the waiting messages, or buttons that move or cancel them.

## Plan

- `threadMarks` (src/board/worklist.ts): the old mark and the card's line from one read of the worklist file.
- `markSwamped` puts the line on the programme in place of the old mark; a braid card is unchanged.
- `web/src/App.tsx`: `PmMail` on the programme card and on the phone's card and row.
- Demo data for both states; tests in `test/board-pm-mail.test.ts`; docs/board.md and D0196.4.

## Completion

- [x] A mockup page with the states, and the user's choice in the log
  Proof: the file in the item folder; the recorded answer.
- [ ] The programme card, wide and on the phone, says nothing at or under the threshold, the sentence above it, one warning while the alarm is on, nothing new with the threshold off or a count unknown
  Proof: tests in test/board-pm-mail.test.ts for under, exactly at and above the threshold, few waiting and many still to do, the alarm on (one warning, also back under the threshold), threshold off, an unreadable worklist, and the phone's card and row.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, as the PC's rules of the day allow
  Proof: the gate's output in report.md's Verified section; while suites run only in CI, the type check here and the PR's CI run with its test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
