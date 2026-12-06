---
id: '0144'
title: "An idle sprinter's card knows its thread when signed in to T3"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0143']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, fast lane, follow-up of 0143 (The board knows a sprinter's model when signed in to T3; PR #517 merged at 942f8e42). The PM's check on the real signed-in board after #517: running sprinters now show no warning (0143's card is clean), but a sprinter that has finished and that this board process hasn't read since it started (everix4 0061, agento 0142, right after a board restart) shows "The coordinator runs on an unknown provider / an unknown model; BRAID.md names Claude_Everix / claude-opus-5-5", and its card has no thread link (`coordinator.link: null` in `/api/board`).

Cause: on the signed-in path (`src/board/t3-mcp.ts`, `mcpRead`), `show(thread)` knows a thread only from the live list (`all`, live statuses only), from `infos` (a `t3_thread_read` this process did) or from `items` (the project's full list, which skips subagents). A sprinter is a subagent of the PM, so a finished one is in none of them until something marks it dirty; `show` then returns status idle with provider, model and link null, and `src/board/t3.ts` (`fixCoordinators`) builds a coordinator with nulls, which `coordinatorWarning` (`src/board/model.ts`) reports as a mismatch.

Fix, both parts:
1. A recorded sprinter (`.braid` review records with role sprinter, as `fixCoordinators` reads them) that the signed-in read knows nothing about is read once with `t3_thread_read` (the existing `readThread`, cached in `infos` like any read), so its provider, model, link and status are known; finished ones are not read again on every refresh (keep the 0083 "light on T3" rule: no per-refresh read of finished threads).
2. `coordinatorWarning` warns only about what is known to differ: when the provider and the model are both unknown it gives no mismatch warning (a thread T3 can't describe is not a wrong model).

## Start here

- `src/board/t3-mcp.ts` (`mcpRead`, `readThread`, `show:`, `infos`), `src/board/t3.ts` (`fixCoordinators`, `reads.ask`), `src/board/model.ts` (`coordinatorWarning`, `coordinatorOf`).
- `test/board-t3-mcp.test.ts` (0143's sprinter test is the model to extend).

## Change

- Tests that fail on the current code: (a) signed in, a finished sprinter not in the live list is read once and its card has provider, model, link and no warning, and a second refresh makes no new read of it; (b) `coordinatorWarning` with both unknown gives null, with a known different model still warns.
- Never stop processes by image name (`taskkill /IM node.exe` and the like); stop only processes you started, by PID. Isolate any live run: HOME, USERPROFILE, CLAUDE_CONFIG_DIR, CODEX_HOME, T3CODE_HOME, BRAID_T3_DB and BRAID_WORKTREES_DIR at a temp folder, and `braid t3 set --access cli` there first; never touch the real `~/.braid` or the board on port 7800.

## Already decided

- Fast lane: one worker, one reviewer, one PR into `main`; the PM checks it on the real board after the merge (an isolated run can't sign in to T3), merging under the programme's free mode.

## Out of scope

- Fast lane 0142 (A programme held by its plan has a Go on its card, PR #518) is in `src/board/programme.ts`, `holding.ts` and `web/src/App.tsx`: don't touch those.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

- [x] On the signed-in path a finished sprinter's card knows its provider, model and thread link after one read, and finished sprinters are not read on every refresh
  Proof: test (a), failing before; report.md quotes it.
- [x] No mismatch warning when both provider and model are unknown; a known different model still warns
  Proof: test (b), failing before.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [x] The gate command from BRAID.md passes
  Proof: the gate's exit code and summary lines in report.md.
- [x] report.md written with Impact, Verified and Assumed or not checked
  Proof: report.md in the PR.
