---
id: '0135'
title: "Work at the pace of the usage"
status: Working
labels: ["kind:goal"]
dependencies: ['0132']
related: ['0132', '0064', '0074', '0134', '0086', '0115', '0011', '0171']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine. The system itself keeps the work on pace with the providers' usage windows. It starts more agents when usage is under pace and fewer when it is over pace, and it finishes work already in flight before it starts new work. The user no longer watches usage, the work never hits a hard stop at a limit or a long wait for a reset, and new things arrive steadily (a few a day) instead of in bursts.

The user, 2026-12-05 (ideas 2026-12-05-dlul and 2026-12-05-5vo2):

- **Why:** it takes pressure off the human. The system oversees usage and keeps the work steady. Ten parallel threads eat a window and then land nearly all at once; steady pace gives two or three deliveries a day and no sudden cognitive load.
- **The lever is the pace of spending, and finishing comes first.** It is not a cap on PRs waiting for review.
- **The picture is T3's pace bar.** For each window, the bar of usage left shrinks from right to left as tokens are spent, and a marker moves left with the time left. "On pace" means the marker is at or left of the bar's end. Under pace there is room to start more; when the marker passes the bar's end, the system slows down.
- **Held is not queued.** An item the user (or the PM for the user) held or parked is the user's decision ("not now", "not decided yet"). The scheduler never lifts that hold and never sets one. An item waiting only for room in the window is *queued*, a different state the scheduler owns.
- **Priority decides what runs.** With several programmes, several braids in each and several agents in each braid, something must decide what starts and what waits: a priority list kept up to date, so this stays automatic instead of asking the user each time.
- **No item waits forever.** Queued items must not sit at the end of the queue indefinitely (an SLA or aging).
- **The decisions are logged,** probably in the metrics database from 0132, so the user can see why something waits and the rule can be tuned.
- **No fixed limits.** The user, on the outline: a fixed limit defeats the adaptive idea. Wildly under pace, many things can run; considerably over pace, almost everything stops down to one worker until the pace comes back. (To consider, not binding in detail.)
- **Keep it simple.** Something sensible that can be built in reasonable time and shows results, not an elaborate scheduler.

## Today

