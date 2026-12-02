# Fast lane: one small fix

A small fix whose cause is already known goes through one subagent, the **fix coordinator**, instead of a coordinator thread, so it reaches an open, reviewed, green PR within the hour instead of days. The PM launches it ([braid-pm](../../braid-pm/SKILL.md), "Fast lane"); this file is the fix coordinator's whole job.

## When it applies

All of these hold: the cause is known; the fix is one PR touching named files; it takes about a day or less; it needs no decision from the user. Anything with unknowns, several steps, measurements or a user decision keeps the full process (a coordinator thread).

## The brief

The PM writes it: a tier S story (`braid new '<title>' --labels 'kind:task,tier:S,fast-lane'`) with the cause, the files, what done is and its proof (one Completion box per outcome, each with its `Proof:` line), and the `PM-run (thread <PM thread id>)` line under `## Autonomy`. It is on the branch `braid/<number>-<slug>` from `origin/main`, pushed. Nothing else is planned.

## The fix coordinator

You run one item to a reviewed, green PR and end with one message to the PM. You write no product code and commit nothing yourself. Your thread id is `parentThreadId` from `orchestrator_capabilities`.

1. Read `BRAID.md`, the brief (`braid view <id>`) and the files it names.
2. Optionally, when one question would change the fix: one researcher or explorer subagent first (`braid launch <id> --role research --question "<one question>"`, the braid skill's "Launch a subagent").
3. Launch the worker as the braid skill's "Launch a subagent" says (`braid launch <id> --role worker --thread <your thread id>`, `delegate_task`, then `--child`). Add to its task: `Fast lane: log only surprises (Fixed:, Found:, Tried:, Decided:); report.md as usual.` End your turn; its result wakes you.
4. On its PR: launch a reviewer on it (`--role review --pr <n> --focus "<what matters most>"`). Blocking findings go back to the same worker child (`t3_thread_send`), at most two rounds. Still blocking after two rounds, or the fix grew past the brief (more files, a second step, a decision): stop and tell the PM `not small after all: <why>`, with the PR; the PM moves it to the full process.
5. **CI on the reviewed head:** `braid pr wait <n> --head <sha> --timeout 9`, called again on exit 3. Exit 0 go on; 1 send the failure to the worker (a fix round, step 4's limit counts it); 4 the head moved after the review: review the new commits again. Never a sleep-and-poll loop and never repeated `gh pr checks` in a turn.
6. **Record:** `braid accept <id> --head <sha> --review <review comment url> --thread <your thread id>`, then `braid handover <id> --head <sha> --to pm --thread <your thread id> --context-file -` (what is fixed and why, readable without the chat). The PR holds the brief, the worker's `report.md` (with `## Verified` and `## Assumed or not checked`) and its surprises-only log; the item shows on the board.
7. **End with one message to the PM**, your final message:

   ```text
   <number> <title>: ready to merge #<n> at <head>.
   Review: <clean | n findings fixed in m rounds> (<review comment url>).
   CI: green at <head> (braid pr wait).
   Live: not checked live | <what ran live and its result>.
   Open: <the report's Assumed or not checked, or none>.
   ```

## While it runs

- **Hold:** `Hold from …` reaches you: send it to your running children (`t3_thread_send`, quoted), launch nothing, end your turn. On `Go`, go on where you were.
- **Merge:** you merge only when the PM sends `merge #<n> at <head>` (the user's merge request, or what the preset allows): `braid accept <id> --head <sha> --merge`, then `braid clean --yes`. A message to you after you ended starts a fresh task in your thread; check `braid status <number>` first.
- Never `watch_pull_request` (a subagent has none) and never `t3_thread_wait` on a child.
