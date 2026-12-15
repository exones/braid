---
id: '0166/C'
title: "Braid cards: the count chip"
status: To Do
labels: ["kind:story", "tier:S", "ui"]
dependencies: ['0166/B']
order: 30
---

## Goal

A braid card in the lanes shows its open requests (its own and its strands') as the same count chip as a programme card, opening the Questions panel filtered to that braid. Built from 0166/A's approved mockups, on the Needs You card as 0162/E rebuilt it.

Expected size: about 120 lines in 3 files.

## Start here

- The braid's brief (`../brief.md`), "Already decided" and the line on 0162; 0166/A's mockups and log; 0166/B's report (the chip component and its count).
- `web/src/App.tsx`: the braid card and its request box (`NeedLine`, `BraidNeeds`, `ItemNeeds` before 0162/E; their successors after it).

## Change

- Before starting: 0162 (States and lanes say what moves without you) has reached `main`, and `main` is merged into this braid branch (the coordinator does both before the launch).
- `web/src/App.tsx`: the braid card's request list becomes 0166/B's count chip, its click opening the Questions panel filtered to the braid; the item page keeps the full requests.

## Already decided

- The braid's "Already decided" 1, 5, 6 and 7; 0166/B's chip is reused, not copied.

## Out of scope

- Anything else on the Needs You card 0162/E built: its lanes, buttons and layout.

## Completion

- [ ] A braid card shows one count chip for its and its strands' open requests and no request text; a click opens the Questions panel filtered to that braid
  Proof: a test that the chip's count and link are right for a braid with requests on two strands; desktop and phone screenshots of the demo board.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
