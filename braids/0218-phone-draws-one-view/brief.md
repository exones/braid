---
id: '0218'
title: "On the phone only the view you look at is drawn"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0204', '0215', '0217']
delivery: epic
---

## Goal

On the phone the page no longer freezes while an answer is being sent or the board refreshes.

Expected size: about 60 lines in 4 files (inferred, not counted).

## Start here

- `web/src/App.tsx`: the phone's Requests and Board tabs; the Board is hidden with `max-md:hidden` but still drawn. The report below measured ef578c0d8.
- `web/src/waits.ts`, `isPhone`: how the phone layout is known.
- `docs/board.md`, the part about the phone.

## Why

- The user, 2026-12-28: "when I click on the button, there is a considerable lack of like several seconds until I see that it starts sending and the interface freezes."
- Measured the same day on a copy of the real board's data (headless Chrome, 360 x 720, medians of 3 runs): while an answer is sent, the page is blocked 59 % of the time with the CPU slowed 4x and 85 % at 6x; each board refresh blocks it 0.7 s and 1.6 s. In the Requests view the hidden Board is drawn each time: 4,367 page elements against 358 without it. With the Board not drawn there and the clock of the sends moved out (tried together, on 0204's branch), a refresh blocked it 0 and 0.2 s.

## Change

- Below 768 px only the chosen view (Requests or Board) is in the page. The other one isn't drawn at all.
- Going to the Board and back keeps the chosen lane, the opened cards and the scroll place. If keeping one of them would take more than a few lines, say so in the report instead.
- Turning the phone or changing the window's width past 768 px shows the right layout without a reload.
- A wide screen is unchanged.

## Already decided

- The user's words above and "please do fix this UI" (2026-12-28) are the go. The PM chose this part first: it is the smallest change with the largest effect on the phone.
- The other half, the one-second clock and the lists of sends and taps that redraw the whole page (`web/src/sends.ts`, the hooks in `App`), belongs to 0204 (Board clicks are instant and never lost). Don't change it here.
- 0217 (On the phone the page scrolls inside itself, so the address bar stays put, PR #849) and 0204 change `web/src/App.tsx` too: don't move or reformat code. If 0217 is in `main` when the PR is ready, merge `main` and check the scroll place again.

## Out of scope

- The size of the data a refresh fetches (2.4 MB), and the server's reply time.

## Completion

- [x] On the phone layout the page holds only the chosen view.
  Proof: the count of page elements in the Requests view before and after, on demo data with at least 100 braids.
- [x] A refresh and a send block the page much less in the Requests view.
  Proof: long tasks measured before and after with the CPU slowed 4x and 6x, three runs each, the versions in turns.
- [x] Switching between the two views shows the right content at once, keeps what the Change names, and the time of the switch is in the report.
  Proof: the browser run at 360 x 720, CPU slowed 4x.
- [x] A wide screen shows both as before, and crossing 768 px works in both directions.
  Proof: the browser run.
- [x] `docs/board.md` says it, or the report says no passage is affected.
  Proof: the passage or the search.

## Plan

- `App`: below 768 px (`usePhone`, exported from `Autonomy.tsx`) render the Questions panel only in the Requests view, the Board's side only in the Board view, and never the desktop-only Programmes panel.
- A new `web/src/kept.ts` (`useKept`): a `useState` whose value outlives the unmount, read back on the phone only. Used for the lane, opened strands, the started note, Done's Show more, the programmes strip, and the Requests tab's opened card, draft and folds.
- `App` notes each view's scroll place when leaving it and restores it on return.
- Add the passage to `docs/board.md`, "On the phone".
- Prove in headless Chrome on a demo board on its own port; timing last, before and after in turns.
