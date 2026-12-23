---
id: '0194/C'
title: "Change an answer on the board page"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0194/A', '0194/B']
order: 30
---

## Goal

On the board page the user corrects an answer in two taps, seeing first what was already done with it, and text typed into a question that closed meanwhile stays and can still be sent.

Expected size: about 400 lines in 10 files.

## Start here

- `../A-mockups-change-an-answer-a-late-answer-a/mockups.html` and its report: the approved design, binding.
- 0194/B's report: the action's input (`facts: true`, then `change`) and the facts it returns. The "no undo" sentence of the Questions panel in `docs/board.md` becomes untrue with this item.
- `web/src/Questions.tsx`: `Opened` (its typed text goes when the question leaves the list), `DecidedRow`, `useAnswering`; `web/src/sends.ts` and `src/board/sends.ts`: `settle` drops a refused send's line after 30 s (`KEPT_MS`), and the typed text with it.
- `test/board-sends.test.ts`, `test/board-questions.test.ts`.

## Change

- `web/src/Questions.tsx`: Change on a just-sent answer and in Decided, with the facts and the options; the late answer's "send anyway"; the changed row.
- `src/board/sends.ts`, `web/src/sends.ts`: a refused answer with text, and text typed into a question that closed, are kept on the device until sent or thrown away by the user.
- `src/board/questions.ts`, `web/src/api.ts`: what Decided needs (the options, the earlier answer) and the action's call.
- `src/board/answerfacts.ts`: when an answer the agent had was changed and the new one isn't delivered yet, the facts before another change also say that braid can't tell what else the agent did (`had` from `knownBefore` too, not only from the newest answer's delivery; the review of PR #700), with a test.
- `src/board/answerfacts.ts`, `itemOf`: when GitHub's PR list came back full (`Github.full`, since #678) and the item's PR isn't in it, the PR is `unknown`, and so is Done unless the record says it, instead of "no PR found"; and a test of `readPrStatesAsync` with a full list.
- `src/board/wake.ts`: a wake carries an answer and its reason as the user wrote them, on one line. Today `safeText` drops `" % ^ & | < > !`, because the text goes to T3 as an argument through cmd.exe, so "keep > 5" arrives as "keep 5" (leftovers 2026-12-23-qtl3 and 2026-12-23-ps73). Send the wake on standard input (`thread send <id> -`), as the notice gate already does for combined messages.
- Shared: `safeText`, also used by the reminders (`src/board/remind.ts`), `src/board/t3-requests.ts` and `src/board/queuewake.ts`: they keep it as it is, unless their text goes on standard input too. The gate's memory of messages already sent must still recognise a wake.
- A refused changed answer, or a refused "send it anyway", keeps its text in its box and shows the refusal, as the first answer's box does with 0093/B (`boxText`, not yet in `main`: PR #736), which can refuse either; tested with a refusal from a fake action (the coordinator's addition, 2026-12-23).
- `src/board/demo.ts`: a changed answer, a late one, and one whose PR merged, so the demo shows every state.
- Shared: `src/board/sends.ts`, used by the Questions panel and the cards; the card's answer line gets the same behaviour.

## Already decided

- Starts after 0194/B, and after 0190/C and 0187/D are in `main` (both edit the page).
- The parent's decision 17 holds the approved choices. The user may still change them (18): the 2 minutes is one constant, and the text field, the place of the unsent text and what Decided lists are each decided in one place, named in report.md.
- Nothing is sent without a tap: a late answer waits for "send anyway".
- The facts are read when Change is tapped, not from the last refresh; while they load, the options can't be pressed.
- The characters in a wake are in this strand by the PM's word, as long as that part stays small (about 50 lines with its test). If it grows, stop and say so: it then gets an item of its own.

## Out of scope

- The record, the CLI, and when and to whom a wake is sent (0194/B); only its characters are changed here; the restart card (0194/D); the Merge button.

## Plan

1. Tests first, pushed in a draft PR so CI shows them red (no local tests on this PC).
2. Wake: an answer and reason on one line as written, sent on standard input (`src/board/wake.ts`).
3. Facts: `had` across earlier answers, a full PR list reads as unknown; Decided gets the options, the answer before and whether the agent has the new one.
4. Page: unsent text kept in `src/board/sends.ts` (one place for where it shows), a change / late card (`web/src/Change.tsx`), Change on the sent line, the bottom line (2 minutes) and Decided rows.
5. Demo data and facts, docs, report. Then judge the scripted run in CI.

## Completion

- [x] A correction takes two taps on an option question, with the facts on screen before the second, at desktop width and 390 px
  Proof: a scripted run on the demo board counts the taps and saves the screenshots in `run/`; the page matches the approved frames, listed one by one in report.md.
- [x] Text typed into a question that closes, before or during the send, stays, also after a reload, and "send anyway" delivers it
  Proof: tests of the send list for both moments and the reload, which fail on `main`; the demo run shows it.
- [x] A change based on an answer that is no longer the newest is refused and the newest is shown
  Proof: a test with two pages on one record.
- [x] An answer with `" % ^ & | < > !` reaches the asking thread unchanged, alone and in a combined message, and is sent once
  Proof: a test through the notice gate with a fake T3 that reads the message where the real one does, which fails on `main`; the other notices' texts are unchanged.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
