## 2026-12-04 14:22Z

Found: What T3 gives the board, read over its own MCP sign-in (tools/list, script in the artifacts folder) and a t3_thread_read of this worker thread only. t3_thread_send takes freshContext ({"type":"boolean","description":"Start a new provider session without the thread's earlier context, like /clear. Never steers."}). itemCount is in the output schema of t3_thread_list (each thread) and of t3_thread_read (24 for this thread at the time), so the item count comes from the list the board reads anyway. src/usage/t3db.ts maps the app thread through its turns' references: this thread's row was found by its T3 title with contextNow 112051, contextMax 1000000, cacheTtlMs 3600000, cacheWarm true. Not seen: whether `t3 thread list --json` (the signed-out read) carries itemCount; reading it would list other threads.

## 2026-12-04 14:48Z

Decided: the coordinator had 0104/C absorb the braid branch's git-pin gap, since #471 can't go green without it. CI (ubuntu) failed git-pin.test.ts "every test file that makes temp dirs or runs git imports the pin": board-fix-coordinator (0104/A or B), pr-wait (0104/A or B) and board-valve (this strand) lacked `import "./support/git-pin.ts"`. Added it as their first import; none of them relies on unpinned git settings (pr-wait and board-fix-coordinator only make temp folders; board-valve runs git init). The four files through the gate: 44 pass, 0 fail.

## 2026-12-04 14:58Z

Found: the review's double-restart window was real: t3dbUsage caches its read for 60 s, so a refresh within a minute of the PM starting the thread fresh still saw the old large context and would restart it again. The valve now reads usage past the cache right before the MCP restart; a new test fails without that (19 pass, 1 fail) and passes with it. Suggestion 3 (usageIndex keyed by every appThreadIds level) is not a bug: the extra keys are provider-thread and run-attempt strings that never equal a board thread id.
