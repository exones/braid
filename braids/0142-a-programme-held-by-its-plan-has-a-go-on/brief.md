---
id: '0142'
title: "A programme held by its plan has a Go on its card"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0086']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, fast lane. The PM's live check of braid 0086 (Board lanes collapse, Held lane, Hold all; final PR #515, merged at 0fdfde76) found one gap against 0086/M's box ("while held, it shows its Go"; leftover 2026-12-06-uavk feared it; idea 2026-12-06-916r): a programme held only by its plan's `hold:` and with no open braid sits in the Held/Paused group of the programmes panel, but its card offers no Go. In `/api/board` its `held` is `null`, because `src/board/programme.ts` builds the card's `held` only from `.braid/pauses.json` records tagged with the programme (`tagged`), and a plan-only hold has none. The Go action itself already handles this case (`goAction` in `src/board/holding.ts` releases a hold that is only in the plan, `planHeld`), and `braid resume --programme <slug>` releases it from the CLI. So the card is missing only the button and its line.

Fix: when the programme is held by its plan (`planHeld`) and no record is tagged, the card's `held` describes the plan's hold (who: the PM or the plan; since: the plan's hold time; words: the plan's hold words; braids: none or its open braids), so the card shows the held line and Go, and Go calls the existing programme Go. Keep the hold in one place (D0086, yd2t): read the plan's hold through `planHoldReads`, write nothing new.

## Start here

- `src/board/programme.ts` (around `planHeld`, `tagged` and the returned `held`), `src/board/holding.ts` (`goAction`, programme branch), `src/braids/holds.ts` (`planHoldReads`).
- The programme card in `web/src/` (search for the Go button on programme cards and `held`).
- The tests of the programmes panel and of the hold/go actions under `test/` (search `planHold`, `programme`, `held`).

## Change

- Shared: `/api/board` programme `held` gets a value in one more case; keep its shape.
- A test: a plan holding a programme with no open braid gives a non-null `held` and the card's Go; Go then releases it (the plan hold reads as released, the card leaves Held/Paused). The test fails on the current code.
- Never stop processes by image name (`taskkill /IM node.exe` and the like); stop only processes you started, by PID. Isolate any live run: HOME, USERPROFILE, CLAUDE_CONFIG_DIR, CODEX_HOME, T3CODE_HOME, BRAID_T3_DB and BRAID_WORKTREES_DIR at a temp folder, and `braid t3 set --access cli` there first; never touch the real `~/.braid` or the board on port 7800.

## Already decided

- Fast lane: one worker, one reviewer, one PR into `main`; the PM checks it live and the merge is per the programme's free mode.

## Out of scope

- The other findings of the same live check (idea 2026-12-06-xqn5: phone width, `programme close` without a check, wording, 12-hour times, `#token=` panel, the push flood), and leftovers drbj and uavk beyond this case.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

- [ ] A programme held only by its plan, with no open braid, shows its hold and Go on its card, and Go releases it
  Proof: the new test, failing before; a screenshot of the card before and after Go in `~/.braid/artifacts/agento/0142/`, named in report.md.
- [ ] Programmes held by tagged records and programmes not held look and behave as before
  Proof: the existing programme and hold tests pass; report.md says which.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [ ] The gate command from BRAID.md passes
  Proof: the gate's exit code and summary lines in report.md.
- [ ] report.md written with Impact, Verified and Assumed or not checked
  Proof: report.md in the PR.
