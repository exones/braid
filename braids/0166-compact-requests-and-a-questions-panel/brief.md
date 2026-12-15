---
id: '0166'
title: "Compact requests and a Questions panel you can group and filter"
status: In Progress
labels: ["kind:story", "tier:M", "ui"]
dependencies: []
related: ['0162']
delivery: epic
autonomy: free
---

## Goal

The board's requests take little room until the user opens one, and the Questions panel can be read by where a request comes from, not only by what it blocks. Today a programme card in the Programmes panel lists each open request with its code, kind, question and a scrolling context box, so three requests fill a phone screen; the Questions panel ranks every request by what it blocks (escalated, T3, stops, several, one, none, FYI), then by date, so fresh requests of one braid land far apart and nothing can be grouped or filtered by project, programme or braid. For the user, on the desktop and the phone.

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b).

The user, 2026-12-15, with a screenshot of a programme card on the phone: "if there are some questions for braid or problem item it's shown almost in full and it takes a lot of space I think we only need show the icon and the rest should be shown upon click … the questions or requests bar where I could see request grouped differently because now they are only sorted by date and by weird logic like blocks one, blocks many doesn't block anything for your information which is not very useful because the same fresh items can be in absolutely different parts of the list moreover I cannot filter by they are not grouped by braid or project so they all seem like same level".

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Already decided

Decided by the user (request snowy-mango-qji7, answer "A. Recommended set"); binding:

1. **Programme and braid cards:** one count chip only, e.g. "❓ 3 · 2 decide · 1 do". A click opens the Questions panel filtered to that programme or braid; the filter shows as a removable chip, and the URL is linkable.
2. **Questions panel:** grouped by owner, project first, then programme or braid. Groups collapse, and each header shows its count and its oldest age. Each request is one line (code, kind, title, age, a "blocks 3" badge) and expands on click to its context and answer buttons. Escalated requests and T3 approvals stay pinned on top.
3. **A "Group by" switch:** owner (the default); kind (decide / do / merge / FYI); urgency (today's order); none (newest first); remembered. **Filter chips** for project, programme, braid, kind and who asked (the PM or a coordinator), plus a search box.
4. **UI work is mockups first:** desktop and phone, on the demo board (`braid board --demo`), never the user's real board. The worker stops and the user reviews the design through the PM before anything is built.

Decided at planning:

5. The kind words are the request's `act` (`decide`, `do`, `merge`, `FYI`; `src/board/model.ts`), already on every request; the chip counts by them.
6. Strand 0166/A makes every mockup, the cards' chips included, so the user reviews one design; 0166/B and 0166/C build the cards from the approved mockups without a second review round, unless the build has to depart from them.
7. The panel's filter and grouping live in the page's address (`?q…` parameters next to today's `?projects=` and `?programme=`, `src/board/filter.ts`), so a card's click and a shared link open the same view; the Group by choice is also remembered in the browser, like the panels' open state.

- Related to 0162 (States and lanes say what moves without you, on `braid/0162-states-and-lanes-say-what-moves-without`): 0162/D changes `src/board/model.ts`, `programme.ts` and `question-list.ts`; 0162/E rebuilds the lanes and their Needs You cards in `web/src/App.tsx`. This braid keeps to the Programmes panel's cards and the Questions panel: 0166/A adds grouping and filter functions to `question-list.ts` beside `rankQuestions` (which stays as the urgency order) and leaves `RANKS` and the lanes alone; it changes nothing in `programme.ts` or `model.ts` unless the data lacks a field, and then only adds one. The braid card's chip (0166/C) is in the Needs You card 0162/E rebuilds, so 0166/C starts only after 0162 reaches `main`, merging `main` into this braid branch first. Merge order: whichever of 0166 and 0162 reaches `main` second merges `main` first.

## Out of scope

- The lanes, their states and the Needs You card's layout beyond its request box (0162/E).
- Question groups for multi-part questions (0096).
- How requests are asked, stored or answered (`braid ask`, `braid-requests`): this braid only shows them.
- The Decided list below the panel, except that it follows the panel's filter if that falls out naturally.

## Completion

- [ ] A programme card in the Programmes panel shows its open requests as one count chip by kind, and a click opens the Questions panel filtered to that programme, the filter a removable chip and the address linkable
  Proof: 0166/B's component or page tests and its desktop and phone screenshots of the demo board.
- [ ] A braid card shows its open requests as the same chip, opening the panel filtered to that braid
  Proof: 0166/C's tests and screenshots of the demo board.
- [ ] The Questions panel groups by owner (project, then programme or braid) by default, with collapsible headers giving the count and oldest age; escalated requests and T3 approvals stay pinned on top; each request is one line that expands to its context and answer buttons
  Proof: 0166/A's unit tests of the grouping in `question-list.ts` and its desktop and phone screenshots of the demo board.
- [ ] Group by owner, kind, urgency or none, remembered; filter chips for project, programme, braid, kind and who asked, and a search box, all in the address
  Proof: 0166/A's unit tests of the filter and address functions; a screenshot per grouping.
- [ ] Docs from BRAID.md `docs` are true for the compact chips and the new panel
  Proof: 0166/D's report lists each doc checked as updated or unchanged.
