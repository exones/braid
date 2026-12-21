---
id: '0184'
title: "The board tidies T3 threads by itself"
status: Planned
labels: ["kind:story", "tier:L", "ask:data", "ask:architecture"]
dependencies: []
related: ['0088', '0183', '0179']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P83 (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). The user finds T3's thread panel crowded. The running board tidies braid's threads by itself, through the T3 MCP session it already holds:

- once a braid is **Done or Dropped**, it settles that braid's threads: coordinator, workers, reviewers, researchers, sprinters and checkers;
- while a braid is **Planned (Not started), Queued or Held**, it snoozes the braid's coordinator thread, with no end date;
- it **never touches** a pinned thread, a thread with a question open for the user, a PM thread, or a thread that isn't braid's (the user's own).

Code only, no skill change. It replaces strand 0088/C (braid settles the threads it finishes). What a user can try at the end: a braid that merges leaves no unsettled thread of its own in T3's panel within one full read (about 5 minutes); a queued or held braid's coordinator sits in T3's snoozed list, and the PM's go wakes it.

Expected size: about 500 lines in 6 to 8 files, half of them tests.

## Start here

- `src/board/t3-mcp.ts`: the board's signed-in T3 session (`hub`, `pages`, `listLive`, `listEvery`, the full list every `FULL_EVERY_MS`). The tidy step uses this session and this cadence; it starts no second client.
- `src/t3mcp/client.ts`: `McpClient.callTool`. The write is `t3_thread_organize {threadId, action: "settle" | "snooze"}` (no `snoozedUntil`: never wakes by time).
- `src/board/valve.ts`: the board's other T3 write over MCP (`t3_thread_send` with `freshContext`): how a board step gets the signed-in client, and how it behaves signed out.
- `src/board/model.ts` and `src/board/marks.ts`: each card's lane (`Not started`, `Queued`, `Held`, `Done`, ...). The tidy step reads the lanes the board already computes; it adds no second reading of holds or queues (holds have one reader, `src/braids/holds.ts`).
- `src/board/t3.ts`: how the board ties threads to braids today (`T3Coordinator`, the title `<emoji> <repo> <number> coordinator: <title>`, `pmChecks`, `idleCoordinators`).
- `src/braids/reviews.ts`: the recorded children of an item (`.braid/reviews.json`; roles worker, review, research, sprinter; checkers under `pm/<slug>`). `braid clean` drops records after a merge, so titles are the lasting tie.
- `docs/board.md` ("Signed in: the read over MCP"), `docs/decisions.md`: where the new behaviour and its reasons go.

## Change

- A new board step (for example `src/board/tidy.ts`): from the board's cards and T3's thread list, decide per thread `settle`, `snooze` or nothing, then call `t3_thread_organize`. The decision is a pure function, tested on its own; the step around it does the calls.
- Its list: one `t3_thread_list {allProjects: true, includeSubagents: true, settled: false}` per full read (every `FULL_EVERY_MS`, or after a `braids/` change). Settled and archived threads are never listed again, so the cost falls as the panel empties.
- Its memory: a small local file the board writes, `.braid/t3-tidy.json` in the main checkout (thread id, action, the braid state it acted on, when), so the board acts on a thread **once per braid state**: when the user unsettles or unsnoozes a thread by hand, the board leaves it alone until that braid's state changes again. A missing or unreadable file reads as empty; the board then acts once more at most per thread, which is harmless.
- The board's T3 line or log says what the step did (`tidied: settled 12, snoozed 3`), and a refused call as a warning, once.
- Tests for the decision table (below) and for the once-per-state memory.
- `docs/board.md` and `docs/decisions.md`: what the board tidies, what it never touches, and why there is no un-snooze step.
- Shared: the board's MCP session in `src/board/t3-mcp.ts`, used by the board's read, the stop step and the size valve. The step adds one list call per full read and one call per thread it acts on.

## Already decided

**From the user, binding** (2026-12-21, brave-tractor-5pyl, "A: yes, plan it and queue it (recommended)"): code only, no skill change; this braid replaces 0088/C; the rest of 0088 stays paused.

**Measured at planning** (the coordinator, 2026-12-22, on a throwaway scratch thread made for it, then archived; see the log):

1. A message wakes a snoozed thread: after `t3_thread_organize snooze`, the list showed `snoozed: true, snoozedUntil: 9999-12-31…`; a `t3_thread_send` started a run at once and the list then showed `snoozed: false`. So a coordinator snoozed while Planned, Queued or Held needs no un-snooze step before the PM's go: the go itself wakes it.
2. A message also un-settles a settled thread (`settled: true` before, `settled: false` and running after the send). So a Done braid's thread the user or the PM writes to comes back by itself, and the board must not settle it again while that braid stays Done (the once-per-state memory above).
3. T3's list gives every field the rules need: `settled`, `snoozed`, `snoozedUntil`, `pinned`, `waitingForInput`, `status`, `createdBy` (`agent` or `user`), `parentThreadId`, `title`.

**Decided at planning** (the coordinator; each may change at the plan's review):

4. **Which threads are a braid's.** A thread belongs to braid `<n>` of this repository when its title is braid's form for it, `<emoji> <repo> <n>[/<letter>] <role>: …` with role `coordinator`, `worker`, `review`, `research` or `sprinter` (`braid title`, `braid launch`), or when a record in `.braid/reviews.json` names it for `<n>` or one of its strands. A PM checker (`🧭 <repo> pm check: …`) belongs to `<n>` only when its record or its title names `<n>`; otherwise it is left alone. Nothing else is braid's: no guessing from branch names or text. `createdBy` is not used: a coordinator the user started by hand and `braid title` renamed is braid's.
5. **Never touched**, whatever the braid's state: a pinned thread; a thread with a question or approval open in T3 (`waitingForInput`, or a pending request); a thread whose braid has a request open to the user on the board; a PM thread (any programme's PM thread id, or a PM's own title); a thread that is live (queued, preparing, starting, running, waiting): it is tried again at the next full read.
6. **Settle** every thread of a braid whose card is Done or Dropped, subagents included. **Snooze** only the coordinator of a braid whose card is Not started (Planned, not Backlog), Queued or Held; its workers and reviewers are left as they are. A braid paused for a usage limit is not Held for this rule. A Working braid's threads are not touched.
7. **No un-snooze, no un-settle.** The board never wakes or un-settles a thread: a message does it (1, 2). When a braid leaves Queued or Held without a message to its coordinator, its coordinator stays snoozed until one arrives, which is when it has work.
8. **Signed out** (no MCP session), the step does nothing and says so once; T3's CLI has no settle or snooze.
9. **Every project the board reads** is tidied, programme braids or not, each by its own repository name in titles.
10. **First run.** The first full read after the upgrade settles every unsettled thread of every Done or Dropped braid it can tie by title or record, older braids included. On 2026-12-21 the PM settled 26 finished braids' threads by hand, so the first run's batch is assumed small (`assumed:` not counted on 2026-12-22).

**Related braids:**

- Replaces 0088/C (braid settles the threads it finishes, Planned in 0088, braid tidies up after itself in T3, on `braid/0088-braid-tidies-up-after-itself-in-t3`, paused). What changes for 0088, for the PM to apply through 0088's coordinator when 0088 resumes: drop 0088/C as replaced by 0184; 0088/E (`braid t3 tidy`) keeps only "settled subagents whose parent is deleted", since unsettled finished braid threads are the board's job now; 0088/B (fewer `t3` CLI calls) is untouched: this braid uses the MCP session, not the CLI. This braid doesn't edit 0088's brief.
- Related to 0183 (A calmer Questions panel, Working, on `braid/0183-a-calmer-questions-panel`): both read "held, queued or never started" for a braid (0183's Not active, rule 8). This braid reads the card's lane, as above; if 0183 has added one shared reader of that by the time the worker starts, the step uses it. Both change board code; 0183 merges first if their files overlap, and this braid merges `main` before its PR into `main`.
- Related to 0179 (Spike: T3's new wake features against braid's own, Planned): it reads T3's wake and thread calls and changes no code. No order between them; its report may name `t3_thread_organize` too.

## Out of scope

- Any skill, `AGENTS.md`, `CLAUDE.md` or `BRAID.md` change; agents settling threads by hand.
- Archiving or deleting threads; un-snoozing or un-settling; snoozing with an end date.
- Checkpoint refs (0088/D) and orphaned subagents of deleted parents (0088/E).
- A setting to turn the step off.

## Plan

1. `src/board/tidy.ts`: the pure decision `tidyPlan(rows, facts)`: per T3 row, whose braid it is (a braid title of this repository's names, a `.braid/reviews.json` record of `<n>` or `<n>/<X>`, the board's coordinator map, a `🧭 <repo> pm check:` title naming `<n>`), the braid's state from its card (`Done`, `Dropped`, `Planned`, `Queued`, `Held`; none otherwise), and the never-touch rules (pinned, waiting for input or a pending request, a request open to the user, a PM thread, live). Out: `settle` or `snooze` with the state it was for.
2. The memory `.braid/t3-tidy.json` (`{ "<thread>": { action, state, at } }`): read as empty when missing or broken; an action is skipped when its thread's entry has the same state; an entry whose braid is seen in another state (Working) is dropped, so a later Queued acts again; entries past 90 days are dropped.
3. The step `tidier({ mcp, now?, log? })`, a board `Waker` beside the size valve: per project, at most once per `FULL_EVERY_MS` unless the braids' states changed; one `t3_thread_list {allProjects, includeSubagents, settled: false}` shared by the projects of one refresh; one `t3_thread_organize` per action, recorded after it succeeds; a refused call warned once; `tidied: settled n, snoozed m` on stderr when it acted; signed out, no call and one line.
4. Tests (`test/board-tidy.test.ts`): the decision per case; the step with a fake client (once per state, a state change acts again, corrupt memory, signed out, refused).
5. Docs: `docs/board.md` (what the board tidies and never touches), `docs/decisions.md` (why no un-snooze).
6. Live run on scratch threads (Completion box 3), records in `run/`.

## Completion

- [x] The decision is right for each case: a Done or Dropped braid's coordinator, worker, reviewer, researcher, sprinter and checker threads are settled; a Not started, Queued or Held braid's coordinator is snoozed and its other threads are left; a Working braid's threads, a pinned thread, a thread waiting for input, a thread of a braid with a request open to the user, a PM thread, a live thread and a thread with no braid title or record are left alone
  Proof: unit tests of the decision function, one per case on realistic thread rows (the fields T3's list gives); each test fails when its rule is removed.
- [x] The board acts on a thread once per braid state: after a user un-settles or un-snoozes it, the board leaves it until the braid's state changes; a missing or broken memory file reads as empty
  Proof: tests of the step with a fake MCP client: two full reads with the same states make one call per thread; a state change makes one more; a corrupt file loads as empty without throwing.
- [x] On the real T3, the step settles and snoozes as decided and a message wakes the snoozed coordinator
  Proof: a live run of the built board's step against T3 limited to scratch threads made for it (`t3_thread_launch scratch: true`) titled as a fake braid's coordinator and worker, with a scratch braids folder giving one braid Done and one Queued: before and after rows of `t3_thread_list` for each thread in `run/`; then one `t3_thread_send` to the snoozed one shows `snoozed: false`. A readiness table (expected next to live) comes first. It fails if any thread outside the scratch set changes (list of the changed ids before and after). Scratch threads archived afterwards. No real braid's or the user's thread is touched.
- [x] Signed out, the step makes no T3 call and says once that it can't tidy
  Proof: a test with no MCP client.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (at least `docs/board.md`, and a `docs/decisions.md` entry), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
