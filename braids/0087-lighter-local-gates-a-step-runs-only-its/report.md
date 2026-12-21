# 0087: Lighter local gates: a step runs only its tests

## What it delivered

- **0087/A (The quick gate runs only the affected tests), PR #442:** `npm run verify` picks the test files that import the changed files, directly or through src modules, from their import lines. A shared or unclassified file runs every test, and a docs-only change runs no typecheck, build or tests. `npm run verify:full` is unchanged and is what CI runs.
- **0087/B (Test repos clean up and run with pinned git settings), PR #458:** every test that makes a temp repo removes it, even on failure. Temp repos run with pinned git settings (no fsmonitor, no auto-gc), and a leak check fails the test run when `braid-*` items are left in the temp folder.
- **0087/C (Fewer git processes in the test fixtures), PR #462:** each suite builds its fixture repos once and copies them, and uses `git -c` instead of separate `git config` runs.
- **0087/D (Docs: Lighter local gates: a step runs only its tests), PR #463:** BRAID.md's `gate` is a section with `worker` (the quick gate before any PR a worker opens) and `braid` (before the braid's PR into main; here `none`, relying on CI), plus the rule that CI is waited on for every PR before review findings go back and before any merge. `braid gate` reads both forms; `--braid` with `none` exits 0. The braid and braid-worker skills share one wait-once rule for long commands. The docs are updated (D0087.2).

## Quick gate against full gate (Completion box 3)

All timings are on this machine under 40–99% CPU load from other programs; the spread is unmeasured (the PM accepted this caveat, tall-river-x9h8).

| Change | Test files picked | Quick gate | Source |
| --- | --- | --- | --- |
| docs only (README) | none | 95 s | 0087/A log 2026-11-28 |
| one leaf module (`src/commands/launch.ts`) | 4 of 94 | 108–111 s (one run at 177 s under heavier load) | 0087/C report |
| one hub module (`src/braids/store.ts`) | 79 of 94 | 503 s | 0087/C report |
| full gate, every test | all | 677 s tests (698 s in all) on a lighter day; 3726 s under the 11-28 load | 0087/A report |

A one-file strand on a leaf module takes under two minutes, against 11.5 minutes or more for the full run. A hub change still runs most of the suite (about 8.4 minutes); for that case BRAID.md now tells a worker to run the changed files' tests plus a few representative heavy users and leave the rest to CI.

## Fewer git processes (Completion box 5)

On the ten heaviest test files, the same files and the same script before and after (0087/C report, Measured): 13,275 git starts before, 11,311 after (−14.8%). CI's Verify step did not get faster (windows 18 min 12 s → 18 min 13 s, ubuntu 2 min 38 s → 3 min 30 s, one run each on shared runners): 84% of the git starts left are the product's own calls, which are out of scope here.

## Completion

- Box 1 (quick gate picks): ticked. 0087/A's Pester suite for the picker (21 cases, all pass) and its gate logs for the one-module, shared and docs-only changes.
- Box 2 (`verify:full` in CI): ticked. `.github/workflows/ci.yml` runs `npm run verify:full`; PR #463's CI ran `tests 1090` on both OSes. The final PR's CI shows it again.
- Box 3 (minutes): ticked, with the hub caveat above.
- Box 4 (no leaks): ticked. 0087/B: with global `core.fsmonitor=true`, two heavy files run directly added +6 folders and +7 daemons before and +0/+0 after. A deliberately leaking test makes the leak check exit 1.
- Box 5 (fewer git processes): ticked, numbers above.
- Box 6 (BRAID.md `gate.worker` / `gate.braid` and the CI waiting rule) and box 7 (the wait-once rule in both skills): ticked. Both are in this PR (0087/D, #463), and each box says "merged by the user": they hold once the user merges this PR into main, which is the only way they reach main.
- Box 8 (docs): ticked. 0087/D's report lists each doc in BRAID.md `docs` as updated or unchanged.

## Impact

- Shared: `scripts/Verify.ps1` (every `npm run verify`, `verify:full`, CI and release run), `scripts/Select-Tests.ps1` (called by `Verify.ps1`), `scripts/Test-Node.ps1` (every Node test run).
- Shared: `test/support/git-pin.ts` (imported by 64 test files and the git-setup, start and done fixtures), `test/support/done-fixtures.ts` and `start-fixtures.ts` (`world()`, `repo()`: about 29 test files).
- Shared: `src/commands/gate.ts` (`braid gate`), `BRAID.md` and the braid and braid-worker skills, read by every braid agent here and, through the installed skills, in other projects.

## Verified

- Picker cases: `scripts/Test-Pester.ps1 -Path test/pester/Select-Tests.Tests.ps1`, 21 of 21 pass (0087/A report and log).
- Leaf and docs-only gate timings, hub and full timings: the 0087/A and 0087/C reports, from their logs' Measured entries.
- Leak and fsmonitor counts before and after, and the failing leak check: the 0087/B report and log.
- Git start counts before and after: the 0087/C report's table, from its log.
- `braid gate --braid` prints that the braid gate is none and exits 0: 0087/D report, re-run by the reviewer at e2c96a96.
- CI runs `npm run verify:full` on every PR: `.github/workflows/ci.yml` line 195; PR #463 run 47221999400, `tests 1090` on windows and ubuntu.
- The braid branch is green after main was merged: `braid wait 0087 --timeout 0.25` exit 0.

## Assumed or not checked

- The timings are under external load with no measured spread, so the leaf "under two minutes" figure holds for this machine's typical load, not a quiet machine. Accepted by the PM (tall-river-x9h8, B).
- inferred: 0087/D's new gate tests fail on the old `gate.ts`. Captured as leftover 2026-12-03-tl0c.
- A test the picker misses is caught by CI, not locally (decided by the user, 2026-12-02).

## Decisions

See `braid decisions 0087`. Main ones: run only the affected tests locally, picked from import lines (the user, 2026-11-28); strands rely on CI and the quick gate, and BRAID.md's gate splits into `worker` and `braid` with `braid: none` here (the user through the PM, 2026-12-02 and 2026-12-03); the quiet-machine timing caveat accepted (tall-river-x9h8, B); `gate` as a section parsed like `ci:` (0087/D, Decided).

## Open

- Boxes 6 and 7 hold once the user merges this braid's PR into main.
- Leftovers: 2026-12-03-300z and 2026-12-03-93ar (0087/C review), 2026-12-03-tl0c (0087/D).
- The next real cut in test time is the CLI calling git less (out of scope here).
