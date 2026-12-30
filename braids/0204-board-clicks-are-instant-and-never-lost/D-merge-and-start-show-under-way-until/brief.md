---
id: '0204/D'
title: "Merge and Start show under way until they have happened"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0204/C']
order: 40
---

## Goal

After a click on Merge or Start the user can go on, and the card says it is under way until the PR is merged or the agent runs, or why it isn't.

Expected size: about 400 lines in 9 files.

## Start here

- [The approved mockups](../mockups/outgoing.png), frame 5: Merging, Starting.
- `src/commands/board.ts`: `mergeAction`, `startAction`. `web/src/App.tsx`: the Merge and Start dialogs.
- 0204/A's and 0204/C's reports.
- `web/src/sends.ts`: `useSends` (the one-second clock), `useSettle`. `web/src/waits.ts`: `useSettleWaits`. Both hooks are called in `App` (`web/src/App.tsx`).

## Change

- **First, a commit of its own: merge `main` into this branch.** It conflicts in `web/src/App.tsx`, `web/src/Close.tsx`, `web/src/Questions.tsx` and `docs/decisions.md` (seen at d30a985c). Both sides stay: this braid's clicks that leave at once, the Outgoing line and what comes back with its answer kept; and `main`'s 0217 (On the phone the page scrolls inside itself) and 0218 (the phone draws one view, and the page keeps what was open or typed: `web/src/kept.ts`). What `main`'s new code keeps for a view must also hold for this braid's cards, for example an answer that came back. If 0215 (On the phone one tap never sends an answer, PR #850) is in `main` by then, its Send button replaces the 5 second wait. Say in report.md how each conflict was resolved.
- Both are saved and go out through the runner; the dialog closes at the click.
- **Merge:** all of today's checks (open, the confirmed head, green) run right before the coordinator is asked. The card says "Merging PR #88: asked at 14:02, not merged yet" until GitHub shows it merged. The board still merges nothing itself. Not merged an hour after it was asked: the line says so, with Open thread.
- **Start:** "Starting" until T3 shows the coordinator running. The warning about another model shows on the card.
- **Never twice:** a Start or a Merge message whose reply got lost isn't sent again by itself. The board looks for the thread or the message; when it can't tell, the card says "may have started" with Open T3 and Retry.
- **The page doesn't redraw as a whole for a click.** Today `App` itself subscribes to the list of sends with its clock and to the waiting taps, so each tap, and each second while a click is on the list, redraws everything, and a phone freezes. Move the clock and both hooks into a small component that draws nothing; what they do stays the same. Only the parts that show a click or its time redraw. About 15 lines in `web/src/sends.ts` and `web/src/App.tsx`.
- Shared: `mergeAction` and `startAction` (the card, the Questions panel); `useSends`, `useSettle` and `useSettleWaits` (every part of the page that shows a send).

## Already decided

- What may be merged or started, and who does it, doesn't change.
- The redraw was measured by the PM on 0204/C at 25ada593 with a copy of real data (medians of 3 runs, headless browser, a busy computer): from the tap to the card 0.65 s with the CPU slowed 4 times and 1.3 s at 6 times; with this fix in a scratch copy 0.2 s at 6 times. It isn't measured again here: a speed measurement needs a quiet moment agreed with the PM.
- Not here: a board refresh redraws the page too. Drawing only the chosen view on the phone is 0218, in `main`.
- A fault you find that is already in `main`: tell the coordinator at once, before you fix it.
- **Isolation:** a test board or a demo runs with a home of its own (`~/.braid` is never used) and a `trace.json` of its own that names a copy of the database. A copied `trace.json` still names the real one. No `braid board service ...`, no real Scheduled Task, no clipboard.

## Plan

1. Merge `origin/main` as a commit of its own.
2. Server: a `once` kind of the outgoing list (check on fresh reads, write what will be asked, ask T3, look up a lost reply, wait for the snapshot), in a runner of its own; `merge` and `start` use it. Tests with a fake T3 and slow GitHub, a board killed around the launch, a moved head and red checks.
3. Page: the cards' lines and the request's row, the dialogs closing at the click, the Outgoing list; the clocks and waiting taps in a component that draws nothing, with a test that counts how often `App` draws.
4. Demo rows, screenshots, docs, report.

## Completion

- [x] Merge and Start reply at once, and say under way until they have happened
  Proof: tests with a slow GitHub and T3; the state ends when the snapshot shows the PR merged and the thread running.
- [x] A board killed during a Start never launches a second coordinator by itself
  Proof: tests that kill it before and after T3 took the launch. Known bad case: with the look-up switched off the second test must fail.
- [x] A PR whose head moved or whose checks turned red between the click and the send isn't asked for, and comes back with the reason
  Proof: a test for each.
- [x] `main` is merged in, and neither side lost anything
  Proof: the page tests of 0204, 0217 and 0218 pass in CI (0215's too, if it is in); report.md lists each conflict and its resolution. Proved by CI on the PR's final head.
- [x] A tap on an answer, and the clock while a click is on the list, don't redraw the whole page; a click is still settled, sent again and closed as before
  Proof: a page test that counts how often `App` draws, during a tap and over some seconds with a click on the list: not once for the clock. Known bad case: with the hooks back in `App` it must fail. The existing tests of sends and waiting taps pass: CI on the PR's final head.
- [x] The page matches frame 5 for these cards, on a desktop and on a phone
  Proof: screenshots from the demo beside the mockups.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
