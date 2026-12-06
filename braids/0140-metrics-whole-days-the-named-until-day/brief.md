---
id: '0140'
title: "Metrics: whole days, the named until day, Control on a phone"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ["0132"]
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, fast lane. The PM's live check of braid 0132 (Metrics: what the work costs and how it flows; final PR #508, merged at b59feb19) found six small faults in what 0132 added. None blocked the merge; this story fixes them in one PR into `main`. Each was seen live by the checker on copies of real data (evidence in the PM's check, summarised here):

1. **Compare counts today as a whole day.** The default "after" period of `braid stats compare` and the board's Control view ends at the end of today (e.g. `2026-12-06T23:00Z`) while today had about 8 hours of data, so today reads as a low-usage day and pulls per-day figures toward "better", with no caveat, although the output says "whole local days". Fix: the default period ends at the end of yesterday (whole days only), or today is included and named as partial; pick the first unless it breaks a documented behaviour, and say which in report.md.
2. **`--until` drops the named day.** `braid stats baseline save … --since 2026-11-23 --until 2026-11-29` saved "2026-11-23 to 2026-11-28 (6 days)", while `baseline list` shows it ending 2026-11-29, and docs/cli.md says `--until` "defaults to today (included)"; getting started uses exactly this Monday–Sunday example. Fix: `--until <date>` includes the named day everywhere it is accepted for whole days (baseline save, compare, and `braid stats` if it treats dates as whole days), and the saved range, `baseline list` and the docs agree. Check what `braid stats --until` does today and keep the two consistent.
3. **Control at phone width (390 px).** The range chart is a fixed 640 px graphic in a sideways scroller, so its bars and verdict column are mostly off-screen; its scrollbar is white in dark theme. Fix: the chart fits the card's width (scale, or stack its columns), no sideways page scroll, and the scrollbar (if any is left) follows the theme.
4. **The weekly-window factor can print outside its own spread**, e.g. "27.1 (27.3 to 40.7)" (factor 0.056 with weighted quartiles 0.057 to 0.084). Fix: the point and the spread come from the same weighting (e.g. the weighted median as the point, or the spread around the printed factor), so the point always lies inside the spread; tell in report.md which.
5. **A stray id tail on threads named by title**: "… ( flows)" in both `braid stats --by thread` and the page. Fix: no tail when the label is the title.
6. **Codex compare tile shows "before: 0.00%"** for a range with no data, where other tiles show "-". Fix: "-" for no data, everywhere on Control.

## Start here

- `src/commands/stats-compare.ts` (periods, "whole local days"), `src/commands/stats.ts` (`--since/--until`, `--by thread` labels), `src/trace/calibrate.ts` (factor and quartiles).
- `src/board/metrics.ts` and `src/board/route.ts` (the page's API), `web/src/MetricsControl.tsx` and `web/src/Metrics.tsx` (Control and its chart).
- docs/cli.md (the `baseline save` and `compare` rows), docs/getting-started.md ("Tracing what the work costs").
- 0132's report and decisions D0132.5, D0132.7 in docs/decisions.md for the intended behaviour.

## Change

- Shared: `braid stats` output that agents and the board read; keep the `--json` shapes, only fix values.
- No trace schema change (migration 2 is reserved for braid 0135).
- Tests for 1, 2, 4 and 5 that fail on the current code.
- Never stop processes by image name (`taskkill /IM node.exe` and the like); stop only processes you started, by PID. Isolate any live run: HOME, USERPROFILE, CLAUDE_CONFIG_DIR, CODEX_HOME, T3CODE_HOME, BRAID_T3_DB and BRAID_WORKTREES_DIR at a temp folder, and `braid t3 set --access cli` there first; never touch the real `~/.braid` or the board on port 7800.

## Already decided

- Fast lane: one worker, one reviewer, one PR into `main`; the user merges it (or the PM under the user's free mode).

## Out of scope

- The open 0132 leftovers in the inbox (8clq, afyb, 77go, dj9e, 4ztj, 0kn5, heoj, upuo), unless one is the same fault as above.
- New metrics or views.

## Completion

- [x] The default compare period counts only whole days (or names today as partial), and `--until <date>` includes the named day in baseline save, compare and stats alike; `baseline list`, the output and the docs agree
  Proof: before/after output of `baseline save --since 2026-11-23 --until 2026-11-29` and `baseline list`, and of a default `compare`, in report.md; the new tests.
- [x] The weekly-window factor always lies inside its printed spread
  Proof: a test with the reported case, and `braid stats --window` output in report.md.
- [x] Control fits a 390 px wide screen with no sideways page scroll in light and dark theme, and a tile with no data shows "-"
  Proof: screenshots at 390 px, light and dark, in `~/.braid/artifacts/agento/0140/`, named in report.md.
- [x] Thread labels named by title carry no id tail in the CLI and the page
  Proof: a test, and `braid stats --by thread` output in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [x] The gate command from BRAID.md passes
  Proof: the gate's exit code and summary lines in report.md.
- [x] report.md written with Impact, Verified and Assumed or not checked
  Proof: report.md in the PR.

## Plan

1. A bare `--until <date>` is the next local midnight (stats, baseline save, compare); the default compare period ends at today's midnight; `baseline list` and stats headers print the last included day.
2. The weekly-window factor is the usage-weighted median, as the quartiles are.
3. Thread labels by title carry no id tail; the Overview's usage tile shows "-" with no data.
4. Control's range chart is redrawn 480 units wide (label row, then the two ranges), and its scrollbars follow the theme.
5. Tests for 1, 2 and 4 (calibrate, compare, stats, trace-metrics); docs.
