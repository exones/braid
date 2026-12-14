---
id: '0160'
title: "Claude Code 2.1.346's fixes are checked under T3 before braid drops a workaround"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0104', '0155', '0159']
delivery: epic
---

## Goal

Claude Code 2.1.339 to 2.1.346 lists fixes for problems braid works around (idea 2026-12-14-8zi0, from the changelog at https://code.claude.com/docs/en/changelog). The release notes say Claude Code fixed them on its own; braid's agents run Claude through T3 (the Agent SDK), and the problems we saw may come from how T3 drives it. Find out, by reproducing each problem under T3 on the version now installed, which workarounds can go and which must stay. The output is a report the user decides from; nothing is dropped in this item.

The machine was updated on 2026-12-14: Claude Code 2.1.346 (from 2.1.341), Codex 0.177.4, and T3 restarted.

The fixes and the braid workarounds they may retire:

1. **Commands with a timeout over 10 minutes cut early** in `claude -p`, the Agent SDK and cloud sessions (2.1.346). Workaround: long gates and CI waits run in the foreground with a 30-minute timeout; background Bash plus `t3_background_wait` is avoided because the wake raced T3's session close. Check: does a foreground command of 11–15 minutes finish under a T3 delegated child, and does a background command with `t3_background_wait` wake the child cleanly after it ends?
2. **Subagents ending early, without a result, after starting a Monitor; losing their task when resumed** (2.1.346). Ideas kq5k and s4n9 (background waits). Check: a T3 child starts a Monitor on a short background command and must report a result after it ends.
3. **Parallel subagents' Bash waiting minutes on a slow git status** (2.1.345). Check: two or three parallel Agent subagents in a large repository checkout (read-only, a clone of a big public repo in the scratch folder is fine) run Bash at once; time the waits against the same run on 2.1.341 numbers if the report can find them, otherwise just measure.
4. **Subagents' worktrees staying locked after their work ended, or deleted when a message arrived as the subagent finished** (2.1.345). Workaround: on Windows a worker's claude.exe holds its worktree briefly after reporting, so `braid clean` and the coordinators retry removal (`BUSY` in src/braids/remove-worktree.ts). Check: a delegated worktree child that finishes; how soon its worktree can be removed, over several runs.
5. **Scheduled tasks running in several sessions at once** (2.1.341). Ideas 4s1a and 3x6f (duplicate wakes). Check whether braid's duplicate wakes were scheduled tasks at all, or T3/board sends; say which ideas this fix can close and which it can't.

## Already decided

- Check first, drop nothing: no change to the skills, AGENTS.md, BRAID.md, docs, or the retry code in this item. The report proposes each removal with its evidence; the user decides and merges those later.
- Reproduce under T3 (delegated children, `delegate_task`, `t3_background_wait`, Monitor), not only in a plain terminal: a fix that works in `claude -p` but not under T3 stays a T3 issue, recorded with `t3_feedback` and as a leftover.
- Use small throwaway repositories or clones in the scratch folder. Never touch C:\code\agento's or C:\code\everix4's checkouts, never the F: drive, don't stop or restart the board on 7800, don't read the clipboard, don't change T3 or provider settings.
- If a check can't be run safely or in under about 30 minutes, record it as "can't decide" with the reason; don't stretch it.
- Report the versions each kind of session actually ran (the T3 delegated child, a native subagent, a scheduled task if one is used): read them from the session, not assumed.

## Completion

- [x] Each of the five fixes has a verdict under T3: fixed, still present, or can't decide.
  Proof: report.md has one section per fix with the steps run, the measured result (times, exit, what the session reported) and the verdict.
- [x] Each braid workaround the fixes touch has a recommendation: drop, keep or change.
  Proof: report.md lists each workaround with where it lives (skill section, memory note, code), the recommendation and the evidence it rests on.
- [x] The versions actually run are recorded.
  Proof: report.md names the Claude Code version each session kind reported.
- [x] Problems that remain under T3 are recorded.
  Proof: report.md names the leftovers noted (`braid note`) and any `t3_feedback` sent.

## Plan

Readiness: Claude Code 2.1.346 (`claude --version`), Windows 11, git 2.55.0, BASH_DEFAULT/MAX_TIMEOUT_MS=1800000 (environment of this session), C: 355 GB free; session versions are read from each session's transcript.

1. A throwaway repo in the session scratch folder for the test script; delegated children can only run in this project, so they work in this worktree or their own.
2. Check 1: delegated children run a 12-minute foreground command, and several rounds of background command + `t3_background_wait`; a script writes its own start/end marks.
3. Check 2: a delegated child and native Agent subagents start a Monitor and must report after it ends; a resumed subagent keeps its task.
4. Check 3: parallel Agent subagents in a large shallow clone run Bash at once; waits read from transcript timestamps against `git status` time.
5. Check 4: delegated worktree children and native worktree subagents finish; time until `git worktree remove` succeeds, several runs.
6. Check 5: read the request records, thread history and transcripts behind 4s1a and 3x6f: scheduled task or T3/board send.
7. Write report.md, leftovers and `t3_feedback`; `braid check --changed main` and links; PR.
