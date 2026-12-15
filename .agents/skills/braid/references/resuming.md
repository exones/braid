# Resuming a braid

How to rebuild a braid's state when you don't have it in your own conversation; [the skill](../SKILL.md) says when that is. Afterwards go back to the skill and continue with the next unfinished step.

Read `BRAID.md`, then:

- `braid handoff <number>` (the newest file in `braids/<number>/handoffs/`, read from the braid branch if that is where it is), or the one your first message names: [the hand-off](handoff.md) the coordinator before you wrote at its context reset (not the older ones); confirm it against `braid status` and `braid next`, continue from its next step and don't redo finished work; close the hand-off's request first (see it).
- Run `braid status <number>` and `braid next <number>`, and `braid view <number>` on the braid branch for the plan and the braid's log. `git branch` shows local `plan/` and `braid/` branches not yet pushed.
- A running item: read its branch's copy (`git show <branch>:<path of its brief.md>`, and its logs) and its thread before relaunching anything; a checkpoint entry says where it stopped.
- A review that was running when the last coordinator was lost: its result won't reach you. Judge it by the PR's review comment at the head commit (`gh pr view <pr> --comments`); without one, start a fresh review task (the skill, "Accept and hand over" step 1). Never wait for a task you didn't start.
- A closed, unmerged PR of a story whose braid now has strands: it grew; continue as phases.
- A strand whose folder is gone was dropped.
- Otherwise read the item's log on its branch, then relaunch or `braid ask`.
- The braid's open waits (`braid wait` lists them, `braid requests` every request) wake the old thread: set each again with your `--thread` (`braid wait <id> … --for pm|<braid>|--until <time>`).
- The preset: `braid autonomy <number>` (the skill, "Autonomy").
- A paused braid (a `Paused:` line in `braid status`): the board resumes a limit pause itself, a PM-run braid through its PM ([provider limits](limits.md)). Otherwise it is a hold (Held, `braid release` on the user's go) or a hand pause: the user says go.

Beyond the log, put notes on the braid only for what a fresh session couldn't work out from these.
