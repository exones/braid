0084/H shipped to `main` early the part of 0084/G that removes the cause of the undelivered answers, as PR #399 (head 13490799, branch cut from origin/main a17855e1). Recorded here by the coordinator from the worker's final report, since the PR carries no `braids/` files.

- `braid ask` (including `--by pm`) and `braid handover` without `--thread` record the thread from `T3CODE_THREAD_ID`; with neither, the request still opens and stderr carries a loud warning naming it and how to fix it (withdraw and ask again with `--thread <id>`). A timed wait doesn't warn.
- Ported by hand onto main's code with two new tests, the `docs/cli.md` rows and the two help lines in `src/cli.ts`. Tests unset `T3CODE_THREAD_ID`, so a run inside T3 behaves like CI.
- Validation: `npm run verify` passed (947 tests: 946 pass, 1 skipped).

Decisions: a PM request about a braid takes the brief's `PM-run` thread before `T3CODE_THREAD_ID`, because that line names the PM explicitly; the help lines count as docs (BRAID.md).
For later items: 0084/G has its own copy of this change; merging main into the G branch after #399 conflicts in `src/commands/requests.ts`, `docs/cli.md` and `src/cli.ts`, which its worker resolves.
Needs the user: the merge of PR #399 into `main`, through the PM.
