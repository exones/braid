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
| 0135/A | Pace and slots, in shadow: the pace of every window, `braid pace`, the slot controller on the acting board, the machine setting `braid pace off\|shadow\|on`, `braid launch` asking for a slot and printing the would-be verdict, the decision log, the machine-wide thresholds for the pace and the pause | story, L | none |
| 0135/B | The pace on the board: mockups first (the pace bar per window, slots in use, the queue, a queued card, the programme order, a step-by-step walk-through of how the pacing slows and stops the work), the user approves them, then the bar, the slots and the shadow decisions on the board | story, M, ui | A |
| 0135/C | Speed, forecast and places (rewritten 2026-12-25): the real speed from the times the percent steps, the forecast at the reset as a range, the number of places by the forecast rule, a fresh reading asked from T3, the new panel; it only measures and shows; early to `main` | story, L, ui | A, B |
| 0135/L | Only items with recent work take a place (new 2026-12-25, from the live check of #808): work within 24 hours counts, quiet items are named apart; "Read again" shows the new reading at once; goes into `main` with #808 | story, L | C |
| 0135/J | A launch without a free place waits (new 2026-12-25): the check at `braid launch` and `braid queue --take`, the message when a place is free; only with `braid pace on` | story, L | C |
| 0135/D | The skills: when no place is free (rewritten 2026-12-25): what a coordinator and a PM do then | story, L | J |
| 0135/M | What holds a place once launches wait (new 2026-12-25, from the second live check of #808): an item keeps its place for 2 hours after its last work, an answer counts as work, work this computer can't see counts, the board says why an item is paused and when the places are overbooked; before the final PR | story, M | J |
| 0135/K | One order over Working and Queued (changed 2026-12-26): with too many at work, the lowest in Working go back after their step; the setting for who is lowest (started first, closest to done), the marks, the launch, a kept place between two strands | story, M | J, M |
| 0135/N | The page of one order over Working and Queued (new 2026-12-26): the setting in the usage panel, Working by programme and sorted by the rule, the marks, "N at work, M waiting", held braids dimmed in Queued; the pictures are approved | story, M, ui | K |
| 0135/E | Docs: Work at the pace of the usage | task, S | all |
| 0135/O | Skill text: a braid that goes back waits too (new 2026-12-26, clever-button-wx16): one sentence of the braid skill; before the final PR | task, L | K |
| 0135/P | A refused braid waits for a place, no go and refusal in turn (new 2026-12-26, from the review of the final PR): the take, the board and the launch agree on what needs a place | task, M | K |

**The spike first, then the re-plan** (the user, 2026-12-22: "First a spike to preventively find problems, hard cases of our approach"). 0135/F runs before any code; 0135/A depends on it. When its PR merges, the coordinator turns its proposed changes into changes to 0135/A to 0135/E (and any new strand) in one commit, logs why, and sends the amended plan to the PM for approval before 0135/A starts. The strands below already carry the settled model of 2026-12-22; the spike may change them further.

**Shadow first, early on `main`.** After 0135/B merges into the braid branch, the coordinator proposes an early PR of the braid branch into `main` (the user merges it, AGENTS.md), so the user's installed braid shows the pace and logs what it would queue while 0135/C is built. The gate ships in shadow; the user turns it on with `braid pace on` after watching. Decided by the user (2026-12-05, salty-button-6kjn).

B is apart from A because it starts with mockups the user reviews (a converge loop) while A's engine is plain code; C is apart from A because it is the step that changes behaviour (new braids wait), with its own failure modes, after the user has seen the shadow numbers.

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
1. **Pace per window, against the threshold** (amended after 0135/F: against the aim, S1). For each window: budget used = `usedPercent` ÷ the threshold (the `limits:` `session` or `weekly` value, 90 by default; with several projects on one provider, the lowest of theirs), time elapsed = 1 − (time to `resetsAt` ÷ `windowDurationMins`), and the **gap** = elapsed − budget used, in percentage points. The bar's full length is the threshold, not 100%: on pace the window reaches its threshold no earlier than its reset, so on-pace work never meets the pause. A window with no reset or no length shown, or a provider T3 cannot measure, has no pace and its provider's slots stay where they are (never a pause, as `unknown` limits today). Why points and not a ratio: a ratio swings wildly early in a window (5% used at 1% elapsed reads 5x); points stay small.
2. **The tighter window wins.** A provider's gap is the lowest gap among the windows that apply to the models in use (`SCOPED_WINDOWS`), so a 5-hour session over pace slows a provider whose week is fine.
3. **Bands** (settings, defaults): under pace gap > +5; on pace −5 to +5 (the dead band: no change); over pace < −5; **considerably over** < −15; **wildly under** > +20.
4. **Slots, by feedback, no fixed ceiling** (amended after 0135/F: S2 and S3). Per provider account, a number of slots: agents of the slotted roles allowed to run at once. The acting board moves it at most once every 15 minutes: +1 under pace, +2 wildly under, −1 over, straight to 1 considerably over, unchanged on pace. Floor 1 (only the threshold pause goes to 0). No fixed ceiling, but it never rises more than one above the slots in use, so unused slots don't pile up overnight and release a burst in the morning. It starts at the slots in use (at least 1). The reading lags (T3 refreshes its caches every few minutes and an agent's usage shows over its run), so slow steps plus the dead band are the hysteresis. No cost model: 0132's spend per agent may explain the numbers later, it doesn't drive them.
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

**Amended after the spike 0135/F** (2026-12-22, the coordinator, from [the spike's report](F-hard-cases-of-the-pacing-design/report.md); case numbers refer to it). Measured there: readings older than 10 minutes 64% of the time; on-pace work with the dead band on the threshold reaches it in 29 of 40 simulated weeks; workers and reviewers are 50% of the Claude tokens (coordinators 23%, PMs 19%); a reading fell 71% to 0% with no reset (2026-12-22 01:28Z). These win over decisions 1 to 17 where they differ:
- **S1. An aim below the threshold** (case 19). The pace aims at `aim`, by default the threshold minus 5 points (budget used = `usedPercent` ÷ the aim); the bar ends at the aim. With it, 4 of 40 simulated weeks reach the threshold instead of 29, for about 6 points of the week left unused.
- **S2. One move per new reading** (case 1). A slot move needs a reading newer than the last move's, as well as the 15 minutes. The pace has its own staleness, `pace-stale` (default 60 minutes); the pause's 10 minutes stay for the pause. A reading older than `pace-stale` reads as no pace: the slots stay.
- **S3. Slots decay, and pause** (cases 14, 18). On or under pace, slots above in use + 1 come down to in use + 1. No move while the provider is paused for its limit; after a resume, the slots start from in use.
- **S4. A passed reset is a new window** (case 2). A window whose `resetsAt` has passed reads elapsed 0 and used 0 until T3 refreshes, never +100. A downward jump with the same reset (the 71% to 0% drop) is logged as `reading-drop`.
- **S5. A short window slows, never speeds** (case 15). A window shorter than a day (codex's 5 hours) sets the provider's gap only when it is over pace.
- **S6. Reservations and the in-use count** (cases 6, 13). A reservation also ends when the asking thread is idle with no `--child` recorded since the grant; the log has `granted` and `child-recorded`. `pace.json` keeps the time of its in-use count; a launch that finds it older than two board ticks grants and logs `in-use unknown`.
- **S7. The launch's order of checks** (case 8): limits (exit 3), then holds and 0171's line refusal, then the pace (exit 4).
- **S8. Lost threads and waits** (cases 7, 10, 14). A queue entry follows its braid's fresh session after a hand-off; a wake T3 refuses drops the entry and tells the coordinator or the PM; an item whose reservation expired twice goes behind the next one, keeping its wait. Time under a provider-limit pause doesn't count toward `max-wait`. A grant by age is logged `served-by-age`; an item that waits twice `max-wait` shows in Needs You.
- **S9. Two words for two waits** (case 8): "waiting for the PM" (0171's line) and "waiting for a slot" (the pace queue); never "queued" for both.
- **S10. Room counts a starting braid** (case 11). `braid pace room` counts a braid started in the last hour with no worker yet as holding a slot of its worker's provider; the skills read programme slots (0171) first, then room.
- **S11. What `braid pace` and the board show** (cases 12, 13, 16, 17): the reading's age ("frozen" past `pace-stale`), the threshold that sets the aim (machine-wide since the user's point 1), each waiting item's provider and band, the oldest wait, and, with tracing on, the share of tokens spent by roles without a slot.

**Answered by the user** (0135/F's Q1 to Q5, all as recommended: the user, 2026-12-22, muddy-cloud-11oy A; the briefs mark where each applies with "(Qn)"):
- Q1 (two machines, case 5: each machine's floor of one slot plus the unslotted roles reaches the threshold in every simulated two-machine week, about 35 hours early): a machine setting `floor 0|1`.
- Q2 (a reviewers' provider far over pace, case 3): accept it; the user moves the role by hand, with a Needs You when finishing work has waited on one provider longer than `max-wait`.
- Q3 (parallel strands against the programmes' rank, case 9): finishing first everywhere, then programme rank, then continuing before starting inside a programme.
- Q4 (thresholds that differ across projects, case 17): one machine-wide threshold, defaulting to the lowest; widened by the user's point 1 below to the pause too.
- Q5 (where the ranked list of programmes lives): a `rank:` number in each programme's plan file on `pm/<slug>`, shared through Git, a new programme at the bottom.

**Decided by the user, binding** (2026-12-22, salty-rabbit-02vn A: the whole plan approved, with two points):
1. **Provider limits are per machine, not per project** ("if Claude is at 1% left, it's for everyone"). The threshold of each window kind (`session`, `weekly`; `monthly` takes `session`) is one machine-wide setting in `~/.braid/limits.json`, read by every project's board and CLI for both the pace (its aim is this threshold minus 5, S1) and the provider-limit pause. `BRAID.md`'s per-project `limits:` `session` and `weekly` no longer decide it. The pause's behaviour (0064, 0074) is unchanged; only where its threshold comes from changes.
   - Decided at planning (the coordinator): **existing keys are read once as the starting value.** When `~/.braid/limits.json` doesn't exist, the first braid command that needs a threshold writes it from the lowest `session` and `weekly` among the projects in `~/.braid/projects.json` (both forms, `3% left` and the old percent used; the default 10% left where none sets one). From then on those two keys are ignored: they still parse and a `BRAID.md` with them still loads, and `braid limits` prints one note naming each project whose key differs from the machine value. Set it with `braid limits set session|weekly "<n>% left"`; `braid limits` shows the machine values and where they came from. The other `limits:` keys (`buffer`, `stale`, `resumeGap`, `handoff-context`, `border-reset-context` and the rest) stay per project. Why seed rather than ignore: a user who set `3% left` keeps it without a step, and nothing pauses earlier or later on the day of the upgrade. braid's own `BRAID.md` keeps its `weekly: 3% left` (its edits are the user's, AGENTS.md); the final PR says it is now only the seed.
2. **The user sees plainly how the pacing slows and stops the work:** the table "What happens when" below, and 0135/B's mockups walk through it step by step.

**What happens when** (the plan as built, with the defaults; the gate is `shadow` until the user turns it `on`):

| When | What braid does | What you see | What you can do |
| --- | --- | --- | --- |
| Under pace (usage behind the clock by more than 5 points) | Slots grow by 1 per new reading (at most every 15 minutes), by 2 when wildly under (more than 20 points), never more than one above the agents running. New worker and reviewer launches start at once | The bar's marker short of the bar's end; slots rising | Nothing |
| On pace (within 5 points) | No change | The marker near the bar's end | Nothing |
| Over pace (ahead by more than 5 points) | Slots shrink by 1 per step. Running agents finish their run; fix rounds to existing workers go on. A new worker or reviewer launch with no free slot waits ("waiting for a slot"); when a slot frees, the board wakes the first in priority order (finishing before continuing before starting, then programme rank) and its thread launches. Coordinators, PMs, researchers, sprinters and checkers always run | The marker past the bar's end; the waiting cards with their place and wait; in `shadow` only "would wait" in the decisions | Rank the programmes; hold a braid you don't want started; or nothing |
| Far over (ahead by more than 15 points) | Slots straight to 1: one worker or reviewer at a time on that provider. On a second machine with `floor 0` (Q1): none | As above, one slot | Move a role to another provider in `BRAID.md` `models` (Q2) |
| A wait past `max-wait` (12 h) | The oldest waiting item goes first; past twice `max-wait` it shows in Needs You | The wait on the card; Needs You | Decide on that item |
| At the threshold (the machine's `% left`, 5 points past the aim) | The existing pause: the board pauses every agent on that provider at a clean point. Unchanged by 0135 | The pause as today; Needs You for a weekly window | Wait for the reset, or Resume now |
| The reset | The pause resumes as today. The new window reads used 0, elapsed 0; slots restart from the agents running and grow under pace | The bar full again | Nothing |
| No fresh reading (older than 60 minutes), no board running, or an unreadable `pace.json` | No pace: slots stay where they are; with no board every launch goes ahead and says so | "frozen" on the bar, or nothing | Nothing |
| A braid you held | Stays held: never granted, never released by the scheduler; back at its place with its wait when you release it | Held, never "waiting for a slot" | Release it when you want |
| `braid pace shadow` (the default) | Computes, shows and logs what it would do; nothing waits | The bar and the would-be decisions | `braid pace on` after watching |
| `braid pace on` | The waits above happen | As above | `braid pace shadow` or `off` at any time |
| `braid pace off` | Nothing computed, shown or gated: braid as before 0135. The threshold pause stays in every mode | No pace bar | `braid pace shadow` to see it again |

**Amended by the user, 2026-12-24** (brown-camel-rgqx A, and the PM's bright-monkey-kbn5 A; this wins over everything above where they differ):
- **The pace holds back braids, not launches.** Over pace no braid leaves the line; braids in Working finish, and their workers, reviewers and fix rounds never wait. Why (the user): many braids sharing few agents all get slow; few that finish deliver more.
- **One priority order over Working and Queued**, per programme. A braid keeps its place when it is taken and can be dragged in either lane. The user or the PM can send a started braid back to the queue by hand; it then waits like a new one.
- **Not built:** the launch queue with its reservations, wakes and exit 4 (decisions 5, 6, 8 to 13, S6 to S10 where they speak of it), aging and `max-wait` (decision 12), the ranked list of programmes (decision 11, Q3, Q5), `braid pace room` (decision 14, S10). The programme's `limit` stays the cap on braids at once.
- **Later, only if the measurements show the need:** moving the lowest braid back to the queue by itself, and a cap on workers. The slot moves and launch verdicts stay in the log, unseen, as evidence for that choice.
- **Before 0135/C launches** (the coordinator, from the shadow log; leftovers 2026-12-23-7mc9 and -j47u): a few plain lines to the user through the PM: which braids would have waited and for how long; how much of the usage came from coordinators and PMs, and whether that share falls in hours with few workers; and so whether holding back new braids can hold the pace at all. Known on 2026-12-23: roles other than workers and reviewers spent 76% of the tokens in 24 hours, and launches "would queue" with the week 29 points under pace, because the slots rise slowly. Nothing is switched on before the user has seen this.

**What happens when, from 2026-12-24** (replaces the table above; the mode is `shadow` until the user turns it `on`):

| When | What braid does | What you can do |
| --- | --- | --- |
| Under or on pace | New braids start from the line in order, up to the programme's limit | Drag to change the order |
| Over pace (more than 5 points ahead of the clock) | No braid leaves the line, and the take says why. Braids in Working finish | Send a braid back to the queue, or start one by name |
| The pace is back | The PM gets one message and takes the next in the order | Nothing |
| At the limit's threshold | The existing pause of all agents on that provider, unchanged | Wait for the reset, or Resume now |
| No fresh reading, or no readable pace | Nothing is held back, and the take says so | Nothing |
| A braid you held | Stays held; the pace never lifts or sets a hold | Release it when you want |
| `shadow` / `off` | Only shows and logs what it would do / nothing at all | `braid pace on` after seeing the measurements |

**Amended by the user, 2026-12-25** (sleepy-tiger-qfi2 A, "1, 2, 3 all A"; this wins over everything above where they differ; the measurements and reasons: [plan-change-2026-12-25.md](plan-change-2026-12-25.md)):
- **The rule is the forecast.** The only question is whether the usage lasts until the reset at the present speed, aiming at about 95% used. The speed comes from the times at which the provider's percent steps, never from tokens, and is shown as a range. This replaces the gap, the bands and the slots (decisions 1 to 5, S1 to S5).
- **Places, not slots.** A place is one story or strand from its first worker's launch until its PR is merged, closed or waits only for the user; its reviews, fixes and CI use the same place. The whole forecast above 95%: one place fewer. Its middle under 90%, its whole range under 95% and every place in use most of the time: one more. Otherwise no change, however long. At least 4 hours between changes; 1 to 4 places; all of it settings.
- **The next strand of a running braid waits for a free place too.** This replaces the first point of 2026-12-24. Reviews, fix rounds, coordinators, PMs and anything running never wait. No separate queue of launches: a refused launch puts the braid back in its programme's line.
- **A free place goes** to a started braid before a new one, and to the programme with fewer places in use.
- **braid asks T3 for a fresh reading** when the last is older than 15 minutes, with a sign-in that can only read and lasts 5 minutes.
- **Order:** 0135/C, J, D, K, E. After 0135/C the coordinator proposes an early PR into `main`, so its forecast can be compared with the PM's hand log before anything waits. The user turns the rule on after seeing that. It is judged by where the full week from 2026-12-31 to 2027-01-07 ends: close to 95%, without reaching the pause at 98%.

**Amended by the user, 2026-12-26** (noisy-lantern-m34n, B; built by 0135/K and 0135/N; this replaces the one order over Working and Queued of 2026-12-24): with more braids at work than places, as many of the lowest in Working as there are too many go back to the front of the queue after their step, and all others go on. A setting per computer says who is lowest: started first (the default) or closest to done. Each lane counts from 1. "My order", dragged by the user, is an idea for later.

**Amended by the user, 2026-12-25** (golden-donkey-gf5d; built by 0135/M): a started item that nobody has worked on for 2 hours lets its place go, and a new one may start. When its answer comes it goes on at once, without waiting, so for a while more items can be at work than there are places ("a bit overbooked"); nothing new starts until the count is under the number again. The answer counts as work.

**What happens when, from 2026-12-25** (replaces both tables above; the mode is `shadow` until the user turns it `on`):

| When | What braid does | What you can do |
| --- | --- | --- |
| The usage lasts until the reset, close to 95% | Nothing changes, however long | Nothing |
| At this speed 95% is reached before the reset | One place fewer, at most every 4 hours. What runs goes on; the next story or strand waits for a free place | Start one by name anyway |
| More than 10% would be left, and every place was in use | One place more, up to 4 | Nothing |
| A place becomes free | The PM whose turn it is gets one message; a started braid goes before a new one | Drag to change the order |
| At the limit's threshold | The existing pause of all agents on that provider, unchanged | Wait for the reset, or Resume now |
| No fresh reading | braid asks T3 for one; until it comes the places stay | Read again |
| A reset or a restart of the board | The number of places stays; the speed is measured anew after a reset | Nothing |
| Nobody has worked on an item for 2 hours, for example because it waits for your answer | Its place is free for another; the board says why it is paused | Answer: it goes on at once, even when the places are full |
| A braid you held | Stays held | Release it when you want |
| `shadow` / `off` | Only measures and shows / nothing at all | `braid pace on` |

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
- Tokens or prices in the speed or the forecast; 0132's metrics only explain them.
- Changing how the threshold pause and resume work (0064, 0074): only where their threshold is read from changes (the user's point 1); the fast lane's cap of three sprinters per PM.

## Completion

- [x] `braid pace` and the board show the speed as a range, the speed that lasts until the reset, the forecast at the reset, and the places with what takes them, in plain words
  Proof: 0135/C's verified section; at Finish, both on the user's machine at the same minute, the used percent matching T3's own usage panel.
- [x] The number of places follows only the forecast rule of 2026-12-25
  Proof: 0135/C's rule tests; the decision log of at least 24 hours on the user's machine beside the PM's hand log, each difference explained.
- [x] An old reading is refreshed by braid itself, with a read-only sign-in whose token appears nowhere
  Proof: 0135/C's tests against a fake T3; the PM's live check with T3 left unused for an hour.
- [x] With `braid pace on` and no free place, no new story or strand starts and its braid waits in the line; reviews, fixes and running work go on; a held braid is never started
  Proof: 0135/J's verified section; the PM's live check.
- [x] With the pace on and too many at work, exactly as many of the lowest go back after their step, and no other. Who is lowest follows the setting, and Working is sorted by it
  Proof: 0135/K's gate and count tests, 0135/N's board tests and screenshots; at Finish, the rule changed on the user's board and Working sorted by it.
- [x] The skills of the PM and the coordinator say what to do when no place is free
  Proof: 0135/D's verified section and its skill diff.
- [x] Every start held back is in the decision log, and the board says why the line waits
  Proof: 0135/J's log and board tests.
- [x] Each window kind's threshold is one machine-wide setting, used by the pace and the pause in every project; `BRAID.md`'s `session` and `weekly` keys only seed it once, and a `BRAID.md` with them still loads
  Proof: 0135/A's threshold tests (seeded from the lowest of two projects, a later key edit ignored with its note, the pause reading the machine value over a project's own); at Finish, `braid limits` in two projects on the user's machine showing the same thresholds.
- [x] The docs say how the speed and the forecast are measured, what waits and what never does, how the order works, how to turn the rule on and read the log, with the "What happens when" table of 2026-12-25
  Proof: 0135/E's report lists each doc checked.

## Working at the end

The board shows how fast the week's usage goes and whether it lasts until the reset. With the user away for a day:
- when it would not last, fewer stories and strands start, and what runs is finished;
- when much would be left and every place is in use, one more may start;
- finished work lands through the day rather than at once;
- a user-held braid stays held throughout.

`braid pace` says the same, and the decision log answers why each braid waited.

Expected size: about 4,500 lines, about 3,000 of them built by 2026-12-24.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

**Trial until 2027-01-01** (the user, 2026-12-25), only for what is really local. The coordinator decides, logs (`Decided:`) and goes on when all of this holds: it concerns only this braid's own files, it is easily undone, and the goal and every Completion box stay as strong as they are. Examples: a strand larger than expected without new scope, the order or split of strands, an added small fix strand, the inner shape of the code, another proof that shows the same thing at least as well. Everything else is asked as before, through the PM: stored data (optional new fields too), security, anything outside this braid, a changed format or command, and a still blocking review after two fix rounds. When unsure: ask.

The PM's points for 0135 (2026-12-25): tell the PM, without waiting, when 0135/J is merged into the braid's branch; stop and ask the PM before anything turns the pace on for real.
