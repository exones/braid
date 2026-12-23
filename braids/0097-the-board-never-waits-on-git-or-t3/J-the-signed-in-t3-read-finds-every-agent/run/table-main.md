# main, by the command line

Main at 8326de5f5, a scratch checkout with `npm ci` and `npm run build`, with this strand's table test and MCP mock copied in and its expected column empty: `node --test --test-name-pattern "command line" test/t3-agent-states.test.ts` (now `test/t3-agent-states-cli.test.ts`). `start` and `launch` say "goes on" at a push that fails on purpose, so there an unread note would not have shown; main prints none.

| State | next | start | launch | drop | accept | clean |
| --- | --- | --- | --- | --- | --- | --- |
| child: running | runs | runs | runs | runs | runs | runs |
| top-level: running | runs | runs | runs | runs | runs | runs |
| child: waiting | runs | runs | runs | runs | runs | runs |
| top-level: waiting | runs | runs | runs | runs | runs | runs |
| child: completed, a background task pending | runs | runs | runs | runs | runs | runs |
| top-level: completed, a background task pending | runs | runs | runs | runs | runs | runs |
| child: completed, blocked on a thread wait | runs | runs | runs | runs | runs | runs |
| top-level: completed, blocked on a thread wait | runs | runs | runs | runs | runs | runs |
| child: settled, a background task pending | runs | runs | runs | runs | runs | runs |
| top-level: settled, a background task pending | runs | runs | runs | runs | runs | runs |
| child: a child of its child runs | runs | runs | runs | runs | runs | runs |
| top-level: a child of its child runs | runs | runs | runs | runs | runs | runs |
| child: watches a PR, checks pending | runs | runs | runs | runs | runs | runs |
| top-level: watches a PR, checks pending | runs | runs | runs | runs | runs | runs |
| child: watches a PR, checks finished | runs | runs | runs | runs | runs | runs |
| top-level: watches a PR, checks finished | goes on | goes on | goes on | goes on | goes on | runs |
| child: finished | goes on | goes on | goes on | goes on | goes on | goes on |
| top-level: finished | goes on | goes on | goes on | goes on | goes on | goes on |
| child: archived | goes on | goes on | goes on | goes on | goes on | goes on |
| top-level: archived | goes on | goes on | goes on | goes on | goes on | goes on |
| child: not known to T3 | goes on | goes on | goes on | goes on | goes on | goes on |
| child: running, its read refused | goes on | goes on | goes on | goes on | goes on | goes on |
| top-level: running, its read refused | runs | runs | runs | runs | runs | goes on |
| child: finished, its read refused | goes on | goes on | goes on | goes on | goes on | goes on |
| child: in no list, its read refused | goes on | goes on | goes on | goes on | goes on | goes on |
| titled for another braid, in this item's checkout | runs | runs | runs | runs | goes on | runs |
| titled for another braid, elsewhere | goes on | goes on | goes on | goes on | goes on | goes on |
| no thread | goes on | goes on | goes on | goes on | goes on | goes on |
