---
id: '0185'
title: "An eta keeps a request with the PM"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

# An eta keeps a request with the PM

## Goal

A request addressed to the PM (`--to pm`) whose PM has set an estimate (`braid eta <handle> <span>`) stays with the PM until that estimate passes. Today the board moves it to the user after 20 minutes (a question) or 60 (a handover) whatever the estimate says, and pushes it to the user's phone: on 2026-12-21 a PM in another project held a merge handover for a night window with a 10 h estimate, and the board escalated it after an hour and woke the user.

## Cause

`routeOf` in `src/board/pm.ts` decides `timeout` from the request's age alone (`PM_QUESTION_MS`, `PM_REVIEW_MS`) and never reads `req.eta` (an ISO time, set by `braid eta`; see `src/braids/requests.ts` and its use in `src/board/waits.ts`).

## Change

- In `routeOf`: while `req.eta` is a valid time later than `now`, a request to the PM is not escalated by `timeout`; once the eta has passed, the usual rule applies (it escalates at once if it is also past its 20 or 60 minutes). A gone PM thread still escalates at once, eta or not. Forwarded, paused and held behave as today.
- The escalated line's "(the PM hasn't answered for …)" stays as it is for requests without an eta. For one whose eta passed, say so instead (for example "(the PM's estimate passed at <time>)"), if that fits `viaNote` simply; otherwise leave the wording.
- Anything else that decides "the PM is late" from the same constants (search `PM_QUESTION_MS`, `PM_REVIEW_MS`, `routeOf`, `userSees`, push timing) follows the same rule, so the card, the Questions panel and the push agree.
- Docs: the escalation sentence in `docs/board.md` (and the braid-pm skill wording is NOT changed: skills are the user's; name any skill sentence that now reads wrong in the report instead).

## Completion

- [x] A request to the PM with a future eta stays with the PM past 20/60 minutes.
  Proof: a unit test in the board's PM routing tests (for example `test/pm-requests.test.ts`) that fails when the eta check is removed.
- [x] Once the eta passes, it escalates; with no eta, behaviour is unchanged; a gone PM thread escalates even with a future eta.
  Proof: tests, one per case.
- [x] No phone push for a request kept with the PM by its eta.
  Proof: a test at the push or need-line level, or the report names why the routing test covers it.
- [x] `docs/board.md` updated; `npm run verify` passes; `report.md` with `## Verified` and `## Assumed or not checked`.
  Proof: the gate output in `report.md`'s `## Verified`, and the docs diff.

## Autonomy

Fast lane under the PM (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). The user asked for this fix (2026-12-22, hungry-penguin-8bry A). The merge into main is the user's.
