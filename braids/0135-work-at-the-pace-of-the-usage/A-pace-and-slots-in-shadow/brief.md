---
id: '0135/A'
title: "Pace and slots, in shadow"
status: Planned
labels: ["kind:story", "tier:L", "ask:architecture"]
dependencies: ['0135/F']
order: 10
---

## Goal

The scheduler's engine, gating nothing yet: braid computes the pace of every provider window, keeps a number of work slots per provider account that follows the pace, and at every `braid launch` says what it would decide, logging each decision. The user (through 0135/B and the early PR) watches it before any launch waits. Braid 0135's "Decided at planning" items 1 to 8, 15 and 17 are this strand's design.

Expected size: about 1,200 lines in 12 files (the spike's changes add about 150, the machine-wide threshold about 150).

## Start here

- `braids/0135-work-at-the-pace-of-the-usage/brief.md`: the braid's decisions; this strand builds items 1 to 8, 15 and 17.
- `src/braids/limits.ts`: `readProviders`, `WindowReading`, `SCOPED_WINDOWS`, `readLimits` (the thresholds, today from each project's `BRAID.md`): the readings the pace is computed from. Today it drops `windowDurationMins` after use; keep it on the reading.
- `src/board/limits.ts` and the board's pause (`src/board/steer.ts`, `src/board/stop.ts`): where the pause reads its threshold today; after this strand it reads the machine value.
- `src/board/acting.ts`: the provider lease; the controller runs only on the board holding it.
- `src/board/steer.ts` (`targetsOf`) and `src/board/stop.ts` (`stillWorking`, `LiveThread`): how the board finds and classifies a braid's agents on a provider; count the working workers and reviewers per provider from the same snapshot (only they take a slot: the settled model, 2026-12-22).
- `src/commands/launch.ts`: the one gate point; the limits check runs first and stays first.
- `src/braids/state.ts` (`locked`) and `src/projects/list.ts`: how per-machine files under `~/.braid/` are written safely (lock, re-read, temp file and rename; never rewrite an unreadable file).
- 0132's trace database on `main` after 0132 merges: `src/trace/db.ts` (schema v1, migrations, privacy rule), `src/trace/config.ts`.

## Change

- `src/pace/` (new): the pace of a window and a provider (gap, band), the controller (one step from the current slots, the in-use count and the gap), the state file `~/.braid/pace.json` (settings, per provider: slots, last move, reservations; version field; locked writes; an unreadable file is reported and never rewritten), the decision log writer.
- `src/commands/pace.ts` (new): `braid pace` (per provider window: budget used, elapsed, gap, band; per provider: slots, in use, free; the mode; `--json`), `braid pace off|shadow|on`, `braid pace log [--since]`.
- The acting board's tick: for each provider it holds the lease of, count the slotted agents in use, run the controller (at most one move per period), drop reservations whose thread is seen working or that expired, write the state and the log rows.
- `braid launch`: after the limits check, for a worker or reviewer, ask the scheduler: in `shadow`, print one line (`pace: would grant` or `pace: would queue: 3 of 3 slots in use`) and log it, then go on as today; record a reservation on grant so two launches in the same minute can't both take the last slot. The `--child` record ties the reservation to its thread.
- The decision log: a table in 0132's trace database by a numbered migration (schema 2, adding a table and changing none of v1's; the user decided it 2026-12-05); written only when tracing is on, `braid pace log` saying so when it is off.
- From the spike (the braid's S1 to S6, S11; 0135/F cases 1, 2, 5, 6, 13 to 15, 17 to 19): the `aim` and `pace-stale` settings; a move only on a new reading; decay to in use + 1; no move while paused, restart from in use after a resume; a passed reset read as a new window and `reading-drop` logged; a short window counted only when over pace; a reservation ended by an idle asking thread, with `granted` and `child-recorded` rows; the in-use count's time in `pace.json` and `in-use unknown` on a launch; `braid pace` showing the reading's age, the project whose threshold sets the aim (Q4: or the machine-wide pace threshold), and with tracing on the unslotted share; the machine setting `floor 0|1` (Q1).
- **Machine-wide thresholds** (the user, 2026-12-22, salty-rabbit-02vn, point 1; widens Q4): `~/.braid/limits.json` holds the `session` and `weekly` thresholds (`% left`; `monthly` takes `session`), written under a lock like the other per-machine files, version field, an unreadable file reported and never rewritten (the thresholds then fall back to the defaults, with one note). Seeded once, when absent, from the lowest `session` and `weekly` among the projects in `~/.braid/projects.json` (both forms; default 10% left). Afterwards `BRAID.md`'s `session` and `weekly` still parse and are ignored; `braid limits` shows the machine values and their source, and one note per project whose key differs. `braid limits set session|weekly "<n>% left"` writes it. Every reader of a threshold uses it: `braid limits` and its verdict (exit 3 at launch), the board's pause and resume, and the pace's aim. The other `limits:` keys stay per project.
- Shared: `src/braids/limits.ts` (used by `braid limits`, the board's pause and `braid launch`): the window length is added and the thresholds come from the machine file; nothing else changes; `src/commands/launch.ts` (every role's launch).

## Already decided

- Everything under the braid's "Decided at planning" items 1 to 8, 15 and 17 (pace against the threshold in points, tighter window wins, bands, the controller's steps and its one-spare rule, what takes a slot, no preemption, one state file per machine, no board no gate, the modes, the log's columns).
- `shadow` is the default once installed; nothing in this strand makes a launch wait or fail.
- The limits check and its exit 3 stay first and unchanged, except that its threshold is the machine value.
- Existing `limits:` thresholds are read once as the starting value, then ignored with a note (the braid's "Decided by the user", point 1); old `BRAID.md` files still load. braid's own `BRAID.md` is not edited.

## Out of scope

- The gate itself (queued exit, ranking, aging, wake): 0135/C. Shadow has no queue: its verdict is only whether a slot is free.
- Any board page change: 0135/B.
- Skills: 0135/D.

## Plan

1. **Machine-wide thresholds** (`src/braids/machine-limits.ts`): `~/.braid/limits.json` (version 1, `sessionLeft`, `weeklyLeft`, where each came from). `readLimits(root)` stays the plain `BRAID.md` parse; a new `limitsHere(root, home)` lays the machine values over it, and every threshold reader switches to it (`braid limits`, the board's view and pause, `braid pauses`, the pace). With no file the values are seeded in memory from the lowest `session`/`weekly` among `~/.braid/projects.json`'s projects (the current project when the list is empty; default 10% left); the seed is written once, under the lock, by the acting board's pace tick or by `braid limits set`, never by a plain read. A corrupt or newer file: one note, the defaults, never rewritten. `braid limits` shows the values and their source, one note per project whose key differs; `braid limits set session|weekly "<n>% left"`.
2. **The pace** (`src/pace/window.ts`): per window gap = elapsed − used ÷ aim (aim = threshold − `aim` points), a passed reset reads 0/0, a window under a day counts only over pace, the tighter window wins, no reset or length means no pace; readings older than `pace-stale` read as no pace. `WindowReading` keeps `windowMins`.
3. **The controller** (`src/pace/controller.ts`, pure): one step from the slots, the in-use count, the gap, the reading's time and the paused flag; +1/+2 capped at in use + 1 (which also decays), −1, to the floor or 1 considerably over, floor `0|1`, one move per period and per new reading, none while paused, restart from in use after a resume; `reading-drop` detection.
4. **State** (`src/pace/state.ts`): `~/.braid/pace.json` (version, mode, settings, per provider slots, last move, last reading, in use and its time, paused, windows, reservations), locked read-modify-write; unreadable or newer: reported, never rewritten.
5. **Decision log** (`src/pace/log.ts`, `src/trace/db.ts`): schema 2 adds `pace_decisions` by a numbered migration (v1 untouched), written only with tracing on; allow-list test extended.
6. **The board's tick** (`src/pace/tick.ts`, wired in `src/commands/board.ts` for real runs only, called from the steerer's tick): per provider this board acts for, count working workers and reviewers from the snapshots, expire reservations (seen working, idle asker with no child, 20 minutes), step, write, log.
7. **`braid launch`** (`src/pace/launch.ts`): after the limits check and every refusal, for a worker or reviewer: mode off: nothing; no live lease, unreadable `pace.json`, stale in-use count: grants and says so; else under the lock, a reservation or `would queue: n of n slots in use`, on standard error so the JSON is unchanged. `--child` ties the reservation (`child-recorded`).
8. **`braid pace`** (`src/commands/pace.ts`): status (`--json`), `off|shadow|on`, `set <key> <value>` (aim, pace-stale, floor, period, reservation), `log [--since]`.
9. Tests per Completion box, the spike's replay rerun against the built controller (`run/` of this strand), docs (`docs/cli.md`, `docs/board.md`, `docs/decisions.md`, README if it lists commands).

## Completion

- [x] The pace of a window and a provider is computed as the braid decided (gap in points against the aim, the threshold minus 5 by default; the tighter window wins, a window with no reset or length has no pace)
  Proof: unit tests on fixed readings: today's measured numbers (Claude_Everix weekly 33% used, reset 2026-12-10 06:00Z, 10080 min, at 2026-12-05 10:23Z gives a gap of about −5), a session window tighter than its weekly, a scoped window (`seven_day_fable`) ignored for other models, a window without `resetsAt`; each fails if the threshold scaling or the tighter-window rule is removed.
- [x] The thresholds are one machine-wide setting: seeded once from the lowest `session` and `weekly` among the machine's projects, then the only value the pace, `braid limits` and the board's pause read; a later `BRAID.md` key edit is ignored with one note; `braid limits set` changes it; a `BRAID.md` with either form still loads
  Proof: tests on a temporary home with two projects (`3% left` and `10% left`: seeded 3% left; the second project's board pauses at 3% left; editing one project's key changes nothing and prints the note; a corrupt `limits.json` is reported, not rewritten, and falls back to the defaults); `braid check` clean on a `BRAID.md` with each form; `braid limits` in two projects on the user's machine in report.md showing the same thresholds.
- [x] The spike's hard cases hold: a passed reset reads as a new window; a reading that drops 70 points with the same reset is logged and moves the slots once at most; one stale reading held for an hour makes one move, not four; slots decay overnight to in use + 1; a paused provider's slots don't move and restart from in use; a short window only slows; `floor 0` lets a machine's slots reach 0 (Q1)
  Proof: controller tests on a fake clock, one per case, each failing when its rule is removed; and 0135/F's replay script (its `run/` folder) rerun against the built controller on the recorded history, the slot trace in report.md next to the spike's.
- [x] The controller moves the slots as decided: +1 under, +2 wildly under, none in the dead band, −1 over, to 1 considerably over, floor 1, never more than one above use, at most one move per period
  Proof: controller tests on a fake clock, one per rule, plus a 24-hour simulated run (a reading every 30 s, a usage curve that starts over pace and falls under) whose slot trace never violates floor, one-spare or period, and settles in the dead band.
- [x] `braid pace` and `braid pace off|shadow|on` work on the user's machine; in `shadow` every `braid launch` of a worker or reviewer prints and logs its would-be verdict and otherwise behaves exactly as before
  Proof: the gate's launch tests unchanged and passing; a new test that shadow adds one line and the same JSON; `braid pace` output on the user's real caches in report.md next to `braid limits` at the same minute.
- [x] Two launches at once never both take the last slot; with no acting board or an unreadable `pace.json` a launch grants and says so
  Proof: a test with two launches racing on one state file (one gets the slot, one the would-queue line); a test with a stale lease; a test with a corrupt `pace.json` (reported, not rewritten).
- [x] The decision log (a table added to the trace database by migration 2) holds a row per slot move and per launch verdict, with only numbers, ids, roles and labels
  Proof: log tests per verdict; the trace database's column allow-list test extended to the new table (or the chosen file's equivalent) fails on a free-text column.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Failure modes the tests cover (tier L): a corrupt or newer-version `pace.json` or `limits.json`; two commands seeding `limits.json` at once (one write wins, both read the same values); two boards racing for the lease while a launch writes; a reading that jumps back to 0 at a reset (slots must not jump); a T3 snapshot that fails (the in-use count is unknown: no move that tick); clock skew between `resetsAt` and now (elapsed clamped to 0..1).
