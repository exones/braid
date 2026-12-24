# Context reset and hand-off

A long coordinator or PM thread re-reads its whole context on every call, which is where most of the usage goes. A **context reset** (the event) lets a fresh session continue at the cost of its skills, the brief and the **hand-off** (the file, and the method that writes it and starts the fresh session, below). Any trigger (a strand or wave border with a large context, the time rule, the size valve, a long wait) points here.

| When to reset | Who | Where the hand-off goes |
| --- | --- | --- |
| A strand merged into the braid branch and another strand is left, before its worker launches, and your context is over `limits.border-reset-context` (`BRAID.md`, default 140000 tokens); with strands in parallel (0011, planned), a wave of strands merged and another is left, before the next wave's workers launch, with the same threshold. Below it, go on in the same session: the size valve is the backstop | coordinator | `braid handoff`, moment `after-A` |
| A day since the last hand-off (since the session start, with none), at the first safe moment: no worker running | coordinator | `braid handoff`, moment `daily` |
| `pm.context-reset` hours (`BRAID.md`; 24 if absent) since the last hand-off's commit (since the session start, with none), at the first quiet moment after that | PM | a new file in `pm/<slug>/handoffs/` on the `pm/<slug>` branch (the plan is `pm/<slug>.md`), and the plan's `## Resuming` note names it |
| The board's size valve asks for it (`From the board: … Write your hand-off now`): the thread is long, or its large context idles near the end of its prompt cache | coordinator or PM | as above, moment `limit` |
| Before a long wait you can foresee, one likely to outlast the hour the prompt cache lives (a hold, a long run, an overnight wait), so the wake doesn't re-read the whole context uncached; the size valve is the safety net, not the rule | coordinator or PM | as above, moment `wait` |

No context reset after the last strand: finish instead.

**Your context size**, for the border: run `braid usage --since 2h --top 1000 --json` (the default lists only the top 10). Match by your own T3 thread id, not by title: titles repeat, and each run of your thread is its own entry. Take the entries whose `id` contains the last `:`-separated part of your thread id (all of it when it has no `:`; the `id` holds it percent-encoded, so the colons don't match); the one with the newest `lastAt` is your current run, and its `contextNow` is your context. If none matches (the usage isn't readable on this host), reset at a border when your context is large, with 140000 tokens as the guide.

A coordinator's hand-off holds the fields below; a PM's its plan file and its `## Resuming` note. A fresh session starts from it ([resuming](resuming.md); for a PM, its skill's "Resuming").

A PM's hand-off is a new file, never an overwrite, committed on its own and pushed; older ones stay for tracing. The name is `<UTC time>-<moment>.md`, for example `2026-12-03T1015Z-daily.md`; the time sorts. Its first lines: the UTC time, the moment, the thread id it was written from, and the previous hand-off's file name (`none` for the first).

A coordinator's is one call, the text on standard input: `braid handoff <n> --moment <moment> --file -`. It pushes, and prints the file name; commit nothing. A refused text is kept: the error says where, and how to send it again. Then open a request, so the braid isn't idle with nothing open: `braid ask <n> "Fresh session from the hand-off" --kind action --to pm --context "<hand-off <file>; a fresh session is needed>"`, or the same without `--to pm` where there is no PM (it is the user's then). Tell the PM `hand-off written (<n> <title>): <file>` and end the turn.

**When the board asked for the hand-off** (its size valve), the board starts the fresh session itself, once the hand-off is on record and the thread is idle: open no fresh-session request, and tell the PM, if any, only that the hand-off was written; the PM starts nothing. Only when the board's message says it can't start it (not signed in to T3) go on as above.

Otherwise the fresh session starts when the PM sends it, queued with `freshContext: true`: `Fresh session for braid <n>. Reread your skills (braid), run braid view <n> and braid handoff <n> (prints the newest hand-off, <file>, from wherever the braid lives, so it works on the main checkout; only that one, not the older ones); continue from its next step; don't redo finished work; ask the PM if anything is unclear.` Without a PM the user starts it. The fresh session first closes that request, or goes on if it is already closed (`braid withdraw <name> --why "fresh session started"`; `braid requests` shows the name).

The PM resets its context the same way, with a queued `freshContext` send to its own thread: `Fresh session for programme <slug>. Reread your skills (braid-pm), check out the branch pm/<slug> in a worktree and do "Resuming" from its plan file and pm/<slug>/handoffs/<file> (only that one); continue from its Next; don't redo finished work.` The branch is named, so it asks nothing. This self-restart is untested: the PM tries it live and says so if it doesn't work.

Fields (short, only what the brief, log and git can't tell):

- where each strand stands;
- open PRs with their heads and what each waits for;
- children still running, with thread ids;
- open requests and the decisions so far;
- anything not in the brief or log;
- the exact next step.
