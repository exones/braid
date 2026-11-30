## 2026-11-30 06:28Z

Decided by the PM (2026-11-30, sent by the coordinator): an unreadable or broken .braid/pauses.json must fail closed for every reader that decides a release or a go text (post-send check, Go, Go all, resume paths), with a problem mark; added as a Change line and a Completion box. Rest of leftover 2026-11-30-wtxa stays for later.

Decided: Hold all's records carry an optional `all` field (the run's time) so Go all can release only them (user Q7), instead of a second store or a programme tag; cheap to reverse, older braids ignore it.

Decided: writes (braid pause, hold, resume, the board's claims) never overwrite an unreadable pauses.json; until now a pause rewrote a damaged file, which releases every hold in it.
