# 0135/A: Pace and slots, in shadow: report

## What changed

- **Machine-wide thresholds.** `~/.braid/limits.json` (version 1) holds one `session` and one `weekly` threshold for the machine. Until it exists, every reader computes the seed the same way: the lowest `% left` among the projects in `projects.json` that set the key (the current project when the list is empty), else 10% left. Only the acting board's pace tick and `braid limits set session|weekly "<n>% left"` write it. `braid limits`, the board's limits view, its pauses and resumes, and `braid pauses` read it. A `BRAID.md` key that differs gives one note per key and is ignored. A corrupt or newer file is reported, never rewritten, and the defaults apply. `braid limits` ends with a `thresholds (this machine)` line, and `--json` adds `thresholds` and `notes`.
- **The pace** (`src/pace/window.ts`): gap = elapsed − used ÷ aim, in points, with the aim = threshold − 5 points by default. A passed reset reads as a new window, and a window with no reset or length has no pace. The tighter window wins. A window shorter than a day counts only when it is over pace. Readings older than pace-stale (60 min) give no pace.
- **The controller** (`src/pace/controller.ts`), as decided: +1 under, +2 wildly under, both capped at in use + 1, so the slots also decay overnight. On pace: at most in use + 1. Over: −1. Considerably over: 1 (0 with `floor 0`). One move per period (15 min) and per new reading. No move while paused or while in use is unknown, and after a pause it restarts from in use. A drop of 20 points or more under the same reset is logged.
- **State and tick.** `~/.braid/pace.json` (version 1, mode `shadow` by default) is written under the shared lock. A pace tick runs inside the steerer's refresh for each provider whose acting lease this board holds (real runs only, not under a test T3). It counts workers and reviewers in use from the T3 snapshot and ends reservations: when the child is seen working, after 20 min, or when the asker is idle 2 min after launching with no child.
- **`braid pace`**: status (mode, settings, thresholds, aim, each provider's gap, band, window and slots, and the share of tokens that roles without a slot spent), `off|shadow|on`, `set aim|pace-stale|floor|period|reservation`, and `log [--since] [--json]`.
- **Launch in shadow.** `braid launch` of a worker or reviewer prints one `pace:` line on stderr after every refusal check, with the same JSON on stdout. It reserves a slot when a board acts, and `--child` ties the reservation to its child. With no acting board, or an unreadable `pace.json`, it grants and says why.
- **Decision log.** Trace database schema 2 (migration 2) adds `pace_decisions`: one row per slot move and per launch verdict, holding only numbers, ids, roles and labels (CHECK on kind and band). It is written only when tracing is on.

## Why

This is braid 0135's first step, as its brief decided (S1 to S11, Q1 to Q5, and the user's point 1 on machine-wide thresholds). The pace is computed and shown, and launches don't wait. The shadow log gives later strands the record to compare against before any launch waits.

## Validation