- **Pace data exists.** `braid limits` reads each provider's windows: the used share, the threshold and the reset time (Claude weekly, Codex 5-hour and weekly, Cursor monthly). The board pauses a provider's agents at the threshold and asks the PM to resume after the reset (0064, 0074). This is the hard stop the goal removes from the normal path; it stays as the safety net.
- **Holds exist.** `braid pause --hold` (user or PM, with their words) and the provider-limit pause (the board's) are recorded in `.braid/pauses.json`. The board shows them in a Held lane (0086).
- **Concurrency is a fixed number.** It is the PM's `limit` (braids at once), set by the user. Inside a braid the coordinator launches strands one by one or in waves, and the PM runs sprinters beside the limit (at most 3).
- **Every agent that does work starts through `braid launch`** (worker, reviewer, researcher, sprinter, checker by `delegate_task` from a recorded launch). It is the one gate point; slicing rule 7: shape it once.
- **0132 (Metrics)** brings the trace database (`~/.braid/trace.sqlite`), per-call usage, and in 0132/B effective usage per role and braid. Spend rate per running agent comes from there.
- **Measured at planning (2026-12-05 11:23, `braid limits` and T3's caches):** every window in T3's caches carries `usedPercent`, `resetsAt` and `windowDurationMins` (Claude_Everix weekly 10080 min; codex session 300 min and weekly 10080 min; cursor monthly 44640 min), so the elapsed share of each window, and with it the pace, is computable today with no new source. On the scale of this plan (used share of the 90% threshold against the elapsed share): Claude_Everix weekly 36.7% of the budget used at 31.7% of the week (5 points over), codex weekly 23.3% at 30.7% (7 points under), cursor's Cursor Models pool 35.3% at 6.7% of the month (28 points over: at that rate the reviewers' pool reaches its threshold around 9 December).
- **One board already acts per provider account** (0074/B): a lease in `~/.braid/acting/provider-<instanceId>.json`, held by one of the boards running on the machine, which serves every project of `~/.braid/projects.json`. It already finds each braid's agents on a provider from its T3 snapshot to pause them (`src/board/steer.ts` `targetsOf`, `src/board/stop.ts`). inferred: the same read counts the running agents per provider; 0135/A confirms it.

## Plan

| Strand | What | Kind, tier | Needs |
| --- | --- | --- | --- |
| 0135/F | Hard cases of the pacing design: a spike that attacks this design before any code (lagging and jumping readings, resets mid-run, several providers, two machines, lost reservations and threads, holds and the two queues, parallel strands, aging against rank, the PM's `limit`, usage by roles without a slot, T3 blind, the threshold pause, windows of different lengths, what the user sees), with a replay of the controller over the recorded history; report only | spike, M | none |
| 0135/A | Pace and slots, in shadow: the pace of every window, `braid pace`, the slot controller on the acting board, the machine setting `braid pace off\|shadow\|on`, `braid launch` asking for a slot and printing the would-be verdict, the decision log | story, L | none |
| 0135/B | The pace on the board: mockups first (the pace bar per window, slots in use, the queue, a queued card, the programme order), the user approves them, then the bar, the slots and the shadow decisions on the board | story, M, ui | A |
| 0135/C | The gate: queued launches, priority and aging: with `braid pace on`, a launch with no free slot is queued (exit code 4), the board ranks the queue, reserves a freed slot for the first item and wakes the thread that asked; held and queued kept apart; programme rank; the maximum wait | story, L | A, B |
| 0135/D | Room for new braids, and the skills: `braid pace room` for the PM, braid-pm's fixed `limit` gives way to it, braid and braid-pm learn the queued exit and the wake | story, L | C |
| 0135/E | Docs: Work at the pace of the usage | task, S | all |

**The spike first, then the re-plan** (the user, 2026-12-22: "First a spike to preventively find problems, hard cases of our approach"). 0135/F runs before any code; 0135/A depends on it. When its PR merges, the coordinator turns its proposed changes into changes to 0135/A to 0135/E (and any new strand) in one commit, logs why, and sends the amended plan to the PM for approval before 0135/A starts. The strands below already carry the settled model of 2026-12-22; the spike may change them further.

**Shadow first, early on `main`.** After 0135/B merges into the braid branch, the coordinator proposes an early PR of the braid branch into `main` (the user merges it, AGENTS.md), so the user's installed braid shows the pace and logs what it would queue while 0135/C is built. The gate ships in shadow; the user turns it on with `braid pace on` after watching. Decided by the user (2026-12-05, salty-button-6kjn).

B is apart from A because it starts with mockups the user reviews (a converge loop) while A's engine is plain code; C is apart from A because it is the step that changes behaviour (launches wait), with its own failure modes, after the user has seen the shadow numbers.

## Already decided

**Decided by the user, binding** (2026-12-05, ideas 2026-12-05-dlul and 2026-12-05-5vo2, and the PM's launch message):
- It takes pressure off the human: no hard stops and no long waits for usage; deliver steadily and favour finishing. The lever is the pace of spending, not a cap on PRs waiting for review.
- The picture is T3's pace bar: usage left shrinks from right to left, a marker moves with the time left; on pace is the marker at or left of the bar's end.
- Held (the user's or PM's decision) and queued (the scheduler's, waiting for room) are different states. The scheduler never lifts or sets a hold, and never undoes the user's hold.
- A priority order decides what starts, so it stays automatic; no item sits at the end of the queue forever.
- The scheduler's decisions are logged.
- No fixed limits: wildly under pace many things can run; considerably over pace almost everything stops down to one worker until the pace is back.
- Not overcomplicated: sensible, buildable in reasonable time, showing results.

**Decided by the user, binding** (2026-12-22, funny-potato-ec12, A to all, the settled model; they win over the planning decisions below where these differ):
- **Two machines on the same accounts:** each machine reads the same usage percentage and keeps its own slots; the pace keeps both in check. No coordination between machines.
- **Only workers and reviewers take a slot.** Coordinators, PMs, sprinters and checkers always run (researchers too: they are not workers or reviewers).
- **When slots are short:** one ranked list of programmes across all projects, set by the user on the board, with braid order inside each programme; aging, so nothing waits forever; a new programme starts at the bottom.
- **Parallel strands:** each strand's worker takes its own slot, with no cap per braid.

Also decided by the user, 2026-12-22: pacing is on the usage percentage alone, with no calibration of what each token kind costs (quick-potato-qxsl, A). No older braid versions run anywhere; data braid already wrote must still load (AGENTS.md, "upgrade").

**Decided at planning** (the coordinator, under the PM-run line; each can be changed by a setting or a later braid; amended 2026-12-22 to the settled model where marked):
1. **Pace per window, against the threshold.** For each window: budget used = `usedPercent` ÷ the threshold (the `limits:` `session` or `weekly` value, 90 by default; with several projects on one provider, the lowest of theirs), time elapsed = 1 − (time to `resetsAt` ÷ `windowDurationMins`), and the **gap** = elapsed − budget used, in percentage points. The bar's full length is the threshold, not 100%: on pace the window reaches its threshold no earlier than its reset, so on-pace work never meets the pause. A window with no reset or no length shown, or a provider T3 cannot measure, has no pace and its provider's slots stay where they are (never a pause, as `unknown` limits today). Why points and not a ratio: a ratio swings wildly early in a window (5% used at 1% elapsed reads 5x); points stay small.
2. **The tighter window wins.** A provider's gap is the lowest gap among the windows that apply to the models in use (`SCOPED_WINDOWS`), so a 5-hour session over pace slows a provider whose week is fine.
3. **Bands** (settings, defaults): under pace gap > +5; on pace −5 to +5 (the dead band: no change); over pace < −5; **considerably over** < −15; **wildly under** > +20.
4. **Slots, by feedback, no fixed ceiling.** Per provider account, a number of slots: agents of the slotted roles allowed to run at once. The acting board moves it at most once every 15 minutes: +1 under pace, +2 wildly under, −1 over, straight to 1 considerably over, unchanged on pace. Floor 1 (only the threshold pause goes to 0). No fixed ceiling, but it never rises more than one above the slots in use, so unused slots don't pile up overnight and release a burst in the morning. It starts at the slots in use (at least 1). The reading lags (T3 refreshes its caches every few minutes and an agent's usage shows over its run), so slow steps plus the dead band are the hysteresis. No cost model: 0132's spend per agent may explain the numbers later, it doesn't drive them.
5. **What takes a slot:** a worker or a reviewer launched with `braid launch` (a sprinter's worker included), counted while its T3 thread works, plus a reservation from the grant until the thread is seen working (expires after 20 minutes). Not slotted (amended 2026-12-22, the settled model): researchers, coordinators, PMs, sprinters themselves, checkers and steering threads: they mostly wait, their usage still moves the pace, and their activity follows the slotted work. A slot is the same for every role; a cheap provider shows as under pace and gets more slots, so no per-role weight is needed.
6. **Launches are gated, nothing is preempted.** Over pace, running agents finish their run; the slots shrink and new launches wait. Fix rounds sent to an existing worker (`t3_thread_send`) are not launches and are never gated: finishing goes on. The threshold pause (0064, 0074) stays as the safety net, unchanged.
7. **One scheduler per machine, its state per provider account.** The state (settings, slots, reservations, queue, programme order) lives in one per-machine file `~/.braid/pace.json`, written under a lock like the acting leases; the board holding a provider's acting lease runs that provider's controller and grants; `braid launch` in any project reads and writes the same file. Why: usage is per account, shared by every project and programme on the machine, and the acting lease already picks one board per account. Slots are counted per provider account only: there are no slots per project, programme, braid or role, and one machine has one `pace.json`. Two machines on the same accounts each keep their own slots and read the same percentage (the settled model); 0135/F tests how the two loops behave together.
8. **No board, no gate.** With no acting board for the provider (no lease or a stale one), or with an unreadable `pace.json`, `braid launch` grants and says so in one line: the scheduler can delay work, never block it.
9. **Who launches a queued item: the thread that asked.** `braid launch` with no free slot (gate on) records the item as queued with its `--thread`, prints its place and exits 4; the thread ends its turn. When a slot frees, the acting board reserves it for the first item in line and wakes that thread (a `Wake:` notice through the board's one-message-per-window gate); its `braid launch` again takes the reservation. The board never launches an agent itself: a delegate child belongs to the thread that starts it.
10. **The priority order:** (1) stage: *finishing* (a review or re-check of an open PR, a sprinter's worker), then *continuing* (the next strand of a braid already running), then *starting* (the first worker of a braid or story not yet started); (2) the programme's rank; (3) the braid's place in its programme: its place in the plan's queue line (0171), then the plan's row order; (4) the strand's `order`. A braid with no programme ranks after every programme.
11. **Programme rank** (amended 2026-12-22, the settled model): one ranked list of programmes across all projects, set by the user on the board (and with `braid pace rank <project>/<slug> …`); a new programme starts at the bottom, in the order the scheduler first saw it. Where the list lives when two machines each keep their own slots is an open question for 0135/F.
12. **The maximum wait gives the SLA:** a queued item that has waited longer than `max-wait` (default 12 hours, so a queued item starts the same day) goes before every item that hasn't, oldest first. Time held doesn't count as waiting. The board shows each queued item's wait.
13. **Held is never queued.** A queued item whose braid gets a hold (`braid pause --hold`, a programme hold) is skipped by the grants and shown only as held; when the hold lifts it is back at its place with the wait it had. The scheduler writes nothing to `.braid/pauses.json`. A provider-limit pause stays the board's third, existing kind.
14. **The PM's `limit` gives way to room.** The PM starts a new braid only when `braid pace room` says so: a slot free on the worker's provider and nothing queued there (amended 2026-12-22: the coordinator takes no slot; the room is for its first worker). The PM's programme slots stay 0171's (decision 3: Working braids, waits included; Queued and Held take none); `braid pace room` is a second check on top, and 0135/F settles how the two read together. The plan's `limit` field stays readable (old plans, a cap the user may still set), no longer the PM's default of 2.
15. **The machine setting:** `braid pace off|shadow|on` in `~/.braid/pace.json`, default `shadow` once 0135/A is installed: shadow computes, logs and shows everything and gates nothing; `on` gates; `off` neither computes nor shows. The bands, the step period, `max-wait` and the reservation time live there too, with the defaults above.
16. **Rate-limited subagents: nothing to set here.** The design gates launches and doesn't depend on what a running Claude subagent does at a rate limit (wait, how long, fail). A subagent waiting out a limit simply holds its slot until its run ends; staying on pace is what keeps it from happening, and the threshold pause stays the safety net. Claude Code 2.1.336 and 2.1.337 reportedly add a configurable maximum wait for rate-limited subagents and configurable background command timeouts. That comes from an unverified summary the PM passed on, 2026-12-05. Not checked: the local changelog cache ends at 2.1.332 (installed: 2.1.337), and T3 runs Claude agents through its own driver, where CLI settings may not apply. braid sets none of these in 0135. If a worker finds a subagent stuck on a limit while holding a slot, that becomes a leftover.
17. **The decision log** is a table added to 0132's trace database by migration 2, which adds a table and changes none of schema v1's (decided by the user, 2026-12-05, salty-button-6kjn; the PM tells 0132's coordinator at its go). It is written only when tracing is on; the live "why is it waiting" comes from `pace.json`, so it works with tracing off. one row per scheduler decision: time, provider, window that set the pace, gap and band, slots before and after, and per launch the item, role, stage, rank, the verdict (granted, queued, would-queue in shadow, reserved, expired) and the wait. Only numbers, ids, roles and labels, as 0132's privacy rule.

**Related braids:**
- Depends on 0132 (Metrics: what the work costs and how it flows, held after 0132/A, on `braid/0132-metrics-what-the-work-costs-and-how-it`): the decision log and the trace database's `limits` snapshots. 0135 starts after 0132 merges into `main`. 0132's schema v1 (at 0892387c) is its contract: 0135 adds, never changes, v1's tables.
- Supersedes the outline 0115 (The board paces work to the weekly usage limit, on `main`), decided by the user (2026-12-05, salty-button-6kjn): 0135 covers its pace and its "run the work accordingly", without its holds of running braids (the user: the scheduler never sets a hold); its "narrower changes when over pace" and per-braid spend (0132/E's) are not in 0135. The final PR records 0115 as superseded by 0135 (0135/E: 0115's brief and the roadmap).
- Related to 0134 (Sprinters belong to their programme, outline): both touch the board's programme view; 0134 merges first, and 0135/C ranks a sprinter's worker by the programme 0134 ties it to.
- Related to 0086 (Board lanes collapse, Held lane, Hold all, in progress): it owns holds and the Held lane; 0135 reads holds and never writes them. If 0086 is still open when 0135 starts, merge `main` in before 0135/B.
- Related to 0064 (The board watches provider limits) and 0074 (The board pauses and resumes reliably), Done: 0135 reuses their readings (`src/braids/limits.ts`) and the acting provider lease; their pause stays the safety net.
- Related to 0011 (Parallel independent strands, outline): parallel strands' workers each take a slot, with no cap per braid (the settled model), so the slots, not a fixed number, bound a wave.
- Related to 0171 (Waiting braids go back in the queue line, Done): its plan's queue line is the programme's line of braids (no slot); 0135's pace queue is a line of launches waiting for an agent slot. Two different queues on one board: 0135/F checks how they read together, and 0135/B names them apart. 0171's decision 3 defines a programme's slots in use; 0135's decision 14 reads with it (the PM's note on P55).

## Out of scope

- Choosing a cheaper model when over pace (noted for later).
- Narrower changes when over pace (0115's item 3).
- Stopping, pausing or holding running agents for pace; any write to holds.
- A cost model or forecast driving the slots; 0132's metrics only explain them.
- Changing the threshold pause and resume (0064, 0074) or the fast lane's cap of three sprinters per PM.

## Completion

- [ ] `braid pace` shows, per provider window, the budget used, the time elapsed, the gap, the band and the slots (in use, free, queued), and the board shows the same as T3's pace bar
  Proof: 0135/A and 0135/B's verified sections; at Finish, `braid pace` and the board on the user's machine at the same minute as T3's own usage panel, the numbers matching to a point.
- [ ] Slots follow the pace: they grow under pace with no fixed ceiling, hold on pace, shrink over pace, drop to 1 considerably over, never below 1 nor more than one above use
  Proof: 0135/A's controller tests on a fake clock and readings (each band, the dead band, the floor, the one-spare rule); and at least 24 hours of the shadow log on the user's machine with the slot moves and the gaps that caused them.
- [ ] With `braid pace on`, a launch with no free slot is queued and started later by its own thread, in priority order, none waiting longer than the maximum wait plus one free slot, and a held braid is never granted
  Proof: 0135/C's verified section: the queue tests (order, aging, held skipped and restored, reservation expiry, board restart keeps the queue, no board grants) and one live queued launch on the user's machine woken by the board.
- [ ] The PM starts a new braid only when `braid pace room` says there is room, and no fixed braid count remains in the skills
  Proof: 0135/D's verified section and its skill diff.
- [ ] Every scheduler decision is in the decision log, and the board says why a queued item waits
  Proof: 0135/A and 0135/C's log tests; at Finish, the log rows of the live queued launch, matched to the card's "queued · pace · Nth in line · waiting …".
- [ ] The docs say what the pace is, how slots and the queue work, how to turn the gate on, rank programmes and read the log
  Proof: 0135/E's report lists each doc checked.

## Working at the end

The board shows a pace bar per provider window with the current slots. With the user away for a day:
- the programmes run with the number of agents varying with the pace;
- nothing hits the threshold;
- finished work lands through the day rather than at once;
- a queued strand shows "queued · pace · 3rd in line · waiting 2 h";
- a user-held braid stays held throughout.

`braid pace` prints the same, and the decision log answers why each wait happened.

Expected size: about 2,800 lines in 30 files over four work strands and a docs strand.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
