---
id: '0180/B'
title: "The board shows the switch: banner, Queued lane and the continue question"
status: Planned
labels: ["kind:story", "tier:L", "ui", "ask:process"]
dependencies: ['0180/A']
order: 20
---
## Goal

On the board, desktop and phone, a held programme is one banner with one Release button, the Queued lane shows as cards only the braids that can start, and continuing one braid of a held programme asks how. With no filter, Queued, Held and Not started are grouped by project and programme. The docs and the braid-pm skill then describe the whole braid as built.

Expected size: about 1,050 lines in 18 files, tests and docs included.

## Start here

- `mockups/` in this folder: the board with no filter, two projects, desktop and phone, and the user's verdict on it in this item's log. Build nothing of the grouping before that verdict is there.
- The mockups the user approved, in 0180/A's `mockups/`, and the verdicts in 0180/A's log: they decide the look and the words.
- The braid's `brief.md`, design points 3 to 5, 7 and 8; 0180/A's `report.md` for the card data and actions it added.
- `web/src/Lanes.tsx` (`QueuedLane`, `LineStub`, `lineStubs`, `withStubs`, `dropInQueued`), `web/src/Hold.tsx`, `web/src/HoldAll.tsx`, `web/src/App.tsx`.
- `test/board-held-ui.test.ts`, `test/board-line.test.ts`.
- For the docs, everything the braid changed: `git diff origin/main...HEAD` and 0180/A's `report.md`; `docs/board.md` (Lanes, Queued, "Stubs in Queued", Held, Hold and Go, Hold all, Programmes), `docs/cli.md` (Pauses, `braid queue`), `docs/braids-format.md` (Holds), `docs/decisions.md` (D0086.1, D0162.2, D0162.4, D0170.1, D0171.6).
- `.agents/skills/braid-pm/SKILL.md` ("Hold", "Running") and `.agents/skills/braid-pm/references/plan-format.md` (`hold`).

## Change

- `web/src/Lanes.tsx`: Queued grouped by programme line, each with its heading (and its hold), numbered from 1; braids held on their own in one line that opens to full titles that can be dragged; the stubs go.
- `web/src/Lanes.tsx`, `App.tsx`: design point 8, the grouping by project and programme, with one heading component for Queued, Held and Not started; the project and programme on every Needs You and Working card; those two lanes sorted by urgency across projects (new: today they list project by project), in the order the user's verdict on the drawing gives; the headings by filter (none: project and programme; one project: programme only; one programme: no headings).
- `web/src/Hold.tsx`, `App.tsx`: the banner with Release; the "continue how?" dialog; the marks "stopping for the hold" and "running despite the hold".
- `web/src/HoldAll.tsx`: Hold all shown as one switch.
- `src/board/demo.ts` or where the demo's data lives: a held programme, so `braid board --demo` shows it.
- The docs listed in `BRAID.md` `docs`, as a whole, for both strands: new D0180 rows with reasons, the older rows marked as changed by them, and the screenshots in `docs/design/board-screenshots/` that show stubs or the old held programme. Also the one accepted limit from 0180/A's review: a release commit reverted by hand brings back the ended hold word for word, and it reads free on the machine that released until a new hold.
- `.agents/skills/braid-pm/SKILL.md`: the one line the user agreed to: told "continue <n>" under a held programme, ask "only <n>" or "release, <n> first" unless the words settle it. Also the sentences of that skill the braid made untrue, and no others: who writes the plan's `hold:` line (now only the commands), and what a programme's release does. The skill ends at most about two lines longer than today.
- Shared: the drag and drop of Queued, also used from Not started and Held.

## Already decided

- The approved mockups. A difference found while building goes to the coordinator, not into the code.
- The user agreed to the one skill line and merges it. Any other skill change is named in report.md under Needs the user (`process`), for the final PR.
- The page decides nothing about holds: it shows what the board's model says and calls its actions.

## Out of scope

- The hold's record, readers and CLI (0180/A); other lanes' cards beyond their marks; other skills.

## Failure modes

- A running PM with the old skill text writes `hold:` by hand or releases a programme when told "continue <n>": the CLI refuses the second (0180/A), and the news of the change goes to running PMs after the merge.
- The page acts on stale data (the programme was released or held meanwhile): the action is refused with the reason, and the card stays where it was.

## Completion

- [ ] The held programme, the Queued lane and the dialog match the approved mockups at desktop and phone width
  Proof: screenshots from `braid board --demo` beside the mockups, in `run/`, with each difference named.
- [ ] Queued has one heading and one number 1 per line, no stub and no cut title for a held braid, and the held braids can be dragged to a new place
  Proof: web tests with two programmes and braids held on their own; a drop test that checks the order sent, with a held braid moved and with cards moved around it.
- [ ] With no filter, Queued, Held and Not started have one foldable heading per project and programme, "no programme" included; Needs You and Working stay mixed, sorted by urgency across projects, with the project and programme on each card; Done stays newest first; the headings follow the filter
  Proof: web tests with two projects of two programmes each, the same programme name in both, for no filter, one project and one programme; a drop onto another programme's group changes nothing; screenshots beside the approved drawing.
- [ ] The dialog sends "only", "first" or nothing, and adding a braid to a held line doesn't ask
  Proof: web tests of each button's request; none is sent on Cancel.
- [ ] On a phone every new action is an icon with an accessible label, and keyboard and screen-reader use of the dialog and the opened line works
  Proof: web tests on roles, labels and focus.
- [ ] Docs from BRAID.md `docs` that this braid makes untrue, in either strand, are updated
  Proof: report.md lists each doc checked as updated or unchanged, and `rg` for the old words (stubs, one record per braid) with each remaining match explained; the commands quoted are run on a scratch repository, their output in `run/`.
- [ ] The braid-pm skill holds the agreed line, and only the corrections listed under Change
  Proof: the skill's diff in report.md, sentence by sentence with its reason.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
