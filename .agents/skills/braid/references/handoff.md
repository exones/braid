# Hand-off

A long coordinator or PM thread re-reads its whole context on every call, which is where most of the usage goes. A hand-off lets a fresh session continue at the cost of its skills, the brief and this file. Any trigger (a strand border, the daily rule, a size valve) points here.

| When | Who | Where |
| --- | --- | --- |
| A strand merged into the braid branch, before the next worker launches | coordinator | `braids/<n>/handoff.md`, replacing the previous one |
| A day of session without a strand border, at the first safe moment (no worker running) | coordinator | the same file |
| Once a day, at a quiet moment | PM | the plan file's `## Resuming` note |

Write it, commit and push it, then tell whoever restarts you and end the turn. A coordinator tells the PM `hand-off written at <commit> (<n> <title>)`, or without a PM the user, in one line: ready for a fresh session. The PM then sends the coordinator, queued with `freshContext: true`: `Fresh session for braid <n>. Reread your skills (braid), run braid view <n> and read braids/<n>/handoff.md; continue from its next step; don't redo finished work; ask the PM if anything is unclear.` The PM restarts itself the same way: a queued `freshContext` send to its own thread telling it to run "Resuming". This self-restart is untested; the PM tries it live and says so if it doesn't work.

Fields (short, only what the brief, log and git can't tell):

- where each strand stands;
- open PRs with their heads and what each waits for;
- children still running, with thread ids;
- open requests and the decisions so far;
- anything not in the brief or log;
- the exact next step.
