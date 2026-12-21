## What changed

`routeOf` (`src/board/pm.ts`) no longer escalates a request to the PM by its age while the request's `eta` is a valid time later than now. Once the eta has passed the usual rule applies (20 min, a handover 60; at once if already older). A gone PM thread, forwarded, paused and held behave as before. An escalated line whose eta passed reads "(the PM's estimate passed 30 min ago)" instead of "(the PM hasn't answered for …)" (`viaNote`). `docs/board.md` states the rule.

Why: a PM held a merge handover for a night window with a 10 h estimate; the board escalated it after an hour and pushed the user's phone.

The card, Questions panel, programme panel, push and `userSees` all call `routeOf`, so they agree with no further change (`rg routeOf src` lists every reader).

## Verified

- Future eta keeps a question (300 min old) and a handover (600 min old) with the PM, no need, no push; passed eta escalates with the new words and one push; young request with passed eta waits its 20 min; null or invalid eta unchanged; gone thread escalates despite a future eta: new test `0185: …` in `test/pm-requests.test.ts`.
- The test fails when the eta check is removed: with `etaPending` forced false it failed (25 pass, 1 fail); restored, 26 pass.
- Quick gate with an explicit test set (`npm run verify -- -Tests …`): 170 tests, 170 pass, 0 fail (docs gate and build included). Set: pm-requests, board-remind, board-hold-all, board-questions, board-unblocks, request-gaps, request-words, requests-unblocks, requests-read, notify-rule, pm-asks, board-requests, board-several-requests. The picker suggested 128 of 169 files because `pm.ts` is imported by `done.ts`/`start.ts`; I kept the tests that reach `routeOf`, escalation text and eta, and dropped the ones that only import the module.

## Assumed or not checked

- inferred: the 128 files the picker dropped don't read escalation timing; CI runs the full suite.
- Skill sentence that now reads wrong (not edited; the user's to change): `.agents/skills/braid-pm/SKILL.md:90` says the board moves a request to the user when the PM hasn't answered within 20 minutes (60 for a handover), with no mention of an estimate. `rg "20 minutes|60 for a handover|20/60" .agents/skills` finds no other.

## Impact

- components: the board's PM routing: card, Questions panel, programme panel and push all follow `routeOf`.
- docs: the escalation sentence in `docs/board.md`, `docs/autonomy.md` and `docs/braids-format.md`.

For later items: none.
Needs the user: none.
