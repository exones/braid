## 2026-12-06 08:32Z

Found: T3 gives approvals only as a count. Signed out: `t3 thread show <id> --json` has `pendingRequestCount` and no list of requests; `t3 --help`/`t3 thread --help` have no pending-request command. Signed in: `t3_pending_request {action: list}` on this thread gave `{"requestIds":[]}`, and the tool description says "list: their ids; approvals are not listed"; `t3_thread_read` on the PM thread gives `pendingRequestCount: 0` and no request detail. A pending approval and question could not be observed: none was pending. Sent T3 a missing-capability report.

## 2026-12-06 08:32Z checkpoint

Done: probe of what T3 gives; plan in brief. Next: the coordinator picks how to proceed with count-only approvals and the doneWhen form (ask:data). Open: whether the board sign-in may call t3_pending_request.

## 2026-12-06 09:11Z

Decided: data (PM, gentle-violin-4jae, A): build on what T3 gives. One request per thread with approvals pending ("A worker waits for your approval in T3", no command, stopped since = first seen); signed in, one per pending question with its text; signed out, the neutral "waits for you in T3 (an approval or a question)". doneWhen `t3:<thread>` (met when the approval count is 0) and `t3:<thread>/<request id>` (met when no longer listed); duplicates found by an open request with the same doneWhen, no new stored field. Completion box 1 changed to match.

## 2026-12-06 09:11Z

Found: an older braid treats an unknown doneWhen as never met. `parseRecord` keeps any doneWhen string (`typeof v["doneWhen"] === "string" ? v["doneWhen"] : "answered"`), and `conditionEnding` only matches `pr:`, `braid:` and `time:`, falling through to null; `git diff origin/main -- src/braids/requests.ts` touches neither function (only additions: openUniqueAsync, t3DoneOf, t3Done, isT3Request, the doneWhen comment). So an older board or CLI shows the request and keeps it open; it never closes it.

## 2026-12-06 09:11Z

Decided: process (free preset, logged): the "banner" that said "none needs you" while Needs You counted 1 is the phone programmes strip ("🧭 N needs you · M working"), which counted programmes. Its "needs you" now reads the Needs You lane count through the same function as the lane header (`needsYouCount`), so the two cannot disagree. The desktop Programmes panel keeps its per-programme "Needs you" section count. Also: the request records the waiting thread as its `thread` (the board link and the push Thread button open it), and the wake and answer-wake steps skip T3 requests so nothing is sent to that thread.

## 2026-12-06 09:11Z

Found: the signed-in read cannot tell a thread whose `show` failed from one that stopped waiting: both are absent from `waiting`, so the request would be met and a new one opened at the next good read. Accepted as a rare one-refresh blip; logged in the report as open.

## 2026-12-06 09:38Z

Measured: the gate after merging the braid branch (0086/G in) ran every test, not the chosen set: the shell line building the -Tests list failed (a sed quoting error), so -Tests went in empty and the picker took every test (a shared file changed). 1362 tests, 1361 pass, 0 fail, 1 skipped, 696 s, docs-gate passed. Against BRAID.md (no full suite locally), but green and a superset; not rerun. The run before the merge, on the chosen 78 files, had 2 fails (the thread-send allow-list and the demo reasons test), both fixed and rerun green (44/44).
