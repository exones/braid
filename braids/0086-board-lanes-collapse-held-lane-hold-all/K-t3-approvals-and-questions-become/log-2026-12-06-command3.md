## 2026-12-06 08:32Z

Found: T3 gives approvals only as a count. Signed out: `t3 thread show <id> --json` has `pendingRequestCount` and no list of requests; `t3 --help`/`t3 thread --help` have no pending-request command. Signed in: `t3_pending_request {action: list}` on this thread gave `{"requestIds":[]}`, and the tool description says "list: their ids; approvals are not listed"; `t3_thread_read` on the PM thread gives `pendingRequestCount: 0` and no request detail. A pending approval and question could not be observed: none was pending. Sent T3 a missing-capability report.

## 2026-12-06 08:32Z checkpoint

Done: probe of what T3 gives; plan in brief. Next: the coordinator picks how to proceed with count-only approvals and the doneWhen form (ask:data). Open: whether the board sign-in may call t3_pending_request.
