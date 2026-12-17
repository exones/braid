---
id: '0177'
title: "Context size on the board"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: []
delivery: epic
---
## Goal

Programme pm/autonomous-dev-machine, row P79. A user sees, on the board, how full each coordinator's and PM's thread is: its context now and its window, for every provider, read from T3's local database (`usedTokens` and `maxTokens` of the thread's newest provider turn), the numbers the size valve and the border reset already use. The row asked to read Claude's real context size from Claude Code hooks; the research (below) found the hooks give only the window, which T3 already records correctly, so the hooks add nothing and this story shows the real numbers instead.

Expected size: about 150 lines in 5 files (model, board command, web card, tests, docs).

## Start here

- `src/usage/t3db.ts`: `readT3Usage` gives `contextNow` and `contextMax` per provider thread; `appIds` map it to T3 app threads.
- `src/board/valve.ts`: `usageIndex` and `t3dbUsage` (read at most once a minute) and the `valve` mark the card shows today only past a limit.
- `src/board/model.ts` (`valve?: string | null` on the card) and `src/commands/board.ts` (`valve()` around line 642): where the card gets the valve's usage.
- `web/src/App.tsx`: `LongThread`, the mark's style; the coordinator line of a card and the programme's PM line.
- `docs/board.md`, "Long threads".

## Change

- `src/board/valve.ts`: `ThreadUsage` and `usageIndex` also carry the window (`contextMax`) and the provider.
- `src/board/model.ts`, `src/commands/board.ts`: each open card with a coordinator thread, and each live programme's PM, gets its context (`used`, `window`) when T3 gives it; absent otherwise.
- `web/src/App.tsx`: a quiet line on the card, for example `context 248k / 1M`, coloured when at or over `limits.handoff-context` (the valve's mark stays as it is).
- Shared: `usageIndex` and `ThreadUsage` (src/board/valve.ts), used by the size valve; its trigger keeps reading `context` and `warm` unchanged.

## Already decided

- No Claude Code hook. The research for this braid (sources.md, S1 to S4; live runs of Claude Code 2.1.346 with a scratch hook, and T3's database read-only) found: tool, permission and Stop hooks get `model` and `context_window.context_window_size` only, no used tokens [S1, S2]; the window is 1,000,000 for claude-opus-5-5, claude-sonnet-5-5 and claude-haiku-5-5 in these sessions, the same `maxTokens` T3 records (984 of 2,998 recent Claude turns used over 200k, up to 550,791); T3's `usedTokens` is input plus output of the newest call, the same sum the hooks' `context_tokens` and the transcript use. So the size valve and the border reset already read the real context size; nothing in them changes.
- Every provider reads from T3 the same way; no Claude-only path.
- A UI item: the worker first proposes the card line on realistic test data (mockups) and stops; the user, through the PM, approves before it is built.
- Related to 0174 (Done is Done, running): it changes lane state on the board model, not context; if both touch `src/board/model.ts`, whichever merges second merges `main` in.
- P80 (Metrics: how many braids to run at once, a later backlog row) may read the same numbers; nothing here is built for it.

## Out of scope

- Claude Code hooks, settings files and their install.
- The valve's triggers and limits, and `braid usage`'s output.
- Worker, reviewer and researcher threads' context (only coordinator and PM threads, the ones that reset).

## Completion

- [ ] Each open card whose coordinator thread T3 has usage for shows its context now and its window; a live programme's PM shows its own; a thread T3 gives nothing for shows nothing
  Proof: model tests with a T3 usage fixture: a Claude and a Codex coordinator thread show `used`/`window` from their newest provider turn, a thread with no turns shows no line, and a test that drops the window fails; a web test renders the line.
- [ ] The line is marked at or over `limits.handoff-context`, and the valve's trigger and mark behave as before
  Proof: a model or web test at, under and over the limit; the existing valve tests (test/board-valve.test.ts) pass unchanged.
- [ ] The line on the running board matches `braid usage --json` for the same thread
  Proof: report.md's Verified: one coordinator thread's line on the live board next to its `contextNow`/`contextMax` from `braid usage --since 2h --top 1000 --json`, read within the same minute.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged (at least docs/board.md "Long threads", and its line about a 200k Claude window).
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
