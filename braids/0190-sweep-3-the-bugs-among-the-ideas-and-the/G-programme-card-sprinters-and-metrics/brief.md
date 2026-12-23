---
id: '0190/G'
title: "Programme card, sprinters and metrics: right words and numbers"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 70
---

## Goal

The programme card and hold banner show the right date, state and counts, the PM isn't nudged while an early PR's checks run, and the metrics page has no false zero.

Expected size: 13 entries, about 14 h of work by triage.md's estimates.

## Start here

- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/triage.md`: the rows with verdict `fix -> 0190/G`, each with what is wrong, where, and the shape of the fix.
- `braid inbox show <id>` for each entry's full text (once taken, `braid inbox --all` finds them). For an id with a part number, only that part is this strand's.

## Change

- 2026-12-07-43a9(1), Running sprinter shown as "thread not known" (1h): `src/board/programme.ts`
- 2026-12-07-43a9(2), Sprinter reads "running" while its programme is held (1h): `src/board/programme.ts`, `web/src/App.tsx`
- 2026-12-21-ojzo(1), Held-programme banner shows time without the date (1h): `web/src/Hold.tsx`, `src/board/programme.ts`
- 2026-12-06-7yuk(1), Hold without a time shows the current time (1.5h): `src/braids/holds.ts`, `src/board/programme.ts`, `web/src/Hold.tsx`
- 2026-12-21-kkky(4), Release dialog counts one coordinator too many (1h): `web/src/Hold.tsx`
- 2026-12-06-xqn5(2), Closing an unfinished programme gives no warning (1h): `src/commands/programme.ts`
- 2026-11-24-g718, PM nudged while an early PR's checks run (2h): `src/board/model.ts`, `src/board/programme.ts`
- 2026-12-06-8e2n(1), Usage tile reads 0.00% for non-Claude providers (1h): `src/board/metrics-page.ts`
- 2026-12-06-8e2n(2), Threads with the same title can't be told apart (1h): `src/trace/stats.ts`, `src/board/metrics-page.ts`, `src/commands/stats-metrics.ts`
- 2026-12-06-8e2n(3), Baseline save from today: wrong message, "1 days" (0.5h): `src/commands/stats-compare.ts`
- 2026-12-04-arz2(2), 'Long thread' mark reads like a broken limit (0.5h): `src/board/valve.ts`, `docs/board.md`
- `web/src/Hold.tsx`, `web/src/HoldAll.tsx`, `web/src/MetricsKit.tsx`: times through the shared 24-hour helper that 0190/C adds (src/board/time.ts), with the date when it isn't today (from 0190/C's review); then docs/board.md "Times" covers them too.
- 2026-12-23-lzvx, Board texts still promise endless retries and one time format (1h, from the review of the early PR #681): `docs/board.md` (Limits, "with no give-up"), the two confirm texts "retried at each refresh" in `web/src/App.tsx`, and the autonomy chip's date through `src/board/time.ts`
- 2026-12-23-vs93, A card names two different questions that are with the PM (1.5h, from the live check of #681): `src/board/model.ts`, `src/board/pm.ts`, `web/src/App.tsx`
- One commit per entry or per group of related ones, its message naming the ids.
- Shared: the card's activity in src/board/model.ts, read by the lanes, the stall and the nudge.

## Already decided

- Starts: now. 0187's braid branch (Sweep #2: the small unowned fixes, #678) is merged into this braid branch at c086603e, before #678 is in `main`; its changes to programme.ts, metrics-page.ts and Hold.tsx are here, so line numbers in triage.md have moved a little.
- 0190/E, F, G and L run side by side: G alone writes src/braids/holds.ts, src/board/model.ts, src/board/programme.ts and web/. docs/board.md is shared with L: only the sections your entries name.
- See the parent brief: the triage is settled. An entry that turns out bigger than about half a day, already fixed, or a change to decided behaviour is not fixed here: the report says so with why.
- xqn5(2): closing still works; it only prints a warning with the unfinished rows (D0086.8).
- g718 is inferred from code: show it in a programme-nudge test first; if it can't happen, say so in the report and don't change the code.
- arz2(2): wording only; src/board/valve.ts is also 0135/A's (Pace and slots, in shadow), so keep the hunk to the two strings.
- 0097/D (The board's event loop never blocks) merges later across src/board/: small hunks.

## Out of scope

- Entries not listed above. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Plan

1. Tests first (red on the old code): the g718 nudge/activity case, sprinter states, the hold without a time, the release count, the close warning, the metrics labels, tile and baseline, the two-lines-one-question card.
2. Fix, one commit per group: sprinters (43a9); hold times (7yuk, ojzo, time.ts in Hold/HoldAll/MetricsKit/autonomy); kkky; xqn5; g718; metrics (8e2n); wording (arz2, lzvx); vs93.
3. docs/board.md (Limits, Times, Long threads, sprinters), worker gate, report, PR.

## Completion

- [x] Each listed entry is fixed, or the report says why not and where it goes
  Proof: report.md maps all 13 ids to a commit, or to a reason and a new verdict.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI run at the last commit that changes code, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
