---
id: '0104/C'
title: "Size valve: mark long threads, hand over at a safe moment"
status: To Do
labels: ["kind:story", "tier:L"]
dependencies: []
order: 30
---

## Goal

Long coordinator and PM threads are bounded, not reset at every step. The board reads each coordinator's and PM's thread size (T3 item count), marks a card whose thread is past `limits.thread-items` (default 3000), and at a safe moment sends that thread one message: write your handover now, then continue in a fresh context. If T3's API lets the board start the thread's session again with a fresh context, the board does that after the handover; otherwise it only marks and messages.

Expected size: about 450 lines in 8 files.

## Start here

- `src/board/nudge.ts`: the stall nudge: its conditions (idle, nothing asked, no agent running, no hold), its alarm-clock memory in `.braid/broke.json`, and send first, record after. The safe moment has the same shape.
- `src/board/t3-mcp.ts` and `src/board/t3.ts`: how the board reads threads (`t3_thread_list`, `t3_thread_read`) and which fields it keeps.
- `src/braids/limits.ts`: the `limits:` keys of `BRAID.md` (session, weekly, buffer, stale) and their parsing; `thread-items` joins them.
- `src/board/model.ts`, `src/board/programme.ts`: coordinator and PM threads per card and their stall state.
- `docs/board.md` ("Nudges", "Broke", "Provider limits", "The read over MCP").

## Change

- **Find out first** what T3 gives: whether `t3_thread_list` or `t3_thread_read` reports a thread's item count, and whether any T3 tool starts a thread's session again with a fresh context (the tool schemas over MCP `tools/list`, T3's docs; look at `t3_thread_*`, `t3_worktree_handoff`, `t3_thread_transfer`). A read-only `t3_thread_read` of the worker's own thread is allowed, to see the response shape; never read, send to or change any other real thread. Log the finding (`Found:`) with what was read, before building.
- `limits.thread-items` in the `limits:` block of `BRAID.md`, default 3000, parsed and validated like the other keys.
- The board reads the item count of each coordinator and PM thread it shows (from data it already fetches where T3 gives it there, else one cheap read per thread), and a card whose thread is past the limit shows a mark with the count and the limit.
- The safe moment: the thread is idle, none of its children runs, it has no open request (asked by it, or its handover), and it isn't held or paused. When the mark is on and the moment comes, the board sends one message (write your handover: a log checkpoint; for a PM also the plan file and a `Resuming` note; then continue in a fresh context) and records it in the alarm-clock memory, so it is sent once per crossing; again only after the thread's count drops below the limit (a fresh session) and crosses it again.
- If T3 allows a fresh session: after the thread has answered the message and is idle again, the board starts it fresh through T3 with a first message to read its handover and resume. If not: nothing more; the report says what T3 allows.
- Tests with a fake T3 runner only: the mark (below, at and past the limit; the default and a `BRAID.md` value; a bad value refused); the safe-moment rule (each condition alone withholds the send); once per crossing; a failed send records nothing.
- `docs/board.md`: a section for the size valve; the place where `limits:` keys are documented.
- Shared: the board's stall conditions and alarm-clock memory (src/board/nudge.ts), used by the stall nudges, wakes and reminders of every braid; the `limits:` parsing of `BRAID.md`, used by the provider pause.

## Already decided

- A lead, seen by the coordinator on 2026-12-02 in the T3 tool schema an agent gets: `t3_thread_send` takes `freshContext` ("Start a new provider session without the thread's earlier context, like /clear. Never steers."). Check that the board's MCP client sees the same parameter before relying on it; if it does, the fresh-session path is built.
- Default 3000 items; the key is `limits.thread-items`. `BRAID.md` itself is not edited (the final report proposes the line).
- The safe moment reuses the nudge's stall conditions and memory; one message per crossing.
- The coordinator's and PM's own text on what a handover holds is 0104/E's; this strand's message says it in one or two lines.
- Tests use a fake T3 runner and a temporary `.braid/`; never port 7800, the real `~/.braid`, real threads or the secret store.
- Tier L: the board sends messages into agent threads on its own and may restart sessions (recovery behaviour). Failure modes to test: a send that fails (nothing recorded, retried next refresh), two boards of one project (the file is read again right before the send, as the nudge does), a thread that never answers the handover (no restart, the mark stays), a count T3 doesn't report (no mark, no message, the report says so).

## Out of scope

- Fresh sessions at every step; resets of worker or reviewer threads.
- Skill text (0104/E).

## Completion

- [ ] The report says what T3's API allows: where a thread's item count comes from, and whether the board can start a session fresh, with the tool names and the schema or response read
  Proof: a `Found:` log entry with what was read, quoted in report.md's Verified section; `assumed:` for anything not seen.
- [ ] A card whose coordinator or PM thread is past `limits.thread-items` (default 3000) shows the mark with count and limit
  Proof: board tests below, at and past the limit, with the default and a `BRAID.md` value; a bad value is refused with the key named.
- [ ] At a safe moment the board sends the handover message once per crossing, and never while the thread runs, has a running child, has an open request, or is held or paused
  Proof: one test per blocking condition (send withheld), one for the send, one for no second send, one for a failed send recording nothing, one for a second board skipping what the first recorded; all with a fake T3 runner.
- [ ] If T3 allows a fresh session, the board starts it after the handover with a resume message; otherwise it only marks and messages
  Proof: a test of the path T3 allows, with a fake T3 runner; the report names the path taken and why.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Verified and Assumed or not checked sections
  Proof: report.md in the PR.
