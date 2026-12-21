---
id: '0183/B'
title: "The panel on the left, with only the questions that are active"
status: Planned
labels: ["kind:story", "tier:L", "ui", "ask:data"]
dependencies: ['0183/A']
order: 20
---

## Goal

The Questions panel moves to the left with a width the user sets, and shows only questions that are active. Questions of held, queued and not started braids fold under "Not active". A request says which braid, strand or row it is about, and "stops" appears only when it is true.

Expected size: about 900 lines in 16 files, tests included.

## Start here

- The parent brief `../brief.md`, decisions 2 to 10 and 16 to 18, and the approved mockups in `../A-mockups-a-calmer-questions-panel/`.
- `src/braids/requests.ts`: `Request`, `RecordFile`, `toFile`, `parseRecord`, `mergeRecord` (a field missing from `toFile` is lost at the next event).
- `src/commands/requests.ts`: `askCommand`.
- `src/board/questions.ts`: `questionsOf`, `rankOf`, `stopsABraid`, `whoOf`. `src/board/question-list.ts`: ranks, groups, filters, `shownCount`, `nextAfter`.
- `src/board/model.ts` (a card's `lane`, `heldWith`, `queue`) and `src/board/programme.ts` (`running`, `queued`, the rows): what "active" and "stops programme" are read from.
- `web/src/Questions.tsx`; `web/src/App.tsx`: `useSidePanels`, `NARROW`, `Board`, and where the panels are placed.
- The leftovers `2026-12-21-t9k6`, `2026-12-15-d1u8`, `2026-12-15-zlyc`, `2026-12-15-0v6n`, `2026-11-27-gxg6` (files on the branch `braid-inbox`).

## Change

- `src/braids/requests.ts`, `src/commands/requests.ts`: the optional fields `about` and `beforeStart`, with `--about` and `--before-start` on `braid ask`. `--about` is only for `pm/<slug>`; an unknown braid, strand or row is refused with nothing opened. The hint of decision 6. `braid requests` shows both.
- `src/board/questions.ts`, `src/board/question-list.ts`: each question carries the braid it is about, who asked (a field, not read from text), whether it is active and, if not, why. The Not active list is separate from the counted ones. `rankOf` follows decision 10, and an escalated FYI ranks as escalated.
- `src/notify/message.ts`: a question that isn't active is not pushed; it is pushed once when it comes back.
- `web/src/Questions.tsx`, `web/src/App.tsx`: the panel between programmes and lanes, the draggable edge (pointer and keyboard), the remembered width, the lanes' minimum with sideways scrolling, the new rule for both panels, the two-line rows, the Not active group, the badges.
- After an answer, the next question opens only from the visible list, unfolding its group if needed. A project filter of the panel for a project the board doesn't show is dropped or explained in the panel, as the mockups say.
- `src/board/demo.ts`: a held, a queued and a not started braid with questions, PM requests with each kind of `about`, and one of each badge.
- The docs this strand makes untrue: `docs/board.md`, `docs/cli.md`, the `braid ask` help. `docs/decisions.md` gets this braid's decisions as D0183.n.
- Shared: the request record (`src/braids/requests.ts`), read by the board, the CLI, the wake, the pushes, `braid stats` and older installed braids. `shownCount`, read by the header, the rail and the phone's tab.

## Already decided

- Everything under the parent's "Already decided", and the user's verdicts in 0183/A's log.
- One function says whether a request's braid is active, and the panel, the counts and the pushes all read it. Holds come only from the existing reader in `src/braids/holds.ts`.
- When the board can't tell (an unknown braid, an unreadable plan or hold file, T3 unread), the question is active and shown.
- Cards don't change lanes in this strand (parent decision 9).

**Failure modes to cover**, each with a regression test:

- An older braid's rewrite drops `about`: the request still parses and is shown as the programme's own.
- A malformed `about`, or one naming a braid or row that no longer exists: the request is kept and shown.
- A row that gets its braid after the question was asked: the question follows that braid.
- Two events written on two clones and replayed: `about` and `beforeStart` survive `mergeRecord`.
- A plan or `--before-start` request of a queued or held braid stays visible.
- A braid that moves between Queued and Working at two refreshes: its question is pushed once per return, never at every refresh.
- Local storage off, or a stored width wider than the window: the panel opens at a width that fits.

## Out of scope

- Snooze, its record and its group (0183/C).
- The braid-pm skill (0183/C).
- Automated tests of the page's send path.

## Completion

- [ ] The panel is left of the lanes, its edge can be dragged and moved from the keyboard, and the width is kept over a reload; the lanes never get narrower than the approved minimum
  Proof: on the demo board at 1280, 1400, 1600 and 1920 px, a table in report.md of measured panel and lane widths with the panel at its smallest, first and largest width, beside the same table for `main` (known bad: lanes of about 100 px at 1400 px); a screenshot of each.
- [ ] Not active holds exactly the questions of parent decision 8, out of every count, and a question returns when its braid runs
  Proof: a table-driven test with one row per case of decision 8, each failing when its rule is removed; one test that the header, rail and phone tab show the same count.
- [ ] `braid ask pm/<slug> --about` stores what it names, and the filter, the owner code, the folding and the badge follow it; without it the request is the programme's own
  Proof: CLI and record tests; a test that rewrites the file with the previous version's field list and still shows the question.
- [ ] "stops braid", "can't start" and "stops programme" show only when decision 10 holds
  Proof: tests on a programme with a running braid, with a startable queued braid and with neither, and on a braid whose last live strand's question blocks it (the gap of `2026-11-27-gxg6`); the first case fails on today's code.
- [ ] The five leftovers' faults are gone
  Proof: a test per leftover that fails before the change; for `t9k6` the width table; for `d1u8` and `zlyc` also a check in a browser on the demo board.
- [ ] A question that isn't active sends no push, and one push when it returns
  Proof: notifier tests over three refreshes.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
