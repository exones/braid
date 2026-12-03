# Hand-off

A long coordinator or PM thread re-reads its whole context on every call, which is where most of the usage goes. A hand-off lets a fresh session continue at the cost of its skills, the brief and this file. Any trigger (a strand border, the daily rule, a size valve) points here.

| When | Who | Where |
| --- | --- | --- |
| A strand merged into the braid branch and another strand is left, before its worker launches | coordinator | `braids/<n>/handoff.md`, replacing the previous one |
| A day since the last hand-off's commit (since the session start, with none), at the first safe moment: no worker running | coordinator | the same file |
| The same day rule, at a quiet moment | PM | the plan file's `## Resuming` note |

No hand-off after the last strand: finish instead.

Write it, commit and push it. Then open a request, so the braid isn't idle with nothing open: `braid ask <n> "Fresh session from the hand-off" --kind action --to pm --context "<hand-off at <commit>; a fresh session is needed>"`, or the same without `--to pm` where there is no PM (it is the user's then). Tell the PM `hand-off written at <commit> (<n> <title>)` and end the turn.

The fresh session starts when the PM sends it, queued with `freshContext: true`: `Fresh session for braid <n>. Reread your skills (braid), run braid view <n> and read braids/<n>/handoff.md; continue from its next step; don't redo finished work; ask the PM if anything is unclear.` Without a PM the user starts it. The fresh session first closes that request, or goes on if it is already closed (`braid withdraw <name> --why "fresh session started"`; `braid requests` shows the name).

The PM restarts itself the same way, with a queued `freshContext` send to its own thread: `Fresh session for programme <slug>. Reread your skills (braid-pm), check out the branch pm/<slug> in a worktree and do "Resuming" from its plan file's note; continue from its Next; don't redo finished work.` The branch is named, so it asks nothing. This self-restart is untested: the PM tries it live and says so if it doesn't work.

Fields (short, only what the brief, log and git can't tell):

- where each strand stands;
- open PRs with their heads and what each waits for;
- children still running, with thread ids;
- open requests and the decisions so far;
- anything not in the brief or log;
- the exact next step.
