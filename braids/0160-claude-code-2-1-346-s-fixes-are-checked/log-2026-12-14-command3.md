## 2026-12-14 15:02Z

Plan: reproduce the five Claude Code fixes under T3 on 2.1.346, from throwaway repos in the scratch folder registered as temporary T3 projects; timings from marker files and session transcripts. Expect the foreground and Monitor cases to pass; the background wake is the doubtful one (it worked 1 of 6 times in 0040).

## 2026-12-14 15:08Z

Found: a delegated child can only run in its parent thread's project (delegate_task refused target.projectId of a temporary project on the scratch repo, since deleted), so the children run in this worktree and use the scratch folder by absolute path.

## 2026-12-14 15:08Z

Measured: Monitor on 2.1.346 under T3. Delegated child: woke after ending its turn, 3 of 3 with t3_background_wait and 1 of 1 without (2-6 s after the script ended). Native subagents: background and resumed ones got their events (3 of 3, resume kept its code word); a foreground (run_in_background:false) one ended 40 s early and its monitor was killed. The tool's own start message says a foreground subagent's monitor stops at its final response, so this looks intended, not the fixed bug.

## 2026-12-14 15:08Z

Found: the 0146 double wake (idea 3x6f) was two board sends, not a scheduled task: PM answered 17:44:41Z, first delivery 17:45:28Z, the PM's install stopped and restarted the board 17:44:55-17:46:50Z, the woken mark was written 17:50:58Z, second delivery 18:04:21Z after the sprinter's long turn. inferred: the first send's mark was lost to the board stop, the gap src/board/wake.ts documents.

## 2026-12-14 15:09Z

Measured: delegated worktree child 1 reported at 15:08:36Z; git worktree remove at 15:09:06Z failed with Permission denied (folder emptied), the empty folder could be deleted at 15:09:19Z, about 40 s after the report. The worktree is still held on 2.1.346.

## 2026-12-14 15:11Z

Measured: delegated worktree removal, second and third runs: child 2 (reported 15:09:38Z) removed at 15:10:10Z on the first try; child 3 (15:09:49Z) at 15:10:58Z on the first try. Native isolation:worktree subagents (3): the unchanged one was removed by Claude Code itself; the two with an untracked file had no lock line and `git worktree remove --force` worked on the first try.

## 2026-12-14 15:11Z

Found: T3 lost a delegated child's result. The child's Claude transcript has its full final report (end_turn 15:09:49Z, after two background subagents), but T3 showed only the interim 'I'm waiting for the other' as a completed result and then 'Child task completed without an assistant result' for the last run (task 0160-wt-3; thread activity has no item for the report turn).

## 2026-12-14 15:12Z

Measured: runs 4 and 5 (reported 15:12:00Z and 15:12:04Z) removed on the first try at 15:12:24Z and 15:12:32Z. So one of five delegated worktrees was still held, about 30 s after its report, and free by 43 s.

## 2026-12-14 15:16Z

Measured: a 720 s foreground command with an explicit 1500000 ms timeout finished in a delegated child on 2.1.346 (exit 0, 15:03:59-15:15:59Z, no timeout message).

## 2026-12-14 15:22Z

Measured: background command + t3_background_wait woke a delegated child 4 of 4 rounds (60, 90, 180, 660 s; 4-8 s after the command ended; exit 0, no lost or repeated wake) on 2.1.346.

## 2026-12-14 16:04Z

Measured: check 3 re-run (review 1), 60,000 empty folders: git status 9.5-11 s warm, 15.5-33 s while timed in a loop during the run; three parallel subagents' Bash calls 1.4-10.3 s, none as long as a git status. The first run's 10-13 s first-call waits stay unexplained (no folders had just been made before it, so my cold-cache reason was wrong). Decided: check 3 is can't decide.
