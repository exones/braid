## 2026-12-17 08:50Z

Decided: fix strands B, C and D are filled to about a day (8 h) each, so smaller real gaps with no owner are marked propose rather than stretching a strand. D holds the three board items the PM added after the start (5.5 h) and 2.3 h of its own rows.

## 2026-12-17 08:58Z

Found: the strand branch lacks 43 commits of main (0171, 0172), so the first triage read an older tree than the main sha it named; two cited lines were wrong because of it and wlut had since been fixed. Rechecked cited lines and changed files in a detached worktree of origin/main. Read main with git show or a worktree when a verdict is about main.
