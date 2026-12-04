# Fast lane

A sprinter runs one small, diagnosed fix as a subagent of the PM and hands the PM one ready-to-merge message. Otherwise [the skill](../SKILL.md) applies, with "Launched by a PM".

## When

- It applies when the cause is known, the fix is one PR in named files, about a day or less, with no decision of the user's: a story braid labelled `kind:story`, `tier:S` and `sprinter` (`braid launch --role sprinter` refuses anything else).
- It doesn't when the work has unknowns, several steps, measurements or a user decision: tell the PM "not small after all", with what you found, and stop; it goes through the full process.

## Steps

- Optionally, a researcher or explorer subagent for a missing fact.
- The worker: "Launch a subagent", `braid launch <id> --role worker --thread <your thread id>`. Its PR goes into `main`.
- The reviewer: a fresh subagent on the PR's head (`--role review --pr <n>`), started at once, while CI runs.
- Blocking findings and a red CI result go to the same worker, one message per round. At most 2 rounds; still blocking: tell the PM "not small after all" and stop.

## CI

- You can't watch a PR: wait once with `braid pr wait <n> --head <reviewed head>`, shell tool timeout 25 minutes (1500000 ms; the command stops at 20). Exit 0 green; 1 failed: to the worker; 2 no answer: tell the PM; 3 timeout: once more, then tell the PM; 4 head moved: review the new head first. Never a sleep-and-poll loop.

## The message

- With nothing blocking at the head and CI green on it, accept and hand over as the skill's "Accept and hand over" says, to the PM (`--to pm`). Your final message is the one message to the PM: `ready to merge #<n> at <head>`, the review result, the CI result, and "not checked live" unless a live check ran.
- You never merge; the merge into `main` is the user's.

## Hold

- A hold or a go from the PM goes to every running child (worker, reviewer) with `t3_thread_send`.

## The record

- In the same PR, from the worker: the brief, a short `report.md` with `## Verified` and `## Assumed or not checked`, and a log of surprises only. Check they are there before the message.
- `braid times <id>` later reads its launch, PR and merge times.
