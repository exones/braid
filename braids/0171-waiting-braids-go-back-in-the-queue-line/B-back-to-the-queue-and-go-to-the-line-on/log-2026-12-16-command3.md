## 2026-12-16 16:41Z

Decided: mockups proposed (run/mockups.html, mockup-1..3 PNGs), not built, waiting for the user. Choices in them that the brief does not settle: a "going back" line replaces the waits badge on the Working card; Back to the queue appends at the end of the line; a row being planned shows once, in Queued, not also in Not started (0171/A keeps a Backlog braid in Not started); moving a "not in the line" card writes it into the line at that place (fix of the review finding on #600); the held card says where Go will put it.

## 2026-12-16 16:44Z

Decided: the user approved the mockups as shown (request mighty-parrot-xong, A, 2026-12-16: "0171/B mockups approved as shown (Back to the queue puts the braid at the end of the line)"). Building to them.

## 2026-12-16 17:16Z

Decided: a Go for a braid back in the line changes only its coordinator's text (start nothing, wait for the PM's continue); its other held threads get the usual go text and finish their step. Sending to the coordinator alone was tried first: it broke 0086's and 0156's promise that every told thread is released (15 gate failures).

## 2026-12-16 17:16Z

Decided: the built cards keep today's buttons (Queued: Unqueue, Drop, Hold; no Start on a card). The mockups drew Start and left out Drop, but neither change is part of this strand.

## 2026-12-16 17:16Z

Fixed: records from before 0171 with the same time came back in an order that changed between runs (random request names), so a board reorder could write a different braid into the line. outsideRecords now breaks the tie by braid id.

## 2026-12-16 17:44Z

Fixed: review of 43734372 found four cases (a braid taken twice through its old wait record, a stale or held coordinator message, a finished braid queued by a Go). The line writer now lifts the old record of every braid it touches, the waker checks again before each send, and a Go leaves finished braids out. The review's suggestions are listed as open in the report.
