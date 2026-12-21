## 2026-12-03 10:04Z

Decided: the by-hand resumes (Resume now, braid resume --limit, and --limit --all) stay immediate and the CLI is not gated; only the board timer, early and gone resumes are staggered. Options: stagger --all inside a one-shot CLI (needs sleeping minutes) or leave the rest to the board (needs a new resume-asked record state). Immediate is what a person who typed --all asked for and needs no new state. Escalate if: the user wants --all to follow the gap.

## 2026-12-03 10:04Z

Fixed: the first stagger version also gated a failed send's retry, and the existing test "retried at each refresh, past the old give-up of 5" failed (3 sends, not 8). A retry is not a new resume and had its turn, so only records with no failed send pending take part in the gap; the test passes unchanged.

## 2026-12-03 10:04Z

Found: the notice gate keeps no state of its own: a queued notice is dropped at a flush when the window is open, and its sender asks again at the next refresh because nothing was recorded; a delivered combined notice is remembered by thread and exact text (10 min) so its sender is answered "sent" and records it. The record is the queue, as the brief wanted. Relies on a sender building the same text on its next refresh (true for wakes, answers, nudges; a reminder text with a moving clock could differ and then goes once more).

## 2026-12-03 10:23Z

Fixed: the review showed the gate hid a failed send: the sender only ever saw queued, so failedSince, "answer not delivered" and the stagger exemption never ran, and a failing head record took every turn (9 sends, all to one thread). Cause: flush swallowed the failure into a warning. Fix: the failure is kept per notice and answered, as T3 gave it, to each sender in the combined message at its next ask; the ask after that queues again. Checked through the real gate with the review scenario (the other two resumed on schedule, failedSince set).
