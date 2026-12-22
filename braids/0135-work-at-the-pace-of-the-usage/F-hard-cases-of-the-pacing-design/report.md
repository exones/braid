# 0135/F: Hard cases of the pacing design

**Research: which hard cases make the planned pacing misbehave, and what must the plan change so it doesn't?** — answered (within the time box; the limits of the evidence are under "Unknowns")

**Answer:** The design's shape holds (pace per window, slots by feedback, a gate at `braid launch`, a ranked queue with aging), but as written it would likely (55–80%) not meet the goal "nothing hits the threshold" on this machine's history, for five reasons that each need a change before 0135/A: (1) the reading it steers by is unknown 64% of the time, because T3 refreshes its caches less often than the 10-minute staleness rule allows; (2) the dead band is centred on the threshold itself, so a week run "on pace" reaches the threshold before the reset in about 3 runs out of 4 (simulated); (3) two machines each keeping their own floor of one slot already spend more than the pace allows on this account; (4) a reviewers' provider far over pace (cursor's month, spent in its first week) holds back finishing while the workers' provider has room; (5) a reservation or a wake that goes nowhere (a failed `delegate_task`, a handed-off thread) blocks the head of the queue in 20-minute rounds. Cases (3) and (4), and the priority of parallel strands, touch the user's settled model and are questions for the user. The other cases hold with a parameter or a local change in one strand.

Confidence in the basis: **medium**. The readings, the role shares and the rates are measured on 16.6 days of one machine's trace. The closed-loop results come from a simulation that uses those measured rates but makes simple assumptions: demand never runs out, agents run independently, and no fix rounds are modelled. Two machines were simulated, not observed.

## What I did

- Read the braid's design (S1), the strand briefs (S2), and the code the cases run through (S3 to S11) at 161603248.
- Queried the trace database read-only (S12) with scripts under `run/`, and the T3 caches once for window lengths and ages (S13).
- Replayed the planned controller (decisions 1 to 5 as written) open loop over the recorded readings and agents: one machine, two machines, readings delayed and dropped, and variants (`run/replay.mjs`). Checked it first on a hand-made series with known answers (`run/check.json`).
- Simulated one week closed loop with the measured rates (`run/sim.mjs`, 40 seeds per variant).

### Readiness (expected next to measured)

