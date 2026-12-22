## 2026-11-30 06:28Z

Decided by the PM (2026-11-30, sent by the coordinator): an unreadable or broken .braid/pauses.json must fail closed for every reader that decides a release or a go text (post-send check, Go, Go all, resume paths), with a problem mark; added as a Change line and a Completion box. Rest of leftover 2026-11-30-wtxa stays for later.

Decided: Hold all's records carry an optional `all` field (the run's time) so Go all can release only them (user Q7), instead of a second store or a programme tag; cheap to reverse, older braids ignore it.

Decided: writes (braid pause, hold, resume, the board's claims) never overwrite an unreadable pauses.json; until now a pause rewrote a damaged file, which releases every hold in it.

## 2026-11-30 07:10Z

Decided: "All held" needs no running thread of those braids whatever the replies say (goal, frame 6); a limit-paused braid is held too; a single unreadable record makes the whole hold file unknown; hold texts continue while it is unreadable; the CLI's Hold all only records.

Decided: delivered at about 700 lines of product code against the 350 expected (PM's added rule, four page views) instead of asking midway; the coordinator was not asked first.

## 2026-11-30 07:15Z

Decided by the PM (thirsty-anchor-vzz1, A): the `all` field on Hold all's records is approved.

Decided by the PM: holding a limit-paused braid under Hold all is right: a hold outlives a limit.

Decided by the PM: a thread that starts on a held braid after the hold texts went gets its hold text at the next refresh (Hold all's and a card's holds, any thread kind), once, counted. Built into E's retry path in the steerer: no new sender.

## 2026-11-30 07:57Z

Review of ffc7ec8e (comment 7272200636), blocking findings fixed: signed in, Hold all's records are looked up in T3's live list at every refresh (`live`), so a delegated child blocks "All held" however old the stop; failed or in-flight sends are never "All held"; a later hold over a Hold all hold keeps it underneath (`heldAll`).

Decided: the programme Hold takes the record over and keeps Hold all's hold under it (as a limit pause is kept), instead of refusing it or storing two records per braid; so Go all and the later hold's release each leave the other. Applies to braid pause --hold too. Additive fields heldAll, live, replies.sending.

## 2026-11-30 08:38Z

Review of 10ac303d (comment 7272963565), second fix round: took the one-record shape. A braid has one record with one list of targets, replies and live looks; up to two holders (the record's own fields, and heldAll = Hold all's identity only); a release removes its holder, go texts go with the last. Hold all also joins braids already held, so both release orders behave alike. A leftover sending is resent at the next refresh.

Decided: kept the approved fields (all, heldAll, live, replies.sending) rather than a holders list, as only two holders can exist; kept the sending flag rather than timestamps, as one board's ticks never overlap.

## 2026-11-30 10:28Z

Decided by the PM (tiny-lantern-elq4, A): a third small fix round after the review of 7a9ea4c2 is allowed.

Round three (comment 7275245165): plan-only holds are no longer taken over by Hold all, so Go all never frees them; the CLI help, docs and confirm dialog say what Hold all does with braids already held; report.md's reason for the sending flag is corrected (two boards can act at once; the harm is duplicate hold texts).

## 2026-11-30 14:10Z

Decided by the PM (polite-potato-ig9w, A): a fourth small fix round after the review of 7022b08b is allowed.

Decided by the PM: a braid held only by its plan stays left alone as a holder (Hold all neither takes it over nor releases it, Go all sends it nothing), but its running threads are told Hold all's text, counted, waited for by "All held", and shown as held by the plan.

Built that with no new stored field: Hold all writes its record to track whom it told; whether the plan still holds the braid is worked out when read, and no go text goes to a braid a plan holds. A throw during the first send keeps `sending`, so the next refresh sends again.
