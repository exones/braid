## 2026-12-15 21:55Z

Decided: Lane names in code stay where they can (Waiting is Needs You, In Progress is Working, To Do is Not started) and Queued keeps its name with the new meaning, the plan file's line; the old 0145 wait becomes the field waitsOn (the card's waits already holds request rows). Alternative: rename every lane at once, which would move stored push keys, tests and the web page together. docs/board.md's In code column says which differ.

## 2026-12-15 21:55Z

Decided: A review need is a Needs You card (In Review is removed), but its push key keeps the old lane word In Review so nobody is pushed twice after the upgrade; push titles now say Needs You.

## 2026-12-15 21:55Z

Decided: A Queued braid becomes Held when its coordinator provider's limit is paused (the limits view's coordinator role), not any provider; otherwise the demo, whose Claude provider is paused, showed its whole line held.

## 2026-12-15 21:55Z

Decided: Programmes count braids with a waits badge as waiting, apart from running; the stall text reads none of its braids is working now, and a user question open on a braid stops the stall (kmi7); sprinter state running|merge|waiting|done.

## 2026-12-15 21:55Z

Found: Tests import from dist, so a stale dist made fixed code look broken more than once, and a spec reporter hides a file-level failure (board-projects only showed with node test/board-projects.test.ts). The kmi7 test fails with the short-circuit removed from dist and passes after the rebuild.