| What | Expected (brief) | Measured (`run/readiness.json`, `run/replay-summary.json`) |
| --- | --- | --- |
| Period | since 2026-12-05 | 2026-12-05 23:00Z to 2026-12-22 13:20Z, 16.6 days |
| Claude_Everix `seven_day` snapshots | about 1,100 | 1,097; gaps p50 9.2 min, p90 40, p99 270, max 566 |
| codex `primary` / `secondary` | about 1,100 | 1,049 / 1,063; gaps p50 9.6, p90 58, max 398 |
| cursor three pools | about 1,100 each | 1,060 each; gaps p50 8.4, p90 45, max 563 |
| antigravity | not named | 717 per window from 2026-12-10; always 0% used; `3p-*` windows have no reset (717 of 717) |
| Window lengths (`windowDurationMins`) | in T3's caches | Claude weekly 10,080; codex 300 and 10,080; cursor 44,640 (kind `monthly`); antigravity 300 and 10,080. Read from the caches 2026-12-22 13:33Z, not stored in the trace |
| Calls with tokens | about 199,000 | 200,473 in all; 96,435 in the period, all with a thread |
| Providers with calls in the period | all | **Claude only.** The codex collector's last call is 2026-12-03 and the t3 collector's (cursor) 2026-12-11 |
| Thresholds used | 90 default | 90 for every window by default: decision 1 takes the lowest across projects, and one of the three projects has no `limits` key. Variant: weekly 97 (this repository's `3% left`) |
| Slotted agents in use | from T3's snapshot | Claude: workers and reviewers with a call in each 10-minute bucket (1,052 threads); cursor: reviewer threads from first to last sight (433); codex: none |

The replay was checked on a hand-made 10-hour window with a stale hole and a reset mid-way (`node run/replay.mjs --check`, exit 0). The check expects 83 unknown minutes, the slot moves 3→2→1 as the window goes over pace, and a +2 jump at the reset as written; with the reset fix that jump is gone. My first expected numbers were wrong by one reading (log, `Decided:` 2026-12-22): the check then failed, which shows it can fail.

## Base rates

- **The history ran a little over pace on average, with bursts.** The Claude weekly window rose 244 points in 399 hours, 14.7 points a day; the pace for a 90 threshold is 12.9 (`run/activity.json`). In both full weeks it reached the threshold before the reset: 96% before the resets of 2026-12-10 and 2026-12-17. The board's pause fired on 2026-12-10 and from 2026-12-16 21:23 to 2026-12-17 07:05 (S12, `events` kind `pause`/`resume`). The goal removes exactly this.
- **What a slot is worth.** On the Claude account, 62 points of the weekly window per billion effective tokens, weighted by the trace database's seeded prices (S5) (53 to 83 by day). A slotted agent-hour moves the window 0.16 points. The roles without a slot add 0.33 points an hour on average, which is 61% of the pace budget at 90. Slotted concurrency: p50 1, p90 4, max 17; mean 1.76. Measured: `run/activity.json` and the sums of `run/activity-buckets.csv`.
- **Runs.** Workers: active p50 1.0 h, p90 3.3 h, max 11.5 h; spanning p50 1.2 h, p90 16.6 h (fix rounds come hours later). Reviewers: active p50 0.2 h. Coordinators: active p50 2.2 h, p90 14 h; spanning p50 19 h. A worker spends p50 1.9 M effective tokens (0.12 points of the week), p90 9.2 M (0.6 points), max 40 M (2.5 points).

## The cases

Each case: what goes wrong, how likely, how it would show, the change to the plan, severity. Severity: **breaks the goal**, **costs usage or time**, **cosmetic**.

### 1. Readings that lag or jump

- **What goes wrong.** T3 refreshes a provider's cache at irregular times, and `limits.ts` reads a cache older than `stale` (10 min) as `unknown` (S3). Decision 1 says an unknown reading leaves the slots where they are. Meanwhile launches go on being granted against slots that may be hours old. Readings also jump:
  - Claude's whole-percent reading moves by up to 5 points between snapshots.
  - codex's 5-hour window moves by up to 29 points.
  - Twice a reading fell without a reset, 24 minutes apart. At 2026-12-22 01:28Z (a T3 check at 01:27:58), Claude's weekly went from 71% to 0% with the same `resetsAt`, and read 2% at 01:53. At 01:52Z, cursor's `autoPercentUsed` went from 95.3 to 79.4.
- **How likely.** Measured: unknown **64%** of the period for every provider (`run/readiness.json` `shareStale`, `run/replay-summary.json` `unknownShare` 0.641 Claude, 0.653 codex, 0.659 cursor). In the 10-minute buckets where agents worked, 58% had a stale reading (1,107 of 1,900; `run/activity.json`). At 13:33Z today the caches were 27 min (Claude), 13 (codex) and 20 (cursor) old. Part of the old snapshots are the collector, not T3: the collector runs on the board every 5 minutes and stores T3's own `checkedAt` (S4). So the gaps while the board ran are T3's. The busy-bucket figure counts only times when agents ran, so the machine was on. Two downward jumps without a reset in 16.6 days.
- **How it shows.** Not at all today. Under the design: slots that never move while the bar says "unknown", and launches granted or queued on an old number.
- **Change.** 0135/A:
  - The pace uses its own age limit, `pace-stale` (default 60 min), apart from the pause's `stale` (10 min), which stays as it is. In the replay, 60 min brings unknown from 64% to 32%. In the simulation it costs nothing measurable: the runs reaching the threshold went from 4 to 6 of 40 with the aim at 85, within noise.
  - The controller moves at most once per **new** reading as well as once per 15 minutes, so one old reading can't step the slots down four times.
  - A downward jump with the same reset is read as it comes (it is real room) and logged as a `reading-drop` decision row, so the board can say why the slots rose.
- **Severity: breaks the goal** as written: the controller is inert most of the time.

### 2. A window resetting mid-run

- **What goes wrong.** Once `resetsAt` has passed, `limits.ts` reads the usage as 0 (S3) until T3 refreshes. In decision 1's formula, elapsed is then past 1 and clamps to 1, so the gap reads **+100**: wildly under, +2 slots. The as-written replay makes exactly that move once, at 2026-12-10 06:00Z: slots 1→2 at the moment of the reset (`run/slots-Claude_Everix-asWritten.csv`). At the 2026-12-17 reset the cache was already older than 10 minutes (the reading before it is 523 minutes earlier), so the reading was unknown and nothing moved. Early resets happen too. codex's weekly window reset on 2026-12-12 and 2026-12-17, days before its `resetsAt`, and its reset date moved; the formula reads those right, because the new `resetsAt` gives a new window.
- **How likely.** Measured: T3's first reading after a reset came 5 to 523 min later (Claude 166 and 523 min; codex's 5-hour window 79 resets, median 70 min, the gap between the last snapshot before the reset and the first after it; `run/readiness.json` `resets`). With the 10-minute stale rule the exposure is at most 10 minutes per reset; with case 1's `pace-stale` of 60 it would be up to an hour, so up to four +2 moves. The one-spare rule caps them at in use + 1.
- **How it shows.** A short rise of the slots at each reset, and a burst of launches if work is queued.
- **Change.** 0135/A: a window whose `resetsAt` has passed reads as a new window, with elapsed 0 and used 0, so the gap is 0 until T3 refreshes. Checked in `run/check.json`: with the fix there is no wildly-under move. Add a test where the reading falls to 0 at a reset and the slots don't jump (A's listed failure mode, now with its cause).
- **Severity: costs usage or time** (more with case 1's change, which makes this fix necessary).

### 3. Several providers: the reviewers' provider over pace

- **What goes wrong.** Workers run on Claude and reviewers on cursor (this repository's `models`, S11). Cursor's monthly pool was 40% used 8% into its month on 2026-12-05, and a day of 103 reviews on 2026-12-06 took it from 40% to 75% (`run/bands.json`, S12). From then on, cursor's gap stayed between −87 and −27 for the rest of the period: considerably over, so 1 slot. Reviews run one at a time while Claude's workers, under pace or on pace, keep producing PRs. Finishing (decision 10's first stage) is held back by another provider's pace, and the reviews queue grows behind the PRs.
- **How likely.** Measured: in the replay, cursor sits at 1 slot the whole period and **423 of 433** reviewer launches would have queued (98%; `run/replay-summary.json`). For comparison, the same replay queues **990 of 1,052** Claude worker and reviewer launches (94%): the Claude account was over pace for most of its known readings too, so at that pace almost every launch on either provider would have waited. In practice the reviews moved to Claude from 2026-12-08: Claude reviewer threads start that day (21) and run at 16 to 78 a day after it (S12 `threads`). The user did by hand what the scheduler can't. Inferred: one reviewer slot (0.2 h each) can drain the 26 reviews a day, so the cost is waiting, not a stop. A monthly window that far behind recovers only at the rate time passes, 3.2 points a day: a 35-point deficit takes about 11 days at no use.
- **How it shows.** On the board: "queued · pace" on every review while the workers' provider shows room. In `braid pace`: cursor considerably over, Claude under.
- **Change.** The floor of 1 doesn't save a pool spent before pacing began; pacing from the first day of the month would have stopped the 2026-12-06 burst (inferred: +1 a period, capped at in use + 1). For the design, a question for the user (Q2): when a role's provider is considerably over and another provider is under pace, either let starting work on the other provider wait (finishing first, across providers; it would stop new starts for as long as the month stays over), let a role use a second model line, which is out of scope today ("Choosing a cheaper model when over pace"), or ask the user on the board to move the role. 0135/B shows each queued item's provider and band.
- **Severity: costs usage or time**: finishing slows, PRs pile up.

### 4. Long-running agents after the slots shrink

- **What goes wrong.** Nothing is preempted (decision 6). When the slots fall from many to 1, the running agents finish their runs. Fix rounds sent to a worker are not launches and run even when the slots are full.
- **How likely.** Measured: peak concurrency 17 slotted agents (`run/activity.json`). A worker's whole run is p90 0.6 points of the week and at most 2.5. Inferred overshoot after a cut from 17 to 1: 16 agents × 0.16 points an hour × about 1.5 hours left ≈ 4 points. Fix rounds: workers span p90 16.6 h against 3.3 h active. In the replay, Claude has agents in use above its slots for 9,862 minutes (`minutesInUseAboveSlots`), mostly fix rounds and runs that began before a cut.
- **How it shows.** A gap that keeps falling for an hour or two after the slots drop; no surprise for the user, if the bar shows the agents in use next to the slots.
- **Change.** None to decision 6. The aim below the threshold (case 19) absorbs it. For a 5-hour window the same run is 30 times larger relative to the window (case 15).
- **Severity: costs usage or time** (small on a weekly window).

### 5. Two machines on the same accounts

- **What goes wrong.** Each machine reads the same percentage and keeps its own slots (settled model, point 1); each machine's acting board runs its own controller, since the provider lease is per machine (S6). Each has a floor of 1, so the account's floor is the number of machines. Both react to the same gap, so the steps add up: +2 or −2 a period for the pair.
- **How likely.**
  - Simulated (`run/sim.json`): with two machines, the week reaches the threshold in **40 of 40** runs, about 35 h before the reset (p50; p10 27 h, p90 42 h), and the slots never leave 1 per machine. The floor alone is already over the pace on this account. One slotted agent costs 0.16 points an hour plus its share of the unslotted load, against a pace of 0.54 an hour.
  - Aiming below the threshold doesn't help two machines (`twoMachinesAim80`: the same result).
  - Three machines reach it about 72 h early.
  - In the open-loop replay, two machines hold 2 slots at p50 where one machine holds 1.
  - Whether a second machine runs today is not in this machine's trace: assumed.
- **How it shows.** Not at all: each machine's board shows 1 slot and "considerably over", and the threshold pause still comes.
- **Change.** A question for the user (Q1), since it touches the settled model. Options:
  - (a) A machine setting `pace floor 0|1`, default 1. A second machine sets 0, so it starts nothing while the account is considerably over.
  - (b) A machine share: each machine paces against its share of the budget, set by the user.
  - (c) Accept it, and rely on the threshold pause when two machines run.

  Recommended: (a). It keeps "no coordination", is one setting, and gives "down to one worker" across both machines.
- **Severity: breaks the goal** whenever two machines run braid work at once.

### 6. Reservations that never become a running thread

- **What goes wrong.** `braid launch` prints the `delegate_task` input. The caller then creates the thread, and `braid launch --child` records it (S8). A grant makes a reservation (decision 5) that lives until the thread is seen working, or 20 minutes. If `delegate_task` fails, the thread never starts, or the caller ends its turn without delegating, the slot is held for 20 minutes. At 1 slot, the common case in the replay (p50), the whole provider waits.
- **How likely.** Not measurable from the trace: the `launch` events (2,141 in the period) don't tell a launch from its `--child` record, against 1,290 threads tied by launch (S12). Inferred: rare per launch but frequent per day (launch failures, refused settings, a provider instance disabled; `orchestrator_capabilities` lists disabled instances today).
- **How it shows.** A slot "in use" by nothing, for up to 20 minutes, with "reserved" in `braid pace`.
- **Change.** 0135/A:
  - A reservation also ends when the asking thread is seen idle with no `--child` record since the grant (from the same T3 snapshot the board reads).
  - The decision log records `granted` and `child-recorded` as a pair, so the share of lost reservations is measured in shadow before the gate goes on.
- **Severity: costs usage or time.**

### 7. A queued launch whose thread is gone

- **What goes wrong.** The wake goes to the `--thread` the launch named (decision 9), as one `t3 thread send` (S10). The thread may be archived or closed by then, ended by a fresh-session hand-off (a new thread id), or interrupted. The wake fails or lands in a thread that won't act on it. The reservation expires after 20 minutes and the item goes back to its place, which is still first. It is reserved and woken again, and so on: head-of-line blocking every 20 minutes. The item also counts toward aging, so it stays first.
- **How likely.** Measured: 18 `fresh-session` events in 16.6 days; coordinator threads span p50 19 h and p90 358 h (S12, `run/activity.json`). A queued item may wait up to `max-wait` (12 h), so a hand-off inside one wait is likely for a busy coordinator (inferred).
- **How it shows.** In the decision log as `reserved`/`expired` pairs repeating; on the board, as a provider with a free slot that nothing takes.
- **Change.** 0135/C:
  - The queue entry is the item's. A fresh-session hand-off moves its asking thread to the new one, the way the board's other records follow hand-offs.
  - A wake that T3 refuses (archived or missing thread) drops the entry at once and tells the braid's coordinator or PM through the existing request path.
  - An item whose reservation expired twice goes behind the next item, keeping its wait.
  - Add these to C's failure-mode tests.
- **Severity: costs usage or time** (the provider idles).

### 8. Holds and the two queues

- **What goes wrong.** Three paths:
  - (a) A hold while queued: skipped and restored (decision 13). That holds as written.
  - (b) After a hold's Go, 0171 puts a started braid at the front of the programme's line, and a worker launch on a braid in the line is refused (0171 decisions 4 and 8, S9). If the pace check ran before that refusal, the launch would join the pace queue, be woken, and then be refused by the line: a wasted reservation.
  - (c) A running reviewer of a held braid is stopped by the hold (0080/E stop, S7), which frees its slot. That holds.

  On the board, "Queued" (0171's lane: the braid waits for the PM) and "queued · pace" (a launch waits for a slot) mean two different waits.
- **How likely.** Inferred from the code: path (b) follows whenever a held braid with a queued launch is released. 26 holds in the period (S12).
- **How it shows.** Two "queued" words for different waits, and a wake that ends in a refusal.
- **Change.** 0135/C: the order in `braid launch` is the limits check (exit 3), then holds and 0171's line refusal, then the pace (exit 4). The pace only sees launches that may otherwise start. 0135/B: name the two "waiting for the PM" (line) and "waiting for a slot" (pace); never "queued" for both.
- **Severity: cosmetic**, plus (b)'s reservation.

### 9. Parallel strands of one braid

- **What goes wrong.** Each parallel strand's worker takes its own slot (settled model). In decision 10, stage comes before the programme's rank, and "continuing" (the next strand of a running braid) ranks above "starting". A braid with a wave of four strands puts four continuing items ahead of every other braid's start, in every programme, the top-ranked one included. With the slots this account allows (simulated mean 1.3 to 1.6 agents), one wave fills the provider for hours, and other programmes start only through aging (12 h).
- **How likely.** Measured: 314 new strands in the period. Not measured: how many ran as waves. Inferred: whenever a coordinator launches a wave on a provider at its pace.
- **How it shows.** One braid's strands all "running", other programmes' braids "queued · pace" for up to 12 h.
- **Change.** A question for the user (Q3), since the ranking was set by them. Recommended: finishing first across everything, then the programme's rank, then continuing before starting within a programme. Then a wide low-ranked braid can't hold back a top-ranked programme's start. Without the user's change, decision 10 stays.
- **Severity: costs usage or time** (priority inversion).

### 10. Aging against rank

- **What goes wrong.** When demand stays above what the pace allows, most queued items pass `max-wait`, and the order becomes oldest-first; rank then matters only among items younger than 12 hours.
- **How likely.** Measured demand on Claude: 700 slotted agent-hours in 16.6 days, 42 a day. Simulated supply at pace: 1.45 agents × 24 h ≈ 35 a day (`run/sim.json`, `oneMachine`). Demand runs about 20% over supply, so the queue grows by about 7 agent-hours a day if nothing else gives (inferred). Decision 14 (the PM starts braids only with room) limits starting, so the excess falls on continuing and finishing work, which is mostly aging-free if served fast. A low-ranked programme does not starve: aging serves it after 12 h (holds).
- **How it shows.** "waiting 11 h" on many cards; the user sees rank stop mattering.
- **Change.** None to the rule. 0135/B shows the queue's oldest wait next to the pace, and 0135/C logs when an item is served by age rather than rank, so the user can see if aging dominates. A `Needs you` when an item has waited twice `max-wait` (case 16).
- **Severity: cosmetic.**

### 11. The PM's `limit` against slots

- **What goes wrong.** 0171's programme slots count Working braids, waits included (S9). 0135's `braid pace room` asks for a free agent slot and an empty queue on the worker's provider (decision 14). A newly started braid's coordinator takes no agent slot while it plans. So right after the PM starts a braid, `room` still says room, and the PM can start several braids in a row before any of their first workers asks for a slot. Their coordinators then all spend, unslotted (coordinators are 22.9% of the tokens), and their first workers queue.
- **How likely.** Inferred from decision 14 and the measured spans: a coordinator plans for its first hour or more (active p50 2.2 h) before its first worker.
- **How it shows.** Several braids Working at once, each "waiting for a slot" for its first worker.
- **Change.** 0135/D: `braid pace room` counts a braid started in the last hour (or started and with no worker launched yet) as holding one slot of its worker's provider, until its first worker launches or the hour passes. The two counts read together: the PM starts a braid when both 0171's programme slots and `room` allow it. `room` never frees a programme slot, and the programme slots never grant an agent slot.
- **Severity: costs usage or time.**

### 12. Usage by roles without a slot

- **What goes wrong.** The slots gate only workers and reviewers. The rest of the spend follows the slotted work only in part: a PM's own long sessions and a coordinator's context run whether or not a worker does.
- **How likely.** Measured, Claude account, 2026-12-05 to 2026-12-22 (`run/roles.json`; shares add to the total, 16,072 M of 16,072 M raw tokens):

  | Role | Raw tokens | Effective (seeded prices) | Slot |
  | --- | --- | --- | --- |
  | worker | 39.7% | 33.2% | yes |
  | reviewer | 10.4% | 13.4% | yes |
  | coordinator | 22.9% | 25.2% | no |
  | pm | 18.6% | 18.2% | no |
  | checker | 3.6% | 4.1% | no |
  | unknown | 2.3% | 2.6% | no |
  | sprinter | 1.9% | 2.7% | no |
  | researcher | 0.6% | 0.7% | no |
  | **slotted** | **50.1%** | **46.5%** | |

  The unslotted roles add 0.33 points an hour on average: 61% of the pace budget at a 90 threshold. In the simulation, if that load is constant whatever runs, one machine averages 1.35 agents and still reaches the threshold in 33 of 40 runs; if it follows the slotted work, 1.53 agents and 27 of 40 (`run/sim.json`). The user's own chats: the Claude collector reads every local session (the `unknown` role is 2.3%), and the points per billion tokens stay steady by day (53 to 83), so untraced use (claude.ai, another machine) is small or steady (inferred). Cursor and codex shares can't be measured for the period (their collectors stopped).
- **How it shows.** Slots at 1 most of the time with few agents running, which looks like the scheduler being stingy.
- **Change.** The design holds by feedback: fewer slots make up for the unslotted spend. But the lever is half the spend, and the floor of 1 plus the unslotted load is about 0.49 points an hour against a pace of 0.54. 0135/A: `braid pace` shows the unslotted share when tracing is on, so the user sees why the slots are low. Whether coordinators and PMs should also slow when considerably over is "narrower changes when over pace", out of scope; I name it for later (For later items).
- **Severity: costs usage or time**; with case 19's fix it does not break the goal on one machine.

### 13. T3 not reporting, slow or down

- **What goes wrong.** Two inputs can be unknown at once:
  - The reading: stale, a window without `resetsAt` (antigravity's `3p-5h` and `3p-weekly` never show one: 717 of 717), or an unsupported provider.
  - The count of agents in use, which comes from T3's thread snapshot: `t3 thread list` took 50 s here and 131 s in another project (the brief).

  The tick then skips a move (A's failure mode). But `braid launch` must decide at once. If it compares with the board's last count in `pace.json` and that count is old, it grants or queues on a stale number. Also, cursor's windows are of kind `monthly`, and `limits.ts` reads every non-weekly kind as a session window. So a month takes the `session` threshold, which no doc says.
- **How likely.** Measured: the stale readings of case 1; antigravity's windows. The T3 timings are the brief's.
- **How it shows.** Not at all, or a launch queued while slots are free.
- **Change.** 0135/A:
  - `pace.json` stores the in-use count with its time. A launch that finds it older than two board ticks treats in-use as unknown: it grants, and logs `granted, in-use unknown` (fail-open, as decision 8).
  - A window with no reset has no pace, as decided. A provider whose every window lacks one shows "no pace" on the bar.
  - Name the `monthly` kind's threshold: `session`, as today, written in the docs (0135/E).
- **Severity: cosmetic** with the change; **costs usage** without it.

### 14. The threshold pause and the pace together

- **What goes wrong.** At the threshold the board stops the provider's agents and, after the reset, resumes them one every `resumeGap` (3 min). Resumed agents are not launches, so they run whatever the slots. Meanwhile queued items keep aging: a provider-limit pause is not a hold, so decision 12 counts its time as waiting. After a 10-hour pause (measured: 2026-12-16 21:23 to 2026-12-17 07:05), every queued item can be past `max-wait`, and rank is gone for the morning. At the reset, the as-written gap of +100 (case 2) adds slots just as the resumed agents return.
- **How likely.** Measured: the pause fired in both full weeks before 0135. With 0135 and case 19's aim it should be rare (4 of 40 simulated weeks).
- **How it shows.** After a resume, a burst in age order.
- **Change.**
  - 0135/C: time under a provider-limit pause doesn't count toward `max-wait`, like time held.
  - 0135/A: while a provider is paused, the controller doesn't move and `braid pace` shows "paused". After the resume it starts from the agents in use, at least 1. The resumed agents count as in use, so new launches wait for them (finishing first). Holds with these changes.
- **Severity: cosmetic.**

### 15. Windows of different lengths

- **What goes wrong.** The tighter window sets the gap (decision 2), but the controller's step (15 min) and dead band (±5 points) are the same for a 5-hour window as for a month. On a 5-hour window, 15 minutes is 5% of the window, and one reading moved by up to 29 points (codex `primary`). On a month, a burst early on can't be undone except by waiting (case 3).
- **How likely.** Measured (`run/bands.json`):
  - codex: the weekly window sets the gap in 966 of 1,049 readings and the 5-hour one in 83; 2.7 band changes a day (Claude 1.4); 12 steps of 10 points or more.
  - cursor: considerably over at every reading (−87 to −27).

  No slotted role runs on codex here, so this costs nothing today. A project whose workers run on codex would see the 5-hour window swing the slots.
- **How it shows.** Slots on a codex project flipping between up and down several times a day.
- **Change.** 0135/A: the bands and the period stay settings per machine (decision 15). Add one rule: a window shorter than a day sets the gap only when it is over pace. Under pace, the longer window decides. That damps the 5-hour swings without letting the session window run out.
- **Severity: cosmetic** here; **costs usage** for a project on codex.

### 16. What the user sees, and when they must act

| Case | Shows today | Under the design as written | With the changes |
| --- | --- | --- | --- |
| 1 stale readings | nothing | "unknown" on the bar, slots frozen | the reading's age on the bar; frozen only past `pace-stale` |
| 2 reset | nothing | a short rise of the slots | nothing |
| 3 reviewers' provider | the user moved reviewers by hand | reviews "queued · pace" for weeks | Q2's answer; provider and band per queued item |
| 5 two machines | nothing | nothing; the threshold pause | Q1's answer |
| 6, 7 lost reservation or wake | nothing | silent idle slot | `Needs you` to the coordinator or PM on a refused wake |
| 9, 10 priority | nothing | silent | the oldest wait on the board; served-by-age rows |
| 12 unslotted spend | nothing | silent | the unslotted share in `braid pace` |
| 19 dead band on the threshold | the threshold pause | the threshold pause, most weeks | rare |

What stays silent and costs: cases 6, 7, 9 and 12. Needs You should come from: a refused wake (case 7), an item waiting more than twice `max-wait` (case 10), and the threshold pause (existing).

### Found beyond the list

#### 17. Thresholds that differ across projects

- **What goes wrong.** Decision 1 takes the lowest threshold among the projects on one provider. Two projects here say `weekly: 3% left` (97). One has no `limits` key, so it uses 90. The pace therefore aims at 90 while two of the three projects' pauses sit at 97: one project's default lowers the pace of all.
- **How likely.** Measured: the three projects' `BRAID.md` files (S11). Simulated: a 97 threshold gives 1.64 agents on average against 1.45 at 90, 13% more work (`run/sim.json`).
- **Change.** 0135/A: `braid pace` names the project whose threshold sets the bar. A question for the user (Q4): keep "the lowest", or read a machine-wide threshold for the pace from `pace.json`.
- **Severity: costs usage or time.**

#### 18. Slots that stay high after their agents end

- **What goes wrong.** The one-spare rule caps rises at in use + 1, but nothing brings the slots down when agents end while on or under pace. Slots earned in the evening stay overnight, and the first launches in the morning get all of them at once: the burst the rule was meant to prevent.
- **How likely.** In the replay, from the 2026-12-22 drop of the Claude reading (71% to 0% at 01:28Z, the first move's own minute) the slots went 1→3→5→7→9→11 in under 12 hours (`run/slots-Claude_Everix-asWritten.csv`). In the simulation, demand never ends, so the effect doesn't show (`decay` ≈ `oneMachine`). Inferred from the rule's text and the measured nights (slotted concurrency 0 in 35% of buckets).
- **Change.** 0135/A: on or under pace, slots above in use + 1 come down to in use + 1 at each step (`decay` in `run/controller.mjs`). "Never more than one above use" then holds both ways, as the Completion box already says.
- **Severity: costs usage or time.**

#### 19. The dead band sits on the threshold

- **What goes wrong.** On pace (gap −5 to +5) means the window may run 5% of its budget ahead. Near the end of a week, that is up to 8 hours of the week, so on-pace work reaches the threshold before the reset about as often as not. With the integer readings and the stale gaps it is more often still.
- **How likely.** Simulated, one machine, threshold 90 (`run/sim.json`, `oneMachine`): 91.2% used at the reset (p50), and the threshold reached in **29 of 40** runs, a median 5.3 h before the reset. Aiming at 85 (`aim85`): 4 of 40, 84.9% at the reset. Aiming at 80: 1 of 40, 81.7%.
- **Change.** 0135/A: the pace aims at the threshold minus a margin: an `aim` setting, default 5 points of percent used, so 85 under a 90 threshold. The bar's end is then the aim, not the threshold. The cost: about 6 points of each week unused in the simulation.
- **Severity: breaks the goal** as written ("nothing hits the threshold").

## The settled model, checked

- **Where the ranked list of programmes lives with two machines.** Each machine has its own `pace.json` (decision 7), so two lists, set on two boards, drift. Options (Q5):
  - (a) Per machine, set on each board.
  - (b) A `rank:` number in each programme's plan file on `pm/<slug>`, which both machines already read through Git. The board writes it when the user reorders, and a programme without one ranks after those with one, in first-seen order.
  - (c) A record branch of its own.

  Recommended: (b). It shares the order with no coordination of the slots, uses a store and a writer that exist (`editQueue` style, S9), and a new programme lands at the bottom by itself.
- **A sprinter's worker takes a slot and the sprinter doesn't.** Holds. The sprinter's worker launches with `braid launch <id> --role worker --thread <sprinter>` (fast-lane reference, S14) and so is a worker; the sprinter itself launches with `--role sprinter` (S8). Its stage is finishing (decision 10).
- **Researchers without a slot.** Holds. Researchers are 0.6% of the Claude tokens, and checkers 3.6% (`run/roles.json`). Neither moves the pace enough to need a slot.
- **Each parallel strand takes its own slot.** Holds for the count; the priority is case 9 (Q3).
- **Two machines keep their own slots.** Breaks the floor (case 5, Q1).

## Summary of the cases

| # | Case | Likelihood | Verdict | Severity | Strand |
| --- | --- | --- | --- | --- | --- |
| 1 | Readings lag or jump | measured: unknown 64% | design change | breaks the goal | A |
| 2 | Reset mid-run | replay: +2 once, at the 12-10 reset (stale at the 12-17 one) | parameter/local fix | costs usage | A |
| 3 | Reviewers' provider over pace | replay: 98% of cursor reviews queued (Claude: 94% of its launches) | needs the user (Q2) | costs time | C, B |
| 4 | Long runs after a cut | measured runs; inferred ~4 points | holds | costs usage (small) | none |
| 5 | Two machines | simulated: threshold 40/40 | needs the user (Q1) | breaks the goal | A |
| 6 | Lost reservation | inferred | local fix | costs time | A |
| 7 | Woken thread gone | measured hand-offs; inferred | local fix | costs time | C |
| 8 | Holds and two queues | inferred from code | local fix, naming | cosmetic | C, B |
| 9 | Parallel strands first | inferred | needs the user (Q3) | costs time | C |
| 10 | Aging against rank | measured demand 20% over | holds | cosmetic | B, C |
| 11 | PM `limit` and slots | inferred | local fix | costs usage | D |
| 12 | Unslotted roles | measured: 50% of tokens | holds by feedback | costs usage | A, B |
| 13 | T3 blind or slow | measured staleness | local fix | cosmetic | A, E |
| 14 | Threshold pause and pace | measured pauses | local fix | cosmetic | A, C |
| 15 | Window lengths | measured swings (codex) | parameter | cosmetic here | A |
| 16 | What the user sees | from the above | additions | — | B, C |
| 17 | Mixed thresholds | measured settings | needs the user (Q4) | costs usage | A |
| 18 | Slots stay high | replay, inferred | local fix | costs usage | A |
| 19 | Dead band on the threshold | simulated: 29/40 | design change | breaks the goal | A |

## Proposed changes by strand

**0135/A (Pace and slots, in shadow)**
- Decision 1: a window whose `resetsAt` has passed reads elapsed 0, used 0 (case 2). The pace aims at `aim` (default the threshold minus 5 points) instead of the threshold; the bar ends at the aim (case 19).
- Decision 4:
  - A move needs a new reading as well as 15 minutes since the last move (case 1).
  - On or under pace, slots above in use + 1 come down to in use + 1 (case 18).
  - No move while the provider is paused; after a resume, start from in use (case 14).
  - A window shorter than a day sets the gap only when over pace (case 15).
- A separate `pace-stale` age (default 60 min) for the pace's reading; `stale` stays for the pause (case 1). A downward jump with the same reset is logged as `reading-drop` (case 1).
- Decision 5: a reservation also ends when the asking thread is idle with no `--child` since the grant; log `granted` and `child-recorded` (case 6).
- `pace.json` keeps the in-use count's time; a launch that finds it older than two ticks grants and logs `in-use unknown` (case 13).
- `braid pace` shows the reading's age, the project whose threshold sets the bar (case 17) and, with tracing on, the unslotted share (case 12).
- Tests to add: the reset read as a new window; a reading that drops 70 points with the same reset; one stale reading held for an hour making one move, not four; decay overnight; a paused provider.
- Depending on Q1: a machine setting `floor 0|1`.

**0135/B (The pace on the board)**
- Mockups add: the reading's age and "frozen" past `pace-stale`; each queued item's provider and band (case 3); the oldest wait (case 10); the unslotted share (case 12).
- Names: "waiting for the PM" (0171's line) and "waiting for a slot" (the pace queue), never "queued" for both (case 8).

**0135/C (The gate)**
- In `braid launch`: limits (exit 3), then holds and 0171's line refusal, then the pace (exit 4) (case 8).
- Queue entries follow a fresh-session hand-off. A wake T3 refuses drops the entry and tells the coordinator or PM. Two expired reservations put the item behind the next one, keeping its wait (case 7).
- Time under a provider-limit pause doesn't count toward `max-wait` (case 14).
- Log `served-by-age` (case 10); `Needs you` when an item waits twice `max-wait`, and when finishing items have waited on one provider longer than `max-wait` (case 3, Q2).
- Depending on Q3: the order finishing, then programme rank, then continuing before starting. Depending on Q5: the rank stored in each plan file.

**0135/D (Room and the skills)**
- `braid pace room` counts a braid started in the last hour with no worker yet as holding a slot of its worker's provider (case 11).
- The skills say the two checks read together: programme slots, then room.

**0135/E (Docs)**
- The `monthly` kind takes the `session` threshold; antigravity's windows without a reset have no pace (case 13). The two "waiting" words. The aim and `pace-stale` settings.

**No new strand** is needed. The changes fit A to E within their sizes, except A, which grows by about 150 lines of rules and tests (inferred).

## Questions only the user can answer

Each is about the settled model of 2026-12-22 or a ranking the user set.

- **Q1. Two machines (case 5).** Each machine's floor of one slot, with the coordinators' and PMs' own use, already spends more than the pace on this account: in the simulation, two machines reach the weekly threshold about 35 hours before every reset. Options:
  - (a) A per-machine setting `floor 0|1`: a second machine set to 0 starts nothing while the account is considerably over.
  - (b) Each machine paces against a share of the budget that the user sets.
  - (c) Accept, and let the threshold pause catch it when two machines run.

  Recommended: **(a)**. One setting, no coordination, and "down to one worker" holds across machines.
- **Q2. The reviewers' provider far over pace (case 3).** Cursor's month was spent in its first week; with pacing, reviews would wait one at a time for the rest of the month while Claude has room. Options:
  - (a) When finishing items queue on one provider, starting launches on the others wait too: finishing first across providers.
  - (b) A role may name a second model line, used when its first provider is considerably over; out of scope today ("cheaper model", noted for later).
  - (c) Accept: the user moves the role by hand, as on 2026-12-08.

  The cost of (a): new starts on Claude would wait as long as cursor's month stays over. In case 3's example that is about 11 days (a 35-point deficit recovering at 3.2 points a day), so for most of the month no new braid would start anywhere. That is a larger loss than the one (a) prevents: reviews on one slot still drain the 26 a day (case 3), they only wait. Recommended: **(c)** now, with a `Needs you` on the board when finishing items have waited on one provider longer than `max-wait`, so the user moves the role by hand as on 2026-12-08, sooner and with the reason in front of them; **(b)** as a later braid. (Changed from (a) after weighing this cost.)
- **Q3. Parallel strands against the programmes' rank (case 9).** As decided, any braid's next strands go before every other braid's first worker, the top programme's included. Options:
  - (a) Keep it.
  - (b) Finishing first everywhere, then the programme's rank, then continuing before starting inside a programme.

  Recommended: **(b)**: the user's ranking then decides which programme moves.
- **Q4. Thresholds across projects (case 17).** The pace aims at the lowest threshold of the projects on a provider; here one project's default (10% left) lowers it for the two set to 3% left. Options:
  - (a) Keep the lowest.
  - (b) A machine-wide pace threshold in `pace.json`, defaulting to the lowest.

  Recommended: **(b)**.
- **Q5. Where the ranked list of programmes lives (settled model, point 3).** Options:
  - (a) Per machine, set on each board.
  - (b) A `rank:` number in each programme's plan file, shared through Git, a new programme at the bottom.
  - (c) A record branch of its own.

  Recommended: **(b)**.

## Against

- **"The design holds as written; the history is not the future."** Its best case: the history ran without any pacing, so its bursts (17 agents at once, 103 reviews in a day) are what the pace removes, and the simulation's never-ending demand overstates the overshoot. True for cases 3 and 4. It does not touch cases 1, 2, 5 and 19, which come from how the controller reads, not from the demand. So: likely (55–80%) that A to E as written miss "nothing hits the threshold" on this account.
- **"The stale readings are the collector's, not T3's."** The collector runs every 5 minutes on the board and stores T3's `checkedAt` (S4). The ages measured directly in the caches today (13 to 27 min) agree with the snapshots, and the busy buckets count only times when agents ran, so the board was on. If T3 refreshed more often while the board was off, the share would be lower at night but not in the busy buckets.
- **The simulation's assumptions.** If agents' intensity is correlated (all heavy at once), the overshoot is larger; if the unslotted load follows the slotted work closely, the floor problem of two machines is smaller (`twoMachines` uses the half-and-half model). What would change the answer on case 5: a measured unslotted rate near 0 when no slotted agent runs. Overnight buckets with no slotted agent still show unslotted threads (p50 2), so that is unlikely.
- **One account, one machine, 16.6 days.** Other projects (codex workers, a 5-hour window) would weigh case 15 more and case 3 less.

## Unknowns

- How often a grant never becomes a thread (case 6): the shadow log's `granted`/`child-recorded` pairs answer it.
- Whether a second machine runs braid work on these accounts today, and its share: the second machine's trace.
- Cursor and codex token shares in the period: the collectors stopped on 2026-12-11 and 2026-12-03 (a leftover for 0132's owners: For later items).
- What T3's refresh interval depends on (provider, activity, the UI being open): not read in T3's code; a T3-side setting would shrink case 1 more than any braid change.
- Why the Claude (01:28Z) and cursor (01:52Z) readings both fell on 2026-12-22: not in braid's data.

## Searched

- Trace database tables `limits`, `calls`, `threads`, `events` (S12), with the queries in `run/*.mjs`.
- The T3 caches once for window lengths and ages (S13): only ids, kinds, percents, times and lengths read.
- Code at 161603248: `src/braids/limits.ts`, `src/trace/snapshots.ts`, `src/trace/db.ts`, `src/board/acting.ts`, `src/board/steer.ts`, `src/board/stop.ts` (head comment), `src/commands/launch.ts`, `src/braids/planqueue.ts` (head), `src/board/wake.ts` (head), `src/trace/event-kind.ts`; 0171's brief decisions 1 to 9; the fast-lane reference; the three projects' `BRAID.md` `limits` and `models`.
- Dead ends:
  - Telling a launch from its `--child` record in `events`: both are kind `launch`.
  - The provider of a thread from `threads.provider`: empty for most rows, so the provider was taken from the call's model.
  - The first role-share query mixed the period with the whole history; corrected to the period.
  - The first replay read the 10-minute buckets as fractions (SQLite division of a bound float) and saw no agents; fixed with an integer cast before any result was used.
- Not done: no web sources (the question is about this system); no paid or deliberate spending; T3's own code not read.

Decisions: none of the user's. Mine: the closed-loop simulation was added to the open-loop replay, because "would the windows have stayed under their thresholds" can't be answered by replaying readings the controller didn't influence. Also, `run/` keeps summaries and slot traces only (the brief's disk note): `activity-buckets.csv` (2,391 rows of counts) is the largest file at 115 KB.

For later items:
- For 0135/A to E: the changes above; the coordinator turns them into brief changes.
- For later, outside 0135:
  - (1) "Narrower changes when over pace" for coordinators and PMs (case 12: half the spend has no slot).
  - (2) A role's second model line when its provider is considerably over (case 3, Q2 (b)).
  - (3) 0132's codex and t3 collectors stopped writing calls on 2026-12-03 and 2026-12-11 (`braid trace status` on this machine); someone should check why.
  - (4) Store `windowDurationMins` in the trace's `limits` snapshots, so later replays don't depend on today's caches for window lengths.

Needs the user: `architecture`: the settled model of 2026-12-22 and the priority order meet five questions this spike can't settle (Q1 two machines' floors, Q2 a reviewers' provider over pace, Q3 parallel strands against the programmes' rank, Q4 the threshold across projects, Q5 where the ranked list lives); each has options and a recommendation above.

## Impact

- data: none written. `~/.braid/trace.sqlite` and T3's caches were read only (`readOnly: true` in `run/db.mjs`); nothing copied into the repository except counts and percentages.
- components: none; the item adds `report.md`, `sources.md`, its log and `run/` scripts and outputs under its own folder. The proposals change 0135/A to 0135/E once the coordinator and the PM accept them.

## Verified

- The replay is right on a known series: `node run/replay.mjs --check` exit 0, `run/check.json` (`fails: []`: 83 unknown minutes, slot moves 00:00:3 04:30:2 04:45:1 10:00:3, no wildly-under move with the reset fix); it failed before on wrong expectations (log `Decided:` 2026-12-22).
- Readiness and reading behaviour: `run/readiness.json` (`node run/readiness.mjs`); log `Measured:` 2026-12-22 (stale 64%).
- Role shares add up: `run/roles.json` `check` (rawTotal 16,072,277,140 = rawSumOfRoles); log `Measured:` 2026-12-22.
- Rates, runs, concurrency, points per billion: `run/activity.json`, `run/activity-buckets.csv`; log `Measured:` 2026-12-22.
- Open-loop replay, one and two machines, delayed and dropped readings: `run/replay-summary.json`, `run/slots-*.csv`.
- Band changes and the window setting the gap: `run/bands.json`.
- Closed-loop simulation: `run/sim.json` (`node run/sim.mjs`, 40 seeds per variant); log `Measured:` 2026-12-22.
- The drops of 2026-12-22 (Claude 01:28Z, cursor 01:52Z) and the early codex resets: log `Found:` 2026-12-22 and its `Fixed:` correction, from the `limits` table.
- `braid check --changed braid/0135-work-at-the-pace-of-the-usage` passes (run before the PR).

## Assumed or not checked

- assumed: the snapshots' gaps while agents ran are T3's refresh gaps, not the board's collector (see Against).
- assumed: a second machine on these accounts would behave like this one (case 5 is simulated).
- inferred: the closed-loop outcomes depend on the simulation's model (independent agents, never-ending demand, no fix rounds, lognormal runs and intensities fitted to the measured medians and p90s).
- inferred: reservations lost to failed launches (case 6) and wakes to gone threads (case 7) are not measurable in today's data.
- assumed: cursor reviewers were in use from their first to their last sight (the t3 collector stopped 2026-12-11).
- assumed: the window lengths read from today's caches held over the whole period.
- not checked: T3's own refresh logic; the delay between an agent's spending and the percentage moving (no source in braid's data).
