# 0160: Claude Code 2.1.346's fixes under T3

## Result

Nothing braid does can be dropped yet. Two of the five problems did not show under T3, two can't be judged, and the one braid works around most visibly, a worktree folder that is still held after a worker reports, is still there.

| # | Fix | Verdict under T3 | braid workaround |
| --- | --- | --- | --- |
| 1 | Long commands cut early | fixed (not seen; no failing run from before to compare) | keep |
| 2 | Subagents ending early after a Monitor | fixed for delegated children, background and resumed subagents | none to drop |
| 3 | Parallel subagents' Bash waiting on a slow `git status` | can't decide (one run shows waits, two later ones don't) | none to drop |
| 4 | Subagent worktrees locked, or deleted on a late message | still present for braid's worktrees; Claude's own locks not seen; the deletion can't be judged | keep |
| 5 | Scheduled tasks running in several sessions | can't decide; braid's duplicate wakes are not this | none to drop |

One new problem under T3 was found, a lost report; it and the known held worktree are recorded (see "Problems that remain under T3").

## Versions

Read from each session's transcript (`version`; `entrypoint` is `t3-code`), 2026-12-14:

- Delegated children (`delegate_task`, shared checkout and `isolation: "worktree"`): Claude Code 2.1.346; `claude --version` inside a child also printed 2.1.346.
- Native Agent subagents inside those children: 2.1.346.
- This worker's own session: 2.1.346.
- Scheduled task: none was run.
- T3's own version was not read. Codex was not used.

All children ran `claude-sonnet-5-5`, effort medium.

## 1. Commands with a timeout over 10 minutes

Steps: [run/mark.cjs](run/mark.cjs) writes a start and an end mark ([run/marks.txt](run/marks.txt)).

| Case | Run | Result |
| --- | --- | --- |
| Foreground, `timeout: 1500000` | 720 s, delegated child | exit 0, 15:03:59 to 15:15:59Z, no timeout message |
| Foreground, no `timeout` | 720 s, delegated child | exit 0, 15:04:07 to 15:16:07Z; the default was `BASH_DEFAULT_TIMEOUT_MS=1800000` from the machine's settings |
| Background + `t3_background_wait`, turn ended | 60, 90, 180 and 660 s, one child | woken 4 of 4 times, 4 to 8 s after the command ended, exit 0, no lost or repeated wake |

Verdict: **fixed**, in the sense that neither case failed. It can't be credited to the changelog fix: a 12-minute foreground command also passed in a T3 subagent on 2026-12-03 (a note of that day, not re-read from its transcript), and the background wake's old failure was T3 releasing the session, which the changelog entry doesn't mention. In 0040 that wake worked 1 of 6 times; 4 of 4 now.

## 2. Subagents ending early after starting a Monitor

| Case | Runs | Result |
| --- | --- | --- |
| Delegated child, Monitor + `t3_background_wait` | 3 rounds of 45 s | woken 3 of 3, 2 to 5 s after the script ended, events received |
| Delegated child, Monitor, turn ended without the wait | 1 round of 60 s | woken, 6 s after the script ended |
| Native subagent, `run_in_background: true` | 2 at once, 45 s | both ended their first turn early, were woken and returned their events |
| Resumed subagent (`SendMessage`), new 30 s Monitor | 1 | still knew its code word, returned the events |
| Native subagent, `run_in_background: false` | 1 | returned about 4 s into a 45 s monitor, with no events; the script was killed |

The last row is how the tool describes itself, not the fixed bug: its start message to a foreground subagent says the monitor "is stopped when you give your final response" and to wait with a foreground command instead.

Verdict: **fixed**.

## 3. Parallel subagents and a slow git status

A delegated child can only run in its parent's project, so the slow repository was this worktree, with untracked empty folders in it (removed afterwards); `git status` takes 0.25 s without them. Three subagents each made six Bash calls of the form `date …; node -e …`. [run/tool-gaps.cjs](run/tool-gaps.cjs) reads from their transcripts the time from each call to its result, split at the time the command printed when it started: **before** (the call to the start) and **after** (the start to the result).

| Run | Folders | `git status` | Seconds per call | before | after |
| --- | --- | --- | --- | --- | --- |
| A. 3 parallel, about 5 minutes after the tree was cut from 300,000 folders to 30,000 | 30,000 | 10 to 15 s, timed just before | 5.6 to 17.6 | 0.8 to 11.8 | 1.5 to 13.4 |
| B. 1 subagent, about 3 minutes after A | 30,000 | not timed | 0.8 to 3.5 | 0.2 to 2.8 | 0.5 to 2.3 |
| C. 3 parallel, no folders (control) | 0 | 0.25 s | 1.2 to 5.7 | 0.2 to 4.6 | 0.4 to 3.6 |
| D. 3 parallel, 30,000 folders made again, four `git status` first | 30,000 | 6.3 to 7.0 s, timed before and after | 0.7 to 4.2 | 0.3 to 3.1 | 0.5 to 2.9 |
| E. 3 parallel, four `git status` first, then timed in a loop during the run | 60,000 | 9.5 to 11 s before; 15.5 to 33 s during | 1.4 to 10.3 | 0.4 to 4.7 | 0.4 to 7.6 |

- In A, each subagent's first call took 15.0 to 17.6 s; the waits of 10 to 13 s (before for one, after for two) are about one `git status`. That is what the bug would look like. Nothing had just been created before A, so a cold cache does not explain it.
- In D and E no call took as long as a `git status`. In E the first calls took 1.8, 4.3 and 4.3 s while a `git status` of 16 s or more was running.
- In E calls were slower than in the control (after: up to 7.6 s against 3.6 s). The loop's own `git status` and the three subagents load the disk at once, so this run can't tell that load from a shorter wait inside Claude Code.
- The 300,000-folder tree (`git status` 134 to 160 s, the "minutes" case of the changelog) was never used for a subagent run.

Verdict: **can't decide**. A matches the bug, D and E don't, and what set A apart was not found. There are no 2.1.341 numbers to compare with.

## 4. Subagent worktrees locked, or deleted

Delegated worktree children (what braid's workers are). Times are from the child's own report time to the removal:

| Child | `git worktree remove` | Result |
| --- | --- | --- |
| 1 | about 30 s after | **Permission denied** on the folder (it was emptied); the empty folder could be deleted 43 s after the report |
| 2 | 32 s after | removed, first try |
| 3 (had two subagents) | 69 s after | removed, first try |
| 4 | 24 s after | removed, first try |
| 5 | 28 s after | removed, first try |

The removals ran when this thread was woken, so nothing earlier than about 25 s was measured. The holder was not identified (inferred: the child's `claude.exe`, as diagnosed on 2026-11-14).

Claude Code's own `isolation: "worktree"` subagents (3): the unchanged one was removed by Claude Code itself; the two that left an untracked file had no lock line, and `git worktree remove --force` worked on the first try.

"Deleted when a message arrived as the subagent finished" was **not tested**: the race can't be hit on purpose.

Verdict: **still present** for braid's case (1 of 5 held). The 2.1.345 entry is about Claude Code's own subagent worktrees, where no lock was seen.

## 5. Scheduled tasks in several sessions

- braid sessions on this machine made 38 calls to T3's `schedule_task` (in 12 sessions) and one to Claude Code's `CronCreate` (2026-11-22), counted as tool calls in the transcripts. T3's scheduler is not what the fix changed. So the Claude Code bug itself was not reproduced.
- Idea 3x6f (the sprinter woken twice, 0146) was **two sends of the board's wake**, not a scheduled task: the PM answered at 17:44:41Z; the first delivery arrived at 17:45:28Z; the PM's `Install-Skills.ps1` run (17:44:55 to 17:46:50Z) stopped and restarted the board; the woken mark was written at 17:50:58Z; the second delivery arrived at 18:04:21Z, after the sprinter's long turn. Inferred: the restart lost the first send's mark, the gap [src/board/wake.ts](../../src/board/wake.ts) documents ("a board that dies between the send and the local commit: that wake may come twice").
- Idea 4s1a is about T3's queued scheduled runs and PR watch wakes surviving deletion; it was not re-tested.

Verdict: **can't decide** for the Claude Code fix. It can close neither 4s1a nor 3x6f.

## Workarounds and recommendations

| Workaround | Where | Recommendation | Evidence |
| --- | --- | --- | --- |
| Long commands run in the foreground with up to 30 minutes | braid-worker skill, "Wait once for a long command"; D0105.1; `BASH_DEFAULT_TIMEOUT_MS`, `BASH_MAX_TIMEOUT_MS` in the machine's Claude settings (the board warns when low) | **keep** | section 1: foreground works; the settings were not tested without |
| No background command for the coordinator or a worker | braid skill, D77, D91, D0105.1, braid-worker "Don't poll" | **keep** | D91 rests on a foreground wait holding the user's and the PM's messages in the queue, D0105.1 on not polling; these fixes touch neither. D77's race was not seen (4 of 4, in a delegated child) |
| "A background Bash wake usually kills the session" | the PM's memory note `t3-background-wake-kills-session` | **change**: add that on 2026-12-14, on 2.1.346, 4 of 4 rounds woke in one delegated child (a top-level coordinator thread was not tried) | section 1 |
| Retry when a worktree folder is held | `BUSY` in [src/braids/remove-worktree.ts](../../src/braids/remove-worktree.ts), used by cleanup-request.ts; the PM's memory note `braid-worktree-remove-timing` | **keep** | section 4 |
| Check the state first after any wake | braid skill, coordinator wait rules | **keep** | section 5: a wake can still come twice |
| Monitor, parallel subagents | no braid workaround | none | sections 2 and 3 (section 3 is undecided; nothing rests on it) |

Ideas kq5k and s4n9 (a background wait that never woke, a run cancelled while the gate ran in the background): the wake did not fail in this re-test, the cancellation was not tried, and neither cause was found, so this report closes neither.

## Problems that remain under T3

- T3 lost a child's final report: child 3 of check 4 wrote it (in its Claude transcript), the parent got the interim "waiting for the other" and then "completed without an assistant result". Leftover `2026-12-14-u51n`; `t3_feedback` `01a2751b-ecb2-74b2-91c4-606698e6d8ba`.
- A delegated worktree can still be held just after the result. Leftover `2026-12-14-cm9d`; `t3_feedback` `01a2753e-e7be-71fc-b08d-f8f2d36c53a3`.

## What the runs touched

- Fifteen delegated children ran in this worktree or in worktrees of their own; five of those worktrees and their `t3/harness-test-*` branches were removed. The child threads stay in T3.
- Claude Code put its subagents' worktrees under the main checkout's `.claude/worktrees/`; the two left over and their branches were removed.
- A temporary T3 project for a scratch repository was created and deleted unused (`delegate_task` refuses another project).
- The 30,000 and, at first, 300,000 empty folders were made in this worktree only and removed.

For later items:
- Update the PM's two memory notes named above (the PM's own files).
- Decide idea 3x6f: close the send-then-record gap, or drop the idea as the documented gap.

Needs the user: none

## Impact

no impact outside its own code

## Verified

- Versions: the `version` field of the children's, subagents' and this worker's transcripts; a child's `claude --version`.
- Foreground and background timings: [run/marks.txt](run/marks.txt) and each child's final report; log entries `Measured:` of 2026-12-14.
- Monitor cases: the children's reports and [run/marks.txt](run/marks.txt) (`mon-`, `sub-` lines); the foreground subagent's start message read from its transcript.
- Parallel Bash timings: `node run/tool-gaps.cjs <the session's subagents folder>`; `git status` timed with `date` around it, in run E in a loop.
- Worktree removals: a script that ran `git worktree remove` and printed the time and error; log entries `Measured:` of 2026-12-14.
- Double wake: `braid requests friendly-cookie-v9ju`, the `braid-requests` commit times, and the PM's and sprinter's transcripts.
- Scheduling calls: tool calls counted in the braid transcripts on this machine.
- Gate (only `braids/` changed): `braid check --changed main`.

## Assumed or not checked

- Not checked: why the first parallel run (A) had 10 to 13 s waits; the 300,000-folder tree with subagents; which part of a call Claude Code itself spends on `git status`.
- Not checked: the background-wake rounds ran in one delegated child only, not in a top-level coordinator thread, where the D77 failure happened.
- inferred: the double wake's first mark was lost to the board restart; no board log of that day names it.
- inferred: the held folder's holder is the child's `claude.exe`.
- Not tested: a message arriving as a subagent finishes (fix 4); Claude Code's scheduled tasks (fix 5); T3's queued scheduled runs (4s1a); a removal earlier than about 25 s after the report.
