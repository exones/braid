---
id: '0205/D'
title: "The lane is gone: each card stays in its real lane, with a mark"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0205/C']
order: 40
---

## Goal

The board has no Needs You lane. Each card is in the lane that says how far it is, and a mark says when it waits for the user or when something broke.

Expected size: about 1,050 lines in 55 files, more than half of them tests.

## Start here

- [The braid's brief](../brief.md), the approved mockups in 0205/A's folder, and the reports of 0205/B and 0205/C.
- `src/board/model.ts`: `LANES`, `derive`, `headline`, `toCard`, `laneOfLanes`, `URGENCY`. Then `src/board/marks.ts`, `pause.ts` (`resumeOnCard`, the Hold button), `programme.ts` (`runs`, the "needs" section, the nudge's `state`), `widths.ts`, `tidy.ts`, `combined.ts`.
- `src/pace/taken.ts` (`onlyTheUser`), `src/braids/plan.ts` (`shownState`), `src/commands/coordinate.ts` (`braid status`, `braid next`).
- `web/src/App.tsx` (the lanes, the phone's tabs, the Merge button, `NeedsBand`, the header's words), `Groups.tsx`, `Hold.tsx`.
- Search for `"Waiting"`, `Needs You` and `needs you` in `src`, `web` and `test`.
- Search for every other reader of a card's lane too (`.lane`, about 25 files, some new with 0135 and 0204: `src/board/rank.ts`, `launch-clicks.ts`, `move-clicks.ts`, `holding.ts`, `userfirst.ts`, `valve.ts`, `notices.ts`, `worklist.ts`, `sweep-queue.ts`, `src/commands/launch.ts`). One that asks for Working, Queued or Held never names the lost lane, but it now meets cards that were in Needs You before.

## Change

- **The lane comes from the work alone;** what is needed is a field of its own beside it. Everything that asked "is it in Waiting?" asks for the need instead.
  - Started: Working, or Queued in the line, or Held. All merged but the final PR open: Working. Not started: Not started. Done stays Done, also with an open question.
  - A brief that can't be read: the lane of its last known status on the record; without one, Not started.
- **The two marks**, as approved. "Something broke" is the quiet way: a red bar and red words, no red edge; an alarm the user left is grey, "you left it at 13:05". They stand beside 0204's line about a click (`web/src/CardMark.tsx`) and have another name in the code. "Waits for you" opens the question or row in the panel. With several strands the braid's card says how many. A question that is with the PM keeps today's quiet line.
- **An answer** takes the mark off; the card doesn't move. Since 0204 an answered question is closed on the page at the click, so the mark follows from the same data.
- **The counts:** the header (a new chip "N for you", a click opens the panel), the phone's tab and the programmes show the panel's count. Working's "at work, waiting" (from 0135) counts a card that waits for the user as waiting.
- **The phone:** its Needs You tab goes; the first visit still opens Requests when something waits. No other change of layout.
- **`braid status`** prints the real lane and, after it, what waits for the user.
- **Places:** who takes a slot or a place of the pace doesn't change.
- **Old state:** a `Waiting` key in the browser's `braid-lanes` is ignored. The keys in `.braid/notified.json` keep the word. The PM nudge's `state` holds lanes, so make sure the first refresh after the update sends no nudge again.
- `docs/decisions.md`: a new decision, and what it changes in D32, D46, D88, D124, D0149.1, D0150.1, D0180.8 and D0183 (D0183.9 too: a snoozed question's card).
- Tests: each test about the lane gets its new expectation. report.md names any that is deleted, and why.
- Shared: `LANES`, the card's `lane` and `need` in `/api/board` and `/api/all`, used by the page, the pace, the programmes, the notifier and the commands.

## Already decided

- The code name `Waiting` goes from the lanes; no older braid needs it.
- 0135's order inside Working and Queued stays: a mark moves no card up.

## Out of scope

- A new phone layout (0209/D). New kinds of rows or alarms.

## Plan

1. `test/lane-table.test.ts`: one table (stored status, in the line, held, kind of need), red on the current code.
2. `model.ts`: `Waiting` leaves `LANES`; the lane comes from the work alone; a need is a field beside it. An unreadable brief takes its status from the record.
3. Each reader of a card's lane that asked for Waiting asks for the need: the merge button, Start, the pace (`taken.ts`), the programmes' line and nudge, the Hold and Resume buttons, `tidy`, `braid status`, the shown state of a plan row.
4. The two marks: a pure module (`src/board/signs.ts`) from the card, the questions and the panel's rows; the page shows them, the count chips use `shownCount`.
5. The PM nudge's stored `state` gets a version, and a state written by `main` is taken over without a nudge.
6. Tests to the new lanes, docs, pictures beside the mockups, report.

## Completion

- [ ] Every card is in its real lane
  Proof: a table test: each stored status, in the line or not, held or not, with each kind of need; the lane is the same with and without the need.
- [ ] Every reader of a card's lane was looked at
  Proof: report.md lists each file that reads `.lane`, with what changes for a card that was in Needs You, or why nothing does; a test for each that changes.
- [ ] No case is lost
  Proof: a test with one item per row of the braid's table: each has a row in the panel or an agent that is told, and a mark on its card.
- [ ] The same items take a slot and a place as before
  Proof: the slot and place tests of `main` pass with their data unchanged, and a PR that waits only for the user gives its place back.
- [ ] One count everywhere
  Proof: a test over one set of data compares the header, the phone's tab, the programmes' sum and the panel.
- [ ] After the update nothing is pushed or sent again
  Proof: tests that start with `notified.json` and `broke.json` written by `main`: no push and no nudge on the first refresh.
- [ ] The board matches the approved mockups
  Proof: pictures from the demo beside them, desktop and phone, in the PR; every difference named in report.md.
- [ ] Nothing in `src` or `web` names the lane any more, except the stored keys
  Proof: the search's output in report.md, with each line left and why.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
