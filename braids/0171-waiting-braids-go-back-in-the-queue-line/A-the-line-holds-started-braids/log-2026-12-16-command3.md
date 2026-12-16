## 2026-12-16 15:48Z

Measured: what braid at origin/main (a09abba7, built in a separate checkout) does with the new plan shapes, by run/older-reader.mjs and its CLI. A started braid in queue: the plan reads; the board shows it Working (In Progress), the programme "1 running, 0 queued"; braid check --plan exits 2 ("braid 0001 is Working, not Planned"). A row item (P2): parsePlan throws "a queue item is <braid number> ..."; readPlansSync returns the plan with that error, so the board shows the programme "plan unreadable", and braid check --plan exits 2. This branch: both read, the started braid is Queued, "0 running, 1 queued".

## 2026-12-16 15:48Z

Found: the docs gate fails on braid/0171 itself: trailing whitespace in braids/0168-.../run/redactions.txt, which main fixed after the braid branch was cut (de9b1e5d). Every PR into braid/0171 fails the docs gate until the coordinator merges main into the braid branch. With main's copy of that one file staged for the run (restored after), the docs gate passes on this branch.

## 2026-12-16 15:48Z

Decided: (architecture, reversible) the line badge is a new WaitsReason "line" decided inside waitsOnOf, the one place a Working card's reason is chosen; an old --for pm record of a braid in a running programme gives a slot "outside" (Queued, not in the line) and no badge while something runs, since the go may have come; pm-go stays only for such a record in no running programme. The programme line keeps the word "running" (now the slots in use, waits included); "waiting" counts the real waits only. braid wait --for pm --until is refused, naming braid wait --until: a line item has no room for a reminder time. --thread is optional with --for pm (no record to name it). A coordinator's own line move still wakes the PM through the queue wake when a slot is free: its braid frees the slot, and the PM is the one who takes the next; decision 9 (no wake) is about the coordinator's own message, 0171/B. Reviewer and researcher launches leave the line alone; a sprinter launch takes its braid out like a worker's.

## 2026-12-16 16:10Z

Fixed: review of #600 at 79de2b77, one round. (1) A braid in the line no longer stalls: the stall holds read queueSlotOf. (2) startOf turns Start off on a started Queued card. (3) reorder (CLI --order and the board's order move) takes the line's items as written, row ids included, and leaves out braids waiting outside the line; the board keeps unnamed row items in place. Each has a test in test/line.test.ts that fails before the fix (checked by reverting src and rebuilding).
