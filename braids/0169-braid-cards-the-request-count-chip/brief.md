---
id: '0169'
title: "Braid cards: the request count chip"
status: Planned
labels: ["kind:story", "tier:S", "ui"]
dependencies: []
related: ['0166', '0162']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine, row P70. A braid card in the lanes shows its open requests (its own and its strands') as the same count chip a programme card shows since 0166 ("❓ 3 · 2 decide · 1 do"), and a click opens the Questions panel filtered to that braid, as the user's approved mockups `d-cards-braid` and `p-cards` draw it. Split from 0166 (its strand 0166/C, dropped by the PM's answer soft-lantern-a8bu B). With it, two small fixes on the same cards: a programme card's `Next` line stays one clamped line with the full text on click, and `braid check --plan` warns when a plan's `next` is long; and the Done lane's filter fits its lane (leftover 2026-12-16-cruc).

Expected size: about 200 lines in 5 files (the chip about 120 in 3).

## Start here

- The approved mockups: `braids/0166-compact-requests-and-a-questions-panel/A-questions-panel-grouped-filtered-one/run/d-cards-braid.png` (desktop) and `p-cards.png` (phone).
- `web/src/RequestChip.tsx`: the chip 0166/B built, with `owner: { braid: "<project>/<number>" }` already typed; it counts through `ownerQuestions` and `chipText` in `src/board/question-list.ts`, over the same list the Questions panel gets (`QuestionsContext`).
- `web/src/App.tsx`, `Card` (around line 1116): today a card shows its requests through `NeedsBand` (Details off), `BraidNeeds` and the strands' `ItemNeeds` (Details on); 0162/E's comment on `NeedsBand` names these as what the chip swaps. `DoneLane` also renders `BraidNeeds`.
- 0166's log entry for 0166/B (`braids/0166-compact-requests-and-a-questions-panel/log-2026-12-15-5dd1e307.md`): the reviewer's note that nothing guards a card against counting from another source.
- The programme card's status line: `line` in `src/board/programme.ts` (`Next: <plan.next>`), and where `web/src/App.tsx` renders it on the programme card (Programmes panel and phone strip).
- `braid check --plan` in `src/cli.ts` (the `check` case): its `warning` and `notes` on standard error.
- `web/src/Lanes.tsx` and `DoneLane` in `web/src/App.tsx`: the Done lane's All / Merged / Dropped filter.

## Change

- `web/src/App.tsx`: on a braid card, in every lane and with Details on or off, the requests (question, review and merge lines, the braid's and its strands', the PM's request on the braid) become one `RequestChip` with owner `{ braid: "<project>/<number>" }`. Lines that are not requests stay: failing checks, a stall, holds, waits, the PM line. The item page keeps the full list.
- A test that renders the chip for a braid with requests on two strands and checks its text and filter target equal what the panel's filter (`ownerQuestions`) selects, so a card can't count from another source.
- The programme card's `Next` line: one line, clamped with an ellipsis, the full text on click (expands in place; a tooltip alone is not enough on the phone).
- `braid check --plan`: a warning on standard error when the plan's `next` is over 120 characters, naming the length; the check still passes. Its help line in `src/cli.ts` says so.
- The Done lane's filter wraps or shrinks to fit the lane on a wide screen (leftover 2026-12-16-cruc).
- Shared: `RequestChip` and `ownerQuestions`, used by the programme cards (0166/B) and the Questions panel; reuse them, don't copy or change their counting.

## Already decided

- The user's design from 0166 is binding (snowy-mango-qji7 A; mockups approved as drawn in rainy-garden-ni19 A): a card shows one count chip and no request text; a click opens the Questions panel filtered to the braid, the filter a removable chip in the address (`?qbraid=`). The mockups were reviewed once in 0166, so this story builds from them with no second mockup round unless the build has to depart from them; a departure goes to the coordinator before it is built.
- A merge counts in the chip as `merge` (as in the mockup's "Sample export"); the Merge button lives on the request in the Questions panel (`MergeButton` in `web/src/Questions.tsx`), not on the card.
- The `Next` clamp and the `check --plan` warning were decided by the PM (2026-12-16) in words, so they need no mockup either; the PR shows them in screenshots.
- Related to 0166 (Compact requests and a Questions panel, Done, in `main`): this is its dropped strand 0166/C, built on its `RequestChip`.
- Related to 0162 (States and lanes say what moves without you, Done, in `main`): 0162/E rebuilt the cards and lanes (`web/src/Lanes.tsx`); build on `main` as it is, keeping its lanes, buttons and layout.

## Out of scope

- Leftover 2026-12-16-bq82 ("Plan it" starts a coordinator in one click): a different action on the Backlog card, left in the inbox.
- How the Questions panel lists, groups or counts requests; the programme card's chip.
- Anything else on the cards 0162/E built: lanes, buttons, layout.

## Plan

- `App.tsx`: braid card and Done row render `RequestChip` (owner from the card's project and number); only needs without a request code (stall, failing checks, broken wait) stay as lines; request boxes and the card's Merge button go (`ItemNeeds` removed).
- `RequestChip`: stop the click from opening the card; carry its filter target in `data-target`.
- `NextLine` on the programme card; `braid check --plan` warning; Done filter wraps.
- Test renders `Card` (SSR bundle) with a panel list on two strands; docs; screenshots from the demo board.

## Completion

- [x] A braid card shows one count chip for its and its strands' open requests and no request text, in every lane, Details on or off; a click opens the Questions panel filtered to that braid
  Proof: a test with requests on two strands of one braid checks the chip's text and its `?qbraid=` target; desktop and phone screenshots of the demo board (`braid board --demo`) in the PR, next to `d-cards-braid` and `p-cards`; fails if the count leaves out a strand's request or the click opens an unfiltered panel.
- [x] A test renders the chip on a card and checks its count equals the panel filter's selection for that braid
  Proof: the test fails when the card's count is taken from the card's own data instead of the panel's list (shown once by breaking it, in the log).
- [x] A programme card shows `Next` on one clamped line, the full text on a click
  Proof: a test or demo screenshot with a `next` of about 15 lines: one line with an ellipsis, then the whole text after a click, desktop and phone.
- [x] `braid check --plan` warns on standard error when `next` is over 120 characters, and still passes
  Proof: a test with a 121-character and a 120-character `next`: the first warns with exit 0, the second is silent.
- [x] The Done lane's All / Merged / Dropped filter stays inside the lane on a wide screen
  Proof: a desktop screenshot at 1920 px or wider of the demo board's Done lane, the Dropped chip whole and inside the lane edge.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged (at least docs/board.md, docs/cli.md and the roadmap line on the braid-card chip).
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
