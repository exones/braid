# 0097/A (bbcec3c43), signed in

The same test on 0097/A's code, the states of the four faults and a control: `node --test --test-name-pattern "child: finished$\|completed\|settled\|titled\|child: running$" test/t3-agent-states-signed.test.ts`: 10 tests, 6 fail.

| State | next | start | launch | drop | accept | clean |
| --- | --- | --- | --- | --- | --- | --- |
| child: running | runs | runs | runs | runs | runs | runs |
| child: completed, a background task pending | goes on | goes on | goes on | goes on | unread | runs |
| top-level: completed, a background task pending | runs | runs | runs | runs | runs | runs |
| child: completed, blocked on a thread wait | goes on | goes on | goes on | goes on | unread | runs |
| top-level: completed, blocked on a thread wait | runs | runs | runs | runs | runs | runs |
| child: settled, a background task pending | goes on | goes on | goes on | goes on | unread | runs |
| top-level: settled, a background task pending | goes on | goes on | goes on | goes on | goes on | runs |
| child: finished | goes on | goes on | goes on | goes on | unread | goes on |
| titled for another braid, in this item's checkout | goes on | goes on | goes on | goes on | goes on | runs |
| titled for another braid, elsewhere | goes on | goes on | goes on | goes on | goes on | goes on |