- The new tests are `test/pace.test.ts` (18) and `test/machine-limits.test.ts` (5). Each rule's test fails when the rule is removed. I checked this by mutating the built code for threshold scaling, the tighter window, the short window, a passed reset, one spare, a new reading, paused, floor 0 and floor: all 9 mutations were caught.
- The measured example from the brief: Claude_Everix weekly 33% used, reset 2026-12-10 06:00Z, 10080 min, at 2026-12-05 10:23Z. It gives −5.5 against the threshold alone (the brief's "about −5") and −7.6 with the aim 5 points below 90.
- **Replay** (`run/replay-built.mjs` on the spike's recorded history, read-only, the built `dist/`), next to the spike's `asWritten` (log, Measured 16:50Z):

  | | Spike (as written) | Built (this PR) |
  | --- | --- | --- |
  | Claude, minutes with no pace | 64.1% | 31.6% (pace-stale 60) |
  | Move at the 12-10 06:00Z reset | +1 on a gap of +100 | none |
  | After the 12-22 drop | climbs to 11 with 10 in use | 1→3→5→7, then 7→3 at 09:08Z with 2 in use (decay) |
  | Moves in 16.6 days | 9 | 16, each on a new reading at least 15 min apart |
  | Would queue | 94.1% | 95.9% |
  | Cursor | 1 slot, considerably over | 1 slot, 423 of 431 reviews would queue |

  At threshold 97 (this machine's weekly now), Claude is on pace 23% of the time instead of 6%. Slot traces: `run/slots-*-built-90.csv` and `-97.csv`.
- **Live on this machine** (2026-12-22 18:20 local, built `dist/`, read-only; neither `limits.json` nor `pace.json` was written), `braid limits` then `braid pace` in the same minute:

  ```text
  Claude_Everix  Weekly (seven_day)  84% left  holds at 3% left  verdict: ok
  cursor  Cursor Models (autoPercentUsed) 20% left, Overall 26% left, holds at 10% left  verdict: ok
  thresholds (this machine): session holds at 10% left (the default; not yet written, the acting board writes it); weekly at 3% left (seeded from agento; not yet written, the acting board writes it)

  pace shadow: computes, shows and logs what it would do; no launch waits
  the aim is the machine's threshold minus 5 points: session 85% used, weekly 92% used
  Claude_Everix  gap +60.8 (wildly-under; set by seven_day); reading 0 min old
    seven_day  17% of the aim (92% used) at 78% of the window: gap +60.8, wildly-under
    roles without a slot spent 36% of its tokens in the last 24 h
  cursor  gap −31.3 (considerably-over; set by autoPercentUsed); reading 1 min old
  ```

  `braid limits --json` in each project listed in `projects.json` gave the same thresholds (session 10, weekly 3), each with one note for its differing key.
- This live check found that the aim line printed the thresholds (90/97) instead of the aims (85/92). It is fixed and pinned in `test/pace.test.ts`.
- No test reads the real `~/.braid`. Test files that reach the machine's thresholds without passing a `home` import `test/support/scratch-home.ts`, which points HOME and USERPROFILE at a temp folder. That is the 9 files the review named and 9 more the guard found. The guard test in `test/machine-limits.test.ts` fails when a test file calls a reader with no home on its line, or drives the board around pauses, holds or limits without naming a home, and doesn't import the scratch home. It listed 9 files before the fix.

## Docs

- Updated: `docs/cli.md` (the `limits` row and `limits set`, a `pace` row, and new "Machine thresholds" and "Pace" sections), `docs/getting-started.md` (the `limits` keys are seeds), `docs/board.md` (several projects resume on the one machine threshold; the pace tick), `docs/braids-format.md` (`limits.json` and `pace.json`), `README.md` (one machine threshold; "Working at the pace of the usage"), `docs/decisions.md` (D0135.1 machine-wide thresholds, D0135.2 pace in shadow).
- Unchanged: `BRAID.md`, which is the user's to edit. braid's own `weekly: 3% left` stays as the seed.

## Review and CI

- CI on 251b5a1 failed the git-pin rule: `test/launch.test.ts` made temp dirs without importing the pin first. It now imports the pin.
- Review, blocking: the tests read the real `~/.braid`. Fixed with the scratch home and its guard (above).
- Review, non-blocking: (a) comments say why the valve and the steerer's resume gap keep plain `readLimits`: those keys stay per project. (b) The `stage` field notes that later strands fill it; it is empty in shadow. (c) Skipping the lock in `paceTick` once `limits.json` exists: left as it is, because the locked re-read is cheap and keeps the seeding race safe.

## Open

- The gate covered the explicit set below. CI runs the full suite on the PR.
- Per the brief, the 24-hour shadow log on the user's machine comes after the install. Nothing in this PR waits for it.

For later items:
- `src/braids/state.ts`'s lock refresher is an eval Worker written in CommonJS. A process started with `--input-type=module` passes that flag to the Worker, which then dies, so the lock runs without its refresher (log, Found 17:19Z). Passing `execArgv: []` to the Worker would fix it. The CLI isn't started that way, so this only touches tests and scripts.
- `braid pace` could show the slot trace of the last 24 h from the decision log, once 0135's later strands use the log.

Needs the user: none

## Impact

- components: the `braid` CLI gains `braid pace` and `braid limits set`, and `braid launch` adds a stderr line for workers and reviewers. The board's limits view, pauses and resumes and `braid pauses` read the machine's thresholds instead of the project's `BRAID.md`. The board's refresh runs the pace tick for the providers it acts for. Search: `rg "readLimits\(|limitsHere\("` finds the readers: `src/board/limits.ts`, `src/board/steerer.ts`, `src/commands/limits.ts`, `src/commands/pauses.ts`; all of them now go through `limitsHere`.
- data: new `~/.braid/limits.json` and `~/.braid/pace.json`, both versioned, written under the lock and never rewritten when unreadable. Trace database schema 2 adds `pace_decisions` by migration. `.braid/` and `braids/` formats are unchanged.
- install: none.
- upgrade: a `BRAID.md` in either limits form still loads (`braid check` is clean), and its keys become the seed. A schema-1 trace database migrates to 2 on first open (test). An older braid reading a schema-2 database refuses it as newer. No older braid version needs support (AGENTS.md).
- docs: the docs listed above.
- client communication: running coordinators and PMs should hear, once 0135 reaches `main`, that a project's `limits:` keys are now only the seed: `braid limits set` changes the machine's thresholds. braid's own `weekly: 3% left` now seeds every project's weekly threshold on this machine (it is the lowest).

## Verified

- Worker gate (`npm run verify -- -Tests` with 16 files): exit 0, 225 tests, 225 pass, 0 fail, 818 s; the docs gate (tracked Markdown links and text) passed. The picker said "every test" (a shared file, `src/cli.ts`, changed). I ran the files the change reaches instead: pace, machine-limits, limits, board-limits, board-steer, board-stop, board-acting, pauses, launch, trace, trace-events, stats-compare, startup-modules, reviews, unreadable-other-items, cli. I added launch, trace and stats-compare, which spawn the built CLI or read the schema version. CI runs the rest.
- After the gate, I changed only tests (the pin in launch, the scratch home, the guard, the race tests' child scripts), two comments and the aim line. Every touched test file was rerun after the build: git-pin, launch, machine-limits, pace, pauses, board-stop, board-wake, board-hold-all, board-hold-go, holds, reviews, sprinters, pm-requests, board-acknowledge-dismiss, board-answer, board-async, board-limits, board-sends, board-several-requests, board-steer, hold-record and requests-awaited: 349 tests, 349 pass, 0 fail, 2502 s with the machine's CPU at 100% from other runs.
- The pace and controller rules, each test failing when its rule is removed: the mutation run in "Validation".
- Replay against the spike: log, Measured 2026-12-22 16:50Z; `run/replay-built.json`.
- Live `braid limits` and `braid pace` at the same minute: the output above; no file was written in `~/.braid` (checked: both files absent).
- Two launches racing, two seeders racing, corrupt and newer files never rewritten, a stale lease, migration v1→v2, the decision log's CHECK and the column allow-list: tests in `test/pace.test.ts`, `test/machine-limits.test.ts` and `test/trace.test.ts`.

## Assumed or not checked

- not checked: the board's pace tick on the real board. It is wired only for real runs and was tested through `paceTick`, not on a running board, so the seed has not been written on this machine yet.
- not checked: `braid pace off|shadow|on` against the real `~/.braid`, which would write the user's `pace.json`. The mode switch is covered by tests on a temporary home.
- inferred: two boards racing for the lease while a launch writes is covered by the existing acting-lease tests together with the locked `pace.json` writes. No single test runs all three.
