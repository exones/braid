---
id: '0135/C'
title: "The gate: queued launches, priority and aging"
status: To Do
labels: ["kind:story", "tier:L"]
dependencies: ['0135/A', '0135/B']
order: 30
---

## Goal

With `braid pace on`, launches wait for room instead of piling on: a worker or reviewer launch with no free slot is queued, the board ranks the queue (finishing first, then the programme's rank, the plan's rows and the strand order), keeps no item waiting past the maximum wait, reserves a freed slot for the first in line and wakes the thread that asked, which launches it. Held and queued stay apart. In `shadow`, the same ranking runs as a shadow queue and is logged, so the user can compare before turning the gate on.

Expected size: about 900 lines in 10 files.

## Start here

- `braids/0135-work-at-the-pace-of-the-usage/brief.md`: decisions 5, 6, 8 to 13.
- 0135/A's `src/pace/` and `braid launch`'s scheduler call; 0135/B's approved mockups for the queued card's words.
- `src/board/wake.ts`, `src/board/notices.ts`: the `Wake:` notices and the one-message-per-window gate the queued wake goes through.
- `src/braids/pauses.ts` (holds, read only) and `src/board/programme.ts`, `src/board/plans.ts` (the plan's rows and the programme a braid belongs to; after 0134, a sprinter's programme from its launch record).
- `src/board/nudge.ts`, `src/board/remind.ts`, the stall logic: a coordinator waiting on a queued launch is waiting, not stalled.

## Change

- `braid launch` (gate `on`): no free slot and no reservation for this item: add it to the provider's queue (item, project, role, stage, the asking `--thread`, queued at), print `queued: no free slot on <provider> (<in use> of <slots>); <n>th in line; the board wakes this thread` and exit 4; launch nothing and make no branch. A reservation for the item: take it and go on as today. No `--thread`: grant with a warning (nothing to wake).
- The board (acting for the provider): rank the queue (decision 10, aging by decision 12), skip held braids (decision 13), on a free slot reserve it for the first item and wake its thread once (`Wake: <item> (<title>) has a slot on <provider>: run braid launch <item> --role <role> again`); an unused reservation expires after its time and the item goes back to its place.
- The one ranked list of programmes across all projects, set by the user on the board as 0135/B's approved mockups show (and with `braid pace rank <project>/<slug> …`), a new programme at the bottom; stored where 0135/F's findings and the re-plan put it; `braid pace` lists the queue with each item's place and wait.
- The board's card and panel: "waiting for a slot", "Nth in line · waiting …", as built in 0135/B from the approved mockups, now on real data; a queued braid isn't stalled or nudged. The programme priority list and "(priority N)" in a card's details are built here (`docs/design/board-mockups/pace-programmes.html`, `pace-queued-card.html`).
- Remove "(with 0135/C; until then no launch waits)" from the panel's `on` line (0135/B): with this strand launches do wait.
- The decision log: queued, reserved, woken, granted, expired, skipped-held rows.
- From the spike (the braid's S7, S8; 0135/F cases 3, 7, 8, 9, 10, 14):
  - The launch's checks: limits (exit 3), then holds and 0171's line refusal, then the pace (exit 4).
  - A queue entry follows its braid's fresh session after a hand-off. A wake T3 refuses drops the entry and tells the coordinator or the PM. An item whose reservation expired twice goes behind the next one, keeping its wait.
  - Time under a provider-limit pause doesn't count toward `max-wait`. `served-by-age` is logged. An item waiting twice `max-wait`, and finishing work waiting on one provider longer than `max-wait` (Q2), shows in Needs You.
  - The order (Q3): finishing first everywhere, then the programme's rank, then continuing before starting inside a programme, then the braid's place in its programme and the strand's order.
  - The rank (Q5): a `rank:` number in each programme's plan file on `pm/<slug>`, written by the board's ranking control through the plan's existing writer; a programme without one ranks after those with one, in the order first seen.
- Shared: `braid launch`'s exit codes (a new 4, documented), the stall and nudge rules.

## Already decided

- The braid's decisions 5, 6 and 8 to 13. Exit 3 (limits) keeps its meaning and is checked first; 4 is only "queued for pace".
- Fix rounds sent to an existing worker are not launches and are never queued.
- The queue survives a board restart (it is in `pace.json`); a queue entry whose braid is Done or whose PR closed is dropped.

## Out of scope

- The PM's room and skill changes: 0135/D. Researchers, coordinators, PMs, sprinters and checkers are never queued (the settled model, 2026-12-22).
- Preempting or holding running agents.

## Completion

- [ ] With the gate on, a launch with no free slot is queued with exit 4 and no side effect, and with a reservation it launches
  Proof: launch tests: queued (exit 4, no branch, the queue entry), reserved (normal output), no `--thread` (grant and warning), gate off and shadow (unchanged).
- [ ] The board ranks the queue by finishing first, then programme rank, then continuing before starting, then the braid's place and strand order (Q3), and an item past the maximum wait goes first
  Proof: ranking tests on a fixed queue, one per key; an aging test on a fake clock where a lowest-rank item under constant contention is granted within the maximum wait plus one free slot, failing without aging.
- [ ] A held braid's queued item is never granted, and is back at its place with its wait when the hold lifts; the scheduler writes no hold
  Proof: tests with a hold set and lifted mid-queue; a test that `.braid/pauses.json` is untouched by every scheduler path.
- [ ] A freed slot is reserved for the first in line and its thread is woken once; an unused reservation expires and the item keeps its place
  Proof: board tick tests with a fake T3 (one wake through the notice gate, expiry after the reservation time); a board restart test keeping queue and reservations.
- [ ] One live queued launch on the user's machine, woken by the board and launched by its thread
  Proof: report.md: the launch's exit 4 output, the board's wake in the thread, the second launch, and their decision-log rows.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Failure modes the tests cover (tier L): the woken thread never relaunches (reservation expiry); the woken thread is gone (wake fails: the reservation expires, the item stays queued and the board shows it); two boards fail over mid-grant (the lease: no double reservation); a queued item's braid is held, dropped or Done; `pace.json` unreadable (no gate, as 0135/A).
