## 2026-12-15 20:50Z

Decided: Built the card chip as one component (web/src/RequestChip.tsx) taking the request acts and an owner (programme or braid key), so 0166/C reuses it with { braid }. Counting lives in question-list.ts (countByKind, chipText), the address in filter.ts (ownerChipSearch); the chip drops other filters, keeps the grouping. No departure from the approved d-cards and p-cards scenes.

## 2026-12-15 20:50Z

Decided: A click also opens the Questions panel if it is collapsed (on a narrow desktop that swaps out the programmes panel, as the panels already do) and, on the phone, the Requests tab, through a window event. The chip is highlighted while its address is the open view.

## 2026-12-15 20:50Z

Found: Chip counts match the panel: working-product (demo) reads 11 · 7 decide · 1 do · 3 merge and the panel it opens says 11 of 27 requests. Stalled and long-turn marks remain short boxes; the details page keeps ProgrammeNeed's full list.

## 2026-12-15 20:59Z

Fixed: Review found the chip disagreeing with the panel (api working-product read 2 while its filter listed 4; a finished programme showed no chip). Cause: the chip counted from programme.ts's asks/forwards/requests, which drop FYIs and leave out finished programmes. It now counts the board's questions through ownerQuestions (the panel's own filter), via a QuestionsContext. Checked by a fixed-board test and the demo: chip 4, panel 4 of 27.
