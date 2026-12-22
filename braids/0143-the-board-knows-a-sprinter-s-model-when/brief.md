---
id: '0143'
title: "The board knows a sprinter's model when signed in to T3"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0086']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, fast lane. The user saw it on the phone (2026-12-06, everix4 board): every fast-lane braid's card (0061, 0062, …) shows the yellow warning "The coordinator runs on Claude_Everix / an unknown model; BRAID.md names Claude_Everix / claude-opus-5-5", although the sprinter threads run on claude-opus-5-5 (T3's `t3_thread_list` and `t3_thread_read` both give `"model": "claude-opus-5-5"`).

Cause: when the board reads T3 through its sign-in (the MCP path, `access auto` while signed in), the `show` function in `src/board/t3-mcp.ts` (the `Where` it returns, near `provider: str(state?.["providerInstanceId"])`) sets the provider but never the model. A sprinter is its fast-lane braid's coordinator, built in `src/board/t3.ts` from that `Where` (`fixCoordinators`, `model: where.model ?? null`), so its model is null and `coordinatorWarning` in `src/board/model.ts` warns. The CLI path (`t3 thread show --json`) sets the model, so only the signed-in path is wrong.

Fix: the signed-in `show` also returns the model (from the listed state, else the read detail), as the CLI path does. Check whether any other field the CLI path's `Where` carries is missing on the MCP path, and fill the same way if so.

## Start here

- `src/board/t3-mcp.ts` (`show:` in `mcpRead`), `src/board/t3.ts` (`Where`, `fixCoordinators`, the CLI path near `model: str(t["model"])`), `src/board/model.ts` (`coordinatorWarning`).
- The tests of the MCP read under `test/` (search `t3-mcp`, `mcpRead`, `fixCoordinators`, `sprinter`).

## Change

- A test: a sprinter recorded for a braid, read on the signed-in path with T3 giving `providerInstanceId` and `model` matching BRAID.md, gives no coordinator warning; one with another model still warns. It fails on the current code.
- Never stop processes by image name (`taskkill /IM node.exe` and the like); stop only processes you started, by PID. Isolate any live run: HOME, USERPROFILE, CLAUDE_CONFIG_DIR, CODEX_HOME, T3CODE_HOME, BRAID_T3_DB and BRAID_WORKTREES_DIR at a temp folder, and `braid t3 set --access cli` there first; never touch the real `~/.braid` or the board on port 7800.

## Already decided

- Fast lane: one worker, one reviewer, one PR into `main`; the PM checks it and the merge is per the programme's free mode.

## Out of scope

- Anything else on the board; fast lane 0142 (A programme held by its plan has a Go on its card) runs at the same time in `src/board/programme.ts`, `holding.ts` and the web card: don't touch those.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

- [x] On the signed-in T3 path a sprinter's card shows no model warning when it runs on BRAID.md's coordinator model, and still warns on another model
  Proof: the new test, failing before; report.md quotes it.
- [x] Any other field missing from the signed-in `show` compared with the CLI path is filled or named in report.md
  Proof: report.md lists the fields compared.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [x] The gate command from BRAID.md passes
  Proof: the gate's exit code and summary lines in report.md.
- [x] report.md written with Impact, Verified and Assumed or not checked
  Proof: report.md in the PR.
