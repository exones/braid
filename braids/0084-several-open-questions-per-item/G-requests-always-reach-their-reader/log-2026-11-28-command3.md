## 2026-11-28 18:13Z checkpoint

Finding (at a17855e1 main and 7240e9d6): a forwarded request answered on the board or with braid answer wakes its asker once and is marked (test/board-wake-forwarded.test.ts passes on both), so 'forwarded' is not the cause. This repo's record agrees: forwarded user answers here were marked (windy-violin-af9e, tidy-garden-2qgd, jolly-mitten). The failing cases are all in everix4. Not yet read: its record, .braid/pauses.json, the coordinator thread's state.
Code paths on main that leave no mark and no trace: asking braid held or paused; thread archived; t3 thread send fails (stderr only, retried within 24 h of the answer); a page answer's retry list is lost at a board restart.
done: finding and test; plan; wip in src/braids/requests.ts (due/sent/failed marks) and src/board/wake.ts (does not build yet: commands not updated). next: on the coordinator's word, the cause, then accept/start, the commands, board views, context, warning, tests, docs. open: permission for a read-only look at everix4.

## 2026-11-28 19:02Z checkpoint

Early part done: delivery marks, retries, forwarder wake, host thread and warning, 'no asking thread' on the board, docs (D124). Cause of the three undelivered answers: requests opened without --thread. Gate: npm run verify exit 0, 893 tests, 892 pass, 1 skipped (Windows, about 8 min for the tests). Next, on the coordinator's word: accept/start, Retry, context on cards, --context warning.

## 2026-11-28 19:39Z

Rest of G done: accept refuses and start keeps awaited requests, Retry, context on the board, --context warning, D125. Gate: npm run verify exit 0, 898 tests, 897 pass, 1 skipped.

## 2026-11-28 20:43Z

UI looked at on braid board --demo at 1900 and 390 px (G-*.png in ~/.braid/artifacts/agento/0084/): nothing broken. Added braid handover --context/--context-file with the no-context warning. Gate: npm run verify exit 0, 899 tests, 898 pass, 1 skipped (a first background run hit its 15-minute limit).

## 2026-11-28 21:58Z

Review of 742c236e: both blocking points fixed (fixed reasons only on the record; the PM's own question reaches a strand braid's coordinator by title or start record, else 'no coordinator thread'). PM's rule fresh-bridge-bw1q B: accept and start keep the coordinator's own question to the user. Gate: npm run verify exit 0, 902 tests, 901 pass, 1 skipped; the run before failed once on a Windows EPERM rename in test/reviews.test.ts (untouched; 26/26 alone).

## 2026-11-28 22:16Z

Coordinator's call under the PM's rule: accept and start also hold a question to the PM that escalated (userSees in src/board/pm.ts; routeOf, paused aside); an escalated handover is still met. Gate: npm run verify exit 0, 904 tests, 903 pass, 1 skipped.
