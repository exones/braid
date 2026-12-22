## 2026-12-04 14:46Z

Plan: takenIds also reads braids/ of every other worktree (git worktree list --porcelain), skipping unreadable ones; tests in test/edit.test.ts; braid check duplicate-number warning only if under ~0.5 s; docs cli.md, D0129.1.

## 2026-12-04 14:46Z

Measured: the new worktree test fails with the old takenIds (14 pass, 1 fail in test/edit.test.ts) and passes with the change (15 pass, 0 fail).

## 2026-12-04 14:46Z

Measured: this repository, 82 worktrees: the added read costs about 0.15-0.6 s (git worktree list 120-570 ms, reading all braids/ folders 20-25 ms); whole braid new --no-fetch runs vary 7.7-24 s run to run on a loaded machine (old 7.7/11.2/10.9 s, new 23.9/11.5/12.5 s and 13.7/15.0/13.9 s), so the end-to-end change is below the noise. For the braid check warning: git cat-file --batch over 371 refs for braids/ takes 445-500 ms before parsing trees; braid check itself takes 5.3 s.

## 2026-12-04 14:46Z

Decided: leave the braid check duplicate-number warning out. architecture. Reading braids/ of 371 refs costs 0.45-0.5 s before parsing, at the brief bound, which says to drop it then.
