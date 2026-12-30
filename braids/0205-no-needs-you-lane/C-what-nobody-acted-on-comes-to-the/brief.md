---
id: '0205/C'
title: "What nobody acted on comes to the Questions panel"
status: Planned
labels: ["kind:story", "tier:M", "ui", "ask:data", "ask:outward"]
dependencies: ['0205/A', '0205/B']
order: 30
---

## Goal

The Questions panel holds everything that waits for the user: the questions as today, and now also the merges without a request and the alarms nobody acted on. The phone hears of exactly those.

Expected size: about 750 lines in 16 files, tests included.

## Start here

- [The braid's brief](../brief.md) and the approved mockups in 0205/A's folder.
- 0205/B's report: the function that says when an alarm is the user's, and its lasting name.
- `src/board/questions.ts` (`questionsOf`), `src/board/question-list.ts` (`needsYouCount`), `web/src/Questions.tsx`, `web/src/QuestionControls.tsx`.
- `src/notify/message.ts` (`forUser`, `pushesOf`), `src/notify/notifier.ts`, `src/board/steer.ts` (`limitPush`), and `docs/board.md`, "Notifications".

## Change

- **Rows that aren't questions:** an alarm that is the user's, "Merge PR #N" with no open request, an agent waiting in T3 without a request, a weekly limit (one per provider), a silent PM. Each says what it is, since when, who was told and what the user can do: Open thread and Open PR. "Merge PR #N" with no request has no Merge button, as on today's card: the board's Merge asks through a request (`mergeOf`, `src/board/model.ts`).
- A row goes away by itself when its reason does. A request for the same thing takes the row's place: one thing never shows twice.
- **Where they stand** (approved): the merges are among the questions; the alarms, the weekly limit and the silent PM are in a group of their own, "Something broke", below the questions.
- **With agents:** alarms still with an agent are a small folded list "With agents: N" below, with who was told and what comes next. They are in no count and push nothing.
- **"Leave it"** on an alarm: out of the panel, the count and the pushes until that fault ends. The card keeps its mark. Kept in `.braid/broke.json`, written as 0205/B's marks are; it works at once and needs no git, so it doesn't go through 0204's outgoing list. On the phone its button follows 0215's rule (`useGuard`).
- **The count** includes these rows. The panel's filters (programme, project, search) work on them. With a filter and only Not active left, the text points at that group (leftover 2026-12-26-ah0k).
- **Pushes:** a push goes out for exactly what is newly in the panel as the user's, once, and is cleared when it leaves. The titles say what it is, as in the braid's brief. A question that came from the PM to the user on a Done item pushes too (leftover 2026-12-17-i27l).
- The keys in `.braid/notified.json` keep their form, so an update pushes nothing twice.
- `braid board --demo` shows every kind of row.
- Shared: `questionsOf`, `needsYouCount` and `pushesOf`, used by the page, the programmes and the notifier.

## Already decided

- "Leave it", its place in `.braid/broke.json`, and which pushes come, go and change their title (approved with the plan).
- Each row has a lasting name, so 0209/B can give it an address. This strand builds no address.
- The text of a push holds what today's do: the project, the item, what is wrong. Nothing private, no address of the board.

## Out of scope

- The lanes and the cards' marks (0205/D). How a push is sent, looks and opens (0209).

## Plan

1. `src/board/rows.ts` (new, pure): the panel's rows that aren't questions, worked out from the alarms the derivation raised and `Climb` (never a second "is it the user's"), plus merges without a request, T3 waits without a request, weekly limits and failed pauses grouped by pause event; and the alarms still with agents. `BoardData.rows` and `withAgents`, tagged in `/api/all`.
2. "Leave it": `<fault key> left` in `.braid/broke.json`, action `alarm-leave`.
3. Pushes from the rows (same key forms as today's), cleared by row name; the steerer's weekly and failed pushes move there; Done items push PM questions.
4. Panel: the merges among the questions, "Something broke", "With agents: N", filters and count, the empty texts; demo.
5. Table test over every row of the braid's table, with and without a PM; notifier, "Leave it" server test; docs.

## Completion

- [ ] Each kind of row appears when it is the user's, not before, and goes when its reason does
  Proof: tests per kind with 0205/B's clock; "Merge PR #N" without a request fails on `main`, where the panel doesn't have it.
- [ ] An alarm still with an agent is in "With agents" and in no count, and moves to "Something broke" when it is the user's
  Proof: a test with 0205/B's clock before and after that moment, with the count and the pushes.
- [ ] Nothing shows twice
  Proof: tests with a handover beside an acceptance, a T3 request beside its pending question, and one weekly limit over three braids: one row each.
- [ ] "Leave it" holds over a reload and a restart, and a new fault shows again
  Proof: a server test over both, then the fault ends and comes back.
- [ ] Every new row pushes once, a row that goes clears its push, and an update pushes nothing old again
  Proof: notifier tests, one of them starting from a `notified.json` written by `main` with every key form.
- [ ] The panel matches the approved mockups
  Proof: pictures from the demo beside them, desktop and phone, in the PR; every difference named in report.md.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
