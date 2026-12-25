# Mockups: one order over Working and Queued

The board will keep one priority order per programme for both Working and Queued, and say beside Working how many braids are really at work and how many wait. Nothing is built yet; these pictures are for approval. All data is made up.

- `one-order.html`: the page (the first picture's cards can be dragged); `?view=desktop|drag|phone|choices` shows one picture.
- `working-desktop.png`, `working-drag-desktop.png`, `working-phone.png`, `choices.png`.

## What the pictures show

- A braid has one place in its programme's list. Working and Queued each show their share of the same numbers, so a lane can read 1, 2, 4, 6.
- Dragging in Working rearranges the braids of one programme among the places that lane holds. It starts, stops and queues nothing. A phone has ▲▼.
- "4 at work, 3 waiting" under Working's name, and in each programme's heading against its limit. Small fixes are counted apart and have no place. Braids of no programme have no place and can't be dragged.
- Each Working card says why it counts: at work (who), or waiting (CI, the PM's go, nothing going on).

## Open choices, recommendation first

1. **A Queued braid ahead of a Working one.** Dragging cards within a lane can't do that. A: an "⇅ Order" button on the programme's heading opens the whole list of both lanes (adds a dialog to the brief's size). B: no button; `braid queue --order` does it.
2. **Working grouped by programme.** A: programme headings, as Queued has. This changes the 2026-12-20 verdict that Working stays mixed across projects and programmes. B: one mixed list, sorted by programme and place, the counts in one box at the top.
3. **Numbers.** A: one numbering over both lanes. B: each lane counts from 1, which hides how the two stand to each other.
4. **The line on a Working card.** A: every card says at work or waiting, so the count can be checked by eye. B: the counts only.
5. **Needs you.** A: the two numbers count the Working lane only. B: add "1 in Needs you" to a programme's line.
